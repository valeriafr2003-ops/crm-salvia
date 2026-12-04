import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "CRM Parafarmacia Salvia",
  description: "CRM de una parafarmacia ficticia: tienda, web y consultas en una sola ficha por clienta.",
};

const MENU = [
  { href: "/", texto: "Resumen" },
  { href: "/clientas", texto: "Clientas" },
  { href: "/segmentos", texto: "Segmentos" },
  { href: "/calidad", texto: "Calidad" },
  { href: "/regla", texto: "Regla de identidad" },
  { href: "/modelo", texto: "Modelo" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-stone-50 text-stone-900">
        <header className="border-b border-stone-200 bg-white">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3">
            <Link href="/" className="font-semibold text-emerald-800">
              🌿 CRM Parafarmacia Salvia
            </Link>
            <nav className="flex flex-wrap gap-4 text-sm">
              {MENU.map((m) => (
                <Link key={m.href} href={m.href} className="text-stone-600 hover:text-emerald-800">
                  {m.texto}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6">{children}</main>
        <footer className="border-t border-stone-200 py-4 text-center text-xs text-stone-500">
          Proyecto académico · Todos los datos son ficticios
        </footer>
      </body>
    </html>
  );
}
