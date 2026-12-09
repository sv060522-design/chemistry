"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { lessonById, lessons } from "../content/lessons";
import type { TeacherStudent } from "../lib/student";
import { publicExercises } from "../lib/task-index";

const statuses = {
  done:"Сделано",
  mistakes:"Есть ошибки",
  review:"На проверке",
  unstarted:"Не начато",
} as const;
type Status = keyof typeof statuses;
const variantLabels = {done:"Сдано",reviewed:"Проверено",pending:"На проверке",assigned:"Назначено"};
const pageSize = 12;

function exerciseStatus(student:TeacherStudent,id:string):Status {
  const written=student.writtenProgress?.[id];
  if(written==="reviewed")return "done";
  if(written==="pending")return "review";
  const attempt=student.attempts[id];
  if(!attempt)return "unstarted";
  return attempt.right?"done":"mistakes";
}

export function TeacherProgress({student,onAttemptHistory}:{student:TeacherStudent;onAttemptHistory:(id:string)=>void}) {
  const topicField=useId();
  const [filter,setFilter]=useState<Status|"all">("all");
  const [topic,setTopic]=useState("");
  const [limit,setLimit]=useState(pageSize);
  const items=publicExercises.filter(exercise=>!topic||exercise.topic===topic)
    .map(exercise=>({exercise,status:exerciseStatus(student,exercise.id)}));
  const counts={done:0,mistakes:0,review:0,unstarted:0};
  for(const item of items)counts[item.status]++;
  const visible=filter==="all"?items:items.filter(item=>item.status===filter);

  return <section className="work-stack" aria-labelledby="student-task-title">
    <h4 id="student-task-title">Прогресс по задачам</h4>
    <div><label htmlFor={topicField}>Тема</label><select id={topicField} value={topic} onChange={event=>{setTopic(event.target.value);setLimit(pageSize);}}>
      <option value="">Все темы</option>
      {lessons.map(lesson=><option key={lesson.id} value={lesson.id}>{lesson.title}</option>)}
    </select></div>
    <div className="tabs" role="group" aria-label="Статус задачи">
      {(["all",...Object.keys(statuses)] as ("all"|Status)[]).map(status=><button type="button" className={filter===status?"selected":""}
        key={status} aria-pressed={filter===status} onClick={()=>{setFilter(status);setLimit(pageSize);}}>
        {status==="all"?`Все · ${items.length}`:`${statuses[status]} · ${counts[status]}`}
      </button>)}
    </div>
    {!visible.length&&<p>Задач с таким статусом в этой теме пока нет.</p>}
    {!!visible.length&&<ul className="pupil-task-list">{visible.slice(0,limit).map(({exercise,status})=><li key={exercise.id}>
      <div>
        <Link className="text-link" href={`/practice?exercise=${exercise.id}`}>{exercise.title}</Link>
        <small>{lessonById.get(exercise.topic)?.title}{student.attempts[exercise.id]?` · Попыток: ${student.attempts[exercise.id].count}`:""}</small>
      </div>
      <span className={`pupil-task-status ${status}`}>{exercise.writtenOnly&&status==="done"?"Проверено":statuses[status]}</span>
      {student.history.some(attempt=>attempt.exercise===exercise.id)&&<button type="button" className="text-link" onClick={()=>onAttemptHistory(exercise.id)}>Попытки</button>}
    </li>)}</ul>}
    {limit<visible.length&&<button type="button" className="button outline" onClick={()=>setLimit(limit+pageSize)}>Показать ещё задачи</button>}
    {!!student.personalVariants?.length&&<>
      <h4>Личные варианты</h4>
      <ul className="pupil-task-list">{student.personalVariants.map(variant=><li key={variant.code}><div><strong>{variant.title}</strong>
        {variant.score!==null&&<small>Баллы · {variant.score} из {variant.maxScore}</small>}
      </div><span className="pupil-task-status">{variantLabels[variant.status]}</span></li>)}</ul>
    </>}
  </section>;
}
