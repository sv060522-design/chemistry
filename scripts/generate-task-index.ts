import { writeFileSync } from "node:fs";
import { exercises } from "../src/content/tasks";

const index=exercises.map(({fields,hints: _hints,solutions: _solutions,error: _error,...exercise})=>({
  ...exercise,
  fields:fields.map(({label,options,kind})=>({label,options,kind})),
  units:fields.map(field=>field.unit ?? null),
}));
writeFileSync(new URL("../src/content/task-index.json",import.meta.url),JSON.stringify(index,null,2)+"\n");
