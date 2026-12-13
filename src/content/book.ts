import originalIndex from "./book-index.json";
import publishedIndex from "./book-2021-index.json";
import { elementBySymbol } from "./elements";

export const bookCitation="Н. В. Мещеряков, С. А. Старых. Справочник олимпиадника. Химия элементов. М.: Луч, 2021";
export const legacyCitation="Н. В. Мещеряков, С. А. Старых. «Неорга». Ранняя редакция, 2017";
export const bookSource="https://od.globaluni.ru/attachment/4558709/download#page=4";
export type Position={page:number;all:boolean;symbol?:string;y?:number};
export type Edition="2017"|"2021";
export function bookText(text:string) {
  return text.toLowerCase().replaceAll("ё","е").replaceAll("йод","иод").replaceAll("ѐ","е")
    .replace(/[₀-₉]/g,n=>String("₀₁₂₃₄₅₆₇₈₉".indexOf(n))).replace(/\s+/g," ").trim();
}

function makeBook(edition:Edition,index:typeof originalIndex){
  const legacy=edition==="2017";
  const pageCount=index.pages;
  // Never reuse a previous edition's lesson IDs for unrelated page numbers.
  const chapters=index.sections.map(section=>({...section,edition,
    id:(legacy?"neorga-":"neorga-2021-")+section.start,
    href:`/book?page=${section.start}${legacy?"&edition=2017":""}`,
  }));
  const chapterAt=(page:number)=>chapters.find(c=>c.start<=page&&page<=c.end)!;
  const elementEntries=chapters.flatMap(chapter=>chapter.elements.map(entry=>{
    const element=elementBySymbol.get(entry.symbol)!;
    return {...entry,chapter,name:element.name,number:element.number};
  })).sort((a,b)=>a.number-b.number);
  const bookElements=new Map(elementEntries.map(entry=>[entry.symbol,entry]));
  function findElements(text:string){
    const q=bookText(text);
    return elementEntries.filter(item=>!q || item.symbol.toLowerCase()===q || bookText(item.name).includes(q) || String(item.number)===q);
  }
  function getPosition(params:URLSearchParams,previous?:Position):Position{
    const symbol=params.get("element")??"";
    const entry=bookElements.get(symbol);
    const page=Number(params.get("page"));
    const all=params.get("all")==="1";
    if(entry)return {page:entry.page,symbol,all,y:entry.y};
    if(Number.isInteger(page)&&page>=1&&page<=pageCount)return {page,all};
    if(!params.has("page")&&!params.has("element")&&!params.has("all")&&previous&&
       Number.isInteger(previous.page)&&previous.page>=1&&previous.page<=pageCount){
      const selected=previous.symbol?bookElements.get(previous.symbol):undefined;
      return {page:previous.page,all:previous.all===true,y:Number.isFinite(previous.y)?Math.min(1,Math.max(0,Number(previous.y))):0,
        ...(selected?.page===previous.page?{symbol:selected.symbol}:{})};
    }
    return {page:1,all};
  }
  function positionUrl(pos:Position){
    const dest=pos.symbol?`element=${encodeURIComponent(pos.symbol)}`:`page=${pos.page}`;
    return `/book?${dest}${pos.all?"&all=1":""}${legacy?"&edition=2017":""}`;
  }
  return {edition,legacy,digest:index.digest,pageCount,chapters,chapterAt,elementEntries,bookElements,findElements,getPosition,positionUrl};
}

export const legacyBook=makeBook("2017",originalIndex);
export const studentBook=makeBook("2021",publishedIndex);
export type Book=typeof studentBook;
export type Chapter=Book["chapters"][number];
export const {chapterAt,bookElements}=studentBook;
const allChapters=[...studentBook.chapters,...legacyBook.chapters];
export const chapterIds=new Set(allChapters.map(c=>c.id));
export const bookRead=(ids:string[])=>allChapters.filter(c=>ids.includes(c.id));
export const lessonReads=(ids:string[])=>ids.filter(id=>!chapterIds.has(id));
export const bookLessons:Record<string,number[]>={
  classes:[16,28],redox:[174,180],"s-elements":[10,16],"carbon-silicon":[36,42],
  nitrogen:[49],transition:[154,174],"sulfur-oxygen":[72,75],halogens:[85],
  "noble-gases":[94],aluminium:[28],phosphorus:[58],
};
