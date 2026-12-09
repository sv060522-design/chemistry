import assert from "node:assert/strict";
import test from "node:test";
import { elements } from "../src/content/elements";
import { lessons, lessonById } from "../src/content/lessons";
import { archives, exercises } from "../src/content/tasks";
import { checkAnswer, checkAnswers, customAnswerField } from "../src/lib/answers";
import { balanceEquation, checkEquation, ionicFormula, molarMass, parseFormula } from "../src/lib/chemistry";
import { newProgress, progressSchema, recordAttempt } from "../src/lib/progress";

test("all 118 elements have a unique symbol and position", () => {
  assert.equal(elements.length,118);
  assert.equal(new Set(elements.map(element=>element.symbol)).size,118);
  assert.equal(new Set(elements.map(element=>element.group ? `${element.period}/${element.group}` : element.number)).size,118);
  assert.equal(elements[25].symbol,"Fe");
  assert.equal(elements[117].symbol,"Og");
});
test("formula parsing understands grouping, hydrates and ion notation", () => {
  assert.deepEqual(parseFormula("Al₂(SO₄)₃").atoms,{Al:2,S:3,O:12});
  assert.deepEqual(parseFormula("CuSO4·5H2O").atoms,{Cu:1,S:1,O:9,H:10});
  assert.deepEqual(parseFormula("[Fe(CN)6]⁴⁻"),{atoms:{Fe:1,C:6,N:6},charge:-4});
  assert.deepEqual(parseFormula(" e^- "),{atoms:{},charge:-1});
  assert.deepEqual(parseFormula("SO4^2−"),{atoms:{S:1,O:4},charge:-2});
  assert.deepEqual(parseFormula("Na^+(aq)"),{atoms:{Na:1},charge:1});
});
test("malformed formulas are rejected", () => {
  for(const raw of ["", "co2","H0","2H2O","Ca(OH2","H()","H2O.","Xx2","Na[Cl)","Na^0+","Ca(OH)0001","H2O+","Н2О"]) assert.throws(()=>parseFormula(raw),Error,raw);
});
test("molar masses use a documented school or standard approximation", () => {
  assert.equal(molarMass("Al2(SO4)3"),342);
  assert.equal(molarMass("CuSO4·5H2O"),250);
  assert.equal(molarMass("NaCl"),58.5);
  assert.ok(Math.abs(molarMass("H2O",false)-18.015)<0.001);
  assert.throws(()=>molarMass("Og",false));
});
test("balancing finds minimal coefficients for molecular and ionic equations", () => {
  assert.equal(balanceEquation("Mg + O2 = MgO"),"2Mg + O2 → 2MgO");
  assert.equal(balanceEquation("Fe₂O₃ + CO → Fe + CO₂"),"Fe₂O₃ + 3CO → 2Fe + 3CO₂");
  assert.equal(balanceEquation("N2 + H2 → NH3"),"N2 + 3H2 → 2NH3");
  assert.equal(balanceEquation("Al + Fe^2+ → Al^3+ + Fe"),"2Al + 3Fe^2+ → 2Al^3+ + 3Fe");
  assert.equal(balanceEquation("Fe^3+ + e^- → Fe^2+"),"Fe^3+ + e^- → Fe^2+");
  assert.equal(balanceEquation("C2H4 + O2 → CO2 + H2O"),"C2H4 + 3O2 → 2CO2 + 2H2O");
});
test("checked equations detect mismatched charge and unsupported systems", () => {
  assert.equal(checkEquation("Fe^3+ → Fe^2+").balanced,false);
  assert.equal(checkEquation("Ag⁺ + Cl⁻ → AgCl").balanced,true);
  assert.equal(checkEquation("Ca(OH)2 + Na2CO3 → 2NaOH + CaCO3").balanced,true);
  assert.equal(checkEquation("Zn + CuSO4 → ZnSO4 + Cu").balanced,true);
  assert.equal(checkEquation("Na^+(aq) + Cl^-(aq) → NaCl(s)").balanced,true);
  assert.throws(()=>balanceEquation("H2 → H2O"));
  assert.throws(()=>balanceEquation("C + O2 → CO + CO2"));
  assert.throws(()=>checkEquation("0Mg + O2 → MgO"));
});
test("ionic formula builder reduces ratios and preserves polyatomic groups", () => {
  assert.equal(ionicFormula("Mg",2,"O",-2),"MgO");
  assert.equal(ionicFormula("Al",3,"SO4",-2),"Al2(SO4)3");
  assert.equal(ionicFormula("NH4",1,"CO3",-2),"(NH4)2CO3");
});
test("numeric grading accepts decimal commas and equivalent measurement units", () => {
  const field={label:"Объём",unit:"л" as const,expected:["33.6"],tolerance:0.05};
  assert.equal(checkAnswer(field,{value:"33,6",unit:"л"}),"correct");
  assert.equal(checkAnswer(field,{value:"33600",unit:"мл"}),"correct");
  assert.equal(checkAnswer(field,{value:"33,6",unit:"г"}),"unit");
  assert.equal(checkAnswer(field,{value:"34",unit:"л"}),"wrong");
  assert.equal(checkAnswer(field,{value:"33"}),"unit");
  const temperature={label:"T",unit:"К" as const,expected:["300.15"]};
  assert.equal(checkAnswer(temperature,{value:"27",unit:"°C"}),"correct");
});
test("exercise equations accept reordering but require the specified products and minimal balance", () => {
  const field={label:"Уравнение",kind:"equation" as const,expected:["2Mg + O2 → 2MgO"]};
  assert.equal(checkAnswer(field,{value:"O₂ + 2Mg = 2MgO"}),"correct");
  assert.equal(checkAnswer(field,{value:"4Mg + 2O₂ = 4MgO"}),"wrong");
  assert.equal(checkAnswer(field,{value:"Mg + O₂ = MgO₂"}),"wrong");
});
test("every lesson has exercises and all answer keys pass their graders", () => {
  assert.equal(new Set(lessons.map(lesson=>lesson.id)).size,lessons.length);
  assert.equal(new Set(exercises.map(exercise=>exercise.id)).size,exercises.length);
  for(const lesson of lessons) assert.ok(exercises.some(exercise=>exercise.topic===lesson.id),lesson.id);
  for(const exercise of exercises){
    assert.ok(lessonById.has(exercise.topic),exercise.id);
    if(exercise.writtenOnly) {
      assert.equal(exercise.fields.length,0);
      assert.equal(exercise.solutions.length,0);
    } else {
      assert.ok(exercise.hints.length && exercise.solutions.length && exercise.error,exercise.id);
    }
    const feedback=checkAnswers(exercise.fields,exercise.fields.map(field=>({value:field.expected[0],unit:field.unit})));
    assert.ok(feedback.every(status=>status==="correct"),`${exercise.id}: ${feedback.join(", ")}`);
    if(exercise.source){assert.ok(archives[exercise.source.region].tasks.startsWith("https://"));assert.equal(exercise.level,"olymp");}
  }
});
test("quantitative task banks and municipal steps agree with independent calculations", () => {
  for(const exercise of exercises.filter(item=>/^mass-\d+$/.test(item.id))){
    const label=exercise.title.split(" ").at(-1)!;
    assert.equal(Number(exercise.fields[0].expected[0]),molarMass(label));
  }
  for(const exercise of exercises.filter(item=>/^stoich-\d+$/.test(item.id))){
    const grams=Number(exercise.title.match(/([\d,]+) г$/)![1].replace(",","."));
    assert.ok(Math.abs(Number(exercise.fields[1].expected[0]) - grams/molarMass("CaCO3")*22.4)<0.001);
  }
  const get=(id:string)=>exercises.find(exercise=>exercise.id===id)!;
  const idealMoles=200*200/(0.08206*(450+273.15));
  assert.deepEqual(checkAnswers(get("reg-4").fields,[{value:String(idealMoles),unit:"моль"},{value:String(idealMoles*0.5*0.38),unit:"моль"},{value:String(idealMoles*0.5*0.38*22.4),unit:"л"}]),["correct","correct","correct"]);
  assert.deepEqual(checkAnswers(get("mos-2").fields,[{value:String(32/0.288-32)},{value:String(0.81/molarMass("ZnO")),unit:"моль"},{value:"ZnSe"}]),["correct","correct","correct"]);
  assert.equal(197*25+137*18,7391);
  assert.equal(25+18*18,349);
});
test("progress updates keep profiles independent and validate imports", () => {
  const source=newProgress("Кварц");
  const result=recordAttempt(recordAttempt(source,"ice",false),"ice",true);
  assert.deepEqual(source.attempts,{});
  assert.deepEqual(result.attempts.ice,{count:2,right:true});
  assert.ok(progressSchema.safeParse(result).success);
  assert.equal(progressSchema.safeParse({...result,grades:[{date:"2026-11-26T00:00:00Z",correct:6,total:5}]}).success,false);
});

