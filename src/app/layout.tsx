import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
export const metadata: Metadata = { title: "Libro claro | Inventario y billetera", description: "Gestiona tus cuentas, inventario y ventas con claridad." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <ClerkProvider><html lang="es" className={`${inter.variable} bg-background font-sans`}><body>{children}</body></html></ClerkProvider>;
}
