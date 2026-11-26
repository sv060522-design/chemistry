"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronRight, ClipboardList, Lightbulb, RotateCcw, Shuffle, Trophy } from "lucide-react";
import { useState } from "react";
import { lessonById, lessons } from "../content/lessons";
import { archives, exercises, type AnswerField, type Exercise } from "../content/tasks";
import { checkAnswers, unitOptions, type AnswerInput } from "../lib/answers";
import { recordAttempt } from "../lib/progress";
import { useProgress } from "./progress-context";
import { PageIntro, pretty, SourceNotice } from "./ui";

const modes = [
  ["study","Изучение темы"], ["practice","Самостоятельно"], ["test","Контрольная"],
  ["olymp","Олимпиадная"], ["random","Случайный вариант"], ["errors","Работа над ошибками"],
] as const;
type Mode = (typeof modes)[number][0];
const levels = {base:"Базовый",challenge:"Повышенный",olymp:"Олимпиадный"};
const modeText:Record<Mode,string> = {
  study:"В изучении можно открыть подсказку и посмотреть разбор в любой момент.",
  practice:"Решай в удобном порядке. Подсказка и разбор доступны в карточке задачи.",
  test:"Контрольная включает до пяти заданий. Проверка и разбор появятся после сдачи.",
  olymp:"Олимпиадные задачи можно решать с промежуточной проверкой и подсказками.",
  random:"Сгенерируй вариант до пяти задач из выбранной темы или всего банка.",
  errors:"Здесь собраны задачи, в которых последняя попытка была с ошибкой.",
};
const formatAnswer = new Intl.NumberFormat("ru-RU",{maximumFractionDigits:5,useGrouping:false});
const fieldStatus = {correct:"Верно",wrong:"Проверь значение",unit:"Проверь размерность",empty:"Заполни поле"};

export function FieldInput({field,value,onChange,feedback,id,disabled}:{
  field:Pick<AnswerField,"label"|"options"> & {unit?:string|boolean};
  value?:AnswerInput; onChange:(next:AnswerInput)=>void; feedback?:keyof typeof fieldStatus; id:string;disabled?:boolean;
}) {
  return <div className={`answer-field ${feedback ?? ""}`}><label htmlFor={id}>{field.label}</label>
    <div className="field-controls">
      {field.options ? <select id={id} disabled={disabled} value={value?.value ?? ""} onChange={event=>onChange({value:event.target.value})}>
        <option value="">Выбери ответ</option>{field.options.map(option=><option key={option} value={option}>{option}</option>)}</select> :
        <input id={id} disabled={disabled} autoComplete="off" value={value?.value ?? ""} placeholder={field.unit?"Число":"Ответ"} onChange={event=>onChange({...value,value:event.target.value})}/>}
      {field.unit && <select disabled={disabled} aria-label={`Единица для ${field.label}`} value={value?.unit ?? ""} onChange={event=>onChange({value:value?.value ?? "",unit:event.target.value})}>
        <option value="">Единица</option>{unitOptions.map(unit=><option key={unit}>{unit}</option>)}
      </select>}
    </div>
    {feedback && <span className="field-feedback">{fieldStatus[feedback]}</span>}
  </div>;
}

