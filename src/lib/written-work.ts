import { z } from "zod";

export const maxWorkFiles = 4;
export const maxWorkBytes = 2 * 1024 * 1024;
export const workKeySchema = z.string().regex(/^[a-f0-9]{48}$/);
export const workMimeSchema = z.enum(["image/jpeg","image/png","image/webp","application/pdf"]);
const uploadSchema = z.object({
  name:z.string().min(1).max(110),
  mime:workMimeSchema,
  data:z.string().min(16).max(Math.ceil(maxWorkBytes / 3) * 4),
});
export type WorkUpload = z.infer<typeof uploadSchema>;
const id=z.uuid();
const access=workKeySchema;
const files=z.array(uploadSchema).max(maxWorkFiles);
const vote=z.number().int();
const actions=z.discriminatedUnion("action",[
  z.object({action:z.literal("send"),key:access,id,code:z.string().regex(/^[a-f0-9]{24}$/),files:files.min(1)}),
  z.object({action:z.literal("send-bank"),key:access,id,exercise:z.string().min(1).max(64),files:files.min(1)}),
  z.object({action:z.literal("review"),key:access,id,feedback:z.string().trim().max(1500),score:vote.min(0).max(1000).nullable(),maxScore:vote.min(1).max(1000).nullable(),files}),
  z.object({action:z.enum(["student-list","teacher-list"]),key:access}),
  z.object({action:z.enum(["student-file","teacher-file"]),key:access,file:id}),
  z.object({action:z.literal("withdraw"),key:access,id}),
]);
export const workRequestSchema=actions.refine(request => {
  if(request.action!=="review")return true;
  const {score,maxScore,files,feedback}=request;
  if (score === null || maxScore === null) return score===null && maxScore===null && Boolean(files.length || feedback);
  return score<=maxScore;
});

export type WorkFile = {id:string;name:string;side:"student"|"teacher";bytes:number};
export type WrittenWork = {
  id:string;code:string;title:string;alias:string;createdAt:string;reviewedAt:string|null;
  feedback:string|null;score:number|null;maxScore:number|null;files:WorkFile[];
  solutions?:{title:string;steps:string[]}[];
};
