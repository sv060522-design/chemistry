import { elementBySymbol } from "../content/elements";

type Counts = Record<string, number>;
export type Formula = { atoms: Counts; charge: number };
const sub = "₀₁₂₃₄₅₆₇₈₉";
const supers = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const delimiters: Record<string, string> = { "(": ")", "[": "]" };

export function parseFormula(raw: string): Formula {
  if (raw.length > 160) throw new Error("Формула слишком длинная.");
  let formula = raw.trim().replace(/[₀-₉]/g, char => String(sub.indexOf(char))).replace(/\s*\((aq|s|l|g)\)$/, "");
  formula = formula.replace(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])$/, (_, digits: string, sign: string) =>
    "^" + [...digits].map(char => supers.indexOf(char)).join("") + (sign === "⁺" ? "+" : "-"));
  formula = formula.replace(/[−–]/g, "-");
  const ion = formula.match(/\^(\d{1,2})?([+-])$/);
  let charge = 0;
  if (ion) {
    const magnitude = Number(ion[1] ?? "1");
    if (!magnitude) throw new Error("Заряд иона не может быть нулевым.");
    charge = magnitude * (ion[2] === "+" ? 1 : -1);
    formula = formula.slice(0, -ion[0].length);
  }
  if (formula === "e" && charge === -1) return { atoms: {}, charge };
  if (!formula) throw new Error("Введите формулу, например Ca(OH)2.");
  function add(target: Counts, source: Counts, multiplier: number) {
    for (const [symbol, count] of Object.entries(source)) {
      const total = (target[symbol] ?? 0) + count * multiplier;
      if (total > 1_000_000) throw new Error("Слишком много атомов в формуле.");
      target[symbol] = total;
    }
  }
  const atoms: Counts = {};
  for (const [partIndex, part] of formula.split(/[·.⋅]/).entries()) {
    let pos = 0;
    const readNumber = () => {
      const match = /^\d+/.exec(part.slice(pos));
      if (!match) return 1;
      pos += match[0].length;
      if (match[0].startsWith("0") || match[0].length > 4) throw new Error("Индекс должен быть целым числом от 1 до 9999.");
      return Number(match[0]);
    };
    function group(close = "", depth = 0): Counts {
      if (depth > 12) throw new Error("Слишком много уровней скобок.");
      const counts: Counts = {};
      while (pos < part.length && part[pos] !== close) {
        const opener = part[pos];
        if (delimiters[opener]) {
          pos++;
          const inside = group(delimiters[opener], depth + 1);
          if (part[pos] !== delimiters[opener]) throw new Error("Проверьте парность скобок.");
          pos++;
          add(counts, inside, readNumber());
          continue;
        }
        const symbol = /^[A-Z][a-z]?/.exec(part.slice(pos))?.[0];
        if (!symbol || !elementBySymbol.has(symbol)) throw new Error(`Проверьте запись у «${part.slice(pos, pos + 9)}».`);
        pos += symbol.length;
        add(counts, { [symbol]: 1 }, readNumber());
      }
      if (!Object.keys(counts).length) throw new Error("Группа в формуле пуста.");
      return counts;
    }
    const multiplier = partIndex ? readNumber() : 1;
    add(atoms, group(), multiplier);
  }
  return { atoms, charge };
}

export function molarMass(formula: string, school = true) {
  const { atoms } = parseFormula(formula);
  if (!Object.keys(atoms).length) throw new Error("Введите формулу вещества.");
  return Object.entries(atoms).reduce((sum, [symbol, count]) => {
    const element = elementBySymbol.get(symbol)!;
    if (element.mass.startsWith("[") && !school) throw new Error(`Для ${symbol} нет стандартной атомной массы. Укажите изотоп отдельно.`);
    return sum + count * (school ? element.schoolMass : element.massNumber);
  }, 0);
}

type Term = Formula & { label: string; coefficient: number };
function parseSide(side: string): Term[] {
  const items = side.replace(/(\^\d{0,2})\+/g, "$1⁺").split("+");
  if (items.length > 10) throw new Error("Слишком много веществ для учебного расчёта.");
  return items.map(item => {
    const match = /^(\d{1,4})?\s*(.+)$/.exec(item.trim());
    const label = match?.[2].trim().replace(/(\^\d{0,2})⁺/g, "$1+") ?? "";
    const coefficient = Number(match?.[1] || 1);
    if (coefficient < 1) throw new Error("Коэффициенты должны быть положительными.");
    return { label, coefficient, ...parseFormula(label) };
  });
}

