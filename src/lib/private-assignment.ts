import { exerciseById } from "../content/tasks";
import { customAnswerField } from "./answers";
import type { Assignment } from "./progress";

export function assignmentProblems(assignment:Assignment) {
  return [
    ...assignment.builtIn.flatMap(id=>{ const exercise=exerciseById.get(id); return exercise?[exercise]:[]; }),
    ...assignment.custom.map((entry,index) => ({
      id:`custom-${index}`,title:entry.title,prompt:entry.prompt,
      fields:[customAnswerField(entry)],solutions:entry.solution?[entry.solution]:[],error:"",
    })),
  ];
}
