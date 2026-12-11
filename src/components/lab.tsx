"use client";

import Link from "next/link";
import { Atom, ChevronRight, FlaskConical, Grid3X3, List, Search } from "lucide-react";
import { useState } from "react";
import { bookElements } from "../content/book";
import { elementBySymbol, elementFacts, elements, families, type Element, type Family } from "../content/elements";
import { balanceEquation, checkEquation, ionicFormula, molarMass, parseFormula } from "../lib/chemistry";
import { PageIntro, pretty, toolCatalog } from "./ui";

const number = (value:number,max=4) => new Intl.NumberFormat("ru-RU",{maximumFractionDigits:max}).format(value);
export function LabIndex() {
  return <><PageIntro title="Лаборатория" description="Проверяй формулы, исследуй свойства элементов и наблюдай за моделями химических явлений." icon={FlaskConical}/>
    <div className="tool-grid">{toolCatalog.map(({id,title,description,icon:Icon,color})=><Link href={`/lab/${id}`} key={id} className="panel tool-card">
      <span className={`icon-tile ${color}`}><Icon size={24}/></span><strong>{title}</strong><p>{description}</p><span className="text-link">Открыть</span>
    </Link>)}</div></>;
}
export function ToolPage({id}:{id:string}) {
  const tool=toolCatalog.find(item=>item.id===id)!;
  return <><nav className="breadcrumb"><Link href="/lab">Лаборатория</Link><ChevronRight size={14}/><span>{tool.short}</span></nav>
    <PageIntro title={tool.title} description={tool.description} icon={tool.icon}/>
    {id==="table"?<Periodic/>:id==="formula"?<FormulaBuilder/>:id==="reaction"?<ReactionTool/>:id==="calculator"?<Calculators/>:<Demonstrations/>}
  </>;
}

