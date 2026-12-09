import { createHash } from "node:crypto";
import { acceptsOrigin, callPrivateDatabase, InvalidRequest, privateHeaders, readRequestJson } from "../../../src/lib/private-db";
import { validateUploads } from "../../../src/lib/work-file-server";
import { assignmentSchema } from "../../../src/lib/progress";
import { exerciseById } from "../../../src/content/tasks";
import { assignmentProblems } from "../../../src/lib/private-assignment";
import { maxWorkBytes, workRequestSchema, type WorkUpload, type WrittenWork } from "../../../src/lib/written-work";

export const runtime = "nodejs";
export const maxDuration = 30;
const error = (message: string,status: number) => Response.json({error:message},{status,headers:privateHeaders});

export async function POST(request: Request) {
  if(!acceptsOrigin(request)) return error("Запрос пришёл с другого сайта.",403);
  let body:unknown;
  try {body=await readRequestJson(request,Math.ceil(maxWorkBytes / 3) * 4 + 30_000);}
  catch(reason){return reason instanceof InvalidRequest ? error(reason.message,reason.status) : error("Запрос не удалось прочитать.",400);}
  const parsed=workRequestSchema.safeParse(body);
  if(!parsed.success)return error("Проверь ключ, файлы и выставленные баллы.",400);
  const {action,key,...input}=parsed.data;
  if ("files" in input) {
    try { input.files=validateUploads(input.files); }
    catch (reason) { return error((reason as Error).message,400); }
  }
  const actor=createHash("sha256").update(key).digest("hex");
  let payload:object=input;
  if(action==="send-bank"&&"exercise" in input){
    const exercise=exerciseById.get(input.exercise);
    if(!exercise?.writtenOnly)return error("Письменное задание не найдено.",404);
    const code=createHash("sha256").update(`bank:${actor}:${exercise.id}`).digest("hex").slice(0,24);
    payload={...input,code,assignment:{title:exercise.title,reviewMode:"written",builtIn:[exercise.id],custom:[],bankExercise:exercise.id}};
  }
  try{
    const result=await callPrivateDatabase("chem_work_request",{operation:action,actor,payload});
    if(result===null||result===false)return error("Работа или файл недоступны для этого кабинета.",404);
    if(action==="teacher-file"||action==="student-file"){
      const file=result as WorkUpload;
      return new Response(new Uint8Array(Buffer.from(file.data,"base64")),{
        headers:{...privateHeaders,"Content-Type":file.mime,"X-Content-Type-Options":"nosniff",
          "Content-Disposition":`attachment; filename*=UTF-8''${encodeURIComponent(file.name).replace(/[!'()*]/g,char=>`%${char.charCodeAt(0).toString(16)}`)}`},
      });
    }
    if(action==="teacher-list"||action==="student-list"){
      const works=(result as (WrittenWork&{reviewSources:unknown;authoredSolutions:Record<string,string[]>|null})[]).map(({reviewSources,authoredSolutions,...work})=>{
        const assignment=assignmentSchema.safeParse(reviewSources);
        if((action==="student-list"&&!work.reviewedAt)||!assignment.success)return work;
        return {...work,solutions:assignmentProblems(assignment.data).flatMap(problem=>{
          const steps=authoredSolutions?.[problem.id]??problem.solutions;
          return steps.length?[{title:problem.title,steps}]:[];
        })};
      });
      return Response.json({works},{headers:privateHeaders});
    }
    if(typeof result==="object" && result && "status" in result){
      if(result.status==="duplicate")return error("Этот вариант уже сдан. Открой «Мои работы», чтобы увидеть статус.",409);
      if(result.status==="limit")return error("В хранилище достигнут лимит файлов или работ.",409);
    }
    return Response.json({ok:true},{headers:privateHeaders});
  }catch{return error("Хранилище работ временно недоступно.",503);}
}
