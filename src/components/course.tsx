"use client";

import Link from "next/link";
import Image from "next/image";
import { Atom, BookOpen, Check, CheckCircle2, ChevronRight, Clock3, FlaskConical, Lightbulb, Target, Trophy } from "lucide-react";
import { useState } from "react";
import { lessonById, lessons, modules, type Lesson } from "../content/lessons";
import { chapterAt, bookCitation, legacyCitation, bookSource, bookLessons, lessonReads } from "../content/book";
import { archives } from "../content/task-types";
import { publicExercises as exercises } from "../lib/task-index";
import { schoolApi, schoolError } from "../lib/school-client";
import { useProgress } from "./progress-context";
import { LessonCard, PageIntro, SourceNotice, moduleMeta, toolCatalog } from "./ui";

export function Overview() {
  const {current} = useProgress();
  const {attempts} = current.progress;
  const read=lessonReads(current.progress.read);
  const next = lessons.find(lesson => !read.includes(lesson.id)) ?? lessons[0];
  const solved = Object.values(attempts).filter(result => result.right).length;
  return <>
    <section className="hero">
      <Image src="/methane.webp" alt="" fill priority sizes="(max-width: 700px) 100vw, 1100px" className="hero-image" unoptimized/>
      <div className="hero-gradient"/>
      <div className="hero-copy"><span className="hero-label"><FlaskConical size={15}/> ХИМИЯ ДЛЯ 6–9 КЛАССОВ</span>
        <h1>Химия становится<br/> <em>понятной.</em></h1>
        <p>От первых атомов до задач муниципального этапа. Изучай теорию, пробуй в лаборатории и решай в своём темпе.</p>
        <div className="actions hero-actions"><Link className="button white" href={`/course/${next.id}`}><BookOpen size={18}/>{read.length ? "Продолжить курс" : "Начать обучение"}</Link><Link className="button hero-secondary" href="/practice"><Target size={18}/> К задачам</Link></div>
      </div>
      <span className="hero-caption"><strong>CH₄</strong><span>Молекула метана</span></span>
    </section>
    <section className="overview-stats panel" aria-label="Курс и прогресс">
      <div><span className="icon-tile violet"><BookOpen size={22}/></span><section><strong>{read.length} <small>из {lessons.length}</small></strong><span>Уроков завершено</span></section></div>
      <div><span className="icon-tile green"><CheckCircle2 size={22}/></span><section><strong>{solved} <small>из {exercises.length}</small></strong><span>Задач решено</span></section></div>
      <div><span className="icon-tile orange"><Trophy size={22}/></span><section><strong>{exercises.filter(item=>item.source).length}</strong><span>Примеров из муниципального этапа</span></section></div>
    </section>
    <div className="overview-columns">
      <section>
        <div className="section-heading"><div><h2>Твой маршрут</h2><p>Последовательно, от простого к сложному</p></div><Link className="text-link" href="/course">Весь курс</Link></div>
        <div className="roadmap panel">
          {modules.map((module,index)=>{
            const list = lessons.filter(lesson => lesson.module === module.id);
            const count = list.filter(lesson => read.includes(lesson.id)).length;
            return <Link key={module.id} prefetch={false} href={`/course#${module.id}`} className="roadmap-row">
              <span className={`roadmap-index ${module.color}`}>{String(index+1).padStart(2,"0")}</span>
              <span className="roadmap-name"><strong>{module.title}</strong><small>{module.subtitle}</small></span>
              <span className="roadmap-count">{count ? `${count}/${list.length}` : `${list.length} ${list.length < 5 ? "урока" : "уроков"}`}</span><ChevronRight size={17}/>
            </Link>;
          })}
        </div>
      </section>
      <section>
        <div className="section-heading"><div><h2>Лаборатория</h2><p>Инструменты для практики</p></div></div>
        <div className="overview-tools">
          {toolCatalog.slice(0,3).map(({id,title,description,icon:Icon,color})=><Link className="panel tool-row" key={id} href={`/lab/${id}`}><span className={`icon-tile ${color}`}><Icon size={21}/></span><span><strong>{title}</strong><small>{description}</small></span><ChevronRight size={17}/></Link>)}
          <Link className="text-link" href="/lab">Все инструменты</Link>
        </div>
      </section>
    </div>
    <section className="olymp-callout panel"><span className="icon-tile orange"><Trophy size={24}/></span><div><h2>Подготовка к муниципальному этапу</h2><p>Архивные варианты для 7–8 классов. Решай короткие задания онлайн, длинные — на бумаге.</p></div><Link className="button outline" href="/olympiad">К олимпиадным задачам</Link></section>
  </>;
}

