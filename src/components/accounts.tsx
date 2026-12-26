"use client";

import Link from "next/link";
import { Award, BookOpen, CheckCircle2, Download, GraduationCap, KeyRound, ShieldCheck, Upload, UserRound } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from "react";
import { bookRead, lessonReads } from "../content/book";
import { lessons } from "../content/lessons";
import { publicExercises as exercises } from "../lib/task-index";
import { checkAnswer, customAnswerField, type AnswerInput } from "../lib/answers";
import { assignmentSchema, customSchema, newProgress, progressSchema, type CustomProblem, type SharedAssignment, type TeacherList } from "../lib/progress";
import { useProgress } from "./progress-context";
import { PaperDocument, paperKey } from "./municipal-archive";
import { FieldInput } from "./practice";
import { PageIntro } from "./ui";
import { schoolApi } from "../lib/school-client";
import type { TeacherRosterEntry } from "../lib/student";
import { TeacherStudents, TeacherWrittenWork, WrittenSubmission } from "./student-cabinet";

async function api<T>(data:object):Promise<T> {
  const response=await fetch("/api/classroom",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data),cache:"no-store"});
  const json=await response.json();
  if(!response.ok)throw new Error(json.error ?? "Не удалось выполнить действие.");
  return json as T;
}
function downloadFile(name:string,value:object) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,2)],{type:"application/json"}));
  const link=document.createElement("a");
  link.href=url;
  link.download=name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const errorText=(error:unknown)=>error instanceof Error ? error.message:"Не удалось загрузить данные.";