function ElementButton({element,selected,disabled,onClick}:{element:Element;selected:boolean;disabled?:boolean;onClick:()=>void}) {
  const small=element.group===0;
  const column=element.group || 4+(small ? element.number-(element.period===6?57:89) : 0);
  return <button type="button" disabled={disabled} onClick={onClick} title={`${element.number} · ${element.name}`} aria-label={`${element.name}, ${element.symbol}, номер ${element.number}`} aria-pressed={selected}
    className={`element-tile family-${element.family} ${selected?"chosen":""}`}
    style={{gridColumn:column,gridRow:small ? element.period+3 : element.period+1}}>
    <small>{element.number}</small><b>{element.symbol}</b><span>{element.mass}</span>
  </button>;
}
function Periodic() {
  const [query,setQuery]=useState("");
  const [family,setFamily]=useState<Family | "">("");
  const [selected,setSelected]=useState("C");
  const [view,setView]=useState<"grid"|"list">("grid");
  const current=elementBySymbol.get(selected)!;
  const q=query.trim().toLocaleLowerCase("ru");
  const available=elements.filter(element=>(!family||element.family===family) && (!q || [element.name,element.symbol,String(element.number),element.symbol==="I"?"Йод":""].some(value=>value.toLocaleLowerCase("ru").includes(q))));
  const visible=view==="list"||!!q;
  return <>
    <div className="panel periodic-panel">
      <div className="table-controls"><div className="search-box"><Search size={19}/><input aria-label="Поиск элемента" placeholder="Название, символ или номер" value={query} onChange={event=>setQuery(event.target.value)}/></div>
        <select aria-label="Семейство" value={family} onChange={event=>setFamily(event.target.value as Family|"")}><option value="">Все семейства</option>{Object.entries(families).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
        <div className="view-toggle"><button type="button" className={view==="grid"?"selected":""} onClick={()=>setView("grid")} aria-label="Таблица" aria-pressed={view==="grid"}><Grid3X3 size={18}/></button><button type="button" className={view==="list"?"selected":""} onClick={()=>setView("list")} aria-label="Справочник списком" aria-pressed={view==="list"}><List size={20}/></button></div>
      </div>
      {visible ? <div className="element-list">{available.map(element=><button key={element.symbol} type="button" className={`element-list-row ${selected===element.symbol?"selected":""}`} aria-pressed={selected===element.symbol} onClick={()=>setSelected(element.symbol)}>
        <span className={`element-chip family-${element.family}`}>{element.symbol}</span><strong>{element.name}</strong><span>Z = {element.number}</span><ChevronRight size={16}/></button>)}
        {!available.length&&<p className="notice">Элементы с такими параметрами не найдены.</p>}
      </div>:<div className="table-scroll periodic-scroll" tabIndex={0} aria-label="Периодическая таблица с горизонтальной прокруткой"><div className="periodic-grid">
        {Array.from({length:18},(_,index)=><span className="group-label" key={index} style={{gridColumn:index+1,gridRow:1}}>{index+1}</span>)}
        {elements.map(element=><ElementButton key={element.symbol} element={element} disabled={!available.includes(element)} selected={selected===element.symbol} onClick={()=>setSelected(element.symbol)}/>)}
        <span className="block-gap" style={{gridColumn:3,gridRow:7}}>57–71</span><span className="block-gap" style={{gridColumn:3,gridRow:8}}>89–103</span>
      </div></div>}
      <div className="family-legend">{Object.entries(families).map(([key,label])=><span key={key}><i className={`family-${key}`}/>{label}</span>)}</div>
    </div>
    <section className="panel element-details" aria-live="polite"><div className={`element-large family-${current.family}`}><span>{current.number}</span><strong>{current.symbol}</strong></div><div>
      <h2>{current.name}</h2><p>{elementFacts[current.symbol] ?? `${families[current.family]}. Элемент ${current.period}-го периода.`}</p>
      <div className="element-facts"><span><strong>{current.number}</strong> протонов</span><span><strong>{current.period}</strong> период</span><span>{current.group?<><strong>{current.group}</strong> группа</>:families[current.family]}</span><span><strong>{current.mass}</strong> {current.mass.startsWith("[")?"массовое число изотопа":"отн. атомная масса"}</span></div>
      {bookElements.has(current.symbol)&&<Link className="text-link book-reference" href={`/book?element=${current.symbol}`}>Читать в «Неорге» · с. {bookElements.get(current.symbol)!.page} <ChevronRight size={15}/></Link>}
      </div></section>
  </>;
}

const cations=[["Na",1,"Натрий"],["K",1,"Калий"],["Ca",2,"Кальций"],["Mg",2,"Магний"],["Al",3,"Алюминий"],["Fe",2,"Железо(II)"],["Fe",3,"Железо(III)"],["NH4",1,"Аммоний"]] as const;
const anions=[["Cl",-1,"Хлорид"],["O",-2,"Оксид"],["OH",-1,"Гидроксид"],["SO4",-2,"Сульфат"],["NO3",-1,"Нитрат"],["CO3",-2,"Карбонат"],["PO4",-3,"Фосфат"]] as const;
function ionLabel(label:string,charge:number) {return pretty(`${label}^${Math.abs(charge)===1?"":Math.abs(charge)}${charge>0?"+":"-"}`);}
function FormulaBuilder() {
  const [cat,setCat]=useState(2);
  const [an,setAn]=useState(2);
  const [raw,setRaw]=useState("Ca(OH)2");
  const c=cations[cat],a=anions[an];
  const formula=ionicFormula(c[0],c[1],a[0],a[1]);
  const parsed=parseFormula(formula);
  let answer:ReturnType<typeof parseFormula>|undefined;
  let error="";
  try{if(raw.trim())answer=parseFormula(raw);}catch(reason){error=(reason as Error).message;}
  return <div className="lab-columns">
    <section className="panel form-panel"><h2>Составить из ионов</h2><p>Подбери катион и анион. Конструктор найдёт наименьшее соотношение, при котором общий заряд равен нулю.</p>
      <div className="form-grid"><label>Катион<select value={cat} onChange={event=>setCat(Number(event.target.value))}>{cations.map(([label,q,title],index)=><option value={index} key={title}>{ionLabel(label,q)} · {title}</option>)}</select></label><label>Анион<select value={an} onChange={event=>setAn(Number(event.target.value))}>{anions.map(([label,q,title],index)=><option value={index} key={title}>{ionLabel(label,q)} · {title}</option>)}</select></label></div>
      <div className="tool-result" aria-live="polite"><strong className="chemical-large">{pretty(formula)}</strong><span>Суммарный заряд: 0</span><span>{Object.entries(parsed.atoms).map(([symbol,count])=>`${symbol}: ${count}`).join(" · ")}</span></div>
      <p className="muted">Формула показывает баланс зарядов. Устойчивость и свойства конкретного соединения зависят от условий.</p>
    </section>
    <section className="panel form-panel"><h2>Прочитать формулу</h2><p>Введи формулу латинскими буквами. Поддерживаются скобки, кристаллизационная вода и ионы.</p>
      <label>Формула<input value={raw} maxLength={160} onChange={event=>setRaw(event.target.value)} placeholder="Al2(SO4)3"/></label>
      <div className="actions presets">{["Al2(SO4)3","CuSO4·5H2O","NH4^+"].map(preset=><button type="button" key={preset} onClick={()=>setRaw(preset)}>{pretty(preset)}</button>)}</div>
      {error?<p className="notice error" role="status">{error}</p>:answer&&<div className="tool-result" aria-live="polite"><strong className="chemical-large">{pretty(raw)}</strong><span>{Object.entries(answer.atoms).map(([symbol,count])=>`${symbol}: ${count}`).join(" · ")}</span><span>Заряд: {answer.charge}</span></div>}
      <p className="muted">Пример записи заряда: SO4^2− или SO₄²⁻.</p>
    </section>
  </div>;
}

const reactions=[
  {left:"CaCO3",right:"CaO + CO2",choices:["CaO + CO2","Ca + CO2","CaO + O2"],explanation:"При термическом разложении карбонат кальция даёт оксид кальция и углекислый газ."},
  {left:"Mg + O2",right:"MgO",choices:["MgO2","MgO","Mg2O3"],explanation:"Оксид магния содержит Mg²⁺ и O²⁻ в отношении 1 : 1."},
  {left:"NaOH + HCl",right:"NaCl + H2O",choices:["Na + Cl2 + H2O","NaCl + H2O","Na2O + HCl"],explanation:"При нейтрализации получаются соль и вода."},
  {left:"CaCl2 + Na2CO3",right:"CaCO3 + NaCl",choices:["CaCO3 + NaCl","CaO + NaCl","CaCl2 + NaOH"],explanation:"В воде образуется осадок CaCO₃. Для NaCl потребуется коэффициент 2."},
];
function ReactionTool() {
  const [stage,setStage]=useState(0);
  const [choice,setChoice]=useState("");
  const [message,setMessage]=useState("");
  const [raw,setRaw]=useState("Mg + O2 → MgO");
  const [checked,setChecked]=useState<ReturnType<typeof checkEquation>>();
  const [balanced,setBalanced]=useState("");
  const [error,setError]=useState("");
  const reaction=reactions[stage];
  const update=(value:string)=>{setRaw(value);setChecked(undefined);setBalanced("");setError("");};
  function run(balance:boolean) {
    setError("");setChecked(undefined);setBalanced("");
    try { if(balance){const result=balanceEquation(raw);setBalanced(result);setChecked(checkEquation(result));}else setChecked(checkEquation(raw)); }
    catch(reason){setError((reason as Error).message);}
  }
  return <div className="lab-columns reaction-columns"><section className="panel form-panel">
    <h2>Проверка и баланс</h2><p>Введи реагенты и продукты. Инструмент сравнит число атомов и суммарный заряд, а при однозначном балансе подберёт коэффициенты.</p>
    <label>Химическое уравнение<input className="equation-input" value={raw} maxLength={500} onChange={event=>update(event.target.value)}/></label>
    <div className="actions presets">{["Mg + O2 → MgO","Fe^3+ + e^- → Fe^2+","CaCO3 → CaO + CO2"].map(preset=><button type="button" key={preset} onClick={()=>update(preset)}>{pretty(preset)}</button>)}</div>
    <div className="actions"><button type="button" className="button primary" onClick={()=>run(false)}>Проверить баланс</button><button type="button" className="button outline" onClick={()=>run(true)}>Подобрать коэффициенты</button></div>
    {error&&<p className="notice error" role="status">{error}</p>}
    {balanced&&<div className="formula-banner" role="status">{pretty(balanced)}</div>}
    {checked&&<><p className={`notice ${checked.balanced?"good":"error"}`} role="status">{checked.balanced?"Баланс атомов и заряда соблюдён.":"Найден дисбаланс."}</p><table className="checks"><thead><tr><th>Проверка</th><th>Слева</th><th>Справа</th></tr></thead><tbody>{checked.checks.map(row=><tr key={row.symbol} className={row.left!==row.right?"mismatch":""}><td>{row.symbol}</td><td>{row.left}</td><td>{row.right}</td></tr>)}</tbody></table></>}
    <p className="muted">Атомный баланс сам по себе не подтверждает, что реакция протекает или что продукты выбраны верно.</p>
  </section><section className="panel form-panel"><h2>Составь реакцию</h2><p>Выбери продукты, затем расставь коэффициенты в рабочей области.</p>
    <div className="formula-banner">{pretty(reaction.left)} → ?</div>
    <label>Продукты<select value={choice} onChange={event=>{setChoice(event.target.value);setMessage("");}}><option value="">Выбери продукты</option>{reaction.choices.map(item=><option key={item} value={item}>{pretty(item)}</option>)}</select></label>
    <div className="actions"><button disabled={!choice} className="button primary" onClick={()=>{setMessage(choice===reaction.right?reaction.explanation:"Попробуй ещё. Сравни классы веществ и набор атомов.");if(choice===reaction.right)update(`${reaction.left} → ${choice}`);}}>Проверить продукты</button>
    <button className="button outline" onClick={()=>{setStage((stage+1)%reactions.length);setChoice("");setMessage("");}}>Следующая реакция</button></div>
    {message&&<p className={`notice ${choice===reaction.right?"good":"error"}`} role="status">{message}</p>}
  </section></div>;
}

const calculators=[["mass","Молярная масса"],["ratio","Массовая доля"],["concentration","Концентрация"],["stoich","Стехиометрия"]] as const;
type CalcMode=(typeof calculators)[number][0];
function readNumber(raw:string,max=1e9) {
  const cleaned=raw.trim().replace(",",".");
  if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(cleaned)) throw new Error("Введи неотрицательное число.");
  const value=Number(cleaned);
  if(!Number.isFinite(value)||value>max) throw new Error("Число выходит за пределы калькулятора.");
  return value;
}
function Calculators() {
  const [mode,setMode]=useState<CalcMode>("mass");
  return <><div className="tabs" aria-label="Виды расчёта">{calculators.map(([id,name])=><button type="button" aria-pressed={mode===id} className={mode===id?"selected":""} key={id} onClick={()=>setMode(id)}>{name}</button>)}</div><Calculation key={mode} mode={mode}/></>;
}
function Calculation({mode}:{mode:CalcMode}) {
  const [formula,setFormula]=useState("H2SO4");
  const [school,setSchool]=useState(true);
  const [x,setX]=useState(mode==="ratio"?"15":mode==="stoich"?"20":"0,2");
  const [y,setY]=useState(mode==="ratio"?"150":mode==="stoich"?"1":"0,5");
  const [z,setZ]=useState("1");
  const [result,setResult]=useState("");
  const [steps,setSteps]=useState("");
  const [error,setError]=useState("");
  function solve() {
    setError("");setResult("");setSteps("");
    try {
      if(mode==="mass"){
        const parsed=parseFormula(formula);
        const mass=molarMass(formula,school);
        setResult(`${number(mass)} г/моль`);
        setSteps(Object.entries(parsed.atoms).map(([symbol,count])=>`${count} × ${number(school?elementBySymbol.get(symbol)!.schoolMass:elementBySymbol.get(symbol)!.massNumber)} (${symbol})`).join(" + "));
      }else{
        const a=readNumber(x),b=readNumber(y);
        if(!b)throw new Error("Знаменатель должен быть больше нуля.");
        if(mode==="ratio"){
          if(a>b)throw new Error("Масса вещества не может превышать массу раствора.");
          setResult(`${number(a/b*100)}%`);setSteps(`${number(a)} г / ${number(b)} г × 100%`);
        }else if(mode==="concentration"){
          setResult(`${number(a/b)} моль/л`);setSteps(`${number(a)} моль / ${number(b)} л`);
        }else{
          const c=readNumber(z,9999);
          if(a<0||!Number.isInteger(b)||!Number.isInteger(c)||!c||b>9999)throw new Error("Коэффициенты должны быть целыми от 1 до 9999.");
          setResult(`${number(a*c/b)} моль`);setSteps(`${number(a)} моль × ${c} / ${b}`);
        }
      }
    }catch(reason){setError((reason as Error).message);}
  }
  const [first,second]=mode==="ratio"?["Масса растворённого вещества, г","Масса раствора, г"]:mode==="stoich"?["Известное количество вещества, моль","Коэффициент известного вещества"]:["Количество вещества, моль","Объём раствора, л"];
  return <section className="panel form-panel calculate-panel"><h2>{calculators.find(item=>item[0]===mode)?.[1]}</h2>
    {mode==="stoich"&&<p>Используй коэффициенты уже уравненной реакции. Например, в CaCO₃ → CaO + CO₂ отношение CaCO₃ к CO₂ равно 1 : 1.</p>}
    <form onSubmit={event=>{event.preventDefault();solve();}}>
      {mode==="mass"?<><label>Формула<input value={formula} maxLength={160} onChange={event=>setFormula(event.target.value)}/></label><label className="check-label"><input type="checkbox" checked={school} onChange={event=>setSchool(event.target.checked)}/> Использовать школьные округления</label></>:
        <div className="form-grid"><label>{first}<input value={x} inputMode="decimal" onChange={event=>setX(event.target.value)}/></label><label>{second}<input value={y} inputMode="decimal" onChange={event=>setY(event.target.value)}/></label>
          {mode==="stoich"&&<label>Коэффициент искомого вещества<input value={z} inputMode="numeric" onChange={event=>setZ(event.target.value)}/></label>}</div>}
      <button className="button primary">Рассчитать</button>
    </form>
    {error&&<p role="status" className="notice error">{error}</p>}
    {result&&<div className="tool-result" role="status"><strong className="chemical-large">{result}</strong><span>{steps}</span></div>}
  </section>;
}

