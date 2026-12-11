import type { ArchiveKey } from "./archives";
export { archives } from "./archives";
export type Unit = "" | "г" | "г/моль" | "моль" | "л" | "м³" | "°C" | "К" | "%" | "моль/л";
export type AnswerField = {
  label: string;
  expected: string[];
  unit?: Unit;
  tolerance?: number;
  options?: string[];
  kind?: "words" | "formula" | "equation" | "set";
};
export type Exercise = {
  id: string; topic: string; title: string; level: "base" | "challenge" | "olymp";
  prompt: string; fields: AnswerField[]; hints: string[]; solutions: string[]; error: string;
  source?: { region: ArchiveKey; number: string; page?: number };
  workbook?: number;
  writtenOnly?: boolean;
};
export type PublicExercise = Omit<Exercise,"fields"|"hints"|"solutions"|"error"> & {
  fields:Pick<AnswerField,"label"|"options"|"kind">[];
  units:(Unit|null)[];
};
