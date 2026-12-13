export async function callPrivateDatabase(operation: "chem_book_2021_request" | "chem_book_request" | "chem_school_request" | "chem_work_request" | "chem_student_request", args: object) {
  const url = process.env.CHEM_DATABASE_URL;
  const key = process.env.CHEM_DATABASE_KEY;
  const gate = process.env.CHEM_DATABASE_GATE;
  if (!url || !key || !gate) throw new Error("unavailable");
  const response = await fetch(`${url}/rest/v1/rpc/${operation}`, {
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(12_000),
    headers:{"Content-Type":"application/json",apikey:key},
    body:JSON.stringify({gate,...args}),
  });
  if (!response.ok) {
    console.error("Chemistry storage status", operation, response.status);
    throw new Error("unavailable");
  }
  return response.json() as Promise<unknown>;
}

export function acceptsOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin === new URL(request.url).origin) return true;
  try { return new URL(origin).host === request.headers.get("host"); } catch { return false; }
}

export const privateHeaders = {"Cache-Control":"private, no-store"};

export class InvalidRequest extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}

export async function readRequestJson(request: Request, limit: number): Promise<unknown> {
  const stream = request.body?.getReader();
  if (!stream) throw new InvalidRequest("Данные запроса отсутствуют.");
  const decoder = new TextDecoder();
  let content = "";
  let received = 0;
  try {
    for (;;) {
      const {done,value} = await stream.read();
      if (done) break;
      received += value.byteLength;
      if (received > limit) {
        await stream.cancel();
        throw new InvalidRequest("Суммарный размер файлов слишком большой.",413);
      }
      content += decoder.decode(value,{stream:true});
    }
    return JSON.parse(content + decoder.decode());
  } catch (error) {
    if (error instanceof InvalidRequest) throw error;
    throw new InvalidRequest("Данные должны быть в формате JSON.");
  }
}