test("teacher formulas preserve element case", () => {
  const field=customAnswerField({title:"Газ",prompt:"Введи формулу.",answer:"CO",kind:"formula",hint:"",solution:"CO"});
  assert.equal(checkAnswer(field,{value:"CO"}),"correct");
  assert.equal(checkAnswer(field,{value:"Co"}),"wrong");
});

test("calculations in the December sources agree with independent formulas and balances", () => {
  const key=(id:string)=>exercises.find(exercise=>exercise.id===id)!;
  assert.equal(Number(key("wb05-9").fields[0].expected[0]),16/molarMass("CuO")*100);
  assert.equal(Number(key("wb05-12").fields[1].expected[0]),30*(2*32/molarMass("FeS2")));
  assert.ok(Math.abs(Number(key("wb05-15").fields[2].expected[0])-(13/65-0.30/2)*65)<0.001);
  assert.equal(Number(key("wb05-22").fields[1].expected[0]),0.5*2*22.4);
  assert.equal(molarMass("PF3"),88);
  assert.equal(molarMass("PF5"),126);
  assert.equal(molarMass("P2F4"),138);
  assert.equal(molarMass("NaPO3"),102);
  assert.equal(molarMass("Na4P2O7"),266);
  assert.equal(Math.round(273*(1.783-1)),214);
  assert.equal(Math.round(36*(1.783 - 32/22.4)/(32/22.4-1)),30);
  assert.ok(checkEquation("Cu2(OH)2CO3 → 2CuO + H2O + CO2").balanced);
});

