"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Atom, BookOpen, ChevronsUpDown, GraduationCap, Menu, Search, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { lessons } from "../content/lessons";
import { accountNav, mainNav, toolCatalog } from "./ui";
import { useProgress } from "./progress-context";

function active(path:string, href:string) { return href === "/" ? path === "/" : path === href || path.startsWith(href+"/"); }

export function Shell({children}:{children:ReactNode}) {
  const pathname = usePathname();
  const router = useRouter();
  const {current,ready,role} = useProgress();
  const teacher = role==="teacher";
  const roleLabel = teacher ? "Преподаватель" : current.progress.alias==="Ученик" ? "Ученик" : `Ученик · ${current.progress.alias}`;
  const personalNav = accountNav.filter(item => item.href==="/accounts" || (teacher ? item.href==="/teacher" : item.href!=="/teacher"));
  const learning = mainNav.some(item=>active(pathname,item.href));
  const [menu,setMenu] = useState(false);
  const [query,setQuery] = useState("");
  const search = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const nav = [...mainNav,...accountNav];
  const label = nav.find(item => active(pathname,item.href))?.label ?? "ХимЛаб";

  function searchOpen() {
    setQuery("");
    search.current?.showModal();
    searchInput.current?.focus();
  }
  useEffect(() => {
    const keydown = (event:KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (search.current?.open) search.current.close();
        else searchOpen();
      }
    };
    window.addEventListener("keydown",keydown);
    return () => window.removeEventListener("keydown",keydown);
  },[]);

  const index = [...lessons.map(lesson => ({title:lesson.title,href:`/course/${lesson.id}`,category:"Урок"})),
    ...toolCatalog.map(tool => ({title:tool.title,href:`/lab/${tool.id}`,category:"Лаборатория"})),
    ...nav.map(item => ({title:item.label,href:item.href,category:"Раздел"}))];
  const matches = query.trim() ? index.filter(item => item.title.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru"))).slice(0,10) : index.slice(0,5);

  return <div className="shell">
    <a className="skip-link" href="#content">К содержанию</a>
    {menu && <button className="scrim" aria-label="Закрыть меню" onClick={()=>setMenu(false)}/>}
    <aside className={`sidebar ${menu ? "sidebar-open":""}`} aria-label="Навигация платформы">
      <div className="brand-row">
        <Link href="/" className="brand" onClick={()=>setMenu(false)}><span className="brand-mark"><Atom size={25} strokeWidth={1.8}/></span><span>ХимЛаб<small>Школа химии</small></span></Link>
        <button className="icon-button mobile-close" aria-label="Закрыть меню" onClick={()=>setMenu(false)}><X size={22}/></button>
      </div>
      <nav className="nav-group" aria-label="Учёба">
        <div className="nav-label">ОБУЧЕНИЕ</div>
        {mainNav.map(({href,label,icon:Icon})=><Link key={href} onClick={()=>setMenu(false)} href={href} className={`nav-link ${active(pathname,href)?"active":""}`} aria-current={active(pathname,href)?"page":undefined}><Icon size={19} strokeWidth={1.85}/>{label}</Link>)}
      </nav>
      <nav className="nav-group personal" aria-label="Кабинет">
        <div className="nav-label">КАБИНЕТ</div>
        {personalNav.map(({href,label,icon:Icon})=><Link key={href} onClick={()=>setMenu(false)} href={href} className={`nav-link ${active(pathname,href)?"active":""}`} aria-current={active(pathname,href)?"page":undefined}><Icon size={19} strokeWidth={1.8}/>{label}</Link>)}
      </nav>
      <div className="side-note"><BookOpen size={18}/><div><strong>Школьный курс</strong><span>6–9 классы</span></div></div>
    </aside>
    <div className="shell-body">
      <header className="topbar">
        <div className="top-context"><button className="icon-button mobile-menu" aria-label="Открыть меню" aria-expanded={menu} onClick={()=>setMenu(!menu)}><Menu size={23}/></button><span className="top-label">{label}</span></div>
        <div className="top-actions">
          <button className="search-trigger" onClick={searchOpen} aria-label="Поиск по платформе"><Search size={18}/><span>Найти тему</span><kbd>Ctrl K</kbd></button>
          <Link className={`cabinet-switch ${teacher?"as-teacher":"as-student"}`} href="/accounts" aria-label={`Сменить кабинет. ${ready?roleLabel:"Мои кабинеты"}`}>
            {teacher?<GraduationCap size={19}/>:<UserRound size={18}/>}<span>{ready?roleLabel:"Мои кабинеты"}</span><ChevronsUpDown size={16}/>
          </Link>
        </div>
      </header>
      <main id="content" className="content">
        {ready&&teacher&&learning&&<div className="preview-strip"><GraduationCap size={19}/><span><strong>Просмотр преподавателя.</strong> Пробные ответы и отметки о чтении остаются в этой вкладке.</span></div>}
        <div key={current.id+role}>{children}</div>
      </main>
      <footer className="footer"><span><Atom size={16}/> ХимЛаб</span><span>Для самостоятельного изучения химии</span><Link href="/sources">Источники</Link></footer>
    </div>
    <dialog ref={search} className="search-dialog" onClick={event=>{if(event.target===search.current) search.current?.close();}}>
      <div className="dialog-inner">
        <form className="dialog-search" onSubmit={event=>{event.preventDefault();if(matches[0]){router.push(matches[0].href);search.current?.close();}}}>
          <Search size={21}/><input ref={searchInput} aria-label="Поиск по курсу" placeholder="Урок, инструмент или раздел" value={query} onChange={event=>setQuery(event.target.value)}/>
          <button type="button" className="icon-button" onClick={()=>search.current?.close()} aria-label="Закрыть поиск"><X size={21}/></button>
        </form>
        <div className="search-results">{matches.length ? matches.map(item=><Link key={item.href} href={item.href} onClick={()=>search.current?.close()}>{item.title}<small>{item.category}</small></Link>) : <p>По этому запросу ничего не найдено.</p>}</div>
      </div>
    </dialog>
  </div>;
}
