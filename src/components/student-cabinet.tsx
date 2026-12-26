"use client";

import Link from "next/link";
import { ClipboardCheck, Download, FileUp, KeyRound, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { bookRead, lessonReads } from "../content/book";
import { lessons, lessonById } from "../content/lessons";
import { newProgress } from "../lib/progress";
import { schoolApi, schoolError } from "../lib/school-client";
import type { StudentHome, TeacherRosterEntry, TeacherStudent } from "../lib/student";
import { publicExerciseById } from "../lib/task-index";
import { maxWorkBytes, maxWorkFiles, type WorkFile, type WorkUpload, type WrittenWork } from "../lib/written-work";
import { TeacherProgress } from "./teacher-progress";
import { useProgress } from "./progress-context";
import { PageIntro } from "./ui";

function ReviewSteps({steps}:{steps:string[]}) {
  return <ol>{steps.map((step,index)=>{
    const official=/^https:\/\/(?:vos\.olimpiada\.ru\/upload\/files\/Arhive_tasks|reg\.storage\.yandexcloud\.net\/public\/olymp_tasks|zsfond\.ru\/wp-content\/uploads)\/[\w/-]+\.pdf$/.test(step);
    return <li key={index}>{official?<a className="text-link" href={step} target="_blank" rel="noreferrer">Официальные ответы и критерии (PDF)</a>:step}</li>;
  })}</ol>;
}

type PreparedFile=WorkUpload&{bytes:number};
const imageTypes=["image/jpeg","image/png","image/webp"];
function encodeBytes(bytes:Uint8Array) {
  let binary="";
  for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
  return btoa(binary);
}
async function prepareFile(file:File,index:number,side:"student"|"teacher"):Promise<PreparedFile> {
  const title=side==="student"?"Решение":"Проверка";
  let blob:Blob=file;
  let mime:WorkUpload["mime"];
  if(file.type==="application/pdf" || (!file.type&&/\.pdf$/i.test(file.name))){
    mime="application/pdf";
  }else if(imageTypes.includes(file.type)||(!file.type&&/\.(jpe?g|png|webp)$/i.test(file.name))){
    if(file.size>28*1024*1024)throw new Error("Сними страницу отдельно или выбери фотографию меньшего размера.");
    mime="image/jpeg";
    let bitmap:ImageBitmap;
    try{bitmap=await createImageBitmap(file);}catch{throw new Error("Фото не удалось прочитать. Попробуй JPG, PNG или WebP.");}
    try{
      const scale=Math.min(1,1800/Math.max(bitmap.width,bitmap.height));
      const canvas=document.createElement("canvas");
      canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
      const context=canvas.getContext("2d");
      if(!context)throw new Error("Браузер не смог обработать фотографию.");
      context.fillStyle="#fff";context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height);
      const jpeg=async(quality:number)=>new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
      const first=await jpeg(0.78);
      if(!first)throw new Error("Не удалось подготовить фотографию.");
      blob=first;
      if(blob.size>430_000)blob=await jpeg(0.58)??first;
    }finally{bitmap.close();}
  }else{
    throw new Error("Выбери фото JPG, PNG, WebP или PDF.");
  }
  if(blob.size>maxWorkBytes)throw new Error("Файл должен занимать до 2 МБ.");
  const name=`${title}-${index+1}.${mime==="application/pdf"?"pdf":"jpg"}`;
  return {name,mime,data:encodeBytes(new Uint8Array(await blob.arrayBuffer())),bytes:blob.size};
}