export function ProfilePage() {
  const {current,state,ready,change,add,switchTo,remove,setBackupKey,persisted}=useProgress();
  const [alias,setAlias]=useState("");
  const [restore,setRestore]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [keyVisible,setKeyVisible]=useState(false);
  const {attempts,grades}=current.progress;
  const read=lessonReads(current.progress.read);
  const readChapters=bookRead(current.progress.read);
  const solved=Object.values(attempts).filter(attempt=>attempt.right).length;
  const errors=Object.values(attempts).filter(attempt=>!attempt.right).length;
  const atLimit=state.profiles.length>=12;

  async function withStatus(operation:()=>Promise<void>){
    setBusy(true);setMessage("");
    try{await operation();}catch(error){setMessage(errorText(error));}finally{setBusy(false);}
  }
  async function importFile(event:ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    if(file.size>100000)return setMessage("Файл слишком большой.");
    try{
      const parsed=progressSchema.safeParse(JSON.parse(await file.text()));
      if(!parsed.success)return setMessage("Файл не соответствует формату резервной копии ХимЛаб.");
      if(atLimit)return setMessage("На устройстве достигнут лимит профилей.");
      add(parsed.data);setMessage("Резервная копия открыта в отдельном профиле.");
    }catch{setMessage("Не удалось прочитать JSON-файл.");}
  }
  return <>
    <PageIntro title="Мой прогресс" description="Завершённые уроки, результаты задач и достижения выбранного профиля." icon={UserRound}/>
    <p className="profile-lesson-link"><Link className="button outline" href="/work">{current.studentKey?"Личные задания и работы":"Подключить ученический аккаунт"}</Link></p>
    {!persisted&&<p className="notice error" role="status">Браузер не разрешает сохранять данные на устройстве. Можно скачать экспорт.</p>}
    <div className="profile-stats">
      <div className="panel"><BookOpen/><strong>{read.length}<small> / {lessons.length}</small></strong><span>Уроки</span></div>
      <div className="panel"><CheckCircle2/><strong>{solved}</strong><span>Решено</span></div>
      <div className="panel"><Award/><strong>{grades.length}</strong><span>Контрольные</span></div>
    </div>
    <div className="lab-columns profile-columns">
      <section className="panel form-panel"><h2>Профили на устройстве</h2><p>Используй псевдоним. Профили разделяют прогресс в этом браузере. Их может открыть любой, у кого есть доступ к нему.</p>
        <label>Текущий профиль<select value={current.id} disabled={!ready} onChange={event=>{switchTo(event.target.value);setKeyVisible(false);setMessage("");}}>{state.profiles.map(profile=><option value={profile.id} key={profile.id}>{profile.progress.alias}</option>)}</select></label>
        <form className="inline-form" onSubmit={event=>{event.preventDefault();if(alias.trim()){add(newProgress(alias.trim()));setAlias("");setKeyVisible(false);setMessage("Создан отдельный профиль.");}}}>
          <label>Псевдоним<input value={alias} maxLength={24} onChange={event=>setAlias(event.target.value)} placeholder="Например, Кварц"/></label>
          <button className="button outline" disabled={!alias.trim()||!ready||atLimit}>Добавить</button>
        </form>
        <button type="button" className="text-link danger" disabled={!ready||busy} onClick={()=>{if(window.confirm("Удалить этот профиль из данного браузера?")){remove(current.id);setKeyVisible(false);setMessage("Профиль удалён из браузера.");}}}>Удалить локальный профиль</button>
      </section>
      <section className="panel form-panel"><h2>Резервная копия</h2><p>Скачай файл или сохрани копию по секретному ключу. В облако загружается только выбранный профиль и его учебные результаты.</p>
        <div className="actions"><button type="button" className="button outline" onClick={()=>downloadFile("chemlab-progress.json",current.progress)} disabled={!ready}><Download size={17}/> Экспорт JSON</button><label className="button outline upload"><Upload size={17}/> Импорт JSON<input type="file" accept=".json,application/json" onChange={importFile} disabled={!ready||atLimit}/></label></div>
        <div className="actions"><button type="button" className="button primary" disabled={busy||!ready} onClick={()=>void withStatus(async()=>{const {key}=await api<{key:string}>({action:"save",key:current.backupKey,progress:current.progress});setBackupKey(current.id,key);setKeyVisible(true);setMessage("Копия сохранена. Запиши ключ в безопасном месте.");})}><ShieldCheck size={17}/>{current.backupKey?"Обновить копию":"Сохранить в облако"}</button>
          {current.backupKey&&<button className="text-link" onClick={()=>setKeyVisible(!keyVisible)}>{keyVisible?"Скрыть ключ":"Показать ключ"}</button>}</div>
        {keyVisible&&current.backupKey&&<label>Секретный ключ восстановления<input readOnly value={current.backupKey} onFocus={event=>event.target.select()}/></label>}
        <form className="inline-form" onSubmit={event=>{event.preventDefault();void withStatus(async()=>{const {progress}=await api<{progress:unknown}>({action:"restore",key:restore.trim()});const parsed=progressSchema.parse(progress);add(parsed,restore.trim());setRestore("");setMessage("Копия восстановлена в отдельном профиле.");});}}>
          <label>Восстановление по ключу<input spellCheck={false} autoComplete="off" value={restore} onChange={event=>setRestore(event.target.value)} placeholder="48 символов" maxLength={48}/></label>
          <button className="button outline" disabled={busy||restore.trim().length!==48||atLimit}>Восстановить</button>
        </form>
        {current.backupKey&&<button className="text-link danger" disabled={busy} onClick={()=>{if(window.confirm("Удалить облачную копию этого профиля?"))void withStatus(async()=>{await api({action:"delete",key:current.backupKey});setBackupKey(current.id);setKeyVisible(false);setMessage("Облачная копия удалена.");});}}>Удалить облачную копию</button>}
      </section>
    </div>
    {message&&<p role="status" className="notice">{message}</p>}
    <div className="lab-columns profile-columns">
      <section className="panel form-panel"><h2>Достижения</h2><ul className="achievements">
        {[[read.length>0,"Первое открытие","Завершить урок"],[solved>=5,"На верном пути","Решить 5 задач"],[exercises.some(ex=>ex.source&&attempts[ex.id]?.right),"Олимпиадный старт","Решить муниципальную задачу"],[grades.some(grade=>grade.correct===grade.total),"Точная работа","Сдать контрольную без ошибок"]].map(([earned,title,help])=><li key={String(title)} className={earned?"earned":""}><Award size={21}/><div><strong>{title}</strong><small>{help}</small></div></li>)}
      </ul><Link href="/practice?mode=errors" className="text-link">Повторить ошибки{errors ? ` (${errors})`:""}</Link></section>
      <section className="panel form-panel"><h2>Контрольные работы</h2>{grades.length?<div className="table-scroll"><table><thead><tr><th>Дата</th><th>Балл</th><th>Результат</th></tr></thead><tbody>{grades.map((grade,index)=><tr key={`${grade.date}-${index}`}><td>{new Date(grade.date).toLocaleDateString("ru-RU")}</td><td>{grade.correct} / {grade.total}</td><td>{Math.round(100*grade.correct/grade.total)}%</td></tr>)}</tbody></table></div>:<p>Результат появится после первой контрольной.</p>}
        <Link href="/practice?mode=test" className="text-link">Перейти к контрольной</Link>
        {!!readChapters.length&&<details className="disclosure"><summary>Книга · прочитано разделов {readChapters.length}</summary><ul>{readChapters.map(c=><li key={c.id}><Link href={c.href}>{c.title} · {c.edition}</Link></li>)}</ul></details>}
        {!!read.length&&<details className="disclosure"><summary>Изученные темы</summary><ul>{lessons.filter(lesson=>read.includes(lesson.id)).map(lesson=><li key={lesson.id}><Link href={`/course/${lesson.id}`}>{lesson.title}</Link></li>)}</ul></details>}
      </section>
    </div>
  </>;
}

