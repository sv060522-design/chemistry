import { createHash } from "node:crypto";
import { z } from "zod";
import { acceptsOrigin, callPrivateDatabase, privateHeaders, readRequestJson } from "../../../src/lib/private-db";
import { workKeySchema } from "../../../src/lib/written-work";
import { bookDigest } from "../../../src/content/book";

export const runtime="nodejs";
export const maxDuration=30;

const error=(status:number)=>Response.json({error:status===403?"Книга доступна в кабинете учебной группы.":"Не удалось открыть книгу."},{status,headers:privateHeaders});

export async function POST(request:Request){
  if(!acceptsOrigin(request))return error(403);
  const input=z.object({key:workKeySchema}).safeParse(await readRequestJson(request,512).catch(()=>null));
  if(!input.success)return error(403);
  const actor=createHash("sha256").update(input.data.key).digest("hex");
  try{
    const encoded=await callPrivateDatabase("chem_book_request",{actor});
    if(typeof encoded!=="string")return error(403);
    const bytes=Buffer.from(encoded,"base64");
    if(createHash("sha256").update(bytes).digest("hex")!==bookDigest)return error(503);
    return new Response(new Uint8Array(bytes),{headers:{
      ...privateHeaders,"Content-Type":"application/pdf","Content-Disposition":'inline; filename="neorga.pdf"',
      "X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, noarchive","Cross-Origin-Resource-Policy":"same-origin",
    }});
  }catch{return error(503);}
}
