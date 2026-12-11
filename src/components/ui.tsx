import Link from "next/link";
import { Atom, Beaker, Blocks, BookOpen, Calculator, Check, ClipboardList, Clock3, FlaskConical, GraduationCap, Grid3X3, Landmark, LayoutDashboard, LibraryBig, Orbit, Sigma, Trophy, UserRound } from "lucide-react";
import { modules, type Lesson } from "../content/lessons";

export const toolCatalog = [
  {id:"table",title:"Таблица Менделеева",short:"Периодическая таблица",description:"118 элементов с поиском и карточками",color:"blue",icon:Grid3X3},
  {id:"formula",title:"Конструктор формул",short:"Формулы",description:"Из зарядов ионов в формулу вещества",color:"violet",icon:Blocks},
  {id:"reaction",title:"Уравнения реакций",short:"Реакции",description:"Составление, проверка и баланс",color:"green",icon:FlaskConical},
  {id:"calculator",title:"Калькулятор химии",short:"Расчёты",description:"Молярная масса, растворы и стехиометрия",color:"orange",icon:Calculator},
  {id:"demo",title:"Виртуальные опыты",short:"Опыты",description:"Фазы воды и насыщение раствора",color:"blue",icon:Beaker},
];
export const mainNav = [
  {href:"/",label:"Обзор",icon:LayoutDashboard},
  {href:"/course",label:"Курс",icon:BookOpen},
  {href:"/book",label:"Книга · Неорга",icon:LibraryBig},
  {href:"/practice",label:"Задачи",icon:ClipboardList},
  {href:"/olympiad",label:"Олимпиада",icon:Trophy},
  {href:"/lab",label:"Лаборатория",icon:FlaskConical},
];
export const accountNav = [
  {href:"/accounts",label:"Мои кабинеты",icon:LibraryBig},
  {href:"/profile",label:"Мой прогресс",icon:UserRound},
  {href:"/work",label:"Мои задания",icon:ClipboardList},
  {href:"/teacher",label:"Кабинет преподавателя",icon:GraduationCap},
];
export const moduleIcons = {basics:Atom,language:Orbit,calculations:Sigma,inorganic:FlaskConical,advanced:Trophy};
export const moduleMeta = Object.fromEntries(modules.map(module => [module.id,module])) as Record<Lesson["module"],(typeof modules)[number]>;

export function PageIntro({title,description,icon:Icon=LibraryBig}:{title:string;description:string;icon?:typeof LibraryBig}) {
  return <header className="page-intro"><span className="icon-tile violet"><Icon size={25} strokeWidth={1.8}/></span><h1>{title}</h1><p>{description}</p></header>;
}
export function LessonCard({lesson,done=false}:{lesson:Lesson;done?:boolean}) {
  const Icon = moduleIcons[lesson.module];
  const meta = moduleMeta[lesson.module];
  return <Link prefetch={false} className="lesson-card panel" href={`/course/${lesson.id}`}>
    <span className={`icon-tile ${meta.color}`}><Icon size={22} strokeWidth={1.75}/></span>
    <div><div className="card-title">{lesson.title}</div><div className="meta"><Clock3 size={14}/> {lesson.minutes} мин <span className="meta-divider"/> {lesson.grade} классы</div></div>
    {done && <span className="done-icon" aria-label="Урок завершён"><Check size={18}/></span>}
  </Link>;
}
export function SourceNotice({children}:{children:React.ReactNode}) {
  return <div className="source-notice"><Landmark size={19} aria-hidden="true"/><div>{children}</div></div>;
}

const indices = "₀₁₂₃₄₅₆₇₈₉";
const charges = "⁰¹²³⁴⁵⁶⁷⁸⁹";
export function pretty(formula:string) {
  return formula.replace(/\^(\d*)([+-])/g,(_,digits:string,sign:string) =>
    [...digits].map(digit=>charges[Number(digit)]).join("") + (sign === "+" ? "⁺" : "⁻")
  ).replace(/([A-Za-z)\]])(\d+)/g,(_,prefix:string,digits:string) => prefix + [...digits].map(digit=>indices[Number(digit)]).join(""));
}
