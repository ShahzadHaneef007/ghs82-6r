-- Migration: 036_teacher_assignments_csv_sync
-- Add p_sync parameter to import_teacher_assignments_csv.
-- When p_sync is true, for each (class, section) present in the import,
-- delete (soft-delete) existing ACTIVE assignments that are NOT in the import
-- list, then insert the new ones. This makes import a full reconcile/sync.

create or replace function public.import_teacher_assignments_csv(
  p_rows jsonb,
  p_auto_create boolean default true,
  p_sync boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_row jsonb;
  v_item jsonb;
  v_row_number integer;
  v_teacher_name text;
  v_class_name text;
  v_section_name text;
  v_subject_name text;
  v_session_name text;
  v_teacher_id uuid;
  v_class_id uuid;
  v_section_id uuid;
  v_subject_id uuid;
  v_session_id uuid;
  v_seen_name_keys text[] := '{}';
  v_seen_keys text[] := '{}';
  v_errors jsonb := '[]'::jsonb;
  v_resolved jsonb := '[]'::jsonb;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
  v_created_classes integer := 0;
  v_created_sections integer := 0;
  v_created_subjects integer := 0;
  v_base_code text;
  v_code text;
  v_suffix integer;
  v_count integer;
  v_existing_id uuid;
  now_ts timestamptz;
  v_key text;
  v_sync_key text;
  v_sync_keys text[] := '{}';
  v_sync_pairs text[] := '{}';
  v_pair text;
  v_existing record;
begin
  if auth.uid() is null or not public.is_admin_user() then
    return jsonb_build_object(
      'success', false,
      'error', 'Admin access required.',
      'errors', jsonb_build_array()
    );
  end if;

  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then
    return jsonb_build_object(
      'success', false,
      'error', 'Invalid CSV data.',
      'errors', jsonb_build_array()
    );
  end if;

  select now() into now_ts;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_row_number := coalesce((v_row->>'row')::integer, 0);
    v_teacher_name := trim(coalesce(v_row->>'teacher', ''));
    v_class_name := trim(coalesce(v_row->>'class', ''));
    v_section_name := trim(coalesce(v_row->>'section', ''));
    v_subject_name := trim(coalesce(v_row->>'subject', ''));
    v_session_name := trim(coalesce(v_row->>'academic_session', ''));

    if v_teacher_name = '' or v_class_name = '' or v_section_name = '' or v_session_name = '' then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Teacher, class, section, and academic session are required.'
      );
      continue;
    end if;

    if v_subject_name = '-' or v_subject_name = '' then
      v_subject_name := '';
    end if;

    v_seen_name_keys := v_seen_name_keys || (
      lower(v_teacher_name) || chr(31) || lower(v_class_name) || chr(31) ||
      lower(v_section_name) || chr(31) || lower(coalesce(v_subject_name, '')) || chr(31) || lower(v_session_name)
    );

    -- Resolve teacher by name.
    select count(*) into v_count
    from profiles
    where lower(full_name) = lower(v_teacher_name)
      and role = 'TEACHER'
      and status = 'ACTIVE';
    if v_count > 1 then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Teacher "' || v_teacher_name || '" is ambiguous.'
      );
      continue;
    elsif v_count = 1 then
      select id into v_teacher_id
      from profiles
      where lower(full_name) = lower(v_teacher_name)
        and role = 'TEACHER'
        and status = 'ACTIVE';
    else
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Teacher "' || v_teacher_name || '" was not found. Create the teacher account first.'
      );
      continue;
    end if;

    -- Resolve or create class.
    select count(*) into v_count
    from classes
    where lower(name) = lower(v_class_name) and archived = false;
    if v_count > 1 then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Class "' || v_class_name || '" is ambiguous.'
      );
      continue;
    elsif v_count = 1 then
      select id into v_class_id
      from classes
      where lower(name) = lower(v_class_name) and archived = false;
    else
      if not p_auto_create then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Class "' || v_class_name || '" was not found.'
        );
        continue;
      end if;
      insert into classes (name) values (v_class_name) returning id into v_class_id;
      v_created_classes := v_created_classes + 1;
    end if;

    -- Resolve or create section within the class.
    select count(*) into v_count
    from sections
    where class_id = v_class_id
      and lower(name) = lower(v_section_name)
      and archived = false;
    if v_count > 1 then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Section "' || v_section_name || '" for class "' || v_class_name || '" is ambiguous.'
      );
      continue;
    elsif v_count = 1 then
      select id into v_section_id
      from sections
      where class_id = v_class_id
        and lower(name) = lower(v_section_name)
        and archived = false;
    else
      if not p_auto_create then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Section "' || v_section_name || '" was not found for class "' || v_class_name || '".'
        );
        continue;
      end if;
      insert into sections (class_id, name) values (v_class_id, v_section_name) returning id into v_section_id;
      v_created_sections := v_created_sections + 1;
    end if;

    -- Resolve subject.
    v_subject_id := null;
    if v_subject_name <> '' then
      select count(*) into v_count
      from subjects
      where lower(name) = lower(v_subject_name) and archived = false;
      if v_count > 1 then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Subject "' || v_subject_name || '" is ambiguous.'
        );
        continue;
      elsif v_count = 1 then
        select id into v_subject_id
        from subjects
        where lower(name) = lower(v_subject_name) and archived = false;
      else
        if not p_auto_create then
          v_errors := v_errors || jsonb_build_object(
            'row', v_row_number,
            'message', 'Subject "' || v_subject_name || '" was not found.'
          );
          continue;
        end if;
        v_base_code := upper(regexp_replace(v_subject_name, '[^A-Za-z0-9]+', '_', 'g'));
        v_base_code := regexp_replace(v_base_code, '^_+|_+$', '', 'g');
        if v_base_code = '' then
          v_base_code := 'SUB';
        end if;
        v_base_code := left(v_base_code, 40);
        v_code := v_base_code;
        v_suffix := 2;
        loop
          begin
            insert into subjects (name, code)
            values (v_subject_name, v_code)
            returning id into v_subject_id;
            exit;
          exception when unique_violation then
            v_code := v_base_code || '_' || v_suffix;
            v_suffix := v_suffix + 1;
            if v_suffix > 1000 then
              raise exception 'Could not generate a unique subject code for %.', v_subject_name;
            end if;
          end;
        end loop;
        v_created_subjects := v_created_subjects + 1;
      end if;
    end if;

    -- Resolve academic session by name.
    select count(*) into v_count
    from academic_sessions
    where lower(name) = lower(v_session_name) and archived = false;
    if v_count > 1 then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Academic session "' || v_session_name || '" is ambiguous.'
      );
      continue;
    elsif v_count = 1 then
      select id into v_session_id
      from academic_sessions
      where lower(name) = lower(v_session_name) and archived = false;
    else
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Academic session "' || v_session_name || '" was not found.'
      );
      continue;
    end if;

    -- Check for duplicate active assignment (same teacher, class, section, subject, session).
    v_key := v_teacher_id::text || ':' || v_class_id::text || ':' ||
             coalesce(v_section_id::text, '') || ':' || coalesce(v_subject_id::text, '') || ':' ||
             v_session_id::text;
    if v_key = any(v_seen_keys) then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Duplicate teacher assignment row.'
      );
      continue;
    end if;
    v_seen_keys := v_seen_keys || v_key;

    if v_subject_id is null then
      select count(*) into v_count
      from teacher_assignments
      where class_id = v_class_id
        and section_id = v_section_id
        and academic_session_id = v_session_id
        and subject_id is null
        and status = 'ACTIVE';
      if v_count > 0 then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'A teacher is already assigned for attendance for this class-section and session.'
        );
        continue;
      end if;
    else
      select count(*) into v_count
      from teacher_assignments
      where class_id = v_class_id
        and section_id = v_section_id
        and subject_id = v_subject_id
        and academic_session_id = v_session_id
        and status = 'ACTIVE';
      if v_count > 0 then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'A teacher is already assigned to this subject for this class-section and session.'
        );
        continue;
      end if;
    end if;

    v_resolved := v_resolved || jsonb_build_object(
      'row', v_row_number,
      'teacher_name', v_teacher_name,
      'class_name', v_class_name,
      'section_name', v_section_name,
      'subject_name', v_subject_name,
      'session_name', v_session_name,
      'teacher_id', v_teacher_id,
      'class_id', v_class_id,
      'section_id', v_section_id,
      'subject_id', v_subject_id,
      'session_id', v_session_id
    );
  end loop;

  if jsonb_array_length(v_errors) > 0 then
    return jsonb_build_object(
      'success', false,
      'error', 'The CSV contains errors that must be fixed before importing.',
      'errors', v_errors
    );
  end if;

  -- Sync mode: for each unique (class, section) in the import, soft-delete
  -- existing ACTIVE assignments not present in the import list.
  if p_sync then
    for v_item in select * from jsonb_array_elements(v_resolved) loop
      v_sync_key := (v_item->>'class_id')::text || ':' || (v_item->>'section_id')::text;
      if not (v_sync_key = any(v_sync_pairs)) then
        v_sync_pairs := v_sync_pairs || v_sync_key;
      end if;
      v_sync_key := (v_item->>'class_id')::text || ':' || (v_item->>'section_id')::text || ':' ||
                    coalesce((v_item->>'teacher_id')::text, '') || ':' ||
                    coalesce((v_item->>'subject_id')::text, '') || ':' ||
                    (v_item->>'session_id')::text;
      if not (v_sync_key = any(v_sync_keys)) then
        v_sync_keys := v_sync_keys || v_sync_key;
      end if;
    end loop;

    for v_pair in select unnest(v_sync_pairs) loop
      for v_existing in
        select id, teacher_id, subject_id
        from teacher_assignments
        where class_id = (split_part(v_pair, ':', 1))::uuid
          and section_id = (split_part(v_pair, ':', 2))::uuid
          and status = 'ACTIVE'
      loop
        v_sync_key := (split_part(v_pair, ':', 1)) || ':' || (split_part(v_pair, ':', 2)) || ':' ||
                      v_existing.teacher_id::text || ':' || coalesce(v_existing.subject_id::text, '') || ':' ||
                      (select academic_session_id::text from teacher_assignments where id = v_existing.id);
        -- Only delete if not in import list
        if not (v_sync_key = any(v_sync_keys)) then
          update teacher_assignments
          set status = 'ENDED',
              effective_end_date = now_ts,
              change_reason = 'Removed by CSV sync',
              changed_by = auth.uid(),
              change_date = now_ts
          where id = v_existing.id;
          v_skipped := v_skipped + 1;
        end if;
      end loop;
    end loop;
  end if;

  for v_item in select * from jsonb_array_elements(v_resolved) loop
    select id into v_existing_id
    from teacher_assignments
    where teacher_id = (v_item->>'teacher_id')::uuid
      and class_id = (v_item->>'class_id')::uuid
      and section_id = (v_item->>'section_id')::uuid
      and subject_id is not distinct from (v_item->>'subject_id')::uuid
      and academic_session_id = (v_item->>'session_id')::uuid
      and status = 'ACTIVE'
    limit 1;

    if v_existing_id is not null then
      update teacher_assignments
      set status = 'ENDED',
          effective_end_date = now_ts,
          change_reason = 'Re-imported',
          changed_by = auth.uid(),
          change_date = now_ts
      where id = v_existing_id;
      v_updated := v_updated + 1;
    end if;

    insert into teacher_assignments
      (teacher_id, class_id, section_id, subject_id, academic_session_id, created_by, status, effective_start_date)
    values
      ((v_item->>'teacher_id')::uuid,
       (v_item->>'class_id')::uuid,
       (v_item->>'section_id')::uuid,
       (v_item->>'subject_id')::uuid,
       (v_item->>'session_id')::uuid,
       auth.uid(),
       'ACTIVE',
       now_ts);
    v_inserted := v_inserted + 1;
  end loop;

  return jsonb_build_object(
    'success', true,
    'inserted', v_inserted,
    'updated', v_updated,
    'skipped', v_skipped,
    'deleted', v_skipped,
    'total', (select count(*) from teacher_assignments where status = 'ACTIVE'),
    'created', jsonb_build_object(
      'classes', v_created_classes,
      'sections', v_created_sections,
      'subjects', v_created_subjects
    ),
    'errors', jsonb_build_array()
  );

exception when others then
  return jsonb_build_object(
    'success', false,
    'error', SQLERRM,
    'errors', jsonb_build_array(jsonb_build_object('row', 0, 'message', SQLERRM))
  );
end;
$$;

revoke execute on function public.import_teacher_assignments_csv(jsonb, boolean, boolean) from public;
grant execute on function public.import_teacher_assignments_csv(jsonb, boolean, boolean) to public;
