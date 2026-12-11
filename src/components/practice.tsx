"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronRight, ClipboardList, Lightbulb, RotateCcw, Shuffle, Trophy } from "lucide-react";
import { useState } from "react";
import { lessonById, lessons } from "../content/lessons";
import { archives, type PublicExercise } from "../content/task-types";
import { publicExerciseById, publicExercises } from "../lib/task-index";
import { unitOptions, type AnswerInput } from "../lib/answers";
import type { FieldMark } from "../lib/student";
import type { PracticeResult } from "../lib/practice-result";
import { schoolApi, schoolError } from "../lib/school-client";
import { recordAttempt } from "../lib/progress";
import { ArchivePicker, PaperDocument, paperKey } from "./municipal-archive";
import { WrittenSubmission } from "./student-cabinet";
import { useProgress } from "./progress-context";
import { PageIntro, pretty, SourceNotice } from "./ui";

const modes = [
  ["study","Изучение темы"], ["practice","Самостоятельно"], ["test","Контрольная"],
  ["olymp","Олимпиадная"], ["written","Письменные"], ["random","Случайный вариант"], ["errors","Работа над ошибками"],
] as const;
type Mode = (typeof modes)[number][0];
const levels = {base:"Базовый",challenge:"Повышенный",olymp:"Олимпиадный"};
const modeText:Record<Mode,string> = {
  study:"Разбор откроется после верного решения. Если ошибёшься, появятся подсказки.",
  practice:"Решай в удобном порядке. Сначала введи ответ, затем проверь его.",
  test:"Выполни до пяти задач и сдай вариант целиком.",
  olymp:"Выбери комплект или тему. Короткие ответы проверяются сразу, письменные работы можно отправить преподавателю.",
  written:"Решай на бумаге и прикрепляй фотографии из карточки задачи. Разбор открывается после проверки.",
  random:"Сгенерируй вариант до пяти задач из выбранной темы или всего банка.",
  errors:"Здесь собраны задачи, в которых последняя попытка была с ошибкой.",
};
const plural=new Intl.PluralRules("ru");
const taskUnit:Record<string,string>={one:"задача",few:"задачи",many:"задач"};
const formatAnswer = new Intl.NumberFormat("ru-RU",{maximumFractionDigits:5,useGrouping:false});
const fieldStatus:Record<FieldMark,string> = {correct:"Верно",wrong:"Проверь значение",unit:"Проверь размерность",empty:"Заполни поле"};

export function FieldInput({field,value,onChange,feedback,id,disabled}:{
  field:{label:string;options?:string[];unit?:string|boolean|null};
  value?:AnswerInput;onChange:(next:AnswerInput)=>void;feedback?:FieldMark;id:string;disabled?:boolean;
}) {
  return <div className={`answer-field ${feedback ?? ""}`}><label htmlFor={id}>{field.label}</label>
    <div className="field-controls">
      {field.options ? <select id={id} disabled={disabled} value={value?.value ?? ""} onChange={event=>onChange({value:event.target.value})}>
        <option value="">Выбери ответ</option>{field.options.map(option=><option key={option} value={option}>{option}</option>)}</select> :
        <input id={id} disabled={disabled} maxLength={300} autoComplete="off" value={value?.value ?? ""} placeholder={field.unit?"Число":"Ответ"} onChange={event=>onChange({...value,value:event.target.value})}/>}
      {field.unit && <select disabled={disabled} aria-label={`Единица для ${field.label}`} value={value?.unit ?? ""} onChange={event=>onChange({value:value?.value ?? "",unit:event.target.value})}>
        <option value="">Единица</option>{unitOptions.map(unit=><option key={unit}>{unit}</option>)}
      </select>}
    </div>
    {feedback && <span className="field-feedback">{fieldStatus[feedback]}</span>}
  </div>;
}

