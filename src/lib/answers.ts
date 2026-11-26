import type { AnswerField } from "../content/tasks";
import type { CustomProblem } from "./progress";
import { balanceEquation, checkEquation, equation, parseFormula } from "./chemistry";

export type AnswerInput = { value: string; unit?: string };
type Result = "correct" | "wrong" | "unit" | "empty";
export const unitOptions = ["г","кг","г/моль","кг/моль","моль","ммоль","л","мл","м³","К","°C","%","моль/л"];
const units: Record<string, [string, number, number?]> = {
  "г":["mass",1], "кг":["mass",1000], "г/моль":["molar-mass",1], "кг/моль":["molar-mass",1000],
  "моль":["moles",1], "ммоль":["moles",0.001], "л":["volume",1], "мл":["volume",0.001], "м³":["volume",1000],
  "К":["temperature",1], "°C":["temperature",1,273.15], "%":["percent",1], "моль/л":["concentration",1],
};
const norm = (text: string) => text.trim().replace(/[₀-₉]/g, value => String("₀₁₂₃₄₅₆₇₈₉".indexOf(value))).replace(/\s/g, "").replace(/[−–]/g,"-").replace(/[⋅·]/g,".");
const setKey = (text: string) => text.split(/[,;]+/).map(norm).sort().join(",");
function equationKey(input: string) {
  const sides = equation(input);
  const signature = (term: ReturnType<typeof equation>["left"][number]) =>
    `${term.coefficient}:${term.charge}:${Object.entries(term.atoms).sort().map(pair => pair.join(":")).join(",")}`;
  return [sides.left,sides.right].map(side => side.map(signature).sort().join("+")).join("→");
}

export function checkAnswer(field: AnswerField, input?: AnswerInput): Result {
  const value = input?.value?.trim() ?? "";
  if (!value) return "empty";
  if (field.unit !== undefined) {
    if (!/^[+-]?(?:\d+(?:[,.]\d*)?|[,.]\d+)(?:e[+-]?\d+)?$/i.test(value.replace(/−/g,"-"))) return "wrong";
    const number = Number(value.replace(",",".").replace("−","-"));
    if (!Number.isFinite(number)) return "wrong";
    let normalized = number;
    if (field.unit) {
      const target = units[field.unit];
      const actual = units[input?.unit ?? ""];
      if (!actual || actual[0] !== target[0]) return "unit";
      normalized = (number * actual[1] + (actual[2] ?? 0) - (target[2] ?? 0)) / target[1];
    }
    return field.expected.some(expected => Math.abs(normalized - Number(expected)) <= (field.tolerance ?? 0) + 1e-9) ? "correct" : "wrong";
  }
  if (field.kind === "equation") {
    try {
      const key = equationKey(value);
      return checkEquation(value).balanced && field.expected.some(answer => equationKey(balanceEquation(answer)) === key) ? "correct" : "wrong";
    } catch {
      return "wrong";
    }
  }
  if (field.kind === "set") return field.expected.some(answer => setKey(answer) === setKey(value)) ? "correct" : "wrong";
  if (field.kind === "formula") {
    try { parseFormula(value); } catch { return "wrong"; }
    return field.expected.some(answer => norm(answer) === norm(value)) ? "correct" : "wrong";
  }
  return field.expected.some(answer => norm(answer).toLocaleLowerCase("ru") === norm(value).toLocaleLowerCase("ru")) ? "correct" : "wrong";
}

export function checkAnswers(fields: AnswerField[], values: AnswerInput[]) {
  return fields.map((field,index) => checkAnswer(field, values[index]));
}

export function customAnswerField(problem: CustomProblem): AnswerField {
  return {label:"Ответ",expected:[problem.answer],kind:problem.kind};
}
