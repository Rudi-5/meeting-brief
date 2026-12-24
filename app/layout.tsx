import type { Metadata } from "next";
import "./styles.css";
export const metadata: Metadata = {
  title: "Протокол — итоги встречи",
  description: "Из расшифровки разговора в краткое резюме и список поручений.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