function ExerciseSource({exercise}:{exercise:PublicExercise}) {
  if(exercise.workbook)return <SourceNotice><strong>Авторская тетрадь ХимЛаб · Программа 05</strong><br/>Задание {exercise.workbook}</SourceNotice>;
  if (!exercise.source) return null;
  if(paperKey(exercise.id))return <PaperDocument exerciseId={exercise.id}/>;
  const archive=archives[exercise.source.region];
  return <SourceNotice><strong>ВсОШ · Муниципальный этап{archive.area ? ` · ${archive.area}` : ""}</strong><br/>{archive.year}, {archive.grade}, № {exercise.source.number} · тренировочная версия{archive.tasks&&<><br/><a href={exercise.source.page?`${archive.tasks}#page=${exercise.source.page}`:archive.tasks} target="_blank" rel="noreferrer">{exercise.source.page?`Оригинал · страница ${exercise.source.page}`:"Оригинальный комплект"}</a></>}</SourceNotice>;
}
function Solution({solution}:{solution:NonNullable<PracticeResult["solution"]>}) {
  return <div className="solution"><h3>Пошаговое решение</h3><ol>{solution.steps.map((step,index)=><li key={index}>{step}</li>)}</ol>
    <div className="solution-answer"><strong>Ответ</strong> {solution.answers.map(field=>`${field.label}: ${field.expected.map(answer=>field.unit !== undefined ? formatAnswer.format(Number(answer)) : pretty(answer)).join(" / ")}${field.unit ? " " + field.unit : ""}`).join(" · ")}</div>
    <div className="mistake"><Lightbulb size={19}/><div><strong>Частая ошибка</strong><p>{solution.error}</p></div></div>
  </div>;
}
function SingleExercise({exercise,onBack,backHref}:{exercise:PublicExercise;onBack:()=>void;backHref?:string}) {
  const {current,change,ready,role}=useProgress();
  const [values,setValues]=useState<AnswerInput[]>([]);
  const [feedback,setFeedback]=useState<PracticeResult>();
  const [hints,setHints]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function check() {
    setBusy(true);setError("");setHints(0);
    try {
      const {results}=await schoolApi<{results:PracticeResult[]}>("practice",{key:current.studentKey,
        attempts:[{id:crypto.randomUUID(),exercise:exercise.id,answers:exercise.fields.map((_,index)=>values[index]??{value:""})}]});
      setFeedback(results[0]);
      if(results[0].marks.every(mark=>mark!=="empty"))change(progress=>recordAttempt(progress,exercise.id,results[0].correct));
    } catch(reason){setError(schoolError(reason));} finally{setBusy(false);}
  }
  return <section className="panel exercise-detail">
    <div className="section-heading">{backHref?<Link className="text-link" href={backHref}>К списку задач</Link>:<button className="text-link" onClick={onBack}>К списку задач</button>}<span className={`level ${exercise.level}`}>{exercise.writtenOnly?"Письменная":levels[exercise.level]}</span></div>
    <h2>{exercise.title}</h2><p className="multiline">{exercise.prompt}</p>
    <ExerciseSource exercise={exercise}/>
    {exercise.writtenOnly ? <WrittenSubmission exercise={exercise.id}/> :
    <form onSubmit={event=>{event.preventDefault();void check();}}>
      <div className="answer-grid">{exercise.fields.map((field,index)=><FieldInput key={index} id={`answer-${index}`} field={{...field,unit:exercise.units[index]}} value={values[index]} disabled={busy} feedback={feedback?.marks[index]} onChange={next=>setValues(previous=>{const copy=[...previous];copy[index]=next;return copy;})}/>)}</div>
      <div className="actions"><button className="button primary" disabled={!ready||busy} type="submit"><CheckCircle2 size={18}/>{busy?"Проверяем…":"Проверить ответ"}</button>
        {feedback&&hints<feedback.hints.length&&<button className="button outline" type="button" onClick={()=>setHints(hints+1)}><Lightbulb size={17}/>{hints?"Следующая подсказка":"Подсказка"}</button>}</div>
    </form>}
    {error&&<p role="status" className="notice error">{error}</p>}
    {feedback&&<p role="status" className={feedback.correct?"notice good":"notice"}>{feedback.correct?(role==="teacher"?"Верно! Пробный ответ проверен.":"Верно! Результат сохранён."):"В полях указано, что нужно перепроверить."}</p>}
    {!!hints&&feedback&&<div className="hint-list"><strong>Подсказки</strong><ol>{feedback.hints.slice(0,hints).map((hint,index)=><li key={index}>{hint}</li>)}</ol></div>}
    {feedback?.solution&&<Solution solution={feedback.solution}/>}
  </section>;
}
function Variant({list,mode,onBack}:{list:PublicExercise[];mode:Mode;onBack:()=>void}) {
  const {change,current,ready,role}=useProgress();
  const [answers,setAnswers]=useState<AnswerInput[][]>([]);
  const [summary,setSummary]=useState<PracticeResult[]>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const solved=summary?.filter(row=>row.correct).length??0;
  async function submit() {
    setBusy(true);setError("");
    try {
      const {results}=await schoolApi<{results:PracticeResult[]}>("practice",{key:current.studentKey,attempts:list.map((exercise,index)=>({
        id:crypto.randomUUID(),exercise:exercise.id,answers:exercise.fields.map((_,j)=>answers[index]?.[j]??{value:""}),
      }))});
      const right=results.filter(item=>item.correct).length;
      change(progress=>{
        let updated=progress;
        list.forEach((exercise,index)=>{if(results[index].marks.every(mark=>mark!=="empty"))updated=recordAttempt(updated,exercise.id,results[index].correct);});
        if(mode==="test")updated={...updated,grades:[{date:new Date().toISOString(),correct:right,total:list.length},...updated.grades].slice(0,60)};
        return updated;
      });
      setSummary(results);
    }catch(reason){setError(schoolError(reason));}finally{setBusy(false);}
  }
  return <div className="variant">
    <div className="section-heading"><h2>{mode==="test"?"Контрольная работа":"Случайный вариант"}</h2><button className="text-link" onClick={onBack}>К выбору режима</button></div>
    {summary && <div className="notice good" role="status">Верных задач: {solved} из {list.length}. {role==="teacher"?"Пробный вариант проверен.":"Результат сохранён."}</div>}
    <form onSubmit={event=>{event.preventDefault();void submit();}}>
      {list.map((exercise,index)=><section className="panel exercise-detail" key={exercise.id}><h3>{index+1}. {exercise.title}</h3><p className="multiline">{exercise.prompt}</p>
        <div className="answer-grid">{exercise.fields.map((field,fieldIndex)=><FieldInput key={fieldIndex} id={`variant-${index}-${fieldIndex}`} field={{...field,unit:exercise.units[fieldIndex]}} value={answers[index]?.[fieldIndex]} disabled={busy||!!summary} feedback={summary?.[index]?.marks[fieldIndex]} onChange={next=>setAnswers(previous=>{const copy=[...previous];copy[index]=[...(copy[index]??[])];copy[index][fieldIndex]=next;return copy;})}/>)}</div>
        {summary?.[index]?.solution&&<details className="disclosure"><summary>Ответ и решение</summary><Solution solution={summary[index].solution}/></details>}
      </section>)}
      {error&&<p role="status" className="notice error">{error}</p>}
      {!summary&&<button className="button primary" disabled={!ready||busy} type="submit">Сдать вариант</button>}
    </form>
  </div>;
}