function ExerciseSource({exercise}:{exercise:Exercise}) {
  if (!exercise.source) return null;
  const archive=archives[exercise.source.region];
  return <SourceNotice><strong>ВсОШ · Муниципальный этап · {archive.area}</strong><br/>2025/26, 7–8 классы, № {exercise.source.number} · тренировочная версия<br/><a href={archive.tasks} target="_blank" rel="noreferrer">Оригинальный комплект</a></SourceNotice>;
}
function Solution({exercise}:{exercise:Exercise}) {
  return <div className="solution"><h3>Пошаговое решение</h3><ol>{exercise.solutions.map(step=><li key={step}>{step}</li>)}</ol>
    <div className="solution-answer"><strong>Ответ</strong> {exercise.fields.map(field=>`${field.label}: ${field.expected.map(answer=>field.unit !== undefined ? formatAnswer.format(Number(answer)) : pretty(answer)).join(" / ")}${field.unit ? " " + field.unit : ""}`).join(" · ")}</div>
    <div className="mistake"><Lightbulb size={19}/><div><strong>Частая ошибка</strong><p>{exercise.error}</p></div></div>
  </div>;
}
function SingleExercise({exercise,mode,onBack}:{exercise:Exercise;mode:Mode;onBack:()=>void}) {
  const {change} = useProgress();
  const [values,setValues] = useState<AnswerInput[]>([]);
  const [feedback,setFeedback] = useState<ReturnType<typeof checkAnswers>>();
  const [hints,setHints] = useState(0);
  const [solution,setSolution] = useState(false);
  const allCorrect = !!feedback?.every(result=>result==="correct");
  return <section className="panel exercise-detail">
    <div className="section-heading"><button className="text-link" onClick={onBack}>К списку задач</button><span className={`level ${exercise.level}`}>{levels[exercise.level]}</span></div>
    <h2>{exercise.title}</h2><p>{exercise.prompt}</p>
    <ExerciseSource exercise={exercise}/>
    <form onSubmit={event=>{event.preventDefault();const marks=checkAnswers(exercise.fields,values);setFeedback(marks);if(marks.every(mark=>mark!=="empty")) change(progress=>recordAttempt(progress,exercise.id,marks.every(mark=>mark==="correct")));}}>
      <div className="answer-grid">{exercise.fields.map((field,index)=><FieldInput key={field.label} id={`answer-${index}`} field={field} value={values[index]} feedback={feedback?.[index]} onChange={next=>setValues(previous=>{const copy=[...previous];copy[index]=next;return copy;})}/>)}</div>
      <div className="actions">
        <button className="button primary" type="submit"><CheckCircle2 size={18}/> Проверить ответ</button>
        {hints < exercise.hints.length && <button className="button outline" type="button" onClick={()=>setHints(hints+1)}><Lightbulb size={17}/>{hints?"Следующая подсказка":"Подсказка"}</button>}
        {(mode==="study" || feedback || hints>0) && <button className="text-link" type="button" onClick={()=>setSolution(!solution)}>{solution?"Скрыть решение":"Показать решение"}</button>}
      </div>
    </form>
    {feedback && <p role="status" className={allCorrect?"notice good":"notice"}>{allCorrect?"Верно! Результат сохранён.":"В полях указано, что нужно перепроверить."}</p>}
    {hints>0 && <div className="hint-list"><strong>Подсказки</strong><ol>{exercise.hints.slice(0,hints).map(hint=><li key={hint}>{hint}</li>)}</ol></div>}
    {solution && <Solution exercise={exercise}/>}
  </section>;
}

function Variant({list,mode,onBack}:{list:Exercise[];mode:Mode;onBack:()=>void}) {
  const {change}=useProgress();
  const [answers,setAnswers]=useState<AnswerInput[][]>([]);
  const [summary,setSummary]=useState<ReturnType<typeof checkAnswers>[]>();
  const solved=summary?.filter(row=>row.every(mark=>mark==="correct")).length ?? 0;
  function submit() {
    if(summary) return;
    const result=list.map((exercise,index)=>checkAnswers(exercise.fields,answers[index] ?? []));
    const right=result.filter(row=>row.every(mark=>mark==="correct")).length;
    change(progress=>{
      let updated=progress;
      list.forEach((exercise,index)=>{updated=recordAttempt(updated,exercise.id,result[index].every(mark=>mark==="correct"));});
      if(mode==="test") updated={...updated,grades:[{date:new Date().toISOString(),correct:right,total:list.length},...updated.grades].slice(0,60)};
      return updated;
    });
    setSummary(result);
  }
  return <div className="variant">
    <div className="section-heading"><h2>{mode==="test"?"Контрольная работа":"Случайный вариант"}</h2><button className="text-link" onClick={onBack}>К выбору режима</button></div>
    {summary && <div className="notice good" role="status">Верных задач: {solved} из {list.length}. Результат сохранён.</div>}
    <form onSubmit={event=>{event.preventDefault();submit();}}>
      {list.map((exercise,index)=><section className="panel exercise-detail" key={exercise.id}><h3>{index+1}. {exercise.title}</h3><p>{exercise.prompt}</p>
        <div className="answer-grid">{exercise.fields.map((field,fieldIndex)=><FieldInput key={field.label} id={`variant-${index}-${fieldIndex}`} field={field} value={answers[index]?.[fieldIndex]} disabled={!!summary} feedback={summary?.[index]?.[fieldIndex]} onChange={next=>setAnswers(previous=>{const copy=[...previous];copy[index]=[...(copy[index]??[])];copy[index][fieldIndex]=next;return copy;})}/>)}</div>
        {summary && <details className="disclosure"><summary>Ответ и решение</summary><Solution exercise={exercise}/><ExerciseSource exercise={exercise}/></details>}
      </section>)}
      {!summary && <button className="button primary" type="submit">Сдать вариант</button>}
    </form>
  </div>;
}

