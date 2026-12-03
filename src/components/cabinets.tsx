"use client";

import Link from "next/link";
import { ArrowRight, GraduationCap, LibraryBig, UserRound } from "lucide-react";
import { useProgress } from "./progress-context";
import { PageIntro } from "./ui";

export function CabinetsPage() {
  const {ready,teacherKey,student,state,switchTo} = useProgress();
  const linked = state.profiles.filter(profile=>profile.studentKey);
  const pupils = linked.length ? linked : [student];
  return <div className="reading">
    <PageIntro title="Мои кабинеты" description="Выбери, от чьего имени открыть ХимЛаб. В соседней вкладке можно оставить второй кабинет." icon={LibraryBig}/>
    {ready ? <div className="cabinet-grid">
      <article className="panel cabinet-card teacher-card">
        <span className="icon-tile violet"><GraduationCap size={24}/></span>
        <div><p className="cabinet-kind">Преподаватель</p><h2>Мой кабинет</h2></div>
        <p>Посмотреть, что прочитал ученик, разобрать его ошибки и проверить присланные работы.</p>
        <Link className="button primary" href="/teacher">{teacherKey?"Открыть мой кабинет":"Войти как преподаватель"}<ArrowRight size={17}/></Link>
      </article>
      {pupils.map(profile=><article key={profile.id} className="panel cabinet-card pupil-card">
        <span className="icon-tile green"><UserRound size={23}/></span>
        <div><p className="cabinet-kind">Ученик</p><h2>{profile.studentKey?profile.progress.alias:"Кабинет ученика"}</h2></div>
        <p>{profile.studentKey?"Продолжить курс, решить личные задания и посмотреть комментарии преподавателя.":"Ввести ученический ключ, чтобы открыть личные задания и историю обучения."}</p>
        <Link className="button pupil-button" href="/work" onClick={()=>switchTo(profile.id)}>{profile.studentKey?"Открыть кабинет ученика":"Войти как ученик"}<ArrowRight size={17}/></Link>
      </article>)}
    </div> : <p role="status">Ищем сохранённые входы на этом устройстве…</p>}
    <p className="cabinet-device">Сохранённые входы доступны пользователям этого браузера. На устройстве ученика достаточно войти по его ключу.</p>
  </div>;
}
