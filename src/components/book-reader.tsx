"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, Check, ChevronLeft, ChevronRight, ChevronsUpDown, Maximize, List, Minus, Plus, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  bookText, bookCitation, legacyCitation, bookSource, legacyBook, studentBook, type Book, type Position,
} from "../content/book";
import { verifyBook } from "../lib/local-book";
import { schoolApi, schoolError } from "../lib/school-client";
import { useProgress } from "./progress-context";
import { openPdf, PageStack, useTextIndex, type BookPdf } from "./book-pages";
import { useBookFullscreen } from "./book-fullscreen";

const range=(start:number,end:number)=>start===end?`с. ${start}`:`с. ${start}–${end}`;
const minimumReaderZoom=50, maximumReaderZoom=220, readerZoomStep=10;
function previousPosition(storage:string){
  try{return JSON.parse(localStorage.getItem(storage)??"null") as Position|null;}
  catch{return null;}
}

export function BookPage(){
  const {ready,current,role}=useProgress();
  const params=useSearchParams();
  const book=params.get("edition")==="2017"?legacyBook:studentBook;
  const access=role==="student"?current.studentKey:undefined;
  const [identity,setIdentity]=useState<{access:string;scope:string}>();
  useEffect(()=>{
    if(!access)return;
    let active=true;
    void crypto.subtle.digest("SHA-256",new TextEncoder().encode("book-profile:"+access)).then(hash=>{
      if(active)setIdentity({access,scope:Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,"0")).join("")});
    });
    return ()=>{active=false;};
  },[access]);
  if(!ready||(access&&identity?.access!==access))return <p>Открываем книгу…</p>;
  const scope=`chemistry.reader.${book.legacy?"v1":"v2021"}.${role}.${current.id}.${access?identity?.scope:"guest"}`;
  // A role or profile switch discards the previous document and search index.
  return <Reader key={scope} book={book} access={access} initialQuery={params.toString()} storage={scope}/>;
}