export function CourseIndex() {
  const {current} = useProgress();
  return <>
    <PageIntro title="Курс химии" description="Начни с частиц и строения вещества, а затем переходи к формулам, реакциям и олимпиадным методам." icon={BookOpen}/>
    <Link href="/book" className="panel book-callout"><span className="icon-tile violet"><BookOpen size={22}/></span><span><strong>Химия элементов · Мещеряков и Старых</strong><small>Издание 2021 года и ранняя редакция 2017 года · Поиск по элементам</small></span><ChevronRight size={20}/></Link>
    <nav className="tabs module-tabs" aria-label="Модули курса">{modules.map(module => <a href={`#${module.id}`} key={module.id}>{module.title}</a>)}</nav>
    {modules.map(module => <section className="section" id={module.id} key={module.id}>
      <div className="section-heading"><div><h2>{module.title}</h2><p>{module.subtitle}</p></div></div>
      <div className="lesson-grid">{lessons.filter(lesson => lesson.module === module.id).map(lesson => <LessonCard key={lesson.id} lesson={lesson} done={current.progress.read.includes(lesson.id)}/>)}</div>
    </section>)}
  </>;
}

const diagrams: Record<string,{label:string; nodes:string[]; separator?:string}> = {
  phosphorus:{label:"Как меняется заряд при отщеплении H⁺",nodes:["H₃PO₄","H₂PO₄⁻","HPO₄²⁻","PO₄³⁻"]},
  "separate-mixtures":{label:"Путь соли через фильтр",nodes:["Песок и раствор соли","Песок на фильтре","Раствор соли в фильтрате"],separator:"·"},
  "solubility-curves":{label:"Охлаждение при неизменной массе воды",nodes:["35 г соли в растворе","15 г остаются в растворе","20 г переходят в кристаллы"],separator:"·"},
  "crystal-hydrates":{label:"Масса одного моля медного купороса",nodes:["160 г CuSO₄","90 г воды","250 г кристаллогидрата"],separator:"·"},
  aluminium:{label:"Почему растворяется гидроксид алюминия",nodes:["В кислоте · Al³⁺","Al(OH)₃","В избытке щёлочи · [Al(OH)₄]⁻"],separator:"·"},
  "sulfur-oxygen":{label:"Кислород и сера образуют разные простые вещества",nodes:["O—O · O₂","O₃ · озон","S₈ · кольцо"],separator:"·"},
  halogens:{label:"Как различают галогениды серебра",nodes:["AgCl · белый","AgBr · кремовый","AgI · жёлтый"],separator:"·"},
  "noble-gases":{label:"Плотность при одинаковых температуре и давлении",nodes:["He · 4 г/моль","Ne · 20 г/моль","Ar · 40 г/моль"]},
  start:{label:"Состояния воды",nodes:["H₂O · лёд","H₂O · жидкость","H₂O · пар"]},
  atoms:{label:"Из чего состоит атом",nodes:["Ядро: p⁺ и n⁰","Электронная оболочка: e⁻"],separator:"+"},
  periodic:{label:"Элементы группы 2 сверху вниз",nodes:["Be · Z = 4","Mg · Z = 12","Ca · Z = 20"]},
  valency:{label:"Связи и степень окисления кислорода в воде",nodes:["H—O—H","Две связи: II","Условный заряд: −2"]},
  formulas:{label:"Атомы в одной формульной единице Ca(OH)₂",nodes:["1 × Ca","2 × O","2 × H"],separator:"+"},
  mass:{label:"От атомных масс к формульной массе",nodes:["CO₂","12 + 2 × 16","44"]},
  mole:{label:"Переход от массы к числу частиц",nodes:["36 г H₂O","2 моль H₂O","≈ 1,204 × 10²⁴ молекул"]},
  equations:{label:"Сохранение атомов в реакции магния",nodes:["2Mg + O₂","2MgO"]},
  stoich:{label:"Путь для расчёта массы продукта",nodes:["m₁ / M₁ → n₁","n₁ × ν₂ / ν₁ → n₂","n₂ × M₂ → m₂"]},
  solutions:{label:"Состав 200 г 15%-го раствора",nodes:["30 г соли + 170 г воды","200 г раствора"]},
  classes:{label:"Кальций и карбонат в растворе",nodes:["Ca²⁺ + CO₃²⁻","CaCO₃ ↓"]},
  redox:{label:"Два электрона переходят от цинка к иону меди",nodes:["Zn отдаёт 2e⁻","Cu²⁺ принимает 2e⁻"]},
  "s-elements":{label:"Заряды карбонатов группы 1 и группы 2",nodes:["2Na⁺ + CO₃²⁻ → Na₂CO₃","Ca²⁺ + CO₃²⁻ → CaCO₃"],separator:"·"},
  "carbon-silicon":{label:"Мостиковый кислород в сетке кварца",nodes:["Si","O","Si"],separator:"—"},
  nitrogen:{label:"Присоединение протона аммиаком",nodes:["NH₃ + H⁺","NH₄⁺"]},
  transition:{label:"Формальный состав по степеням окисления в Fe₃O₄",nodes:["1 × Fe(II)","2 × Fe(III)","4 × O(−II)"],separator:"+"},
  identification:{label:"От массовой доли к символу элемента",nodes:["ω(O) = 40%","Aᵣ(M) = 24","Mg"]},
  gases:{label:"Единицы для уравнения состояния",nodes:["27 °C","300,15 К","pV / RT → моль"]},
};
const lessonLinks: Record<string,string> = {start:"demo",atoms:"table",periodic:"table",formulas:"formula",equations:"reaction",mass:"calculator",mole:"calculator",stoich:"calculator",solutions:"demo",redox:"reaction",gases:"calculator"};
export function LessonPage({id}:{id:string}) {
  const {current,change,ready} = useProgress();
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const lesson = lessonById.get(id)!;
  const meta = moduleMeta[lesson.module];
  const done = current.progress.read.includes(id);
  const next = lessons[lessons.findIndex(item => item.id===id)+1];
  const art = diagrams[lesson.id];
  async function toggleRead(){
    setSaving(true);setError("");
    try{
      if(current.studentKey)await schoolApi("student",{action:"lesson",key:current.studentKey,lesson:id,read:!done});
      change(progress=>({...progress,read:done ? progress.read.filter(item=>item!==id) : [...new Set([...progress.read,id])]}));
    }catch(reason){setError(schoolError(reason));}
    finally{setSaving(false);}
  }

  return <div className="reading">
    <nav className="breadcrumb"><Link href="/course">Курс</Link><ChevronRight size={14}/><Link href={`/course#${lesson.module}`}>{meta.title}</Link></nav>
    <PageIntro title={lesson.title} description={lesson.intro} icon={BookOpen}/>
    <div className="meta lesson-meta"><Clock3 size={16}/> {lesson.minutes} мин <span className="meta-divider"/> {lesson.grade} классы</div>
    <div className="lesson-body panel">
      {lesson.blocks.map(([title,text])=><section key={title}><h2>{title}</h2><p>{text}</p></section>)}
      <div className="formula-banner"><Atom size={22}/><span>{lesson.rule}</span></div>
      {art && <figure className="diagram"><figcaption>{art.label}</figcaption><div>{art.nodes.map((label,index)=><span key={label}><b>{label}</b>{index < art.nodes.length-1 && <i aria-hidden="true">{art.separator ?? "→"}</i>}</span>)}</div></figure>}
      <div className="table-scroll"><table><thead><tr>{lesson.table[0].map(item=><th key={item}>{item}</th>)}</tr></thead><tbody>{lesson.table.slice(1).map(row=><tr key={row[0]}>{row.map((item,index)=><td key={index}>{item}</td>)}</tr>)}</tbody></table></div>
      <section className="example"><h2>Разбор примера</h2><p><strong>{lesson.example.question}</strong></p><ol>{lesson.example.steps.map(step=><li key={step}>{step}</li>)}</ol></section>
      <div className="mistake"><Lightbulb size={20}/><div><strong>Частая ошибка</strong><p>{lesson.mistake}</p></div></div>
      {lesson.source && <SourceNotice>{lesson.source} {bookLessons[id]?.map(page=><Link className="book-reference" key={page} href={`/book?page=${page}`}>Читать «{chapterAt(page).title}»</Link>)} <Link href="/sources">О материалах курса</Link>.</SourceNotice>}
    </div>
    {error&&<p role="status" className="notice error">{error}</p>}
    <div className="actions lesson-actions">
      <button className={`button ${done?"outline":"primary"}`} disabled={!ready||saving} onClick={()=>void toggleRead()}><Check size={18}/>{done?"Урок завершён":"Отметить как изученное"}</button>
      <Link className="button outline" href={`/practice?topic=${id}&mode=study`}>Задания к уроку</Link>
      {lessonLinks[id] && <Link className="button outline" href={`/lab/${lessonLinks[id]}`}>Открыть инструмент</Link>}
      {next && <Link className="text-link" href={`/course/${next.id}`}>Следующий урок</Link>}
    </div>
  </div>;
}

