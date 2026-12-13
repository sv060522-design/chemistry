import { createHash } from "node:crypto";
import { z } from "zod";
import { acceptsOrigin, callPrivateDatabase, privateHeaders, readRequestJson } from "../../../src/lib/private-db";
import { workKeySchema } from "../../../src/lib/written-work";
import { legacyBook, studentBook } from "../../../src/content/book";

export const runtime="nodejs";
export const maxDuration=30;

const error=(status:number)=>Response.json({error:status===403?"Войдите в ученический кабинет с доступом к этому изданию.":"Не удалось открыть книгу."},{status,headers:privateHeaders});

export async function POST(request:Request){
  if(!acceptsOrigin(request))return error(403);
  // A client that predates edition selection can only request the original.
  const input=z.object({key:workKeySchema,edition:z.enum(["2017","2021"]).default("2017")}).strict().safeParse(await readRequestJson(request,512).catch(()=>null));
  if(!input.success)return error(403);
  const actor=createHash("sha256").update(input.data.key).digest("hex");
  try{
    const book=input.data.edition==="2021"?studentBook:legacyBook;
    const encoded=await callPrivateDatabase(book.legacy?"chem_book_request":"chem_book_2021_request",{actor});
    if(typeof encoded!=="string")return error(403);
    const bytes=Buffer.from(encoded,"base64");
    if(createHash("sha256").update(bytes).digest("hex")!==book.digest)return error(503);
    return new Response(new Uint8Array(bytes),{headers:{
      ...privateHeaders,"Content-Type":"application/pdf","Content-Disposition":`inline; filename="neorga-${book.edition}.pdf"`,
      "X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, noarchive","Cross-Origin-Resource-Policy":"same-origin",
    }});
  }catch{return error(503);}
}
