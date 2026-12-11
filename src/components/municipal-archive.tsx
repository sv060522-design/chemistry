"use client";

import Link from "next/link";
import { useState } from "react";
import { ExternalLink, FileText } from "lucide-react";
import { archives, archiveKeys, paperId, type ArchiveKey } from "../content/archives";
import { publicExerciseById } from "../lib/task-index";

export function ArchivePicker({region}:{region:string}) {
  const active=archiveKeys.find(key=>key===region);
  const paper=active&&archives[active];
  return <section className="panel paper-picker">
    <nav aria-label="Архивные комплекты">
      {["Москва","Московская область"].map(area=><div key={area} className="paper-years">
        <strong>{area}</strong>
        <div className="tabs">{archiveKeys.filter(key=>archives[key].area===area).map(key=>{
          const {year,grade}=archives[key];
          return <Link key={key} href={`/olympiad?archive=${key}`} aria-label={`${area} · ${year}`}
            title={grade} className={region===key?"selected":""} aria-current={region===key?"page":undefined}>{year}</Link>;
        })}</div>
      </div>)}
    </nav>
    {active&&paper&&<div className="paper-feature">
      <div><h2>{paper.area} · {paper.year}</h2><p>{paper.grade} · {paper.scope} · PDF · {paper.pages} стр.</p>
        <p>{paper.overview}</p></div>
      <Link className="button primary" href={`/olympiad?archive=${active}&exercise=${paperId(active)}`}><FileText size={18}/>Решить весь вариант</Link>
    </div>}
    <div className="paper-links">
      {active&&<Link className="text-link" href="/olympiad">Все годы</Link>}
      {paper&&<a className="text-link" href={paper.tasks} target="_blank" rel="noreferrer">Открыть полный оригинал комплекта <ExternalLink size={14}/></a>}
      <Link className="text-link" href="/practice?source=workbook">Тетрадь 05</Link>
    </div>
  </section>;
}

export function paperKey(exerciseId:string):ArchiveKey|undefined {
  const source=publicExerciseById.get(exerciseId)?.source;
  return source&&paperId(source.region)===exerciseId ? source.region : undefined;
}

export function PaperDocument({exerciseId}:{exerciseId:string}) {
  const [preview,setPreview]=useState(false);
  const key=paperKey(exerciseId);
  if(!key)return null;
  const paper=archives[key];
  return <div className="paper-document">
    <strong>ВсОШ · Муниципальный этап · {paper.grade} · {paper.scope}</strong>
    {"note" in paper&&<p>{paper.note}</p>}
    <div className="actions">
      <a className="button primary" target="_blank" rel="noreferrer" href={paper.tasks}><ExternalLink size={16}/>Открыть задания в PDF</a>
      <button type="button" className="button outline" aria-expanded={preview} onClick={()=>setPreview(!preview)}>{preview?"Скрыть PDF":"Смотреть на странице"}</button>
    </div>
    {preview&&<>
      <p>Если документ виден не целиком, открой PDF в отдельной вкладке.</p>
      <iframe referrerPolicy="no-referrer" title={`Задания · ${paper.area} · ${paper.year}`} src={`${paper.tasks}#view=FitH`}/>
    </>}
  </div>;
}