export function SourcesPage() {
  return <div className="reading"><PageIntro title="Источники" description="По каким материалам подготовлены уроки, справочник и олимпиадные тренировки."/>
    <div className="panel lesson-body">
      <section><h2>Олимпиадные материалы</h2><p>Карточки архивных задач содержат учебный год и номер первоисточника. Некоторые задания адаптированы для тренировки. Программа 05 — отдельная авторская тетрадь ХимЛаб.</p><Link className="text-link" href="/practice?source=workbook">Упражнения из тетради 05</Link>
      {Object.entries(archives).map(([id,item])=><div className="source-row" key={item.tasks}><strong>{item.area} · {item.year} · {item.grade}</strong><Link href={`/olympiad?archive=${id}`}>Решать на сайте</Link>{item.tasks&&<a href={item.tasks} target="_blank" rel="noreferrer">Задания</a>}</div>)}</section>
      <section><h2>Неорганическая химия</h2>
        <p>{bookCitation}. 188 с. ISBN 978-5-87140-458-4.</p>
        <p><a className="text-link" href={bookSource} target="_blank" rel="noreferrer">Источник: программа Open Doors, с. 4</a> · <a className="text-link" href="https://od.globaluni.ru/ru/subject/52" target="_blank" rel="noreferrer">Список литературы</a></p>
        <p>{legacyCitation}. 176 с.</p>
        <p>Обе редакции доступны только зарегистрированным ученикам. На страницах уроков указаны главы издания 2021 года. Объяснения, таблицы и примеры написаны для этой платформы.</p>
        <Link className="text-link" href="/book">Читать «Химию элементов»</Link> · <Link className="text-link" href="/book?edition=2017">Открыть раннюю редакцию</Link>
      </section>
      <section><h2>Периодическая система</h2><p>Обозначения и справочные массы основаны на данных <a href="https://iupac.org/what-we-do/periodic-table-of-elements/" rel="noreferrer" target="_blank">IUPAC</a> и <a href="https://ciaaw.org/abridged-atomic-weights.htm" rel="noreferrer" target="_blank">CIAAW</a>. Школьные задачи используют округления, указанные в условиях.</p></section>
    </div></div>;
}
