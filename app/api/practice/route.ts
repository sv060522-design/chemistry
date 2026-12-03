import {createHash} from "node:crypto";
import {z} from "zod";
import {exerciseById} from "../../../src/content/tasks";
import {checkAnswers} from "../../../src/lib/answers";
import {acceptsOrigin, callPrivateDatabase, InvalidRequest, privateHeaders, readRequestJson} from "../../../src/lib/private-db";
import {workKeySchema} from "../../../src/lib/written-work";
import type {PracticeResult} from "../../../src/lib/practice-result";

const requestSchema=z.object({
  key:workKeySchema.optional(),
  attempts:z.array(z.object({
    id:z.uuid(),exercise:z.string().max(64),answers:z.array(z.object({value:z.string().max(300),unit:z.string().max(20).optional()})).max(12),
  })).min(1).max(5),
});
export const runtime="nodejs";
const error=(message:string,status:number)=>Response.json({error:message},{status,headers:privateHeaders});

export async function POST(request:Request) {
  if(!acceptsOrigin(request))return error("Запрос пришёл с другого сайта.",403);
  let body:unknown;
  try {body=await readRequestJson(request,70_000);}
  catch(reason){return reason instanceof InvalidRequest?error(reason.message,reason.status):error("Запрос не удалось прочитать.",400);}
  const parsed=requestSchema.safeParse(body);
  if(!parsed.success)return error("Проверь ответы.",400);
  const results:PracticeResult[]=[];
  const log=[];
  for(const entry of parsed.data.attempts) {
    const exercise=exerciseById.get(entry.exercise);
    if(!exercise||exercise.writtenOnly)return error("Эта задача проверяется в письменном варианте.",404);
    const marks=checkAnswers(exercise.fields,entry.answers);
    const correct=marks.every(mark=>mark==="correct");
    const complete=marks.every(mark=>mark!=="empty");
    results.push({id:exercise.id,marks,correct,hints:complete&&!correct?exercise.hints:[],solution:correct?{
      steps:exercise.solutions,answers:exercise.fields.map(({label,expected,unit})=>({label,expected,unit})),error:exercise.error,
    }:undefined});
    if(complete)log.push({id:entry.id,exercise:exercise.id,correct,details:exercise.fields.map((field,index)=>({
      label:field.label,value:entry.answers[index]?.value ?? "",unit:entry.answers[index]?.unit,mark:marks[index],
    }))});
  }
  if(parsed.data.key&&log.length){
    try{
      const actor=createHash("sha256").update(parsed.data.key).digest("hex");
      if(!await callPrivateDatabase("chem_student_request",{operation:"attempt",actor,payload:{attempts:log}}))return error("Войди в ученический аккаунт заново.",403);
    }catch{return error("Попытку пока не удалось сохранить. Повтори проверку.",503);}
  }
  return Response.json({results},{headers:privateHeaders});
}
