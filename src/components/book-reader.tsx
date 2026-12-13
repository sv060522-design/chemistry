"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { BookOpen, Check, ChevronLeft, ChevronRight, ChevronsUpDown, FileUp, List, Search, X } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  bookText, bookCitation, bookSource, legacyBook, studentBook, type Book, type Position,
} from "../content/book";
import { deviceBook, verifyBook } from "../lib/local-book";
import { schoolApi, schoolError } from "../lib/school-client";
import { useProgress } from "./progress-context";
import { openPdf, PageStack, useTextIndex, type BookPdf } from "./book-pages";

const range=(start:number,end:number)=>start===end?`с. ${start}`:`с. ${start}–${end}`;
function previousPosition(storage:string){
  try{return JSON.parse(localStorage.getItem(storage)??"null") as Position|null;}
  catch{return null;}
}

export function BookPage(){
  const {ready,current,role,teacherKey}=useProgress();
  const params=useSearchParams();
  const book=params.get("edition")==="2017"?legacyBook:studentBook;
  const access=role==="teacher"?(book.legacy?teacherKey:undefined):current.studentKey;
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
  const {current,role,change}=useProgress();
  const [target,setTarget]=useState(()=>getPosition(new URLSearchParams(initialQuery),previousPosition(storage)??undefined));
  const [page,setPage]=useState(target.page);
  const [zoom,setZoom]=useState(0);
  const [menu,setMenu]=useState(false);
  const [pdf,setPdf]=useState<BookPdf>();
  const [keep,setKeep]=useState(false);
  const [saved,setSaved]=useState(false);
  const [deviceNotice,setDeviceNotice]=useState("");
  const [message,setMessage]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [markError,setMarkError]=useState("");
  const [query,setQuery]=useState("");
  const [tab,setTab]=useState<"contents"|"elements">(target.symbol?"elements":"contents");
  const [requested,setRequested]=useState(false);
  const [teacherRead,setTeacherRead]=useState<string[]>(()=>{
    try{const saved=JSON.parse(localStorage.getItem(storage+".read")??"[]");return Array.isArray(saved)?saved:[];}
    catch{return [];}
  });
  const read=role==="teacher"?teacherRead:current.progress.read;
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
      // Do not persist the server-delivered edition on the device.
      const cached=book.legacy?await deviceBook(storage).catch(()=>undefined):undefined;
      if(controller.signal.aborted)return;
      let bytes:ArrayBuffer;
      if(cached){
        bytes=await verifyBook(await cached.arrayBuffer());
        setSaved(true);
      }else if(access){
        const res=await fetch("/api/book",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({key:access,edition:book.edition}),cache:"no-store",signal:controller.signal});
        if(res.status===403){
          if(!book.legacy)throw new Error("Проверь, что используешь действующий ключ ученика.");
          return;
        }
        if(!res.ok)throw new Error("Не удалось получить книгу из кабинета. Проверь соединение и попробуй ещё раз.");
        bytes=await verifyBook(await res.arrayBuffer(),book.digest);
      }else return;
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
  },[access,storage,book,pageCount]);
  useEffect(()=>()=>{if(pdf)void pdf.loadingTask.destroy();},[pdf]);
  useEffect(()=>{setInput(String(page));},[page]);
  useEffect(()=>{
    const sync=()=>{const dest=getPosition(new URLSearchParams(location.search),previousPosition(storage)??undefined);setTarget(dest);setPage(dest.page);};
    window.addEventListener("popstate",sync);
    return ()=>window.removeEventListener("popstate",sync);
  },[storage]);
  useEffect(()=>{
    if(q)return;
    const list=toc.current?.querySelector(".book-list");
    const item=list?.querySelector<HTMLElement>('[aria-current="true"]');
    if(list&&item&&(item.offsetTop<list.scrollTop||item.offsetTop+item.offsetHeight>list.scrollTop+list.clientHeight)){
      list.scrollTop=Math.max(0,item.offsetTop-list.clientHeight/3);
    }
  },[tab,chapter,menu,q,selected]);

  function remember(pos:Position){
    setPage(pos.page);
    try{localStorage.setItem(storage,JSON.stringify(pos));}catch{/* reading still works without persistent storage */}
  }
  function go(dest:Position){
    const url=positionUrl(dest);
    if(url!==location.pathname+location.search)window.history.pushState(null,"",url);
    setTarget(dest);setMenu(false);setInput(String(dest.page));remember(dest);
  }
  function byPage(n:number){if(n>=1&&n<=pageCount)go({page:n,all:target.all});}
  function byElement(symbol:string){
    const entry=bookElements.get(symbol)!;
    go({symbol,page:entry.page,y:entry.y,all:target.all});
  }
  async function localFile(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    setLoading(true);setMessage("");
    try{
      if(file.size!==3162629)throw new Error("Выбери исходный файл «Неорга Старых-Мещеряков» на 176 страниц.");
      const bytes=await verifyBook(await file.arrayBuffer());
      setPdf(await openPdf(bytes));
      if(keep){
        try{await deviceBook(storage,new Blob([file],{type:"application/pdf"}));setSaved(true);}
        catch{setDeviceNotice("Браузер не смог сохранить файл. Сейчас можно читать в этой вкладке.");}
      }
    }catch(error){setMessage(schoolError(error));}finally{setLoading(false);}
  }
  async function forget(){
    try{
      await deviceBook(storage,null);setSaved(false);
      setDeviceNotice("Копия из браузера удалена. Текущая вкладка останется открытой.");
    }catch{setDeviceNotice("Не удалось удалить копию из браузера.");}
  }
  async function mark(){
    setSaving(true);setMarkError("");
    const next=(ids:string[])=>done?ids.filter(id=>id!==chapter.id):[...new Set([...ids,chapter.id])];
    try{
      if(role==="teacher"){
        const updated=next(teacherRead);
        setTeacherRead(updated);
        localStorage.setItem(storage+".read",JSON.stringify(updated));
      }else{
        if(current.studentKey)await schoolApi("student",{action:"lesson",key:current.studentKey,lesson:chapter.id,read:!done});
        change(progress=>({...progress,read:next(progress.read)}));
      }
    }catch(error){setMarkError(schoolError(error));}finally{setSaving(false);}
  }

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
        <h1>{book.legacy?"Неорга · 2017":"Химия элементов"}</h1>
        {book.legacy?<p>Старых и Мещеряков · 176 страниц</p>:<>
          <p>{bookCitation}. 188 с.</p>
          <a className="text-link" href={bookSource} target="_blank" rel="noreferrer">Источник: программа Open Doors, с. 4</a>
        </>}
      </div>
      <div className="book-mode">
        <button aria-pressed={!target.all} onClick={()=>go({page,all:false})}>По разделам</button>
        <button aria-pressed={target.all} onClick={()=>go({page,all:true})}>Вся книга</button>
      </div>
    </header>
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
          {pdf&&<button className={`book-mark ${done?"read":""}`} disabled={saving} aria-pressed={done} onClick={mark}><Check size={16}/>{done?"Прочитано":"Отметить прочитанным"}</button>}
        </div>
        {markError&&<p role="status" className="notice error">{markError}</p>}
        {chapter.elements.length>1&&<div className="book-jumps" aria-label="Элементы раздела">{chapter.elements.map(({symbol})=>
          <button key={symbol} title={bookElements.get(symbol)!.name} aria-pressed={selected?.symbol===symbol} onClick={()=>byElement(symbol)}>{symbol}</button>)}</div>}
        {pdf?<div className="book-display">
          <div className="reader-tools">
            <form onSubmit={event=>{event.preventDefault();byPage(Number(input));}}>
              <button type="button" className="icon-button" disabled={page===1} aria-label="Предыдущая страница" onClick={()=>byPage(page-1)}><ChevronLeft size={18}/></button>
              <input aria-label="Номер страницы" type="number" inputMode="numeric" min={1} max={pageCount} value={input} onChange={e=>setInput(e.target.value)} onBlur={()=>setInput(String(page))}/>
              <span>из {pageCount}</span>
              <button type="button" className="icon-button" disabled={page===pageCount} aria-label="Следующая страница" onClick={()=>byPage(page+1)}><ChevronRight size={18}/></button>
            </form>
            <select aria-label="Масштаб" value={zoom} onChange={e=>setZoom(Number(e.target.value))}>
              <option value="0">По ширине</option><option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option>
            </select>
          </div>
          <PageStack book={book} pdf={pdf} target={target} current={page} zoom={zoom} remember={remember}/>
        </div>:loading?<p className="book-access" role="status">Открываем страницы…</p>:
          !book.legacy?<div className="book-access">
            <BookOpen size={32}/>
            <h3>{access?"Не удалось открыть издание":"Книга для зарегистрированных учеников"}</h3>
            <p role="status">{message || "Войди с ученическим ключом, затем выбери в меню «Книга · Неорга». Загружать PDF с устройства не нужно."}</p>
            <div className="actions">
              {access&&<button className="button primary" onClick={()=>location.reload()}>Попробовать ещё раз</button>}
              <Link className={access?"text-link":"button primary"} href="/work">Войти в кабинет ученика</Link>
            </div>
          </div>:<div className="book-access">
            {message&&<p className="notice" role="status">{message}</p>}
            <BookOpen size={32}/><h3>Открыть книгу на сайте</h3>
            <p>Выбери PDF «Неорга Старых-Мещеряков» на 176 страниц. Книга откроется здесь, файл останется на твоём устройстве.</p>
            <label className="check-label"><input type="checkbox" checked={keep} onChange={event=>setKeep(event.target.checked)}/>Сохранить книгу в браузере для этого профиля</label>
            <label className="button primary book-file"><FileUp size={17}/>Открыть свой PDF<input type="file" accept=".pdf,application/pdf" aria-label="Открыть свой PDF" onChange={localFile}/></label>
            <small>На общем устройстве оставь сохранение выключенным.</small>
            {!access&&<Link className="text-link" href="/work">Войти в кабинет ученика</Link>}
          </div>}
        <footer className="book-footer">
          <button className="text-link" disabled={index===0} onClick={()=>byPage(chapters[index-1].start)}><ChevronLeft size={17}/>Назад по разделам</button>
          <button className="text-link" disabled={index===chapters.length-1} onClick={()=>byPage(chapters[index+1].start)}>Следующий раздел<ChevronRight size={17}/></button>
        </footer>
        <div className="book-saved">
          <Link className="text-link" href={book.legacy?"/book":"/book?edition=2017"}>
            {book.legacy?"Вернуться к изданию 2021 года":"Предыдущее издание · 2017 · 176 с."}
          </Link>
        </div>
        {saved&&<div className="book-saved">Книга сохранена в этом браузере. <button className="text-link" onClick={forget}>Удалить местную копию</button></div>}
        {deviceNotice&&<p className="notice" role="status">{deviceNotice}</p>}
      </article>
    </div>
  </div>;
}
