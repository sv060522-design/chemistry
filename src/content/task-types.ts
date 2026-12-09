export type Unit = "" | "г" | "г/моль" | "моль" | "л" | "м³" | "К" | "%" | "моль/л";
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
  source?: { region: keyof typeof archives; number: string; page?: number };
  workbook?: number;
  writtenOnly?: boolean;
};
export const archives = {
  moscow23: {
    area:"Москва", year:"2023/24",
    tasks:"https://vos.olimpiada.ru/upload/files/Arhive_tasks/2023-24/mun/chem/tasks-chem-7-8-mun-msk-23-24.pdf",
  },
  archive24: {
    area:"", year:"2024/25",
    tasks:"https://reg.storage.yandexcloud.net/public/olymp_tasks/tasks_254_1732636529.pdf",
  },
  moscow: {
    area: "Москва",
    year: "2025/26",
    tasks: "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/mun/chem/tasks-chem-7-8-mun-msk-25-26.pdf",
  },
  region: {
    area: "Московская область",
    year: "2025/26",
    tasks: "https://reg.storage.yandexcloud.net/public/olymp_tasks/task_4458_1764309063.pdf",
  },
};

export type PublicExercise = Omit<Exercise,"fields"|"hints"|"solutions"|"error"> & {
  fields:Pick<AnswerField,"label"|"options"|"kind">[];
  units:(Unit|null)[];
};