export function equation(raw: string) {
  if (raw.length > 500) throw new Error("Уравнение слишком длинное.");
  const sides = raw.split(/⇌|→|->|=>|=/);
  if (sides.length !== 2) throw new Error("Между реагентами и продуктами поставьте → или =.");
  return { left: parseSide(sides[0]), right: parseSide(sides[1]) };
}

export function checkEquation(raw: string) {
  const { left, right } = equation(raw);
  const symbols = [...new Set([...left, ...right].flatMap(term => Object.keys(term.atoms)))];
  const reduction = (side: Term[], count: (term: Term) => number) => side.reduce((sum, term) => sum + count(term) * term.coefficient, 0);
  const checks = symbols.map(symbol => ({ symbol, left: reduction(left, term => term.atoms[symbol] ?? 0), right: reduction(right, term => term.atoms[symbol] ?? 0) }));
  if ([...left, ...right].some(term => term.charge)) checks.push({ symbol: "Заряд", left: reduction(left, term => term.charge), right: reduction(right, term => term.charge) });
  return { balanced: checks.every(row => row.left === row.right), checks };
}

const abs = (value: bigint): bigint => value < 0n ? -value : value;
function gcd(a: bigint, b: bigint): bigint {
  while (b) [a, b] = [b, a % b];
  return abs(a);
}
type Fraction = { n: bigint; d: bigint };
function fraction(n: bigint, d = 1n): Fraction {
  const divisor = gcd(n, d) * (d < 0n ? -1n : 1n);
  return { n: n / divisor, d: d / divisor };
}
const subtract = (a: Fraction, b: Fraction) => fraction(a.n * b.d - b.n * a.d, a.d * b.d);
const multiply = (a: Fraction, b: Fraction) => fraction(a.n * b.n, a.d * b.d);
const divide = (a: Fraction, b: Fraction) => fraction(a.n * b.d, a.d * b.n);

export function balanceEquation(raw: string) {
  const { left, right } = equation(raw);
  const terms = [...left, ...right];
  const symbols = [...new Set(terms.flatMap(term => Object.keys(term.atoms)))];
  const rows = symbols.map(symbol => terms.map(term => term.atoms[symbol] ?? 0));
  if (terms.some(term => term.charge)) rows.push(terms.map(term => term.charge));
  const matrix = rows.map(row => row.map((count, index) => fraction(BigInt(index < left.length ? count : -count))));
  const pivots: number[] = [];
  for (let column = 0; column < terms.length; column++) {
    const row = pivots.length;
    const swap = matrix.findIndex((values, index) => index >= row && values[column].n !== 0n);
    if (swap === -1) continue;
    [matrix[row], matrix[swap]] = [matrix[swap], matrix[row]];
    const divisor = matrix[row][column];
    matrix[row] = matrix[row].map(value => divide(value, divisor));
    for (const [index, values] of matrix.entries()) {
      if (index === row || values[column].n === 0n) continue;
      const factor = values[column];
      matrix[index] = values.map((value, offset) => subtract(value, multiply(factor, matrix[row][offset])));
    }
    pivots.push(column);
  }
  const free = terms.map((_, index) => index).filter(index => !pivots.includes(index));
  if (free.length !== 1) throw new Error(free.length ? "Возможны разные независимые балансы. Уточните набор веществ." : "С таким набором веществ баланс невозможен.");
  const values = terms.map(() => fraction(1n));
  for (const [index, pivot] of pivots.entries()) values[pivot] = fraction(-matrix[index][free[0]].n, matrix[index][free[0]].d);
  if (values.some(value => value.n <= 0n)) throw new Error("Положительные коэффициенты для всех веществ подобрать нельзя.");
  const common = values.reduce((sum, value) => sum * value.d / gcd(sum, value.d), 1n);
  const integers = values.map(value => value.n * common / value.d);
  const divisor = integers.reduce(gcd);
  const coefficients = integers.map(value => value / divisor);
  if (coefficients.some(value => value > 9999n)) throw new Error("Баланс выходит за пределы учебного калькулятора.");
  const display = terms.map((term, index) => `${coefficients[index] === 1n ? "" : coefficients[index]}${term.label}`);
  return `${display.slice(0, left.length).join(" + ")} → ${display.slice(left.length).join(" + ")}`;
}

export function ionicFormula(cation: string, cationCharge: number, anion: string, anionCharge: number) {
  const fragment = (label: string, count: number) =>
    count === 1 ? label : `${/^[A-Z][a-z]?$/.test(label) ? label : `(${label})`}${count}`;
  const divisor = Number(gcd(BigInt(cationCharge), BigInt(Math.abs(anionCharge))));
  return fragment(cation, Math.abs(anionCharge) / divisor) + fragment(anion, cationCharge / divisor);
}
