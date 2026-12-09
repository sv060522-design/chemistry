import type { Progress } from "./progress";

export type StudentEntry = {id:string;alias:string};
export type TeacherRosterEntry = StudentEntry & {createdAt:string;owned:boolean};
export type StudentActivity = {reads:number;attempts:number;written:number;submitted:number;assigned:number};
export type StudentHome = StudentEntry & {
  connectedTeachers?:number;
  read:string[];attempts:Progress["attempts"];
  assignments:{code:string;title:string;written:boolean;submitted:boolean;score:number|null;maxScore:number|null}[];
};
export type FieldMark = "correct"|"wrong"|"unit"|"empty";
export type AttemptDetails = {label:string;value:string;unit?:string;mark:FieldMark}[];
export type TeacherStudent = Omit<StudentHome,"assignments"|"connectedTeachers"> & TeacherRosterEntry & {
  activity:StudentActivity|null;
  writtenProgress:Record<string,"pending"|"reviewed">;
  personalVariants:{code:string;title:string;status:"done"|"reviewed"|"pending"|"assigned";score:number|null;maxScore:number|null}[];

  note:string;history:{id:string;exercise:string;title?:string|null;correct:boolean;details:AttemptDetails;at:string}[];
};