const phaseInfo=[
  ["Лёд","В твёрдой фазе молекулы колеблются около упорядоченных положений."],
  ["Жидкая вода","Молекулы остаются близко и могут перемещаться друг относительно друга."],
  ["Пар","Молекулы в среднем находятся гораздо дальше друг от друга и свободно движутся."],
];
const amounts=[0,1,2];
function Demonstrations() {
  const [phase,setPhase]=useState(0);
  const [salt,setSalt]=useState(23);
  const capacity=36;
  const dissolved=Math.min(salt,capacity);
  return <div className="lab-columns">
    <section className="panel form-panel"><h2>Три состояния воды</h2><p>Меняй состояние и наблюдай за условным расположением молекул.</p>
      <div className="tabs phase-tabs">{phaseInfo.map(([title],index)=><button key={title} className={phase===index?"selected":""} aria-pressed={phase===index} onClick={()=>setPhase(index)}>{title}</button>)}</div>
      <div className={`particles phase-${phase}`} role="img" aria-label={`Схема расположения молекул: ${phaseInfo[phase][0]}`}>{amounts.flatMap(y=>[0,1,2,3].map(x=><i key={`${x}-${y}`} style={{"--x":x,"--y":y,"--shift":((x+y)%3)-1} as React.CSSProperties}/>))}</div>
      <p aria-live="polite">{phaseInfo[phase][1]} Формула молекулы сохраняется: H₂O.</p>
    </section>
    <section className="panel form-panel"><h2>Как насыщается раствор</h2><p>Модель для 100 г воды при комнатной температуре. Допущение: в этих условиях может раствориться до 36 г NaCl.</p>
      <label>Добавлено соли: {salt} г<input type="range" min="0" max="60" value={salt} onChange={event=>setSalt(Number(event.target.value))}/></label>
      <div className="salt-chart" role="img" aria-label={`Растворилось ${dissolved} г, в осадке ${salt-dissolved} г`}><span style={{width:`${dissolved/60*100}%`}}/><i style={{width:`${(salt-dissolved)/60*100}%`}}/></div>
      <div className="actions legend"><span><i/> Растворилось {dissolved} г</span><span><i/> Осадок {salt-dissolved} г</span></div>
      <div className="tool-result" aria-live="polite"><strong>{salt>=capacity?"Раствор насыщен":"Раствор ненасыщен"}</strong><span>ω(NaCl) = {dissolved}/{100+dissolved} ≈ {number(dissolved/(100+dissolved)*100,1)}%</span></div>
    </section>
  </div>;
}
