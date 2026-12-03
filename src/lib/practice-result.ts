import type { FieldMark } from "./student";

export type PracticeResult = {
  id:string;marks:FieldMark[];correct:boolean;hints:string[];
  solution?:{steps:string[];answers:{label:string;expected:string[];unit?:string}[];error:string};
};