export function WorkUploadField({side,files,onChange,disabled}:{side:"student"|"teacher";files:PreparedFile[];onChange:(files:PreparedFile[])=>void;disabled:boolean}) {
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function pick(list:FileList|null){
    if(!list?.length)return;
    const source=Array.from(list);
    setMessage("");
    if(files.length+source.length>maxWorkFiles){setMessage("Можно прикрепить до четырёх страниц или файлов.");return;}
    setBusy(true);
    try{
      const uploaded=await Promise.all(source.map((file,index)=>prepareFile(file,index,side)));
      const combined=[...files,...uploaded];
      if(combined.reduce((sum,file)=>sum+file.bytes,0)>maxWorkBytes)throw new Error("Суммарный размер файлов — до 2 МБ. Уменьши PDF или раздели страницы.");
      onChange(combined.map((file,index)=>({...file,name:`${side==="student"?"Решение":"Проверка"}-${index+1}.${file.mime==="application/pdf"?"pdf":"jpg"}`})));
    }catch(error){setMessage(schoolError(error));}finally{setBusy(false);}
  }
  const input=(camera:boolean)=><input type="file" aria-label={camera?"Сфотографировать страницу":"Выбрать файлы"}
    accept={camera?"image/*":"image/jpeg,image/png,image/webp,application/pdf"}
    capture={camera?"environment":undefined} multiple={!camera} disabled={disabled||busy||files.length>=maxWorkFiles}
    onChange={event=>{void pick(event.target.files);event.target.value="";}}/>;
  return <div className="work-file-picker"><div className="actions">
    <label className="button outline upload"><FileUp size={17}/> Выбрать файлы{input(false)}</label>
    {side==="student"&&<label className="button outline upload camera-upload">Сфотографировать страницу{input(true)}</label>}
  </div>
    <p className="muted">{busy?"Подготавливаем фото…":"До 4 файлов и 2 МБ всего. Фото сжимаются автоматически, PDF загружается как есть."}</p>
    {!!files.length&&<ul className="draft-list">{files.map((file,index)=><li key={index}><span>{file.name} · {Math.ceil(file.bytes/1024)} КБ</span>
      <button type="button" className="icon-button" disabled={disabled||busy} aria-label={`Убрать ${file.name}`} onClick={()=>onChange(files.filter((_,position)=>position!==index))}><X size={17}/></button></li>)}</ul>}
    {message&&<p role="status" className="notice error">{message}</p>}
  </div>;
}

function Downloads({files,role,secret}:{files:WorkFile[];role:"student"|"teacher";secret:string}) {
  const [error,setError]=useState("");
  const [busy,setBusy]=useState<string>();
  async function download(file:WorkFile) {
    setBusy(file.id);setError("");
    try{
      const response=await fetch("/api/work",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:`${role}-file`,key:secret,file:file.id}),cache:"no-store"});
      if(!response.ok){const body=await response.json();throw new Error(body.error??"Не удалось скачать файл.");}
      const url=URL.createObjectURL(await response.blob());
      const a=document.createElement("a");
      a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),2000);
    }catch(reason){setError(schoolError(reason));}finally{setBusy(undefined);}
  }
  return <div className="work-files"><div className="actions">{files.map(file=><button type="button" className="button outline" key={file.id} disabled={!!busy} onClick={()=>void download(file)}><Download size={16}/> {file.name}</button>)}</div>
    {error&&<p role="status" className="notice error">{error}</p>}</div>;
}
const formatDate=(date:string)=>new Date(date).toLocaleDateString("ru-RU");

