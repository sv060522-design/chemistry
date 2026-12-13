import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AssignmentPage, ProfilePage, TeacherPage } from "../../src/components/accounts";
import { CourseIndex, LessonPage, Overview, SourcesPage } from "../../src/components/course";
import { LabIndex, ToolPage } from "../../src/components/lab";
import { CabinetsPage } from "../../src/components/cabinets";
import { StudentCabinet } from "../../src/components/student-cabinet";
import { BookPage } from "../../src/components/book-reader";
import { PracticePage } from "../../src/components/practice";
import { toolCatalog } from "../../src/components/ui";
import { lessons, lessonById } from "../../src/content/lessons";

type Props = {params:Promise<{section?:string[]}>};
const pages:Record<string,string>={book:"Химия элементов · Мещеряков и Старых",accounts:"Мои кабинеты",course:"Курс химии",practice:"Задачи по химии",olympiad:"Олимпиадная подготовка",lab:"Лаборатория",profile:"Мой прогресс",work:"Ученический кабинет",teacher:"Преподавательский кабинет",sources:"Источники"};

export function generateStaticParams() {
  return [{section:[]},...Object.keys(pages).map(part=>({section:[part]})),
    ...lessons.map(lesson=>({section:["course",lesson.id]})),
    ...toolCatalog.map(tool=>({section:["lab",tool.id]}))];
}
export async function generateMetadata({params}:Props):Promise<Metadata> {
  const [section,id]=(await params).section ?? [];
  if(section==="course"&&id)return {title:lessonById.get(id)?.title};
  if(section==="lab"&&id)return {title:toolCatalog.find(tool=>tool.id===id)?.title};
  if(section==="assignment")return {title:"Вариант преподавателя",robots:{index:false,follow:false}};
  return section ? {title:pages[section]} : {};
}

export default async function Page({params}:Props) {
  const parts=(await params).section ?? [];
  const [section,id]=parts;
  if(parts.length>2)notFound();
  if(!section)return <Overview/>;
  if(section==="course"&&id&&lessonById.has(id))return <LessonPage id={id}/>;
  if(section==="lab"&&id&&toolCatalog.some(tool=>tool.id===id))return <ToolPage id={id}/>;
  if(section==="assignment"&&id&&/^[a-f0-9]{24}$/.test(id))return <AssignmentPage code={id}/>;
  if(id)notFound();
  if(section==="book")return <Suspense fallback={<p>Открываем книгу…</p>}><BookPage/></Suspense>;
  if(section==="course")return <CourseIndex/>;
  if(section==="lab")return <LabIndex/>;
  if(section==="practice"||section==="olympiad")return <Suspense fallback={<p>Загружаем подборку…</p>}><PracticePage olympiad={section==="olympiad"}/></Suspense>;
  if(section==="accounts")return <CabinetsPage/>;
  if(section==="profile")return <ProfilePage/>;
  if(section==="work")return <StudentCabinet/>;
  if(section==="teacher")return <TeacherPage/>;
  if(section==="sources")return <SourcesPage/>;
  notFound();
}
