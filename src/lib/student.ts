import type { Progress } from "./progress";

export type StudentEntry = {id:string;alias:string};
export type StudentHome = StudentEntry & {
  connectedTeachers?:number;
  read:string[];attempts:Progress["attempts"];
  assignments:{code:string;title:string;written:boolean;submitted:boolean;score:number|null;maxScore:number|null}[];
};
export type FieldMark = "correct"|"wrong"|"unit"|"empty";
export type AttemptDetails = {label:string;value:string;unit?:string;mark:FieldMark}[];
export type TeacherStudent = Omit<StudentHome,"assignments"|"connectedTeachers"> & {
  note:string;history:{id:string;exercise:string;title?:string|null;correct:boolean;details:AttemptDetails;at:string}[];
};
