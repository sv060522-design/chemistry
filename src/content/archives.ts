// Stable keys are used in saved links, attempts, teacher assignments and private reviews.
type Paper = {
  area:"Москва"|"Московская область"|"Свердловская область";
  year:string;
  grade:"8 класс"|"7–8 классы";
  tasks:string;
  pages:number;
  scope:string;
  topic:string;
  overview:string;
  note?:string;
};

const city = "https://vos.olimpiada.ru/upload/files/Arhive_tasks";
const region = "https://reg.storage.yandexcloud.net/public/olymp_tasks";
const sverdlovsk = "https://zsfond.ru/wp-content/uploads";
const bestFive = "По правилам этого тура в зачёт идут пять лучших решений из шести.";

export const archives = {
  moscow26:{
    area:"Москва", year:"2026/27", grade:"8 класс", pages:9, scope:"12 задач",
    tasks:`${city}/2026-27/mun/chem/tasks-chem-7-8-mun-msk-26-27.pdf`,
    topic:"gases", overview:"Свойства газов, изотопы, расчёты объёма, сплав Вуда и лабораторные приборы.",
    note:"Титульная страница указывает 8 класс. Для задач с несколькими наборами данных подпиши номер набора.",
  },
  moscow:{
    area:"Москва", year:"2025/26", grade:"7–8 классы", pages:7, scope:"12 задач",
    tasks:`${city}/2025-26/mun/chem/tasks-chem-7-8-mun-msk-25-26.pdf`,
    topic:"gases", overview:"Газовые смеси, минералы, растворимость и распознавание образцов соли.",
  },
  moscow24:{
    area:"Москва", year:"2024/25", grade:"7–8 классы", pages:8, scope:"12 задач",
    tasks:`${city}/2024-25/mun/chem/tasks-chem-7-8-mun-msk-24-25.pdf`,
    topic:"stoich", overview:"Состав минерала, избыток реагента, древняя атмосфера, шкалы масс и плотности металлов.",
  },
  moscow23:{
    area:"Москва", year:"2023/24", grade:"7–8 классы", pages:12, scope:"35 пунктов",
    tasks:`${city}/2023-24/mun/chem/tasks-chem-7-8-mun-msk-23-24.pdf`,
    topic:"gases", overview:"Состав воздуха, график разложения, свойства растворов и сравнение оксидов.",
  },
  moscow22:{
    area:"Москва", year:"2022/23", grade:"7–8 классы", pages:5, scope:"12 задач",
    tasks:`${city}/2022-23/mun/chem/tasks-chem-7-8-mun-msk-22-23.pdf`,
    topic:"solubility-curves", overview:"История химии, состав сплавов, растворимость иодида калия и анализ продуктов горения.",
  },
  moscow21:{
    area:"Москва", year:"2021/22", grade:"7–8 классы", pages:5, scope:"13 задач",
    tasks:`${city}/2021-22/mun/chem/tasks-chem-7-8-mun-msk-21-22.pdf`,
    topic:"identification", overview:"Открытие брома, состав сплава, силиконы, молярные массы газов и семь белых порошков.",
  },
  moscow20:{
    area:"Москва", year:"2020/21", grade:"7–8 классы", pages:1, scope:"12 задач",
    tasks:`${city}/2020-21/mun/chem/tasks-chem-7-8-mun-msk-20-21.pdf`,
    topic:"mass", overview:"Смеси газов, модели молекул, свойства оксида цинка и определение камня по плотности.",
    note:"Задания напечатаны на одной длинной странице. Увеличь масштаб и прокручивай вниз. Поля в PDF служат образцом для записи в тетради.",
  },
  moscow19:{
    area:"Москва", year:"2019/20", grade:"8 класс", pages:3, scope:"6 задач",
    tasks:`${city}/2019-20/mun/chem/tasks-chem-8-mun-msk-19-20.pdf`,
    topic:"gases", overview:"Пропуски в уравнениях, нагревание металлов, аэростат Менделеева и парниковые газы.",
    note:"К каждому ответу приведи расчёт или обоснование. В № 5б различай формальный баланс и химическую осуществимость реакции с водой.",
  },
  region:{
    area:"Московская область", year:"2025/26", grade:"7–8 классы", pages:4, scope:"5 задач",
    tasks:`${region}/task_4458_1764309063.pdf`,
    topic:"atoms", overview:"Магнитные свойства ядер, признаки реакций, оксиды и окраска стекла.",
  },
  archive24:{
    area:"Московская область", year:"2024/25", grade:"7–8 классы", pages:4, scope:"5 задач",
    tasks:`${region}/tasks_254_1732636529.pdf`,
    topic:"identification", overview:"Изотопы, формулы солей, искусственный воздух, старинные названия и лабораторная посуда.",
  },
  region23:{
    area:"Московская область", year:"2023/24", grade:"7–8 классы", pages:3, scope:"6 задач",
    tasks:`${region}/tasks_156_1701352320.pdf`,
    topic:"crystal-hydrates", overview:"Общее вещество в реакциях, витамины, кристаллогидрат, электроны в сплаве и два осадка.",
    note:bestFive+" В № 2 округляй только итог. В № 5 для реакции 3 читай «газ Д», для реакции 5 по схеме авторского решения бери вещество Г.",
  },
  region22:{
    area:"Московская область", year:"2022/23", grade:"7–8 классы", pages:5, scope:"6 задач",
    tasks:`${region}/tasks_55_1669913507.pdf`,
    topic:"mole", overview:"Восстановление уравнений, смесь сульфатов, пищевые добавки, распад ядер и график потери массы.",
    note:bestFive,
  },
  region21:{
    area:"Московская область", year:"2021/22", grade:"8 класс", pages:2, scope:"5 задач",
    tasks:`${region}/task_4400_1763482205.pdf`,
    topic:"solutions", overview:"Две порции раствора, схема превращений, смесь газов, ступенчатое обезвоживание и неизвестный оксид.",
    note:"В № 8-1 используй 4,95 г осадка из условия. Для второй порции прими полную нейтрализацию до средней соли.",
  },
  region20:{
    area:"Московская область", year:"2020/21", grade:"8 класс", pages:4, scope:"5 задач",
    tasks:`${region}/task_3416_1762036906.pdf`,
    topic:"identification", overview:"Неизвестный металл, атмосфера Венеры, схемы перегонки, хранение реактивов и пропуски в уравнениях.",
    note:"В № 8-1 у металла в обоих соединениях степень окисления +3. Рисунки к № 8-3 находятся на следующей странице.",
  },
  region19:{
    area:"Московская область", year:"2019/20", grade:"7–8 классы", pages:1, scope:"5 задач",
    tasks:`${region}/task_2999_1761742128.pdf`,
    topic:"formulas", overview:"Сравнение оксидов, бинарные соединения, чашки весов, электронные слои и состав смеси газов.",
    note:"В № 8-1 прими нормальные условия. В № 8-4(3) проверь согласованность двух сравнений. В № 8-5 данные об объёме и плотности противоречат друг другу. Для тренировки используй уменьшение объёма на 15% и объясни расхождение.",
  },
  sverdlovsk25:{
    area:"Свердловская область", year:"2025/26", grade:"7–8 классы", pages:9, scope:"5 задач",
    tasks:`${sverdlovsk}/2025/12/himiya_me_vsosh_zadaniya_7-8-klass.pdf`,
    topic:"stoich", overview:"Химические ребусы, признаки реакций, стехиометрия, растворы и расшифровка уравнений.",
  },
  sverdlovsk24:{
    area:"Свердловская область", year:"2024/25", grade:"7–8 классы", pages:9, scope:"5 задач",
    tasks:`${sverdlovsk}/2024/12/zadaniya-7-8-klass-2.pdf`,
    topic:"crystal-hydrates", overview:"Кроссворд, изотопы, схема получения кислоты, свойства элементов и анализ кристаллогидрата.",
  },
} satisfies Record<string,Paper>;

export type ArchiveKey = keyof typeof archives;
export const archiveKeys = Object.keys(archives) as ArchiveKey[];
export const archiveAreas = [...new Set(archiveKeys.map(key=>archives[key].area))];
export const paperId = (key:ArchiveKey) => `paper-${key}`;
