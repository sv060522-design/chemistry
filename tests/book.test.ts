import test from "node:test";
import assert from "node:assert/strict";
import { legacyBook, studentBook, bookRead, lessonReads, bookLessons, bookCitation, legacyCitation, bookSource } from "../src/content/book";
import { lessonById } from "../src/content/lessons";
import { elements } from "../src/content/elements";
import { POST as open } from "../app/api/book/route";
import { verifyBook } from "../src/lib/local-book";
import { newProgress, progressSchema } from "../src/lib/progress";

const {digest:bookDigest,bookElements,chapters,chapterAt,getPosition,positionUrl,pageCount,findElements}=legacyBook;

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
    for(const start of refs)assert.equal(studentBook.chapterAt(start).start,start);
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
    assert.equal(positionUrl(pos),`/book?element=${symbol}&all=1&edition=2017`);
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

test("the full 2021 edition has accurate chapters, anchors, attribution and isolated progress",()=>{
  const {pageCount,chapters,chapterAt,bookElements,positionUrl,getPosition}=studentBook;
  assert.equal(pageCount,188);
  assert.notEqual(studentBook.digest,legacyBook.digest);
  assert.equal(chapters.length,30);
  assert.deepEqual(chapters.flatMap(c=>Array.from({length:c.end-c.start+1},(_,i)=>c.start+i)),Array.from({length:188},(_,i)=>i+1));
  assert.equal(chapterAt(3).title,"Оглавление");
  assert.equal(chapterAt(48).title,"Si, Ge, Sn, Pb");
  assert.equal(chapterAt(49).title,"Азот");
  assert.equal(chapterAt(164).title,"Платиноиды");
  assert.equal(chapterAt(188).title,"Об авторах и издании");
  assert.equal(bookElements.size,99);
  for(const [symbol,entry] of bookElements){
    assert.equal(elements[entry.number-1].symbol,symbol);
    assert.ok(entry.y>0&&entry.y<1);
    assert.equal(chapterAt(entry.page),entry.chapter);
    const pos=getPosition(new URLSearchParams({element:symbol,all:"1"}));
    assert.deepEqual(pos,{symbol,page:entry.page,y:entry.y,all:true});
    assert.equal(positionUrl(pos),`/book?element=${symbol}&all=1`);
  }
  assert.equal(bookElements.get("I")!.page,88);
  assert.equal(bookElements.get("Ni")!.page,155);
  assert.equal(bookElements.get("N")!.page,49);
  assert.equal(getPosition(new URLSearchParams("page=189")).page,1);
  assert.match(bookCitation,/Мещеряков.*Старых.*Луч, 2021/);
  assert.equal(bookSource,"https://od.globaluni.ru/attachment/4558709/download#page=4");
  const mixed=["neorga-4","neorga-2021-4","start"];
  assert.deepEqual(lessonReads(mixed),["start"]);
  assert.deepEqual(bookRead(mixed).map(c=>c.href),["/book?page=4","/book?page=4&edition=2017"]);
});

test("fragment anchors and edition credit remain specific to the right document",()=>{
  assert.match(legacyCitation,/Н\. В\. Мещеряков, С\. А\. Старых.*Ранняя редакция, 2017/);
  assert.doesNotMatch(legacyCitation,/Луч|ISBN|2021/);
  for(const book of [legacyBook,studentBook]){
    const pos=book.getPosition(new URLSearchParams("element=Cs&all=1"));
    assert.deepEqual(book.getPosition(new URLSearchParams(),pos),pos);
    assert.equal(book.getPosition(new URLSearchParams(),{...pos,page:pos.page+1}).symbol,undefined);
    assert.equal(book.getPosition(new URLSearchParams(),{...pos,y:2}).y,1);
    assert.equal(book.getPosition(new URLSearchParams("page=2"),pos).page,2);
  }
  assert.notEqual(studentBook.bookElements.get("Cs")!.page,legacyBook.bookElements.get("Cs")!.page);
});

test("users cannot choose a database operation or assert a role",async()=>{
  for(const entry of [{key:"f".repeat(48),edition:"other"},{key:"f".repeat(48),edition:"2021",role:"student"},{edition:"2021"},{edition:"2017"},{key:"f".repeat(48),edition:"2017",role:"student"}]){
    const response=await open(new Request("http://localhost/api/book",{method:"POST",body:JSON.stringify(entry)}));
    assert.equal(response.status,403);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
  }
});
