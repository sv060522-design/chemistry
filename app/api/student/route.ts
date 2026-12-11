import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { acceptsOrigin, callPrivateDatabase, InvalidRequest, privateHeaders, readRequestJson } from "../../../src/lib/private-db";
import { workKeySchema } from "../../../src/lib/written-work";
import { progressSchema } from "../../../src/lib/progress";
import { chapterIds } from "../../../src/content/book";
import { lessonById } from "../../../src/content/lessons";
import { exerciseById } from "../../../src/content/tasks";

const key=workKeySchema;
const alias=z.string().trim().min(1).max(24);
const studentId=z.uuid();
const count=z.number().int().nonnegative();
const activity=z.object({reads:count,attempts:count,written:count,submitted:count,assigned:count});
const schema=z.discriminatedUnion("action",[
  z.object({action:z.enum(["student-home","teacher-list-students","share-progress","revoke-progress"]),key}),
  z.object({action:z.enum(["teacher-add-student","student-name"]),key,alias}),
  z.object({action:z.literal("recover-progress"),key,studentKey:workKeySchema}),
  z.object({action:z.literal("connect-progress"),key,code:workKeySchema}),
  z.object({action:z.enum(["teacher-student","teacher-disconnect-student"]),key,studentId}),
  z.object({action:z.literal("teacher-delete-student"),key,studentId,alias,activity}),
  z.object({action:z.literal("teacher-note"),key,studentId,note:z.string().trim().max(1500)}),
  z.object({action:z.literal("student-import"),key,progress:progressSchema}),
  z.object({action:z.literal("lesson"),key,lesson:z.string().max(64),read:z.boolean()}),
]);
export const runtime="nodejs";
const error=(message:string,status:number)=>Response.json({error:message},{status,headers:privateHeaders});

export async function POST(request:Request) {
  if(!acceptsOrigin(request))return error("Запрос пришёл с другого сайта.",403);
  let body:unknown;
  try {body=await readRequestJson(request,80_000);}
  catch(reason){return reason instanceof InvalidRequest ? error(reason.message,reason.status) : error("Запрос не удалось прочитать.",400);}
  const parsed=schema.safeParse(body);
  if(!parsed.success)return error("Проверь данные и ключ кабинета.",400);
  const {key,action,...input}=parsed.data;
  const actor=createHash("sha256").update(key).digest("hex");
  let registrationKey:string|undefined;
  let payload:object=input;
  if(action==="teacher-add-student"){
    registrationKey=randomBytes(24).toString("hex");
    payload={alias:parsed.data.alias,owner:createHash("sha256").update(registrationKey).digest("hex")};
  }
  if(action==="share-progress"){
    registrationKey=randomBytes(24).toString("hex");
    payload={codeHash:createHash("sha256").update(registrationKey).digest("hex")};
  }
  if(parsed.data.action==="connect-progress"){
    payload={codeHash:createHash("sha256").update(parsed.data.code).digest("hex")};
  }
  if(parsed.data.action==="recover-progress"){
    payload={studentHash:createHash("sha256").update(parsed.data.studentKey).digest("hex")};
  }
  if(action==="student-import"){
    const {attempts,read}=parsed.data.progress;
    payload={read:[...new Set(read.filter(id=>lessonById.has(id)||chapterIds.has(id)))],
      attempts:Object.fromEntries(Object.entries(attempts).filter(([id])=>exerciseById.has(id)))};
  }
  if(action==="lesson"&&!lessonById.has(parsed.data.lesson)&&!chapterIds.has(parsed.data.lesson))return error("Урок недоступен.",404);
  try{
    const result=await callPrivateDatabase("chem_student_request",{operation:action,actor,payload});
    if(result===null||result===false){
      if(action==="connect-progress")return error("Код истёк, уже использован или введён с ошибкой. Получи новый в кабинете ученика.",404);
      if(action==="recover-progress")return error("Ученик с таким ключом не найден или преподавательский вход недействителен. Проверь прежний ученический ключ.",404);
      return error("Аккаунт не найден или доступ недоступен.",404);
    }
    if(typeof result==="object"&&!Array.isArray(result)&&"status" in result){
      if(result.status==="limit")return error("Достигнут лимит ученических аккаунтов.",409);
      if(result.status==="changed")return error("В профиле появились изменения. Открой его снова, чтобы проверить, что будет удалено.",409);
    }
    return Response.json({result,key:registrationKey},{headers:privateHeaders});
  }catch{return error("Ученический кабинет временно недоступен.",503);}
}