const emptyProblem:CustomProblem={title:"",prompt:"",answer:"",kind:"words",hint:"",solution:""};
export function TeacherPage() {
  const {ready,teacherKey,saveTeacherKey}=useProgress();
  const [created,setCreated]=useState("");
  if(!ready)return <p role="status">Открываем кабинет преподавателя…</p>;
  return <TeacherWorkspace key={teacherKey} secret={teacherKey} created={!!created&&created===teacherKey} store={(key,fresh=false)=>{
    setCreated(fresh?key:"");saveTeacherKey(key);
  }}/>;
}
function TeacherWorkspace({secret,created,store}:{secret:string;created:boolean;store:(key:string,fresh?:boolean)=>void}) {
  const [typed,setTyped]=useState("");
  const [visible,setVisible]=useState(created);
  const [assignments,setAssignments]=useState<TeacherList>([]);
  const [students,setStudents]=useState<TeacherRosterEntry[]>([]);
  const [rosterPending,setRosterPending]=useState(!!secret);
  const [rosterError,setRosterError]=useState("");
  const rosterRequest=useRef(0);
  const [studentId,setStudentId]=useState("");
  const [reviewRefresh,setReviewRefresh]=useState(0);
  const [reviewMode,setReviewMode]=useState<"auto"|"written">("auto");
  const [title,setTitle]=useState("");
  const [builtIn,setBuiltIn]=useState<string[]>([]);
  const [option,setOption]=useState("");
  const [custom,setCustom]=useState<CustomProblem[]>([]);
  const [draft,setDraft]=useState(emptyProblem);
  const [status,setStatus]=useState(created?"Кабинет создан. Сохрани ключ для входа с другого устройства.":"");
  const [busy,setBusy]=useState(false);
  const reloadRoster=useCallback(async()=>{
    const version=++rosterRequest.current;
    setRosterPending(true);setRosterError("");
    try{
      const {result}=await schoolApi<{result:TeacherRosterEntry[]}>("student",{action:"teacher-list-students",key:secret});
      if(version===rosterRequest.current)setStudents(result);
    }catch(error){if(version===rosterRequest.current)setRosterError(errorText(error));}
    finally{if(version===rosterRequest.current)setRosterPending(false);}
  },[secret]);
  useEffect(()=>{
    if(!secret)return;
    void reloadRoster();
    let current=true;
    api<{assignments:TeacherList}>({action:"teacher-list",key:secret})
      .then(value=>{if(current)setAssignments(old=>[...new Map([...value.assignments,...old].map(item=>[item.code,item])).values()]);})
      .catch(error=>{if(current)setStatus(errorText(error));});
    return ()=>{current=false;rosterRequest.current++;};
  },[secret,reloadRoster]);
  function addToRoster(entry:TeacherRosterEntry){
    setStudents(old=>[...new Map([...old,entry].map(student=>[student.id,student])).values()]);
    void reloadRoster();
  }
  function removeFromRoster(id:string,removedAssignments:string[]){
    setStudents(old=>old.filter(student=>student.id!==id));
    setStudentId(old=>old===id?"":old);
    setAssignments(old=>old.filter(assignment=>!removedAssignments.includes(assignment.code)));
    setReviewRefresh(old=>old+1);
    void reloadRoster();
    void api<{assignments:TeacherList}>({action:"teacher-list",key:secret})
      .then(value=>setAssignments(value.assignments))
      .catch(error=>setStatus(errorText(error)));
  }
  async function act(work:()=>Promise<void>){
    setStatus("");setBusy(true);
    try{await work();}catch(error){setStatus(errorText(error));}finally{setBusy(false);}
  }
  function addProblem(){
    const parsed=customSchema.safeParse(draft);
    if(!parsed.success)return setStatus("Заполни название, условие, ответ и решение в пределах указанных длин.");
    if(reviewMode==="auto"&&(!parsed.data.solution||checkAnswer(customAnswerField(parsed.data),{value:parsed.data.answer})!=="correct"))return setStatus("Проверь запись формулы или минимальные коэффициенты уравнения.");
    if(custom.length>=10)return setStatus("В одном варианте можно добавить до 10 собственных заданий.");
    setCustom([...custom,parsed.data]);setDraft(emptyProblem);setStatus("Собственное задание добавлено в черновик.");
  }
  const available=exercises.filter(exercise=>!builtIn.includes(exercise.id)&&(reviewMode==="written"||!exercise.writtenOnly));
  function create(){
    const parsed=assignmentSchema.safeParse({title,builtIn,custom,reviewMode});
    if(!parsed.success)return setStatus("Укажи название и добавь хотя бы одну задачу.");
    void act(async()=>{
      await api({action:"assign",key:secret,assignment:parsed.data,studentId:studentId||undefined});
      setTitle("");setBuiltIn([]);setCustom([]);
      setStatus(studentId?"Вариант появился в личном кабинете ученика.":"Вариант опубликован по закрытой ссылке.");
      setAssignments((await api<{assignments:TeacherList}>({action:"teacher-list",key:secret})).assignments);
    });
  }
  return <>
    <PageIntro title="Преподавательский кабинет" description="Ученики, их прогресс, личные варианты и письменные работы в одном кабинете." icon={GraduationCap}/>
    {status&&<p className="notice" role="status">{status}</p>}
    {!secret?<section className="panel form-panel calculate-panel"><h2>Вход в кабинет</h2><p>Секретный ключ действует как пароль. Он открывает только твоих учеников, их прогресс и работы.</p>
      <button className="button primary" disabled={busy} onClick={()=>void act(async()=>{store((await api<{key:string}>({action:"teacher"})).key,true);})}><KeyRound size={18}/> Создать кабинет</button>
      <form className="inline-form" onSubmit={event=>{event.preventDefault();void act(async()=>{await api({action:"teacher-list",key:typed.trim()});store(typed.trim());setTyped("");});}}>
        <label>Секретный ключ<input value={typed} onChange={event=>setTyped(event.target.value)} maxLength={48} spellCheck={false} type="password" autoComplete="off"/></label><button className="button outline" disabled={busy||typed.trim().length!==48}>Войти</button>
      </form>
    </section>:<>
      <section className="panel form-panel teacher-key"><div className="section-heading"><div><h2>Доступ к кабинету</h2><p>Храни ключ отдельно от ссылок на варианты.</p></div><div className="actions"><button className="button outline" onClick={()=>setVisible(!visible)}>{visible?"Скрыть ключ":"Показать ключ"}</button><button className="button outline" onClick={()=>{store("");}}>Сменить ключ или выйти</button></div></div>
        {visible&&<label>Секретный ключ<input readOnly value={secret} onFocus={event=>event.target.select()}/></label>}
      </section>
      <div className="actions"><Link className="button outline" href="/book"><BookOpen size={18}/>Открыть «Неоргу»</Link></div>
      <TeacherStudents key={secret} secret={secret} students={students} onChange={addToRoster} onRemoved={removeFromRoster} pending={rosterPending} loadError={rosterError} reload={()=>void reloadRoster()} onAssign={id=>{setStudentId(id);document.getElementById("new-assignment")?.scrollIntoView();}}/>
      <TeacherWrittenWork key={secret} secret={secret} refreshVersion={reviewRefresh}/>
      <div className="lab-columns profile-columns section" id="new-assignment">
        <section className="panel form-panel"><h2>Новый вариант</h2>
          <label>Кому назначить<select value={studentId} onChange={event=>setStudentId(event.target.value)}><option value="">Тем, у кого есть ссылка</option>{students.map(student=><option key={student.id} value={student.id}>{student.alias}</option>)}</select></label>
          <label>Как проверять<select value={reviewMode} onChange={event=>{setReviewMode(event.target.value as "auto"|"written");setOption("");}}><option value="auto">Автоматически</option><option value="written">По фото или PDF</option></select></label>
          <label>Название варианта<input maxLength={100} value={title} onChange={event=>setTitle(event.target.value)} placeholder="Например, растворы · вариант 1"/></label>
          <div className="inline-form"><label>Из банка<select value={option} onChange={event=>setOption(event.target.value)}><option value="">Выбери задачу</option>{[
            ["Полные варианты ВсОШ",available.filter(ex=>paperKey(ex.id))],
            ["Длинные архивные задачи",available.filter(ex=>ex.writtenOnly&&!paperKey(ex.id))],
            ["Тетрадь ХимЛаб 05",available.filter(ex=>ex.workbook)],
            ["Остальной банк",available.filter(ex=>!ex.writtenOnly&&!ex.workbook)],
          ].map(([label,group])=>typeof label==="string"&&Array.isArray(group)&&group.length?<optgroup key={label} label={label}>{group.map(ex=><option value={ex.id} key={ex.id}>{ex.title}</option>)}</optgroup>:null)}</select></label>
            <button className="button outline" disabled={!option||builtIn.length>=20} onClick={()=>{setBuiltIn([...builtIn,option]);setOption("");}}>Добавить</button></div>
          <ul className="draft-list">{builtIn.map(id=><li key={id}>{exercises.find(item=>item.id===id)?.title}<button aria-label={`Убрать задачу ${exercises.find(item=>item.id===id)?.title}`} className="text-link" onClick={()=>setBuiltIn(builtIn.filter(item=>item!==id))}>Убрать</button></li>)}
            {custom.map((problem,index)=><li key={index}>{problem.title}<button aria-label={`Убрать задачу ${problem.title}`} className="text-link" onClick={()=>setCustom(custom.filter((_,offset)=>offset!==index))}>Убрать</button></li>)}</ul>
          <button className="button primary" disabled={busy||!title.trim()||!builtIn.length&&!custom.length} onClick={create}>Создать вариант</button>
        </section>
        <section className="panel form-panel"><h2>Своя задача</h2><p>{reviewMode==="written"?"Опиши, какие пункты нужно оформить письменно. Разбор можно добавить для выдачи после проверки.":"Для формул важен регистр символов, для уравнений — минимальные коэффициенты."}</p>
          <form onSubmit={event=>{event.preventDefault();addProblem();}}>
          <label>Название задачи<input maxLength={100} value={draft.title} onChange={event=>setDraft({...draft,title:event.target.value})}/></label>
          <label>Условие<textarea maxLength={1200} value={draft.prompt} onChange={event=>setDraft({...draft,prompt:event.target.value})}/></label>
          {reviewMode==="auto"&&<><label>Тип ответа<select value={draft.kind} onChange={event=>setDraft({...draft,kind:event.target.value as CustomProblem["kind"]})}><option value="words">Короткий текст</option><option value="formula">Химическая формула</option><option value="equation">Химическое уравнение</option></select></label>
          <label>Верный ответ<input maxLength={160} value={draft.answer} onChange={event=>setDraft({...draft,answer:event.target.value})}/></label></>}
          <label>Решение<textarea maxLength={1400} value={draft.solution} onChange={event=>setDraft({...draft,solution:event.target.value})}/></label>
          <button className="button outline">Добавить свою задачу</button></form>
        </section>
      </div>
      <section className="section"><div className="section-heading"><h2>Отправленные результаты</h2><button className="button outline" disabled={busy} onClick={()=>void act(async()=>{setAssignments((await api<{assignments:TeacherList}>({action:"teacher-list",key:secret})).assignments);setStatus("Результаты обновлены.");})}>Обновить</button></div>
        {assignments.length ? assignments.map(item=><div className="panel form-panel assignment-card" key={item.code}><h3>{item.title}</h3>
          <div className="actions"><Link href={`/assignment/${item.code}`} className="text-link">Открыть вариант</Link><button className="button outline" onClick={()=>void act(async()=>{await navigator.clipboard.writeText(`${location.origin}/assignment/${item.code}`);setStatus("Ссылка скопирована.");})}>Скопировать ссылку</button></div>
          {item.results.length?<div className="table-scroll"><table><thead><tr><th>Псевдоним</th><th>Результат</th><th>Дата</th></tr></thead><tbody>{item.results.map((result,index)=><tr key={index}><td>{result.alias}</td><td>{result.correct} / {result.total}</td><td>{new Date(result.created_at).toLocaleDateString("ru-RU")}</td></tr>)}</tbody></table></div>:<p>По этому варианту ещё нет результатов.</p>}
        </div>) : <p className="panel empty">После создания здесь появится ссылка на вариант и результаты.</p>}
      </section>
    </>}
  </>;
}

