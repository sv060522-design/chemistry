import { z } from "zod";

export const progressSchema = z.object({
  version:z.literal(1),
  alias:z.string().trim().min(1).max(24),
  read:z.array(z.string().max(64)).max(250),
  attempts:z.record(z.string().max(64),z.object({
    count:z.number().int().positive().max(9999), right:z.boolean(),
  })).refine(value => Object.keys(value).length <= 1000),
  grades:z.array(z.object({
    date:z.string().datetime(), correct:z.number().int().nonnegative(), total:z.number().int().positive(),
  }).refine(grade => grade.correct <= grade.total)).max(60),
});
export type Progress = z.infer<typeof progressSchema>;
export const newProgress = (alias = "Ученик"): Progress => ({version:1,alias,read:[],attempts:{},grades:[]});
export function recordAttempt(progress: Progress, id: string, right: boolean): Progress {
  return {...progress,attempts:{...progress.attempts,[id]:{count:Math.min(9999,(progress.attempts[id]?.count ?? 0)+1),right}}};
}

export const customSchema = z.object({
  title:z.string().trim().min(1).max(100),
  prompt:z.string().trim().min(1).max(1200),
  answer:z.string().trim().max(160),
  kind:z.enum(["words","formula","equation"]).default("words"),
  hint:z.string().trim().max(260),
  solution:z.string().trim().max(1400),
});
export type CustomProblem = z.infer<typeof customSchema>;
export const assignmentSchema = z.object({
  title:z.string().trim().min(1).max(100),
  builtIn:z.array(z.string().max(64)).max(20),
  reviewMode:z.enum(["auto","written"]).default("auto"),
  custom:z.array(customSchema).max(10),
}).refine(item => item.builtIn.length + item.custom.length > 0 && new Set(item.builtIn).size === item.builtIn.length);
export type Assignment = z.infer<typeof assignmentSchema>;
export type PublicProblem = {id:string;title:string;prompt:string;fields:{label:string;unit:boolean;options?:string[]}[]};
export type SharedAssignment = { title:string; reviewMode:"auto"|"written"; problems:PublicProblem[] };
export type TeacherList = {code:string;title:string;results:{alias:string;correct:number;total:number;created_at:string}[]}[];