export function WrittenSubmission(target:{code:string}|{exercise:string}) {
  const {current,role,ready}=useProgress();
  const [files,setFiles]=useState<PreparedFile[]>([]);
  const [sent,setSent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const requestId=useRef<string>(undefined);
  async function send(){
    setBusy(true);setStatus("");
    try{
      requestId.current??=crypto.randomUUID();
      await schoolApi("work",{action:"exercise" in target?"send-bank":"send",key:current.studentKey,id:requestId.current,files,...target});
      setSent(true);setFiles([]);
    }catch(reason){setStatus(schoolError(reason));}finally{setBusy(false);}
  }
  if(sent)return <div className="panel form-panel"><p className="notice good" role="status">Работа отправлена. Отметка о проверке появится в ученическом кабинете.</p><Link className="button outline" href="/work">Открыть мои работы</Link></div>;
  if(!ready)return <p role="status">Открываем данные кабинета…</p>;
  if(!current.studentKey)return <div className="notice"><p>Для отправки фото открой ученический кабинет. Текст задачи доступен прямо здесь.</p><Link className="text-link" href={role==="teacher"?"/accounts":"/work"}>{role==="teacher"?"Выбрать ученика":"Открыть ученический кабинет"}</Link></div>;
  return <form className="panel form-panel" onSubmit={event=>{event.preventDefault();void send();}}>
    <h2>Приложи своё решение</h2>
    <p>Подпиши номера частей, покажи ход вычислений и ответ. Сфотографируй страницы по порядку. Фото и результаты будут доступны тебе и преподавателю.</p>
    <WorkUploadField side="student" files={files} onChange={setFiles} disabled={busy}/>
    {status&&<p role="status" className="notice error">{status}</p>}
    <button className="button primary" disabled={!files.length||busy}>{busy?"Отправляем…":"Отправить письменную работу"}</button>
  </form>;
}

export function StudentCabinet() {
  const {current,state,ready,add,switchTo,setStudentAccount}=useProgress();
  const [typed,setTyped]=useState("");
  const [wantImport,setWantImport]=useState(false);
  const [home,setHome]=useState<StudentHome>();
  const [works,setWorks]=useState<WrittenWork[]>([]);
  const [alias,setAlias]=useState("");
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const key=current.studentKey;
  async function refresh(access:string) {
    return Promise.all([
      schoolApi<{result:StudentHome}>("student",{action:"student-home",key:access}),
      schoolApi<{works:WrittenWork[]}>("work",{action:"student-list",key:access}),
    ]);
  }
  useEffect(()=>{
    if(!key)return;
    let active=true;
    refresh(key).then(([student,work])=>{if(active){setHome(student.result);setAlias(student.result.alias);setWorks(work.works);}})
      .catch(reason=>{if(active)setStatus(schoolError(reason));});
    return()=>{active=false;};
  },[key]);
  async function enter(){
    setBusy(true);setStatus("");
    const access=typed.trim().toLowerCase();
    try{
      const existing=state.profiles.find(profile=>profile.studentKey===access);
      if(!existing&&state.profiles.length>=12)throw new Error("Освободи место в списке локальных профилей.");
      let {result}=await schoolApi<{result:StudentHome}>("student",{action:"student-home",key:access});
      if(wantImport){
        await schoolApi("student",{action:"student-import",key:access,progress:current.progress});
        result=(await schoolApi<{result:StudentHome}>("student",{action:"student-home",key:access})).result;
      }
      if(existing)switchTo(existing.id);
      else add({...newProgress(result.alias),read:result.read,attempts:result.attempts,grades:wantImport?current.progress.grades:[]},undefined,access);
      setTyped("");setStatus("");
    }catch(reason){setStatus(schoolError(reason));}finally{setBusy(false);}
  }
  async function perform(task:()=>Promise<void>){
    setBusy(true);setStatus("");
    try{await task();}catch(reason){setStatus(schoolError(reason));}finally{setBusy(false);}
  }
  return <div className="reading">
    <PageIntro title="Ученический кабинет" description="Личные задания, письменные работы и ответы преподавателя." icon={UserRound}/>
    {status&&<p role="status" className="notice">{status}</p>}
    {!key?<section className="panel form-panel calculate-panel"><h2>Войти по ключу</h2><p>Ключ выдаёт преподаватель. После входа отмеченные уроки и проверенные попытки будут видны в его кабинете.</p>
      <form onSubmit={event=>{event.preventDefault();void enter();}}>
        <label>Ученический ключ<input type="password" autoComplete="off" maxLength={48} value={typed} onChange={event=>setTyped(event.target.value)}/></label>
        {!!(current.progress.read.length||Object.keys(current.progress.attempts).length)&&<label className="check-label"><input type="checkbox" checked={wantImport} onChange={event=>setWantImport(event.target.checked)}/> Перенести текущий локальный прогресс при первом входе</label>}
        <button className="button primary" disabled={busy||!ready||typed.trim().length!==48}><KeyRound size={17}/> Войти</button>
      </form></section> : <>
      <section className="panel form-panel">
        <div className="section-heading"><h2>{home?.alias??current.progress.alias}</h2><div className="actions">
          <button type="button" className="button outline" disabled={busy} onClick={()=>void perform(async()=>{const [student,work]=await refresh(key);setHome(student.result);setAlias(student.result.alias);setWorks(work.works);})}>Обновить</button>
          <button type="button" className="button outline" onClick={()=>{setStudentAccount(current.id);setHome(undefined);setWorks([]);setAlias("");setStatus("Выход выполнен на этом устройстве.");}}>Выйти из кабинета ученика</button>
        </div></div>
        <form className="inline-form" onSubmit={event=>{event.preventDefault();void perform(async()=>{
          await schoolApi("student",{action:"student-name",key,alias:alias.trim()});
          const {result}=await schoolApi<{result:StudentHome}>("student",{action:"student-home",key});
          setHome(result);setStudentAccount(current.id,key,result);setStatus("Псевдоним обновлён.");
        });}}><label>Псевдоним<input maxLength={24} value={alias} onChange={event=>setAlias(event.target.value)}/></label><button className="button outline" disabled={busy||!alias.trim()}>Сохранить</button></form>
        <div className="actions"><Link className="button primary" href="/course">Теория по разделам</Link><Link className="button outline" href="/practice">Все задачи</Link><Link className="button outline" href="/olympiad">Олимпиадные комплекты</Link><Link className="text-link" href="/profile">Мой прогресс</Link></div>
        <p>Открой любую тему и решай задачи сразу. Фото письменного решения можно сдать из карточки задачи.</p>
        <ProgressSharing secret={key} connected={home?.connectedTeachers??0} onRevoked={()=>setHome(old=>old?{...old,connectedTeachers:0}:old)}/>
      </section>
      <section className="section"><div className="section-heading"><h2>Назначено тебе</h2></div>
        {!home?.assignments.length?<p className="panel empty">Здесь появятся варианты преподавателя.</p>:
          <div className="work-stack">{home.assignments.map(assignment=><article className="panel form-panel" key={assignment.code}><h3>{assignment.title}</h3>
            <p>{assignment.written?(assignment.submitted?"Фотографии отправлены":"Письменное решение"):(assignment.submitted?"Ответы отправлены":"Автоматическая проверка")}</p>
            {assignment.submitted?(assignment.written?<a className="text-link" href="#submitted">К отправленным работам</a>:<strong>Результат · {assignment.score} из {assignment.maxScore}</strong>):<Link className="button primary" href={`/assignment/${assignment.code}`}>Открыть вариант</Link>}
          </article>)}</div>}
      </section>
      <section className="section" id="submitted"><div className="section-heading"><h2>Письменные работы</h2></div>
        {!works.length?<p className="panel empty">Отправленных письменных работ пока нет.</p>:<div className="work-stack">{works.map(work=><article className="panel form-panel" key={work.id}>
          <div className="section-heading"><div><h3>{work.title}</h3><p>Отправлено {formatDate(work.createdAt)}</p></div><span className={`level ${work.reviewedAt?"base":"challenge"}`}>{work.reviewedAt?"Проверено":"На проверке"}</span></div>
          <Downloads files={work.files.filter(file=>file.side==="student")} role="student" secret={key}/>
          {work.reviewedAt?<div className="work-stack">
            {work.score!==null&&<strong>Баллы · {work.score} из {work.maxScore}</strong>}
            {work.feedback&&<div className="notice good multiline"><strong>Комментарий преподавателя</strong><p>{work.feedback}</p></div>}
            <Downloads files={work.files.filter(file=>file.side==="teacher")} role="student" secret={key}/>
            {!!work.solutions?.length&&<details className="disclosure"><summary>Авторский разбор</summary>{work.solutions.map((item,index)=><div key={index}><h3>{item.title}</h3><ReviewSteps steps={item.steps}/></div>)}</details>}
          </div>:<button className="text-link danger" type="button" disabled={busy} onClick={()=>{if(window.confirm("Отозвать работу? Прикреплённые страницы будут удалены."))void perform(async()=>{
            await schoolApi("work",{action:"withdraw",key,id:work.id});
            const [student,next]=await refresh(key);setHome(student.result);setWorks(next.works);
          });}}>Отозвать работу</button>}
        </article>)}</div>}
      </section>
    </>}
  </div>;
}

function ProgressSharing({secret,connected,onRevoked}:{secret:string;connected:number;onRevoked:()=>void}) {
  const [invite,setInvite]=useState("");
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  async function share(revoke=false) {
    setBusy(true);setMessage("");
    try {
      const result=await schoolApi<{key?:string}>("student",{action:revoke?"revoke-progress":"share-progress",key:secret});
      setInvite(result.key??"");
      if(revoke){onRevoked();setMessage("Дополнительный доступ к прогрессу отозван.");}
    } catch (reason) {setMessage(schoolError(reason));}
    finally {setBusy(false);}
  }
  return <details className="disclosure" id="share-progress"><summary>Подключить преподавателя к моему прогрессу</summary>
    <p>Код действует 30 минут и используется один раз. Он открывает преподавателю историю чтения и попыток. Ему же будут приходить новые работы из банка. Ранее отправленные работы доступны преподавателю, который их получил.</p>
    <div className="actions">
      <button className="button outline" type="button" disabled={busy} onClick={()=>void share()}>Получить код подключения</button>
      {(connected>0||invite)&&<button className="text-link" type="button" disabled={busy} onClick={()=>{if(window.confirm("Отозвать дополнительные доступы и действующий код?"))void share(true);}}>Отозвать дополнительные доступы</button>}
    </div>
    {invite&&<label>Одноразовый код подключения<input readOnly value={invite} onFocus={event=>event.target.select()}/></label>}
    {connected>0&&<p>Дополнительных преподавателей с доступом · {connected}</p>}
    {message&&<p className="notice" role="status">{message}</p>}
  </details>;
}

type TeacherStudentsProps={
  secret:string;students:TeacherRosterEntry[];
  onChange:(entry:TeacherRosterEntry)=>void;
  onRemoved:(id:string,removedAssignments:string[])=>void;
  onAssign:(id:string)=>void;pending:boolean;loadError:string;reload:()=>void;
};
const shortProfileId=(id:string)=>id.slice(0,6).toUpperCase();
export function TeacherStudents({secret,students,onChange,onRemoved,onAssign,pending,loadError,reload}:TeacherStudentsProps) {
  const [alias,setAlias]=useState("");
  const [newKey,setNewKey]=useState("");
  const [connectCode,setConnectCode]=useState("");
  const [recoveryKey,setRecoveryKey]=useState("");
  const [active,setActive]=useState<TeacherStudent>();
  const [confirmRemoval,setConfirmRemoval]=useState(false);
  const [note,setNote]=useState("");
  const [onlyErrors,setOnlyErrors]=useState(true);
  const [historyExercise,setHistoryExercise]=useState("");
  const historyHeading=useRef<HTMLHeadingElement>(null);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  async function perform(task:()=>Promise<void>){
    setBusy(true);setStatus("");
    try{await task();}catch(reason){setStatus(schoolError(reason));}finally{setBusy(false);}
  }
  async function view(id:string){
    const {result}=await schoolApi<{result:TeacherStudent}>("student",{action:"teacher-student",key:secret,studentId:id});
    setActive(result);setNote(result.note);setConfirmRemoval(false);setHistoryExercise("");
  }
  async function connect(recovery:boolean){
    const access=recovery?{action:"recover-progress",studentKey:recoveryKey.trim().toLowerCase()}:{action:"connect-progress",code:connectCode.trim().toLowerCase()};
    const {result}=await schoolApi<{result:TeacherRosterEntry}>("student",{...access,key:secret});
    onChange(result);setConnectCode("");setRecoveryKey("");
    setStatus(`${result.alias} добавлен в список. История обучения доступна.`);
    await view(result.id);
  }
  async function removeStudent(profile:TeacherStudent) {
    if(profile.owned&&profile.activity===null)return;
    const {result}=await schoolApi<{result:true|{removedAssignments:string[]}}>("student",profile.owned
      ? {action:"teacher-delete-student",key:secret,studentId:profile.id,alias:profile.alias,activity:profile.activity}
      : {action:"teacher-disconnect-student",key:secret,studentId:profile.id});
    setActive(undefined);setConfirmRemoval(false);
    onRemoved(profile.id,result===true?[]:result.removedAssignments);
    setStatus(profile.owned?"Профиль удалён.":"Подключение отключено. Профиль ученика сохранён.");
  }
  const visibleHistory=active?.history.filter(attempt=>(!onlyErrors||!attempt.correct)&&(!historyExercise||attempt.exercise===historyExercise))??[];
  return <section className="panel form-panel section" aria-label="Ученики">
    <div className="section-heading"><div><h2>Ученики</h2><p>Открой историю чтения и попыток каждого ученика.</p></div><button className="button outline" type="button" disabled={pending} onClick={reload}>Обновить список учеников</button></div>
    {pending&&<p role="status">Загружаем список…</p>}
    {loadError&&<p className="notice error" role="alert">{loadError}</p>}
    {!pending&&!loadError&&!students.length&&<p>У этого ключа преподавателя пока нет учеников. Если у тебя есть прежний преподавательский ключ, войди с ним. Связать существующего ученика можно ниже.</p>}
    <details className="disclosure" id="connect-pupil" open={!pending&&!loadError&&!students.length?true:undefined}>
      <summary>Подключить существующего ученика</summary>
      <p>Введи старый ключ ученика, чтобы вернуть прежний аккаунт с его историей. Новые работы из банка будут приходить в этот кабинет.</p>
      <form className="inline-form" onSubmit={event=>{event.preventDefault();void perform(()=>connect(true));}}>
        <label>Прежний ключ ученика<input value={recoveryKey} onChange={event=>setRecoveryKey(event.target.value)} autoComplete="off" spellCheck={false} type="password" maxLength={48}/></label>
        <button className="button primary" disabled={busy||!/^[a-f0-9]{48}$/i.test(recoveryKey.trim())}>Восстановить по ключу</button>
      </form>
      <p>Ученик также может создать одноразовый код в своём кабинете и передать его тебе.</p>
      <div className="actions"><Link className="text-link" href="/work#share-progress" target="_blank" rel="noopener">Открыть кабинет ученика в новой вкладке</Link></div>
      <form className="inline-form" onSubmit={event=>{event.preventDefault();void perform(()=>connect(false));}}>
        <label>Одноразовый код ученика<input value={connectCode} onChange={event=>setConnectCode(event.target.value)} autoComplete="off" spellCheck={false} type="password" maxLength={48}/></label>
        <button className="button outline" disabled={busy||!/^[a-f0-9]{48}$/i.test(connectCode.trim())}>Подключить по коду</button>
      </form>
    </details>
    <form className="inline-form" onSubmit={event=>{event.preventDefault();void perform(async()=>{
      const entry=await schoolApi<{result:TeacherRosterEntry;key:string}>("student",{action:"teacher-add-student",key:secret,alias:alias.trim()});
      setNewKey(entry.key);onChange(entry.result);setAlias("");setStatus("Аккаунт создан. Передай ученику его ключ.");
    });}}>
      <label>Псевдоним нового ученика<input value={alias} maxLength={24} onChange={event=>setAlias(event.target.value)} placeholder="Например, Андрюша"/></label>
      <button className="button primary" disabled={busy||!alias.trim()}>Создать нового ученика</button>
    </form>
    {newKey&&<div className="notice"><label>Ключ ученика<input readOnly value={newKey} onFocus={event=>event.target.select()}/></label><div className="actions"><button type="button" className="button outline" onClick={()=>void perform(async()=>{await navigator.clipboard.writeText(newKey);setStatus("Ключ скопирован.");})}>Скопировать ключ</button><button type="button" className="text-link" onClick={()=>setNewKey("")}>Скрыть ключ</button></div></div>}
    {status&&<p role="status" className="notice">{status}</p>}
    {!!students.length&&<div className="actions pupil-roster">{students.map(student=>{
      const duplicate=students.some(other=>other.id!==student.id&&other.alias===student.alias);
      return <button type="button" className={`button ${active?.id===student.id?"primary":"outline"}`} key={student.id} disabled={busy}
        aria-pressed={active?.id===student.id} onClick={()=>void perform(()=>view(student.id))}>
        <span>{student.alias}</span>
        {duplicate&&<small>{formatDate(student.createdAt)} · {shortProfileId(student.id)}{student.owned?"":" · подключён"}</small>}
      </button>;
    })}</div>}
    {active&&<div className="work-stack">
      <div className="section-heading">
        <div><h3>{active.alias}</h3><p>Профиль {shortProfileId(active.id)} · создан {formatDate(active.createdAt)}{active.owned?"":" · подключён"}</p></div>
        <div className="actions">
          <button type="button" className="button outline" disabled={busy} onClick={()=>void perform(()=>view(active.id))}>Обновить прогресс</button>
          <button type="button" className="button outline" onClick={()=>onAssign(active.id)}>Назначить лично</button>
        </div>
      </div>
      <p>Прочитано уроков · {lessonReads(active.read).length} из {lessons.length}. Решено задач · {Object.values(active.attempts).filter(item=>item.right).length}. Попыток · {Object.values(active.attempts).reduce((total,attempt)=>total+attempt.count,0)}.</p>
      <details className="disclosure"><summary>Прочитанные уроки</summary>
        {lessonReads(active.read).length?<ul>{lessonReads(active.read).map(id=><li key={id}><Link href={`/course/${id}`}>{lessonById.get(id)?.title??id}</Link></li>)}</ul>:<p>Пока нет отметок.</p>}
      </details>
      <details className="disclosure"><summary>Неорга · прочитано разделов {bookRead(active.read).length}</summary>
        {bookRead(active.read).length?<ul>{bookRead(active.read).map(c=><li key={c.id}><Link href={c.href}>{c.title} · {c.edition} · с. {c.start}</Link></li>)}</ul>:<p>Пока нет отметок по книге.</p>}
      </details>
      <TeacherProgress key={active.id} student={active} onAttemptHistory={id=>{
        setHistoryExercise(id);setOnlyErrors(false);historyHeading.current?.focus();
      }}/>
      <h4 ref={historyHeading} tabIndex={-1}>История попыток</h4>
      {historyExercise&&<div className="actions"><strong>{publicExerciseById.get(historyExercise)?.title}</strong><button type="button" className="text-link" onClick={()=>setHistoryExercise("")}>По всем задачам</button></div>}
      <label className="check-label"><input type="checkbox" checked={onlyErrors} onChange={event=>setOnlyErrors(event.target.checked)}/> Показывать только ошибки</label>
      <div className="work-stack">{visibleHistory.map(attempt=><details className="history-item" key={attempt.id}><summary><span>{attempt.title??publicExerciseById.get(attempt.exercise)?.title??attempt.exercise}</span><small>{formatDate(attempt.at)} · {attempt.correct?"верно":"есть ошибка"}</small></summary>
        <ul>{attempt.details.map((field,index)=><li key={index}>{field.label} · {field.value} {field.unit} · {field.mark==="correct"?"верно":field.mark==="unit"?"неверная размерность":"нужно перепроверить"}</li>)}</ul></details>)}</div>
      {!visibleHistory.length&&<p>Попыток с таким фильтром пока нет.</p>}
      <form onSubmit={event=>{event.preventDefault();void perform(async()=>{await schoolApi("student",{action:"teacher-note",key:secret,studentId:active.id,note});setStatus("Заметка сохранена.");});}}>
        <label>Твоя заметка об ученике<textarea value={note} maxLength={1500} onChange={event=>setNote(event.target.value)}/></label><button className="button outline" disabled={busy}>Сохранить заметку</button>
      </form>
      {confirmRemoval?<section className="notice error work-stack" aria-labelledby="remove-student-title">
        <h4 id="remove-student-title">{active.owned?"Удалить профиль навсегда?":"Отключить ученика?"}</h4>
        <p><strong>{active.alias}</strong> · {shortProfileId(active.id)} · создан {formatDate(active.createdAt)}</p>
        {active.activity?<p>Будут удалены отметки уроков ({active.activity.reads}), попытки ({active.activity.attempts}), назначенные варианты ({active.activity.assigned}), результаты вариантов ({active.activity.submitted}) и письменные работы с файлами ({active.activity.written}). Действие необратимо.</p>:
          <p>Исчезнет доступ к истории и новым работам из банка. Профиль сохранится у ученика и его основного преподавателя.</p>}
        <div className="actions">
          <button type="button" className="button outline" disabled={busy} onClick={()=>setConfirmRemoval(false)}>Отмена</button>
          <button type="button" className="button danger-button" disabled={busy} onClick={()=>void perform(()=>removeStudent(active))}>{active.owned?"Удалить навсегда":"Отключить"}</button>
        </div>
      </section>:<button type="button" className="text-link danger" disabled={busy} onClick={()=>setConfirmRemoval(true)}>{active.owned?"Удалить профиль":"Убрать из моего списка"}</button>}
    </div>}
  </section>;
}

function ReviewPanel({work,secret,onSaved}:{work:WrittenWork;secret:string;onSaved:()=>Promise<void>}) {
  const [feedback,setFeedback]=useState(work.feedback??"");
  const [score,setScore]=useState(work.score===null?"":String(work.score));
  const [max,setMax]=useState(work.maxScore===null?"":String(work.maxScore));
  const [files,setFiles]=useState<PreparedFile[]>([]);
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  async function submit(){
    setBusy(true);setStatus("");
    try{
      await schoolApi("work",{action:"review",key:secret,id:work.id,feedback,score:score===""?null:Number(score),maxScore:max===""?null:Number(max),files});
      setFiles([]);setStatus("Проверка сохранена. Ученик увидит комментарий и разбор.");
      await onSaved();
    }catch(reason){setStatus(schoolError(reason));}finally{setBusy(false);}
  }
  return <details className="disclosure work-review"><summary>{work.reviewedAt?"Изменить проверку":"Проверить и отправить ответ"}</summary>
    <form onSubmit={event=>{event.preventDefault();void submit();}}>
      <label>Комментарий к решению<textarea maxLength={1500} value={feedback} onChange={event=>setFeedback(event.target.value)} placeholder="Укажи, что получилось и какой шаг стоит исправить"/></label>
      <div className="form-grid"><label>Баллы ученика<input type="number" min="0" max="1000" value={score} onChange={event=>setScore(event.target.value)}/></label><label>Максимум баллов<input type="number" min="1" max="1000" value={max} onChange={event=>setMax(event.target.value)}/></label></div>
      <WorkUploadField side="teacher" files={files} onChange={setFiles} disabled={busy}/>
      {work.files.some(file=>file.side==="teacher")&&<p>При добавлении файлов они заменят ранее отправленные файлы проверки.</p>}
      {status&&<p role="status" className="notice">{status}</p>}
      <button className="button primary" disabled={busy||(!feedback.trim()&&!files.length&&!score)}>Отправить проверку</button>
    </form>
  </details>;
}
export function TeacherWrittenWork({secret,refreshVersion}:{secret:string;refreshVersion:number}) {
  const [works,setWorks]=useState<WrittenWork[]>([]);
  const [status,setStatus]=useState("");
  const [pending,setPending]=useState(false);
  const request=useRef(0);
  async function refresh(){
    const version=++request.current;
    setPending(true);setStatus("");
    try{
      const {works:next}=await schoolApi<{works:WrittenWork[]}>("work",{action:"teacher-list",key:secret});
      if(version===request.current)setWorks(next);
    }
    catch(reason){if(version===request.current)setStatus(schoolError(reason));}
    finally{if(version===request.current)setPending(false);}
  }
  useEffect(()=>{void refresh();return()=>{request.current++;};},[secret,refreshVersion]);
  return <section className="section" id="written-reviews">
    <div className="section-heading"><div><h2>Письменные работы на проверку</h2><p>Скачай фото, добавь замечания по шагам и приложи файл с исправлениями.</p></div><button className="button outline" disabled={pending} onClick={()=>void refresh()}>Обновить</button></div>
    {status&&<p role="status" className="notice error">{status}</p>}
    {!works.length?<p className="panel empty">Здесь появятся фотографии и PDF от твоих учеников.</p>:<div className="work-stack">{works.map(work=><article className="panel form-panel" key={work.id}>
      <div className="section-heading"><div><h3>{work.title}</h3><p>{work.alias} · {formatDate(work.createdAt)}</p></div><span className={`level ${work.reviewedAt?"base":"challenge"}`}>{work.reviewedAt?"Проверено":"Новая работа"}</span></div>
      <Downloads files={work.files.filter(file=>file.side==="student")} role="teacher" secret={secret}/>
      <Downloads files={work.files.filter(file=>file.side==="teacher")} role="teacher" secret={secret}/>
      {!!work.solutions?.length&&<details className="disclosure"><summary>Разбор для преподавателя</summary>{work.solutions.map(item=><div key={item.title}><h3>{item.title}</h3><ReviewSteps steps={item.steps}/></div>)}</details>}
      <ReviewPanel work={work} secret={secret} onSaved={refresh}/>
    </article>)}</div>}
  </section>;
}
