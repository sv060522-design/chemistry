import type { Metadata } from "next";
import "@fontsource-variable/manrope";
import "./globals.css";
import "./book.css";
import { ProgressProvider } from "../src/components/progress-context";
import { Shell } from "../src/components/shell";

export const metadata: Metadata = {
  title:{default:"ХимЛаб — химия в школе и на олимпиаде",template:"%s | ХимЛаб"},
  description:"Интерактивные уроки химии для 6–9 классов, таблица Менделеева, тренажёры и разборы муниципального этапа ВсОШ.",
  icons:{icon:"/icon.png"},
};
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="ru"><body><ProgressProvider><Shell>{children}</Shell></ProgressProvider></body></html>;
}