function Reader({access,initialQuery,storage,book}:{access?:string;initialQuery:string;storage:string;book:Book}){
  const {bookElements,chapterAt,chapters,elementEntries,findElements,getPosition,pageCount,positionUrl}=book;
  const {current,change}=useProgress();
  const full=useBookFullscreen();
  const [target,setTarget]=useState(()=>getPosition(new URLSearchParams(initialQuery),previousPosition(storage)??undefined));
  const [page,setPage]=useState(target.page);
  const [zoom,setZoom]=useState(0);
  const [fullZoom,setFullZoom]=useState(100);
  const [menu,setMenu]=useState(false);
  const [pdf,setPdf]=useState<BookPdf>();
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [markError,setMarkError]=useState("");
  const [query,setQuery]=useState("");
  const [tab,setTab]=useState<"contents"|"elements">(target.symbol?"elements":"contents");
  const [requested,setRequested]=useState(false);
  const read=current.progress.read;
  const {pages,failed}=useTextIndex(pdf,requested);
  const chapter=chapterAt(page);
  const selected=target.symbol&&page===target.page?bookElements.get(target.symbol):undefined;
  const index=chapters.indexOf(chapter);
  const done=read.includes(chapter.id);
  const count=chapters.filter(c=>read.includes(c.id)).length;
  const q=bookText(query);
  const [input,setInput]=useState(String(page));
  const toc=useRef<HTMLElement>(null);

  useEffect(()=>{
    const controller=new AbortController();
    async function load(){
      // Neither edition may be opened from a stale local copy or a teacher profile.
      if(!access)return;
      const res=await fetch("/api/book",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({key:access,edition:book.edition}),cache:"no-store",signal:controller.signal});
      if(res.status===403)throw new Error("Проверь, что используешь действующий ключ ученика.");
      if(!res.ok)throw new Error("Не удалось получить книгу из кабинета. Проверь соединение и попробуй ещё раз.");
      const bytes=await verifyBook(await res.arrayBuffer(),book.digest);
      if(controller.signal.aborted)return;
      const doc=await openPdf(bytes);
      if(controller.signal.aborted){void doc.loadingTask.destroy();return;}
      if(doc.numPages!==pageCount){
        void doc.loadingTask.destroy();
        throw new Error("Не совпало число страниц. Обнови книгу.");
      }
      setPdf(doc);
    }
    void load().catch(e=>{if(!controller.signal.aborted)setMessage(schoolError(e));})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[access,book,pageCount]);
  useEffect(()=>()=>{if(pdf)void pdf.loadingTask.destroy();},[pdf]);
  useEffect(()=>{setInput(String(page));},[page]);
  useEffect(()=>{
    const sync=()=>{const dest=getPosition(new URLSearchParams(location.search),previousPosition(storage)??undefined);setTarget(dest);setPage(dest.page);};
    window.addEventListener("popstate",sync);
    return ()=>window.removeEventListener("popstate",sync);
  },[storage,getPosition]);
  useEffect(()=>{
    // Include direct chapter/element links, even when the viewport never scrolls.
    if(pdf)try{localStorage.setItem(storage,JSON.stringify(target));}catch{/* optional */}
  },[pdf,target,storage]);
  useEffect(()=>{
    if(q)return;
    const list=toc.current?.querySelector(".book-list");
    const item=list?.querySelector<HTMLElement>('[aria-current="true"]');
    if(list&&item&&(item.offsetTop<list.scrollTop||item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)){
      list.scrollTop=Math.max(0,item.offsetTop-list.clientHeight/3);
    }
  },[tab,chapter,menu,q,selected,pdf]);

  function remember(pos:Position){
    setPage(pos.page);
    try{localStorage.setItem(storage,JSON.stringify(pos));}catch{/* reading still works without persistent storage */}
  }
  function go(dest:Position){
    const url=positionUrl(dest);
    if(url!==location.pathname+location.search)window.history.pushState(null,"",url);
    setTarget(dest);setMenu(false);setInput(String(dest.page));remember(dest);
  }
  function byPage(n:number){if(Number.isInteger(n)&&n>=1&&n<=pageCount)go({page:n,all:target.all});}
  function byElement(symbol:string){
    const entry=bookElements.get(symbol)!;
    go({symbol,page:entry.page,y:entry.y,all:target.all});
  }
  async function mark(){
    setSaving(true);setMarkError("");
    const next=(ids:string[])=>done?ids.filter(id=>id!==chapter.id):[...new Set([...ids,chapter.id])];
    try{
      if(!access)return;
      await schoolApi("student",{action:"lesson",key:access,lesson:chapter.id,read:!done});
      change(progress=>({...progress,read:next(progress.read)}));
    }catch(error){setMarkError(schoolError(error));}finally{setSaving(false);}
  }

  if(!pdf)return loading?<p className="book-access" role="status">Открываем страницы…</p>:
    <div className="panel book-access">
      <BookOpen size={32}/>
      <h1>{access?"Не удалось открыть издание":"Книга для зарегистрированных учеников"}</h1>
      <p role="status">{message || "Войди с ученическим ключом, затем выбери в меню «Книга · Неорга». Загружать PDF с устройства не нужно."}</p>
      <div className="actions">
        {access&&<button className="button primary" onClick={()=>location.reload()}>Попробовать ещё раз</button>}
        {access&&<Link className="text-link" href={book.legacy?"/book":"/book?edition=2017"}>Открыть другую редакцию</Link>}
        <Link className={access?"text-link":"button primary"} href="/work">Войти в кабинет ученика</Link>
      </div>
    </div>;
  const matchingElements=findElements(q);
  const matchingChapters=chapters.filter(c=>bookText(c.title).includes(q));
  const hits=q.length>=2?pages.filter(row=>row.text.includes(q)):[];
  const hitPage=Number(q);
  const direct=Number.isInteger(hitPage)&&hitPage>0&&hitPage<=pageCount;
  const total=matchingChapters.length+matchingElements.length+hits.length+Number(direct);

  return <div className="book-reader">
    <header className="book-heading">
      <span className="icon-tile violet"><BookOpen size={24}/></span>
      <div className="book-edition">
        <h1>{book.legacy?"Неорга":"Химия элементов"}</h1>
        {book.legacy?<p>{legacyCitation}. 176 с.</p>:<>
          <p>{bookCitation}. 188 с.</p>
          <a className="text-link" href={bookSource} target="_blank" rel="noreferrer">Источник: программа Open Doors, с. 4</a>
        </>}
      </div>
    </header>
    <div className="book-options">
      <nav className="book-mode book-editions" aria-label="Редакция книги">
        <Link href="/book" aria-current={!book.legacy?"page":undefined}>2021 · 188 с.</Link>
        <Link href="/book?edition=2017" aria-current={book.legacy?"page":undefined}>2017 · 176 с.</Link>
      </nav>
      <div className="book-mode">
        <button aria-pressed={!target.all} onClick={()=>go({page,all:false})}>По разделам</button>
        <button aria-pressed={target.all} onClick={()=>go({page,all:true})}>Вся книга</button>
      </div>
    </div>
    <button className="book-menu-toggle button outline" aria-expanded={menu} aria-controls="book-navigation" onClick={()=>setMenu(!menu)}>
      <List size={18}/> Оглавление и поиск <ChevronsUpDown size={16}/>
    </button>
    <div className="book-layout">
      <aside ref={toc} className={`book-navigation panel ${menu?"open":""}`} id="book-navigation" aria-label="Навигация по книге">
        <div className="book-query"><Search size={17}/><input aria-label="Поиск по книге" placeholder="Элемент, текст, страница" type="search" value={query} onChange={event=>{
          setQuery(event.target.value);if(event.target.value.trim().length>=2)setRequested(true);
        }}/>{query&&<button aria-label="Очистить поиск" onClick={()=>setQuery("")}><X size={15}/></button>}</div>
        {!q?<div className="book-mode"><button aria-pressed={tab==="contents"} onClick={()=>setTab("contents")}>Разделы</button><button aria-pressed={tab==="elements"} onClick={()=>setTab("elements")}>Элементы · {elementEntries.length}</button></div>:
          <p className="book-result-count" role="status">{total} совпадений{pdf&&q.length>=2&&pages.length<pageCount&&!failed?" · поиск в PDF…":""}</p>}
        <nav className="book-list" aria-label="Оглавление">
          {direct&&<button onClick={()=>byPage(hitPage)}>Страница {hitPage} · {chapterAt(hitPage).title}</button>}
          {(q||tab==="elements")&&matchingElements.map(entry=>
            <button key={entry.symbol} aria-current={entry.symbol===selected?.symbol} onClick={()=>byElement(entry.symbol)}>
              <b className="book-symbol">{entry.symbol}</b><span>{entry.name}<small>{entry.chapter.title} · с. {entry.page}</small></span>
            </button>)}
          {(q||tab==="contents")&&matchingChapters.map(c=>
            <button key={c.id} aria-current={chapter===c} onClick={()=>byPage(c.start)}>
              <span>{c.title}<small>{range(c.start,c.end)}</small></span>
              {read.includes(c.id)&&<Check className="done-icon" aria-label="Прочитано" size={16}/>}
            </button>)}
          {hits.length>0&&<strong>В тексте книги</strong>}
          {hits.map(hit=>{
            const at=hit.text.indexOf(q);
            return <button key={hit.page} onClick={()=>byPage(hit.page)}><span>С. {hit.page} · {chapterAt(hit.page).title}
              <small>…{hit.text.slice(Math.max(0,at-26),at)}<mark>{hit.text.slice(at,at+q.length)}</mark>{hit.text.slice(at+q.length,at+q.length+38)}…</small></span></button>;
          })}
          {q&&failed&&<p>Поиск в тексте прервался. Оглавление доступно.</p>}
          {q&&!total&&<p>Попробуй название, символ элемента или номер страницы.</p>}
        </nav>
        <div className="book-progress"><span>Прочитано разделов</span><strong>{count} / {chapters.length}</strong><progress value={count} max={chapters.length}/></div>
      </aside>

      <article className="panel book-article">
        <div className="book-title">
          <div><h2>{chapter.title}</h2><p>{range(chapter.start,chapter.end)}{selected&&` · ${selected.name} (${selected.symbol})`}</p></div>
          <div className="book-actions">
            <button className={`book-mark ${done?"read":""}`} disabled={saving} aria-pressed={done} onClick={mark}><Check size={16}/>{done?"Прочитано":"Отметить прочитанным"}</button>
            <button className="reader-expand" ref={full.opener} aria-haspopup="dialog" onClick={full.open}><Maximize size={16}/>На весь экран</button>
          </div>
        </div>
        {markError&&<p role="status" className="notice error">{markError}</p>}
        {chapter.elements.length>1&&<div className="book-jumps" aria-label="Элементы раздела">{chapter.elements.map(({symbol})=>
          <button key={symbol} title={bookElements.get(symbol)!.name} aria-pressed={selected?.symbol===symbol} onClick={()=>byElement(symbol)}>{symbol}</button>)}</div>}
        <div className="book-stage">
        <div ref={full.display} className={`book-display${full.expanded?" reader-immersive":""}`}
          role={full.expanded?"dialog":undefined} aria-modal={full.expanded||undefined}
          aria-label={full.expanded?`Чтение книги · ${book.edition}`:undefined}>
          <div className="reader-tools">
            {full.expanded&&<label className="reader-chapter">
              <BookOpen size={18}/>
              <select aria-label="Раздел книги" value={chapter.start} onChange={e=>byPage(Number(e.target.value))}>
                {chapters.map(c=><option key={c.id} value={c.start}>{c.title}{c===chapter&&selected?` · ${selected.name}`:""} · {range(c.start,c.end)}</option>)}
              </select>
            </label>}
            <form onSubmit={event=>{event.preventDefault();byPage(Number(input));}}>
              <button type="button" className="icon-button" disabled={page===1} aria-label="Предыдущая страница" onClick={()=>byPage(page-1)}><ChevronLeft size={18}/></button>
              <input aria-label="Номер страницы" type="number" inputMode="numeric" min={1} max={pageCount} value={input} onChange={e=>setInput(e.target.value)} onBlur={()=>setInput(String(page))}/>
              <span>из {pageCount}</span>
              <button type="button" className="icon-button" disabled={page===pageCount} aria-label="Следующая страница" onClick={()=>byPage(page+1)}><ChevronRight size={18}/></button>
            </form>
            {full.expanded?<div className="reader-magnifier" role="group" aria-label="Масштаб на весь экран">
              <button type="button" className="icon-button" aria-label="Уменьшить масштаб"
                disabled={fullZoom<=minimumReaderZoom} onClick={()=>setFullZoom(v=>Math.max(minimumReaderZoom,v-readerZoomStep))}><Minus size={17}/></button>
              <button type="button" className="reader-scale" aria-label={`Вписать страницу · текущий масштаб ${fullZoom}%`}
                title="Вписать страницу" onClick={()=>setFullZoom(100)}>{fullZoom}%</button>
              <button type="button" className="icon-button" aria-label="Увеличить масштаб"
                disabled={fullZoom>=maximumReaderZoom} onClick={()=>setFullZoom(v=>Math.min(maximumReaderZoom,v+readerZoomStep))}><Plus size={17}/></button>
            </div>:<select className="reader-zoom" aria-label="Масштаб" value={zoom} onChange={e=>setZoom(Number(e.target.value))}>
              <option value="0">По ширине</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option>
            </select>}
            {full.expanded&&<button ref={full.closer} className="reader-close" aria-keyshortcuts="Escape" onClick={full.close}><X size={18}/>Закрыть</button>}
          </div>
          <PageStack book={book} pdf={pdf} target={target} current={page} zoom={zoom} fullZoom={full.expanded?fullZoom:undefined} remember={remember}/>
        </div>
        </div>
        <footer className="book-footer">
          <button className="text-link" disabled={index===0} onClick={()=>byPage(chapters[index-1].start)}><ChevronLeft size={17}/>Назад по разделам</button>
          <button className="text-link" disabled={index===chapters.length-1} onClick={()=>byPage(chapters[index+1].start)}>Следующий раздел<ChevronRight size={17}/></button>
        </footer>
      </article>
    </div>
  </div>;
}