test("materials exercises obey mass balances, hydrate ratios and molecular stoichiometry",()=>{
  const answers=(id:string)=>exercises.find(item=>item.id===id)!.fields.map(field=>Number(field.expected[0]));
  const close=(id:string,derived:number[],tolerance=1e-8)=>{
    const stored=answers(id);
    assert.equal(stored.length,derived.length);
    stored.forEach((value,i)=>assert.ok(Math.abs(value-derived[i])<=tolerance,id));
  };
  close("mix-balance",[84-9,84-9-15]);
  close("mix-recover",[80*0.25-18,18/(80*0.25)*100]);
  close("solubility-saturate",[36*75/100-18]);
  close("solubility-reverse",[45/(180-45)*100],0.05);
  const remaining=150*28/100;
  close("solubility-cool",[75-remaining,150+remaining]);
  close("solubility-no-crystals",[Math.max(0,18-80*25/100),80*25/100-18]);
  const {atoms}=parseFormula("MgSO4·7H2O");
  close("hydrate-count",[atoms.O,atoms.H]);
  close("hydrate-water",[molarMass("CaSO4·2H2O"),43*2*molarMass("H2O")/molarMass("CaSO4·2H2O")]);
  const waterMoles=(28.6-10.6)/molarMass("H2O");
  close("hydrate-unknown",[waterMoles,waterMoles/(10.6/molarMass("Na2CO3"))]);
  const copperSalt=30*molarMass("CuSO4")/molarMass("CuSO4·5H2O");
  close("hydrate-solution",[copperSalt,100*copperSalt/(30+70)]);
  assert.equal(checkEquation("Al(OH)3 + 3HCl → AlCl3 + 3H2O").balanced,true);
  close("al-hydroxide",[3*0.12,3*0.12*molarMass("H2O")]);
  close("al-ore",[51*0.80,51*0.80*2*molarMass("Al")/molarMass("Al2O3")]);
});

test("new municipal adaptations match atomic ratios, gas coefficients and solution data",()=>{
  const grades=(exercise:string,values:Parameters<typeof checkAnswers>[1])=>checkAnswers(exercises.find(item=>item.id===exercise)!.fields,values);
  assert.deepEqual(grades("mos23-density-brine",[{value:String(252/200)},{value:"28",unit:"%"},{value:"-41"}]),["correct","correct","correct"]);
  const brine=grades("mos23-density-brine",[{value:"1,26"},{value:"28",unit:"г"},{value:"41"}]);
  assert.deepEqual(brine,["correct","unit","wrong"]);
  assert.ok(Math.abs((molarMass("Cl2")/molarMass("F2"))-1.87)<0.01);
  assert.equal(2*17+7*8,90);
  assert.ok(checkEquation("2N2O → 2N2 + O2").balanced);
  assert.ok(checkEquation("3Fe + 4H2O → Fe3O4 + 4H2").balanced);
  assert.deepEqual(grades("mos25-model-masses",["CH4","CHF3","CF4","CH2O"].map(substance=>({value:String(molarMass(substance)),unit:"г/моль"}))),["correct","correct","correct","correct"]);
  assert.ok(Math.abs(100*(5*32)/molarMass("P2S5")-72.07)<0.01);
});
