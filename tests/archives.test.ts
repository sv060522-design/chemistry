import test from "node:test";
import assert from "node:assert/strict";
import { archives, archiveKeys, paperId } from "../src/content/archives";
import { municipalPractice, recentMunicipalPractice } from "../src/content/municipal-papers";
import { exerciseById } from "../src/content/tasks";
import { publicExerciseById } from "../src/lib/task-index";
import { checkAnswer } from "../src/lib/answers";
import { POST as grade } from "../app/api/practice/route";

test("municipal originals have distinct stable written submissions and no published review URLs",async()=>{
  const keys=new Set<string>(), urls=new Set<string>();
  for(const key of archiveKeys){
    const paper=archives[key],id=paperId(key);
    keys.add(paper.area+" "+paper.year);
    urls.add(paper.tasks);
    const task=publicExerciseById.get(id)!;
    assert.equal(task.source?.region,key);
    assert.equal(task.writtenOnly,true);
    assert.ok(task.title.length<=100 && id.length<=64);
    if(paper.area==="Свердловская область")assert.match(paper.tasks,/^https:\/\/zsfond\.ru\/wp-content\/uploads\/202[45]\/12\/[\w-]+\.pdf$/);
    else assert.match(paper.tasks,/^https:\/\/(vos\.olimpiada\.ru|reg\.storage\.yandexcloud\.net)\/.*\/tasks?[-_][\w-]+\.pdf$/);
    const request=new Request("http://localhost/api/practice",{method:"POST",
      body:JSON.stringify({attempts:[{id:crypto.randomUUID(),exercise:id,answers:[]}]})});
    assert.equal((await grade(request)).status,404);
  }
  assert.equal(keys.size,archiveKeys.length);
  assert.equal(urls.size,archiveKeys.length);
  for(const year of ["2019/20","2020/21","2021/22","2022/23","2023/24","2024/25","2025/26"]){
    for(const area of ["Москва","Московская область"])assert.ok(keys.has(area+" "+year));
  }
  assert.equal(archives.archive24.area,"Московская область");
  assert.doesNotMatch(JSON.stringify(archives),/\/(ans|sol)[-_]/);
});

test("every additional municipal paper has two independently graded practice problems with in-range citations",()=>{
  for(const region of ["moscow19","moscow20","moscow21","moscow22","moscow24","region19","region20","region21","region22","region23"]){
    const tasks=municipalPractice.filter(task=>task.source?.region===region);
    assert.ok(tasks.length>=2,region);
  }
  for(const task of [...municipalPractice,...recentMunicipalPractice]){
    const citation=task.source!;
    assert.ok(citation.page && citation.page>0 && citation.page<=archives[citation.region].pages,task.id);
    assert.deepEqual(publicExerciseById.get(task.id)?.source,citation,task.id);
    assert.ok(!task.writtenOnly && task.fields.length>0,task.id);
  }
});

test("quantitative archive adaptations match mass, composition and temperature calculations",()=>{
  const field=(id:string,n:number)=>exerciseById.get(id)!.fields[n];
  const expectValue=(id:string,n:number,answer:number,unit?:string)=>{
    assert.equal(checkAnswer(field(id,n),{value:String(answer),unit}),"correct",id);
  };
  const nSi=4.5/60,nN=2*1.12/22.4;
  expectValue("msk24-silicon",0,nSi*1000,"ммоль");
  expectValue("msk24-silicon",1,nN,"моль");
  expectValue("msk24-silicon",3,nSi*28+nN*14,"г");
  expectValue("msk24-excess",1,(56-32)*100/56,"%");
  expectValue("msk22-alloy",0,200*(30-25)/(30-10),"г");
  expectValue("msk22-alloy",1,200*(25-10)/(30-10),"г");
  expectValue("msk22-iodide",0,273.15+(100*60/40-128)/0.8,"К");
  assert.equal(checkAnswer(field("msk22-iodide",0),{value:"27,5",unit:"г"}),"unit");
  const salt=128+0.8*90;
  expectValue("msk22-iodide",1,salt*100/(salt+100),"%");
  expectValue("msk21-chloride",0,Math.round(35.5/0.2185-35.5));
  expectValue("msk20-ozone",1,100*(1.05*32-32)/16,"%");
  expectValue("msk20-intermetallic",0,Number((100*46/85).toFixed(1)),"%");
  expectValue("msk20-intermetallic",2,23*2+39);
  expectValue("msk19-greenhouse",2,(12+4*19)/2);
  expectValue("mo23-retinol",0,Math.round((83.9/12)/(5.6/16)));
  expectValue("mo23-retinol",1,10.5/(5.6/16));
  const dry=(4+5.3)*0.315;
  expectValue("mo23-hexahydrate",1,dry,"г");
  assert.equal(Math.round(dry*108/(5.3-dry)-3*35.5),27);
  const sulfur=1/4, iron=sulfur*0.75;
  expectValue("mo22-sulfates",2,iron*56+sulfur*32+16,"г");
  expectValue("mo22-phosphate",1,Math.round((64/0.302-95)/3));
  const base=(4.95/99*2+3.92/98*3)*40;
  expectValue("mo21-base",2,100*base/(200+base),"%");
  expectValue("mo21-gypsum",0,Math.round(136/(1-0.0621)),"г/моль");
  expectValue("mo21-gypsum",1,Math.round((136/(1-0.0621)/(1-0.157)-136)/18));
  expectValue("mo20-halide",0,(3*127-4*48)/7);
  expectValue("mo19-oxides",1,0.224*32/22.4,"г");

  const venusMass=(965*44+35*28)/1000;
  expectValue("msk26-venus-atmosphere",0,venusMass,"г/моль");
  expectValue("msk26-venus-atmosphere",1,Math.round(100*venusMass/28)/100);
  expectValue("msk26-xenon-balance",0,Math.round(100*(2*8.8/169)/(5/12))/100);
  expectValue("msk26-xenon-balance",2,Math.round((8.8/169)*8.314*298));
  const sulfurDioxide=115.2/(32+2*16);
  expectValue("sv25-sulfur-dioxide-amount",1,sulfurDioxide*22.4,"л");
  expectValue("sv25-sulfur-dioxide-amount",2,sulfurDioxide*6.02);
  expectValue("msk24-ancient-air",2,100*(29-28)/(44-28),"%");
  expectValue("msk24-helium-mass-scale",3,100*32/44,"%");
  expectValue("msk24-partial-phosphate",0,(12/56)/(7/98));
});
