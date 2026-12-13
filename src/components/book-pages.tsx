"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { bookText, type Book, type Position } from "../content/book";

export type PageText={page:number;text:string};
export type BookPdf=PDFDocumentProxy;

export async function openPdf(bytes:ArrayBuffer) {
  // The worker is shipped with the site. No files or page text go to a PDF service.
  const pdf=await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdf.GlobalWorkerOptions.workerSrc="/reader/pdf.worker.min.mjs";
  return pdf.getDocument({data:new Uint8Array(bytes),useWasm:false,enableXfa:false}).promise;
}

// Build a text index in the current tab on demand. No copy of book text in the client bundle.
export function useTextIndex(pdf:BookPdf|undefined,requested:boolean) {
  const [pages,setPages]=useState<PageText[]>([]);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!pdf||!requested)return;
    let active=true;
    async function read(doc:BookPdf){
      const buffer:PageText[]=[];
      for(let page=1;active&&page<=doc.numPages;page++){
        const proxy=await doc.getPage(page);
        const {items}=await proxy.getTextContent();
        if(!active)return;
        const text=items.map(item=>"str" in item?item.str+(item.hasEOL?" ":""):"").join("").replace(/\s+/g," ").trim();
        buffer.push({page,text:bookText(text)});
        if(page%8===0||page===doc.numPages)setPages([...buffer]);
      }
    }
    void read(pdf).catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[pdf,requested]);
  return {pages,failed};
}

function Sheet({pdf,page,visible,book}:{pdf:BookPdf;page:number;visible:boolean;book:Book}){
  const {chapterAt}=book;
  const host=useRef<HTMLDivElement>(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const node=host.current;
    if(!node||!visible)return;
    let task:RenderTask|undefined,stamp=0;
    async function paint(container:HTMLDivElement,width:number){
      const serial=++stamp;
      task?.cancel();
      setError(false);
      const proxy=await pdf.getPage(page);
      if(stamp!==serial)return;
      const scale=Math.min(2600,Math.ceil(width*Math.max(1.6,window.devicePixelRatio)))/proxy.getViewport({scale:1}).width;
      const viewport=proxy.getViewport({scale});
      const canvas=document.createElement("canvas");
      canvas.width=Math.ceil(viewport.width);
      canvas.height=Math.ceil(viewport.height);
      canvas.setAttribute("aria-label",`Страница ${page} · ${chapterAt(page).title}`);
      task=proxy.render({canvas,viewport});
      await task.promise;
      if(stamp===serial)container.replaceChildren(canvas);
    }
    const observer=new ResizeObserver(([entry])=>{
      if(!entry.contentRect.width)return;
      void paint(node,entry.contentRect.width).catch(reason=>{
        if(reason?.name!=="RenderingCancelledException")setError(true);
      });
    });
    observer.observe(node);
    return ()=>{stamp++;observer.disconnect();task?.cancel();node.replaceChildren();};
  },[pdf,page,visible,retry,chapterAt]);
  return <section className="book-sheet" data-sheet={page} aria-label={`Страница ${page}`}>
    <div className="book-paper" ref={host} data-label={`Страница ${page}`}/>
    {error&&<button className="button outline book-retry" onClick={()=>setRetry(r=>r+1)}>Загрузить страницу ещё раз</button>}
    <div className="paper-caption">{chapterAt(page).title} · {page}</div>
  </section>;
}

type StackProps={
  pdf:BookPdf;target:Position;zoom:number;book:Book;
  current:number;remember:(pos:Position)=>void;fullZoom?:number;
};
export function PageStack({pdf,target,zoom,fullZoom,current,remember,book}:StackProps) {
  const {chapterAt,pageCount}=book;
  const container=useRef<HTMLDivElement>(null);
  const chapter=chapterAt(target.page);
  const first=target.all?1:chapter.start;
  const last=target.all?pageCount:chapter.end;
  const latest=useRef(target);
  const horizontal=useRef(0);
  const restored=useRef<{top:number;left:number;width:number;height:number}|undefined>(undefined);
  const stack=useRef<HTMLDivElement>(null);
  // All sheets have the same physical format. Keep placeholders for stable scroll geometry,
  // but retain pixel buffers only in a small window around the page being read.
  function scrollToPosition(position:Position) {
    const node=container.current;
    const sheet=stack.current?.children[position.page-first] as HTMLElement|undefined;
    if(!node||!sheet)return;
    node.scrollTop=sheet.offsetTop+Math.max(0,(position.y??0)*sheet.firstElementChild!.clientHeight-10);
    node.scrollLeft=horizontal.current*node.scrollWidth;
    // A clipped scroll at the end of a chapter must not replace the selected
    // page/element. Reuse its exact anchor when returning from fullscreen.
    restored.current={top:node.scrollTop,left:node.scrollLeft,width:node.scrollWidth,height:node.clientHeight};
  }
  useLayoutEffect(()=>{
    latest.current=target;
    horizontal.current=0;
    scrollToPosition(target);
  },[target,first]);
  useLayoutEffect(()=>{
    scrollToPosition(latest.current);
    const observer=new ResizeObserver(()=>scrollToPosition(latest.current));
    observer.observe(stack.current!);
    observer.observe(container.current!);
    return ()=>observer.disconnect();
  },[first,last,zoom,fullZoom]);
  function track(){
    const node=container.current, inner=stack.current;
    if(!node||!inner)return;
    const lastView=restored.current;
    if(lastView){
      if(node.scrollWidth!==lastView.width||node.clientHeight!==lastView.height){
        scrollToPosition(latest.current);
        return;
      }
      if(node.scrollTop===lastView.top&&node.scrollLeft===lastView.left)return;
      if(node.scrollTop===lastView.top){
        horizontal.current=node.scrollLeft/node.scrollWidth;
        lastView.left=node.scrollLeft;
        return;
      }
    }
    const size=inner.firstElementChild!.getBoundingClientRect().height;
    if(!size)return;
    const bottom=node.scrollHeight-node.clientHeight-node.scrollTop<2;
    const index=bottom?last-first:Math.max(0,Math.min(last-first,Math.floor((node.scrollTop+10)/size)));
    const sheet=inner.children[index] as HTMLElement;
    if(!sheet)return;
    const page=first+index;
    const y=Math.min(1,Math.max(0,(node.scrollTop-sheet.offsetTop+10)/sheet.firstElementChild!.clientHeight));
    latest.current={page,y,all:target.all,...(page===target.page&&target.symbol?{symbol:target.symbol}:{})};
    horizontal.current=node.scrollLeft/node.scrollWidth;
    restored.current={top:node.scrollTop,left:node.scrollLeft,width:node.scrollWidth,height:node.clientHeight};
    remember(latest.current);
  }
  return <div ref={container} className="book-viewport" tabIndex={0} role="region" aria-label="Страницы книги" onScroll={track}>
    <div className="book-stack" ref={stack} style={{width:fullZoom!==undefined
      ?`calc(min(100cqw, max(90px, (100cqh - 38px) * 0.707)) * ${fullZoom/100})`
      :zoom?`max(100%, ${Math.round(794*zoom)}px)`:"100%",marginInline:fullZoom!==undefined?"auto":undefined}}>
      {Array.from({length:last-first+1},(_,i)=>first+i).map(page=>
        <Sheet key={page} book={book} pdf={pdf} page={page} visible={Math.abs(current-page)<=2}/>)}
    </div>
  </div>;
}
