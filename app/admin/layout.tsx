import type { Metadata } from "next";
import AdminLayoutClient from "./AdminLayoutClient";

// El panel de administración no debe indexarse en Google.
// Importante: NO bloquear /admin/ en robots.txt — Googlebot necesita
// poder rastrear la página para ver este meta noindex.
export const metadata: Metadata = {
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminLayoutClient>{children}</AdminLayoutClient>;
}
