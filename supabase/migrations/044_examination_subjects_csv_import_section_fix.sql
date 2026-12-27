-- Fix import_examination_subjects_csv to use the section-aware unique
-- constraint added by migration 043 (class_subjects section_id).

create or replace function public.import_examination_subjects_csv(
  p_examination_id uuid,
  p_rows jsonb,
  p_auto_create boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_exam examinations%rowtype;
  v_row jsonb;
  v_item jsonb;
  v_row_number integer;
  v_id uuid;
  v_class_name text;
  v_section_name text;
  v_subject_name text;
  v_maximum_marks integer;
  v_passing_marks integer;
  v_class_id uuid;
  v_section_id uuid;
  v_subject_id uuid;
  v_existing_id uuid;
  v_key text;
  v_name_key text;
  v_seen_name_keys text[] := '{}';
  v_seen_keys text[] := '{}';
  v_errors jsonb := '[]'::jsonb;
  v_resolved jsonb := '[]'::jsonb;
  v_updated integer := 0;
  v_inserted integer := 0;
  v_created_classes integer := 0;
  v_created_sections integer := 0;
  v_created_subjects integer := 0;
  v_created_exam_classes integer := 0;
  v_created_class_subjects integer := 0;
  v_base_code text;
  v_code text;
  v_suffix integer;
  v_count integer;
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

  select * into v_exam from examinations where id = p_examination_id;
  if not found then
    return jsonb_build_object(
      'success', false,
      'error', 'Examination not found.',
      'errors', jsonb_build_array()
    );
  end if;
  if v_exam.status <> 'DRAFT' then
    return jsonb_build_object(
      'success', false,
      'error', 'Only draft examinations can be updated.',
      'errors', jsonb_build_array()
    );
  end if;
  if v_exam.academic_session_id is null then
    return jsonb_build_object(
      'success', false,
      'error', 'Examination has no academic session.',
      'errors', jsonb_build_array()
    );
  end if;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_row_number := coalesce((v_row->>'row')::integer, 0);
    v_id := nullif(v_row->>'id', '')::uuid;
    v_class_name := trim(coalesce(v_row->>'class_name', ''));
    v_section_name := trim(coalesce(v_row->>'section_name', ''));
    v_subject_name := trim(coalesce(v_row->>'subject_name', ''));
    v_maximum_marks := (v_row->>'maximum_marks')::integer;
    v_passing_marks := (v_row->>'passing_marks')::integer;

    if v_class_name = '' or v_section_name = '' or v_subject_name = '' then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Class, section, and subject are required.'
      );
      continue;
    end if;

    if v_maximum_marks is null or v_maximum_marks <= 0 then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Maximum marks must be greater than zero.'
      );
      continue;
    end if;

    if v_passing_marks is null or v_passing_marks < 0 or v_passing_marks > v_maximum_marks then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Passing marks must be between zero and the maximum marks.'
      );
      continue;
    end if;

    v_name_key := lower(v_class_name) || chr(31) || lower(v_section_name) || chr(31) || lower(v_subject_name);
    if v_name_key = any(v_seen_name_keys) then
      v_errors := v_errors || jsonb_build_object(
        'row', v_row_number,
        'message', 'Duplicate class/section/subject row.'
      );
      continue;
    end if;
    v_seen_name_keys := v_seen_name_keys || v_name_key;

    select count(*) into v_count from classes where lower(name) = lower(v_class_name);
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
      if v_class_id is null then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Class "' || v_class_name || '" is archived.'
        );
        continue;
      end if;
    else
      v_class_id := null;
    end if;

    select count(*) into v_count
    from sections
    where class_id = v_class_id and lower(name) = lower(v_section_name);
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
      if v_section_id is null then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Section "' || v_section_name || '" for class "' || v_class_name || '" is archived.'
        );
        continue;
      end if;
    else
      v_section_id := null;
    end if;

    select count(*) into v_count from subjects where lower(name) = lower(v_subject_name);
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
      if v_subject_id is null then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Subject "' || v_subject_name || '" is archived.'
        );
        continue;
      end if;
    else
      v_subject_id := null;
    end if;

    if v_class_id is null or v_section_id is null or v_subject_id is null then
      if not p_auto_create then
        if v_class_id is null then
          v_errors := v_errors || jsonb_build_object(
            'row', v_row_number,
            'message', 'Class "' || v_class_name || '" was not found.'
          );
        elsif v_section_id is null then
          v_errors := v_errors || jsonb_build_object(
            'row', v_row_number,
            'message', 'Section "' || v_section_name || '" was not found for class "' || v_class_name || '".'
          );
        else
          v_errors := v_errors || jsonb_build_object(
            'row', v_row_number,
            'message', 'Subject "' || v_subject_name || '" was not found.'
          );
        end if;
        continue;
      end if;
    end if;

    if v_id is not null then
      select es.id into v_existing_id
      from examination_subjects es
      where es.id = v_id and es.examination_id = p_examination_id;
      if not found then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Examination subject ID was not found in this examination.'
        );
        continue;
      end if;
      if v_class_id is null or v_section_id is null or v_subject_id is null then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Class, section, and subject must exist when an ID is provided.'
        );
        continue;
      end if;
      v_key := v_class_id::text || ':' || v_section_id::text || ':' || v_subject_id::text;
      if exists (
        select 1
        from examination_subjects es
        where es.id = v_id
          and es.examination_id = p_examination_id
          and es.class_id is distinct from v_class_id
          and es.section_id is distinct from v_section_id
          and es.subject_id is distinct from v_subject_id
      ) then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Examination subject ID does not match the class/section/subject in the row.'
        );
        continue;
      end if;
    end if;

    if v_class_id is not null and v_section_id is not null and v_subject_id is not null then
      v_key := v_class_id::text || ':' || v_section_id::text || ':' || v_subject_id::text;
      if v_key = any(v_seen_keys) then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Duplicate class/section/subject row.'
        );
        continue;
      end if;
      v_seen_keys := v_seen_keys || v_key;
    end if;

    if not p_auto_create then
      select count(*) into v_count
      from examination_classes ec
      where ec.examination_id = p_examination_id
        and ec.class_id = v_class_id
        and ec.section_id = v_section_id;
      if v_count = 0 then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Class ' || v_class_name || ' / Section ' || v_section_name || ' is not participating in this examination.'
        );
        continue;
      end if;

      select count(*) into v_count
      from class_subjects cs
      where cs.class_id = v_class_id
        and cs.subject_id = v_subject_id
        and cs.academic_session_id = v_exam.academic_session_id;
      if v_count = 0 then
        v_errors := v_errors || jsonb_build_object(
          'row', v_row_number,
          'message', 'Subject is not configured for class ' || v_class_id::text || ' in this academic session.'
        );
        continue;
      end if;
    end if;

    v_resolved := v_resolved || jsonb_build_object(
      'row', v_row_number,
      'id', v_id,
      'class_name', v_class_name,
      'section_name', v_section_name,
      'subject_name', v_subject_name,
      'class_id', v_class_id,
      'section_id', v_section_id,
      'subject_id', v_subject_id,
      'maximum_marks', v_maximum_marks,
      'passing_marks', v_passing_marks
    );
  end loop;

  if jsonb_array_length(v_errors) > 0 then
    return jsonb_build_object(
      'success', false,
      'error', 'The CSV contains errors that must be fixed before importing.',
      'errors', v_errors
    );
  end if;

  for v_item in select * from jsonb_array_elements(v_resolved) loop
    if v_item->>'class_id' is null then
      select id into v_class_id
      from classes
      where lower(name) = lower(v_item->>'class_name') and archived = false
      limit 1;
      if v_class_id is null then
        insert into classes (name) values (v_item->>'class_name')
        returning id into v_class_id;
        v_created_classes := v_created_classes + 1;
      end if;
    end if;

    if v_item->>'section_id' is null then
      select id into v_section_id
      from sections
      where class_id = v_class_id
        and lower(name) = lower(v_item->>'section_name')
        and archived = false
      limit 1;
      if v_section_id is null then
        insert into sections (class_id, name)
        values (v_class_id, v_item->>'section_name')
        returning id into v_section_id;
        v_created_sections := v_created_sections + 1;
      end if;
    end if;

    if v_item->>'subject_id' is null then
      select id into v_subject_id
      from subjects
      where lower(name) = lower(v_item->>'subject_name') and archived = false
      limit 1;
      if v_subject_id is null then
        v_base_code := upper(regexp_replace(v_item->>'subject_name', '[^A-Za-z0-9]+', '_', 'g'));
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
            values (v_item->>'subject_name', v_code)
            returning id into v_subject_id;
            exit;
          exception when unique_violation then
            v_code := v_base_code || '_' || v_suffix;
            v_suffix := v_suffix + 1;
            if v_suffix > 1000 then
              raise exception 'Could not generate a unique subject code for %.',
                v_item->>'subject_name';
            end if;
          end;
        end loop;
        v_created_subjects := v_created_subjects + 1;
      end if;
    end if;
  end loop;

  for v_item in select * from jsonb_array_elements(v_resolved) loop
    select id into v_class_id
    from classes
    where lower(name) = lower(v_item->>'class_name') and archived = false;
    select id into v_section_id
    from sections
    where class_id = v_class_id
      and lower(name) = lower(v_item->>'section_name')
      and archived = false;
    select id into v_subject_id
    from subjects
    where lower(name) = lower(v_item->>'subject_name') and archived = false;

    if v_class_id is null or v_section_id is null or v_subject_id is null then
      raise exception 'Could not resolve class/section/subject for row %.',
        (v_item->>'row');
    end if;

    insert into examination_classes (examination_id, class_id, section_id)
    values (p_examination_id, v_class_id, v_section_id)
    on conflict (examination_id, class_id, section_id) do nothing;
    get diagnostics v_count = row_count;
    if v_count > 0 then
      v_created_exam_classes := v_created_exam_classes + 1;
    end if;

    insert into class_subjects (class_id, subject_id, academic_session_id, section_id)
    values (v_class_id, v_subject_id, v_exam.academic_session_id, v_section_id)
    on conflict (class_id, subject_id, academic_session_id, section_id) do nothing;
    get diagnostics v_count = row_count;
    if v_count > 0 then
      v_created_class_subjects := v_created_class_subjects + 1;
    end if;

    if v_item->>'id' is not null then
      update examination_subjects
      set maximum_marks = (v_item->>'maximum_marks')::integer,
          passing_marks = (v_item->>'passing_marks')::integer
      where id = (v_item->>'id')::uuid;
      if not found then
        raise exception 'Examination subject ID disappeared during import.';
      end if;
      v_updated := v_updated + 1;
    else
      select es.id into v_existing_id
      from examination_subjects es
      where es.examination_id = p_examination_id
        and es.class_id = v_class_id
        and es.section_id = v_section_id
        and es.subject_id = v_subject_id;
      if found then
        update examination_subjects
        set maximum_marks = (v_item->>'maximum_marks')::integer,
            passing_marks = (v_item->>'passing_marks')::integer
        where id = v_existing_id;
        v_updated := v_updated + 1;
      else
        insert into examination_subjects
          (examination_id, class_id, section_id, subject_id, maximum_marks, passing_marks)
        values
          (p_examination_id, v_class_id, v_section_id, v_subject_id,
           (v_item->>'maximum_marks')::integer, (v_item->>'passing_marks')::integer);
        v_inserted := v_inserted + 1;
      end if;
    end if;
  end loop;

  return jsonb_build_object(
    'success', true,
    'updated', v_updated,
    'inserted', v_inserted,
    'total', (select count(*) from examination_subjects where examination_id = p_examination_id),
    'created', jsonb_build_object(
      'classes', v_created_classes,
      'sections', v_created_sections,
      'subjects', v_created_subjects,
      'examClasses', v_created_exam_classes,
      'classSubjects', v_created_class_subjects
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

revoke execute on function public.import_examination_subjects_csv(uuid, jsonb, boolean) from public;
grant execute on function public.import_examination_subjects_csv(uuid, jsonb, boolean) to public;
