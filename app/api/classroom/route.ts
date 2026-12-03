import { randomBytes, randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { assignmentSchema, progressSchema } from "../../../src/lib/progress";
import { exerciseById } from "../../../src/content/tasks";
import { checkAnswer, checkAnswers, customAnswerField } from "../../../src/lib/answers";
import { acceptsOrigin, callPrivateDatabase, InvalidRequest, privateHeaders, readRequestJson } from "../../../src/lib/private-db";
import { assignmentProblems } from "../../../src/lib/private-assignment";

export const runtime = "nodejs";
const key = z.string().regex(/^[a-f0-9]{48}$/);
const code = z.string().regex(/^[a-f0-9]{24}$/);
const input = z.object({value:z.string().max(500),unit:z.string().max(20).optional()});
const bodySchema = z.discriminatedUnion("action",[
  z.object({action:z.literal("save"),key:key.optional(),progress:progressSchema}),
  z.object({action:z.literal("restore"),key}),
  z.object({action:z.literal("delete"),key}),
  z.object({action:z.literal("teacher")}),
  z.object({action:z.literal("teacher-list"),key}),
  z.object({action:z.literal("assign"),key,assignment:assignmentSchema,studentId:z.uuid().optional()}),
  z.object({action:z.literal("open"),code,studentKey:key.optional()}),
  z.object({action:z.literal("submit"),code,studentKey:key.optional(),alias:z.string().trim().min(1).max(24),answers:z.array(z.array(input).max(12)).max(30)}),
]);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const token = (size = 24) => randomBytes(size).toString("hex");
const database=(operation:string,payload:unknown=null,owner:string|null=null,invitation:string|null=null)=>
  callPrivateDatabase("chem_school_request",{operation,owner,invitation,payload});
const studentDb=(operation:string,actor:string|null,payload:object)=>
  callPrivateDatabase("chem_student_request",{operation,actor,payload});

export function GET() {
  return Response.json({configured:Boolean(process.env.CHEM_DATABASE_URL && process.env.CHEM_DATABASE_KEY && process.env.CHEM_DATABASE_GATE)},{headers:privateHeaders});
}

export async function POST(request: Request) {
  const err=(error:string,status:number)=>Response.json({error},{status,headers:privateHeaders});
  if (!acceptsOrigin(request)) return err("Запрос пришёл с другого сайта.",403);
  let raw: unknown;
  try {raw=await readRequestJson(request,80_000);}
  catch(reason){return reason instanceof InvalidRequest ? err(reason.message,reason.status) : err("Запрос не удалось прочитать.",400);}
  const validated = bodySchema.safeParse(raw);
  if (!validated.success) return err("Проверьте введённые данные или ключ доступа.",400);
  const data = validated.data;
  const response = (value: object) => Response.json(value,{headers:privateHeaders});
  const denied = () => err("Вариант или кабинет недоступен. Для личного задания войди в ученический аккаунт.",404);
  try {
    if (data.action === "save") {
      const access = data.key ?? token();
      if (!await database(data.key ? "backup-update" : "backup-create",data.progress,hash(access))) return denied();
      return response({key:access});
    }
    if (data.action === "restore") {
      const progress = await database("backup-get",null,hash(data.key));
      return progress ? response({progress}) : denied();
    }
    if (data.action === "delete") return await database("backup-delete",null,hash(data.key)) ? response({ok:true}) : denied();
    if (data.action === "teacher") {
      const access = token();
      return await database("teacher-create",null,hash(access)) ? response({key:access}) : denied();
    }
    if (data.action === "teacher-list") {
      const assignments = await database("teacher-list",null,hash(data.key));
      return assignments ? response({assignments}) : denied();
    }
    if (data.action === "assign") {
      const {assignment}=data;
      if (!assignment.builtIn.every(id => exerciseById.has(id))) return err("Одно из заданий недоступно.",400);
      if (assignment.reviewMode==="auto" && (assignment.builtIn.some(id=>exerciseById.get(id)?.writtenOnly) || assignment.custom.some(problem =>
        !problem.solution||checkAnswer(customAnswerField(problem),{value:problem.answer})!=="correct"
      ))) return err("Для письменных задач выбери сдачу по фото. Для автоматической проверки укажи верный ответ и решение.",400);
      const code = token(12);
      if (!await studentDb("teacher-assign",hash(data.key),{code,assignment,studentId:data.studentId})) return denied();
      return response({code});
    }
    const actor=data.studentKey?hash(data.studentKey):null;
    const parsed = assignmentSchema.safeParse(await studentDb("open-assignment",actor,{code:data.code}));
    if (!parsed.success) return denied();
    const assignment=parsed.data;
    const problems=assignmentProblems(assignment);
    if (data.action === "open") return response({assignment:{title:assignment.title,reviewMode:assignment.reviewMode,problems:problems.map(problem=>({
      id:problem.id,title:problem.title,prompt:problem.prompt,
      fields:assignment.reviewMode==="written"?[]:problem.fields.map(field=>({label:field.label,unit:Boolean(field.unit),options:field.options})),
    }))}});
    if(assignment.reviewMode==="written")return err("Сдай этот вариант фотографиями или PDF.",400);
    if (data.answers.length !== problems.length || problems.some((problem,index) =>
      data.answers[index].length !== problem.fields.length || data.answers[index].some(answer => !answer.value.trim())
    )) return err("Заполни все ответы перед отправкой.",400);
    const attempts=problems.map((problem,index)=>{
      const marks=checkAnswers(problem.fields,data.answers[index]);
      return {
        id:randomUUID(),exercise:problem.id.startsWith("custom-")?`${data.code}-${problem.id}`:problem.id,
        title:problem.title.slice(0,120),correct:marks.every(mark=>mark==="correct"),
        details:problem.fields.map((field,j)=>({label:field.label,...data.answers[index][j],mark:marks[j]})),
      };
    });
    const review=problems.map((problem,index)=>({
      title:problem.title,correct:attempts[index].correct,solution:attempts[index].correct?problem.solutions:[],
      error:attempts[index].correct?problem.error:"Перепроверь формулы, расчёты и единицы. При необходимости попроси преподавателя разобрать задачу.",
    }));
    const correct = review.filter(item => item.correct).length;
    const submitted=await studentDb("submit-auto",actor,{code:data.code,alias:data.alias,correct,total:review.length,attempts});
    if(!submitted)return denied();
    if(typeof submitted==="object"&&"status" in submitted&&submitted.status==="duplicate")return err("Этот вариант уже сдан. Результат есть в ученическом кабинете.",409);
    return response({correct,total:review.length,review});
  } catch {
    return err("Облачное хранилище временно недоступно.",503);
  }
}
