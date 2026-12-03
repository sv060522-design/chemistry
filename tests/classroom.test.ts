import test from "node:test";
import assert from "node:assert/strict";
import {POST as grade} from "../app/api/practice/route";
import {exercises} from "../src/content/tasks";
import {publicExerciseById,publicExercises} from "../src/lib/task-index";
import {validateUploads} from "../src/lib/work-file-server";
import {workRequestSchema} from "../src/lib/written-work";

test("public exercise data omits answer keys and covers every task",()=>{
  assert.equal(publicExercises.length,exercises.length);
  for(const exercise of exercises){
    const summary=publicExerciseById.get(exercise.id)!;
    assert.equal(summary.title,exercise.title);
    assert.equal(summary.fields.length,exercise.fields.length);
    assert.equal(summary.writtenOnly,exercise.writtenOnly);
    assert.ok(!("solutions" in summary)&&!("hints" in summary)&&!("error" in summary));
    assert.ok(summary.fields.every(field=>!("expected" in field)));
  }
});
function attempt(exercise:string,value:string){
  return grade(new Request("http://localhost/api/practice",{method:"POST",body:JSON.stringify({attempts:[
    {id:"865181a9-e1da-46bb-9cf5-b1dbdeb58600",exercise,answers:[{value}]},
  ]})}));
}
test("short-task keys require a correct attempt and written keys stay private",async()=>{
  const wrong=(await (await attempt("ice","Кислород")).json()).results[0];
  assert.equal(wrong.correct,false);
  assert.equal(wrong.solution,undefined);
  const correct=(await (await attempt("ice","Вода")).json()).results[0];
  assert.equal(correct.correct,true);
  assert.ok(correct.solution.steps.length);
  assert.equal((await attempt("mos23-halides","")).status,404);
});
test("file validation checks supported signatures, limits and filenames",()=>{
  const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a41cAAAAASUVORK5CYII=","base64");
  const upload={name:"../Отчёт? (1).png",mime:"image/png" as const,data:png.toString("base64")};
  assert.equal(validateUploads([upload])[0].name,"Отчёт (1).png");
  assert.throws(()=>validateUploads([{...upload,mime:"application/pdf"}]));
  assert.throws(()=>validateUploads([{...upload,data:upload.data+"="}]));
  const large=Buffer.concat([png,Buffer.alloc(1_100_000)]);
  assert.throws(()=>validateUploads([{...upload,data:large.toString("base64")},{...upload,data:large.toString("base64")}]));
});
test("review requires feedback, a file or a complete valid score",()=>{
  const base={action:"review",id:"865181a9-e1da-46bb-9cf5-b1dbdeb58600",key:"f".repeat(48),feedback:"",score:null,maxScore:null,files:[]};
  assert.equal(workRequestSchema.safeParse(base).success,false);
  assert.equal(workRequestSchema.safeParse({...base,feedback:"Проверь единицы."}).success,true);
  assert.equal(workRequestSchema.safeParse({...base,score:3,maxScore:2}).success,false);
  assert.equal(workRequestSchema.safeParse({...base,score:0,maxScore:5}).success,true);
});