function shuffle<T>(entries:T[]) {
  const copy=[...entries];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
export function PracticePage({olympiad=false}:{olympiad?:boolean}) {
  const params=useSearchParams();
  const initialMode=modes.find(([id])=>id===params.get("mode"))?.[0] ?? (olympiad ? "olymp":"practice");
  const initialTopic=lessonById.has(params.get("topic") ?? "") ? params.get("topic")! : "";
  return <PracticeWorkspace key={`${initialMode}/${initialTopic}/${olympiad}`} initialMode={initialMode} initialTopic={initialTopic} olympiad={olympiad}/>;
}

function PracticeWorkspace({initialMode,initialTopic,olympiad}:{initialMode:Mode;initialTopic:string;olympiad:boolean}) {
  const {current} = useProgress();
  const [mode,setMode]=useState(initialMode);
  const [topic,setTopic]=useState(initialTopic);
  const [level,setLevel]=useState("");
  const [region,setRegion]=useState("");
  const [selected,setSelected]=useState<Exercise>();
  const [variant,setVariant]=useState<Exercise[]>();
  const [shown,setShown]=useState(12);
  const bank=exercises.filter(exercise=>
    (!topic || exercise.topic===topic) && (!level || exercise.level===level) &&
    (mode!=="olymp" || Boolean(exercise.source)) &&
    (!region || mode!=="olymp" || exercise.source?.region===region) &&
    (mode!=="errors" || current.progress.attempts[exercise.id]?.right===false)
  );
  if (selected) return <SingleExercise key={selected.id} exercise={selected} mode={mode} onBack={()=>setSelected(undefined)}/>;
  if (variant) return <Variant list={variant} mode={mode} onBack={()=>setVariant(undefined)}/>;
  return <>
    <PageIntro title={olympiad?"Олимпиадная подготовка":"Задачи по химии"} description={olympiad?"Тренировочные версии задач ВсОШ для 7–8 классов. Москва и Московская область, 2025/26.":"Выбери тему и режим. Химические формулы, вычисления и единицы измерения проверяются по шагам."} icon={olympiad?Trophy:ClipboardList}/>
    <div className="tabs" aria-label="Режим задач">{modes.map(([id,label])=><button type="button" key={id} className={mode===id?"selected":""} aria-pressed={mode===id} onClick={()=>{setMode(id);setLevel("");setShown(12);}}>{label}</button>)}</div>
    <div className="panel filters">
      <div><label htmlFor="topic">Тема</label><select id="topic" value={topic} onChange={event=>{setTopic(event.target.value);setShown(12);}}><option value="">Все темы</option>{lessons.map(lesson=><option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}</select></div>
      <div>{mode==="olymp"?<><label htmlFor="region">Регион</label><select id="region" onChange={event=>{setRegion(event.target.value);setShown(12);}} value={region}><option value="">Оба региона</option><option value="moscow">Москва</option><option value="region">Московская область</option></select></>:<><label htmlFor="level">Уровень</label><select id="level" value={level} onChange={event=>{setLevel(event.target.value);setShown(12);}}><option value="">Все уровни</option>{Object.entries(levels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></>}</div>
    </div>
    <div className="section-heading compact"><div><h2>{mode==="errors"?"Задачи для повторения":"Подборка задач"}</h2><p>{modeText[mode]}</p></div><span className="section-count">{bank.length} задач</span></div>
    {(mode==="test"||mode==="random") && <button className="button primary variant-start" disabled={!bank.length} onClick={()=>setVariant(shuffle(bank).slice(0,5))}><Shuffle size={18}/>{mode==="test"?"Начать контрольную":"Собрать случайный вариант"}</button>}
    {!bank.length && <div className="panel empty"><RotateCcw size={24}/><h3>{mode==="errors"?"Ошибок для повторения пока нет":"Задач с такими фильтрами нет"}</h3><p>{mode==="errors"?"После неверной завершённой попытки задача появится здесь.":"Выбери другую тему или уровень."}</p></div>}
    {mode!=="test"&&mode!=="random"&&<div className="practice-grid">{bank.slice(0,shown).map(exercise=><button className="panel practice-card" type="button" onClick={()=>setSelected(exercise)} key={exercise.id}>
      <span className={`level ${exercise.level}`}>{exercise.source?`${archives[exercise.source.region].area} · № ${exercise.source.number}`:levels[exercise.level]}</span>
      <strong>{exercise.title}</strong><span className="practice-meta">{lessonById.get(exercise.topic)?.title}<ChevronRight size={17}/></span>
    </button>)}</div>}
    {mode!=="test"&&mode!=="random"&&bank.length>shown&&<button type="button" onClick={()=>setShown(shown+12)} className="button outline load-more">Показать ещё</button>}
    {mode==="olymp" && <p className="section-footer"><Link href="/sources">Официальные источники и материалы курса</Link></p>}
  </>;
}
