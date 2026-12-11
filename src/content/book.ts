import index from "./book-index.json";
import { elementBySymbol } from "./elements";

export const bookDigest=index.digest;
export const pageCount=index.pages;
export const chapters=index.sections.map(section=>({...section,id:`neorga-${section.start}`}));
export type Chapter=typeof chapters[number];
export const chapterIds=new Set(chapters.map(c=>c.id));
export const chapterAt=(page:number)=>chapters.find(c=>c.start<=page&&page<=c.end)!;
export const elementEntries=chapters.flatMap(chapter=>chapter.elements.map(entry=>{
  const element=elementBySymbol.get(entry.symbol)!;
  return {...entry,chapter,name:element.name,number:element.number};
})).sort((a,b)=>a.number-b.number);
export const bookElements=new Map(elementEntries.map(entry=>[entry.symbol,entry]));
export const bookLessons:Record<string,number[]>={
  classes:[13,25],redox:[153,159],"s-elements":[8,13],"carbon-silicon":[32,38],
  nitrogen:[45],transition:[144,153],"sulfur-oxygen":[69,72],halogens:[83],
  "noble-gases":[90],aluminium:[25],phosphorus:[56],
};
export const bookRead=(ids:string[])=>chapters.filter(c=>ids.includes(c.id));
export const lessonReads=(ids:string[])=>ids.filter(id=>!chapterIds.has(id));
export function bookText(text:string) {
  return text.toLowerCase().replaceAll("ё","е").replaceAll("йод","иод").replaceAll("ѐ","е")
    .replace(/[₀-₉]/g,n=>String("₀₁₂₃₄₅₆₇₈₉".indexOf(n))).replace(/\s+/g," ").trim();
}
export function findElements(text:string){
  const q=bookText(text);
  return elementEntries.filter(item=>!q || item.symbol.toLowerCase()===q || bookText(item.name).includes(q) || String(item.number)===q);
}

export type Position={page:number;all:boolean;symbol?:string;y?:number};
export function getPosition(params:URLSearchParams,previous?:Position):Position{
  const symbol=params.get("element")??"";
  const entry=bookElements.get(symbol);
  const page=Number(params.get("page"));
  const all=params.get("all")==="1";
  if(entry)return {page:entry.page,symbol,all,y:entry.y};
  if(Number.isInteger(page)&&page>=1&&page<=pageCount)return {page,all};
  if(!params.size&&previous && Number.isInteger(previous.page)&&previous.page>=1&&previous.page<=pageCount)
    return {page:previous.page,all:previous.all===true,y:Number.isFinite(previous.y)?Math.min(1,Math.max(0,Number(previous.y))):0};
  return {page:1,all};
}
export function positionUrl(pos:Position){
  const dest=pos.symbol?`element=${encodeURIComponent(pos.symbol)}`:`page=${pos.page}`;
  return `/book?${dest}${pos.all?"&all=1":""}`;
}
