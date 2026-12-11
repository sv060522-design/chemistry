import test from "node:test";
import assert from "node:assert/strict";
import { bookDigest, bookElements, bookLessons, chapters, chapterAt, bookRead, lessonReads, getPosition, positionUrl, pageCount, findElements } from "../src/content/book";
import { lessonById } from "../src/content/lessons";
import { elements } from "../src/content/elements";
import { POST as open } from "../app/api/book/route";
import { verifyBook } from "../src/lib/local-book";
import { newProgress, progressSchema } from "../src/lib/progress";

test("the complete edition is covered exactly once including front and end matter",()=>{
  assert.equal(pageCount,176);
  assert.match(bookDigest,/^[a-f0-9]{64}$/);
  assert.deepEqual(chapters.flatMap(c=>Array.from({length:c.end-c.start+1},(_,i)=>c.start+i)),Array.from({length:176},(_,i)=>i+1));
  assert.equal(new Set(chapters.map(c=>c.id)).size,29);
  assert.equal(chapters.filter(c=>c.elements.length).length,25);
  assert.equal(chapterAt(1).title,"Оглавление");
  assert.equal(chapterAt(176).title,"Список используемой литературы");
  for(const [lesson,refs] of Object.entries(bookLessons)){
    assert.ok(lessonById.has(lesson));
    for(const start of refs)assert.equal(chapterAt(start).start,start);
  }
});

test("99 actual element headings and shared headings are valid section anchors",()=>{
  assert.equal(bookElements.size,99);
  for(const [symbol,entry] of bookElements){
    assert.equal(elements[entry.number-1].symbol,symbol);
    assert.ok(entry.y>0&&entry.y<1);
    assert.equal(chapterAt(entry.page),entry.chapter);
    const pos=getPosition(new URLSearchParams({element:symbol,all:"1"}));
    assert.deepEqual(pos,{symbol,page:entry.page,y:entry.y,all:true});
    assert.equal(positionUrl(pos),`/book?element=${symbol}&all=1`);
  }
  assert.equal(findElements("Йод")[0].symbol,"I");
  assert.equal(findElements("иод")[0].page,84);
  assert.equal(findElements("28")[0].name,"Никель");
  assert.equal(findElements("Ni")[0].page,145);
  assert.equal(bookElements.get("Pr")!.y,bookElements.get("Nd")!.y);
  assert.ok(bookElements.get("Na")!.y>bookElements.get("Li")!.y);
  assert.equal(bookElements.get("Og"),undefined);
});

test("reading position, malformed links and backups preserve independent lesson totals",()=>{
  const prior={page:87,all:true,y:0.41};
  assert.deepEqual(getPosition(new URLSearchParams(),prior),prior);
  assert.deepEqual(getPosition(new URLSearchParams("page=174"),prior),{page:174,all:false});
  for(const bad of ["page=177","page=1.5","page=-8","element=XX","page=NaN"]){
    assert.equal(getPosition(new URLSearchParams(bad),prior).page,1);
  }
  const saved=progressSchema.parse({...newProgress(),read:["start","neorga-4","neorga-144"]});
  assert.deepEqual(lessonReads(saved.read),["start"]);
  assert.deepEqual(bookRead(saved.read).map(c=>c.title),["Водород","Fe, Co, Ni"]);
});

test("reader rejects unrelated local PDFs, missing credentials and requests from other sites",async()=>{
  await assert.rejects(verifyBook(new Uint8Array([37,80,68,70]).buffer));
  for(const headers of [{origin:"https://another.invalid"},{origin:"http://localhost"}]){
    const response=await open(new Request("http://localhost/api/book",{method:"POST",headers,body:JSON.stringify({key:headers.origin==="http://localhost"?"invalid":"1".repeat(48)})}));
    assert.equal(response.status,403);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
  }
});
