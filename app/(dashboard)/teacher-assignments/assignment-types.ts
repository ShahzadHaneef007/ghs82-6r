export interface Option {
  value: string;
  label: string;
}

export interface SectionOption extends Option {
  class_id: string;
}

export interface ClassSubjectRef {
  class_id: string;
  subject_id: string;
  academic_session_id: string;
}

export interface AssignmentOptions {
  teachers: Option[];
  classes: Option[];
  sessions: Option[];
  subjects: Option[];
  sections: SectionOption[];
  classSubjects: ClassSubjectRef[];
}
