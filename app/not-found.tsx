import Link from "next/link";

export default function NotFound() {
  return <section className="panel empty"><h1>Страница не найдена</h1><p>Проверь адрес или вернись к обзору курса.</p><Link className="button primary" href="/">На главную</Link></section>;
}