function shuffle<T>(entries:T[]) {
  const copy=[...entries];
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
  return copy;
}
export function PracticePage({olympiad=false}:{olympiad?:boolean}) {
  const params=useSearchParams();
  const initialMode=modes.find(([id])=>id===params.get("mode"))?.[0] ?? (olympiad ? "olymp":"practice");
  const initialTopic=lessonById.has(params.get("topic") ?? "") ? params.get("topic")! : "";
  const workbook=params.get("source")==="workbook";
  const exercise=publicExerciseById.get(params.get("exercise")??"");
  const archive=params.get("archive")??"";
  const initialRegion=Object.hasOwn(archives,archive)?archive:"";
  return <PracticeWorkspace key={`${initialMode}/${initialTopic}/${olympiad}/${workbook}/${initialRegion}/${exercise?.id??""}`} initialExercise={exercise} initialRegion={initialRegion} initialMode={initialMode} initialTopic={initialTopic} olympiad={olympiad} workbook={workbook}/>;
}
function PracticeWorkspace({initialMode,initialTopic,initialRegion,initialExercise,olympiad,workbook}:{initialMode:Mode;initialTopic:string;initialRegion:string;initialExercise?:PublicExercise;olympiad:boolean;workbook:boolean}) {
  const {current}=useProgress();
  const [mode,setMode]=useState(initialMode);
  const [topic,setTopic]=useState(initialTopic);
  const [level,setLevel]=useState("");
  const [region,setRegion]=useState(initialRegion);
  const [selected,setSelected]=useState(initialExercise);
  const [variant,setVariant]=useState<PublicExercise[]>();
  const [shown,setShown]=useState(12);
  const [onlyWorkbook,setOnlyWorkbook]=useState(workbook);
  const isArchive=olympiad&&mode==="olymp";
  const [format,setFormat]=useState("");
  const bank=publicExercises.filter(exercise=>
    (!isArchive || (!paperKey(exercise.id) && (!format || Boolean(exercise.writtenOnly)===(format==="written")))) &&
    (!topic || exercise.topic===topic) && (!level || exercise.level===level) && (!onlyWorkbook || exercise.workbook!==undefined) &&
    (mode!=="olymp" || Boolean(exercise.source)) &&
    (mode==="written" ? exercise.writtenOnly : mode==="olymp"||mode==="study"||mode==="practice"||!exercise.writtenOnly) &&
    (!region || mode!=="olymp" || exercise.source?.region===region) &&
    (mode!=="errors" || current.progress.attempts[exercise.id]?.right===false)
  );
  if (selected) return <SingleExercise key={selected.id} exercise={selected} onBack={()=>setSelected(undefined)}
    backHref={initialExercise && isArchive ? region ? `/olympiad?archive=${region}` : "/olympiad" : undefined}/>;
  if (variant) return <Variant list={variant} mode={mode} onBack={()=>setVariant(undefined)}/>;
  return <>
    <PageIntro title={olympiad?"Олимпиадная подготовка":"Задачи по химии"} description={olympiad?"Муниципальный этап ВсОШ по химии. Выбери год и отправь решение всего варианта в виде фото или PDF. Отдельные задания можно решать ниже.":"Выбери тему и режим. Химические формулы, вычисления и единицы измерения проверяются по шагам."} icon={olympiad?Trophy:ClipboardList}/>
    {isArchive?<ArchivePicker region={region}/>:<div className="tabs" aria-label="Режим задач">{modes.map(([id,label])=><button type="button" key={id} className={mode===id?"selected":""} aria-pressed={mode===id} onClick={()=>{setMode(id);setLevel("");setShown(12);if(id==="olymp"||id==="written")setOnlyWorkbook(false);}}>{label}</button>)}</div>}
    <div className="panel filters">
      <div><label htmlFor="topic">Тема</label><select id="topic" value={topic} onChange={event=>{setTopic(event.target.value);setShown(12);}}><option value="">Все темы</option>{lessons.map(lesson=><option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></div>
      <div>{isArchive?<><label htmlFor="format">Проверка</label><select id="format" value={format} onChange={event=>{setFormat(event.target.value);setShown(12);}}><option value="">Все задания</option><option value="auto">Автоматическая</option><option value="written">Преподавателем</option></select></>:mode==="olymp"?<><label htmlFor="region">Комплект</label><select id="region" onChange={event=>{setRegion(event.target.value);setShown(12);}} value={region}><option value="">Все комплекты</option>{Object.entries(archives).map(([id,archive])=><option key={id} value={id}>{archive.area||"Регион в комплекте не указан"} · {archive.year}</option>)}</select></>:<><label htmlFor="level">Уровень</label><select id="level" value={level} onChange={event=>{setLevel(event.target.value);setShown(12);}}><option value="">Все уровни</option>{Object.entries(levels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></>}</div>
    </div>
    {mode!=="olymp"&&mode!=="written"&&<label className="check-label workbook-filter"><input type="checkbox" checked={onlyWorkbook} onChange={event=>{setOnlyWorkbook(event.target.checked);setShown(12);}}/> Только авторская тетрадь 05</label>}
    <div className="section-heading compact"><div><h2>{mode==="errors"?"Задачи для повторения":isArchive?"Отдельные задания":"Подборка задач"}</h2><p>{isArchive?"Тренировочные версии отдельных пунктов. Полный текст и рисунки есть в оригинале.":modeText[mode]}</p></div><span className="section-count">{bank.length} {taskUnit[plural.select(bank.length)]??"задач"}</span></div>
    {(mode==="test"||mode==="random")&&<button className="button primary variant-start" disabled={!bank.length} onClick={()=>setVariant(shuffle(bank).slice(0,5))}><Shuffle size={18}/>{mode==="test"?"Начать контрольную":"Собрать случайный вариант"}</button>}
    {!bank.length&&<div className="panel empty"><RotateCcw size={24}/><h3>{mode==="errors"?"Ошибок для повторения пока нет":"Задач с такими фильтрами нет"}</h3></div>}
    {mode!=="test"&&mode!=="random"&&<div className="practice-grid">{bank.slice(0,shown).map(exercise=><button className="panel practice-card" type="button" onClick={()=>{setSelected(exercise);window.scrollTo(0,0);}} key={exercise.id}>
      <span className={`level ${exercise.level}`}>{paperKey(exercise.id)?"Весь вариант":exercise.writtenOnly?"Письменная":exercise.source?`${archives[exercise.source.region].year} · № ${exercise.source.number}`:levels[exercise.level]}</span>
      <strong>{exercise.title}</strong><span className="practice-meta">{exercise.source&&!paperKey(exercise.id)?archives[exercise.source.region].area+" · "+lessonById.get(exercise.topic)?.title:lessonById.get(exercise.topic)?.title}<ChevronRight size={17}/></span>
    </button>)}</div>}
    {mode!=="test"&&mode!=="random"&&bank.length>shown&&<button onClick={()=>setShown(shown+12)} className="button outline load-more">Показать ещё</button>}
    {mode==="olymp" && <p className="section-footer"><Link href="/sources">Источники и материалы курса</Link></p>}
  </>;
}