type Review = {correct:number;total:number;review:{title:string;correct:boolean;solution:string[];error:string}[]};
export function AssignmentPage({code}:{code:string}) {
  const {current,ready,role,selectRole}=useProgress();
  const [assignment,setAssignment]=useState<SharedAssignment>();
  const [error,setError]=useState("");
  const [answers,setAnswers]=useState<AnswerInput[][]>([]);
  const [alias,setAlias]=useState("");
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<Review>();
  useEffect(()=>{if(!ready||role==="teacher")return;let active=true;setError("");setAssignment(undefined);
    api<{assignment:SharedAssignment}>({action:"open",code,studentKey:current.studentKey}).then(value=>{if(active)setAssignment(value.assignment);})
      .catch(reason=>{if(active)setError(errorText(reason));});return()=>{active=false;};
  },[code,current.studentKey,ready,role]);
  async function submit() {
    setBusy(true);setError("");
    try{
      const payload=assignment!.problems.map((problem,i)=>problem.fields.map((_,j)=>answers[i]?.[j] ?? {value:""}));
      setResult(await api<Review>({action:"submit",code,studentKey:current.studentKey,alias:alias.trim()||current.progress.alias,answers:payload}));
    }catch(reason){setError(errorText(reason));}finally{setBusy(false);}
  }
  if(ready&&role==="teacher")return <div className="reading"><PageIntro title="Вариант для ученика" description="Сейчас открыт кабинет преподавателя. Отправленные ответы будут записаны от имени ученика, которого ты выберешь."/>
    <Link className="button outline" href="/accounts">Выбрать кабинет</Link>{" "}
    <button className="button primary" onClick={()=>selectRole("student")}>Открыть вариант как ученик</button></div>;
  return <div className="reading"><PageIntro title={assignment?.title ?? "Вариант преподавателя"} description={assignment?.reviewMode==="written"?"Решение на бумаге с проверкой преподавателем.":"Результат и псевдоним будут видны владельцу варианта после отправки."} icon={GraduationCap}/>
    {error&&<p className="notice error" role="status">{error} {!current.studentKey&&<Link className="text-link" href="/work">Ученический вход</Link>}</p>}
    {!assignment&&!error&&<p role="status">Загружаем вариант…</p>}
    {result&&<p className="notice good" role="status">Отправлено. Верных ответов: {result.correct} из {result.total}.</p>}
    {assignment?.reviewMode==="written"&&<div className="work-stack">
      <div className="notice">Оформи ход решения на бумаге. Авторский разбор откроется после проверки преподавателем.</div>
      {assignment.problems.map((problem,index)=><section className="panel form-panel" key={problem.id}><h2>{index+1}. {problem.title}</h2><p className="multiline">{problem.prompt}</p><PaperDocument exerciseId={problem.id}/></section>)}
      <WrittenSubmission code={code}/>
    </div>}
    {assignment?.reviewMode==="auto"&&<form className="variant" onSubmit={event=>{event.preventDefault();if(!result)void submit();}}>
      {assignment.problems.map((problem,index)=><section className="panel form-panel" key={problem.id}><h2>{index+1}. {problem.title}</h2><p>{problem.prompt}</p>
        <div className="answer-grid">{problem.fields.map((field,j)=><FieldInput key={j} field={field} id={`shared-${index}-${j}`} value={answers[index]?.[j]} disabled={!!result} onChange={next=>setAnswers(previous=>{const copy=[...previous];copy[index]=[...(copy[index]??[])];copy[index][j]=next;return copy;})}/>)}</div>
        {result&&<details className="disclosure"><summary>{result.review[index].correct?"Верно. Смотреть решение":"Есть ошибка. Что перепроверить"}</summary><ol>{result.review[index].solution.map((step,j)=><li key={j}>{step}</li>)}</ol><p>{result.review[index].error}</p></details>}
      </section>)}
      {!result&&<div className="panel form-panel"><label>Псевдоним для преподавателя<input value={alias} onChange={event=>setAlias(event.target.value)} maxLength={24} placeholder={current.progress.alias}/></label><button className="button primary" disabled={busy}>Отправить ответы</button></div>}
    </form>}
  </div>;
}
