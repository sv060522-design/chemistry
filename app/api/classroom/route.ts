import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { assignmentSchema, progressSchema } from "../../../src/lib/progress";
import { exerciseById } from "../../../src/content/tasks";
import { checkAnswer, checkAnswers, customAnswerField } from "../../../src/lib/answers";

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
  z.object({action:z.literal("assign"),key,assignment:assignmentSchema}),
  z.object({action:z.literal("open"),code}),
  z.object({action:z.literal("submit"),code,alias:z.string().trim().min(1).max(24),answers:z.array(z.array(input).max(6)).max(30)}),
]);
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const token = (size = 24) => randomBytes(size).toString("hex");

async function database(action: string, value: unknown = null, owner: string | null = null, invitation: string | null = null): Promise<unknown> {
  const url = process.env.CHEM_DATABASE_URL;
  const key = process.env.CHEM_DATABASE_KEY;
  const gate = process.env.CHEM_DATABASE_GATE;
  if (!url || !key || !gate) throw new Error("unavailable");
  const response = await fetch(`${url}/rest/v1/rpc/chem_school_request`,{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(6000),
    headers:{"Content-Type":"application/json",apikey:key},
    body:JSON.stringify({gate,operation:action,owner,invitation,payload:value}),
  });
  if (!response.ok) {
    console.error("Chemistry storage status", response.status);
    throw new Error("unavailable");
  }
  return response.json();
}

export function GET() {
  return Response.json({configured:Boolean(process.env.CHEM_DATABASE_URL && process.env.CHEM_DATABASE_KEY && process.env.CHEM_DATABASE_GATE)},{headers:{"Cache-Control":"no-store"}});
}

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    let originHost = "";
    try { originHost = new URL(origin).host; } catch { /* invalid request origin */ }
    if (!originHost || originHost !== request.headers.get("host")) {
      return Response.json({error:"Запрос пришёл с другого сайта."},{status:403});
    }
  }
  let raw: unknown;
  try {
    const stream = request.body?.getReader();
    if (!stream) return Response.json({error:"Данные запроса отсутствуют."},{status:400});
    const decoder = new TextDecoder();
    let content = "";
    let bytes = 0;
    for (;;) {
      const {done,value} = await stream.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 80_000) {
        await stream.cancel();
        return Response.json({error:"Запрос слишком большой."},{status:413});
      }
      content += decoder.decode(value,{stream:true});
    }
    raw = JSON.parse(content + decoder.decode());
  } catch {
    return Response.json({error:"Данные должны быть в формате JSON."},{status:400});
  }
  const validated = bodySchema.safeParse(raw);
  if (!validated.success) return Response.json({error:"Проверьте введённые данные или ключ доступа."},{status:400});
  const data = validated.data;
  const response = (value: object) => Response.json(value,{headers:{"Cache-Control":"no-store"}});
  const denied = () => Response.json({error:"Запись не найдена или доступ недоступен."},{status:404,headers:{"Cache-Control":"no-store"}});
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
    if (data.action === "delete") {
      return await database("backup-delete",null,hash(data.key)) ? response({ok:true}) : denied();
    }
    if (data.action === "teacher") {
      const access = token();
      if (!await database("teacher-create",null,hash(access))) return denied();
      return response({key:access});
    }
    if (data.action === "teacher-list") {
      const assignments = await database("teacher-list",null,hash(data.key));
      return assignments ? response({assignments}) : denied();
    }
    if (data.action === "assign") {
      if (!data.assignment.builtIn.every(id => exerciseById.has(id))) return Response.json({error:"Одно из заданий недоступно."},{status:400});
      if (data.assignment.custom.some(problem => checkAnswer(customAnswerField(problem),{value:problem.answer}) !== "correct")) {
        return Response.json({error:"Проверь формат правильного ответа в собственных заданиях."},{status:400});
      }
      const code = token(12);
      if (!await database("assignment-create",data.assignment,hash(data.key),code)) return denied();
      return response({code});
    }
    const parsed = assignmentSchema.safeParse(await database("assignment-get",null,null,data.code));
    if (!parsed.success) return denied();
    const assignment = parsed.data;
    const problems = [
      ...assignment.builtIn.map(id => exerciseById.get(id)!).filter(Boolean),
      ...assignment.custom.map((entry,index) => ({
        id:`custom-${index}`,title:entry.title,prompt:entry.prompt,
        fields:[customAnswerField(entry)],hints:[entry.hint],solutions:[entry.solution],error:"",
      })),
    ];
    if (data.action === "open") return response({assignment:{title:assignment.title,problems:problems.map(problem => ({
      id:problem.id,title:problem.title,prompt:problem.prompt,
      fields:problem.fields.map(field => ({label:field.label,unit:Boolean("unit" in field && field.unit),options:"options" in field ? field.options : undefined})),
    }))}});
    if (data.answers.length !== problems.length || problems.some((problem,index) =>
      data.answers[index].length !== problem.fields.length || data.answers[index].some(answer => !answer.value.trim())
    )) return Response.json({error:"Заполни все ответы перед отправкой."},{status:400});
    const review = problems.map((problem,index) => ({
      title:problem.title, correct:checkAnswers(problem.fields,data.answers[index]).every(result => result === "correct"),
      solution:problem.solutions, error:problem.error,
    }));
    const correct = review.filter(item => item.correct).length;
    if (!await database("submission-create",{alias:data.alias,correct,total:review.length},null,data.code)) return denied();
    return response({correct,total:review.length,review});
  } catch {
    return Response.json({error:"Облачное хранилище временно недоступно."},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
