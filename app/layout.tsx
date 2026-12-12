import "./globals.css";

import Footer from "./components/Footer";
import { cookies } from "next/headers";
import Navbar from "./components/Navbar";
import { UserProvider } from "./context/UserContext";
import { OnboardingProvider } from "./context/OnboardingContext";
import { ToastProvider } from "./context/ToastContext";
import LayoutContentClient from "./components/LayoutContentClient";
import { StructuredData } from "./components/StructuredData";
import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Source_Serif_4 } from "next/font/google";

// ISR Global: Revalidar sitio cada 30 minutos
// Optimiza regeneración de página principal y otros contenidos estáticos
export const revalidate = 1800;

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || `https://${process.env.NEXT_PUBLIC_DOMAIN || "calidoflower.com"}`;
const SITE_NAME = "Cálido Flower";
const sourceSerif4 = Source_Serif_4({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-source-serif-4",
});
const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "600"],
  style: ["normal", "italic"],
  variable: "--font-cormorant-garamond",
});

export const metadata: Metadata = {
  title: {
    default: "Cálido Flower: Florería y regalos personalizados en Guayaquil Ecuador",
    template: "%s | Cálido Flower",
  },
  description: "Descubre arreglos florales, ramos de rosas, flores naturales, globos y regalos personalizados en Guayaquil. En Cálido Flower creamos detalles especiales para cumpleaños, aniversarios, bodas y cualquier ocasión que merezca celebrarse",
  keywords: [
    "florería",
    "flores",
    "regalos personalizados",
    "arreglos florales",
    "bouquets",
    "globos",
    "florería Guayaquil",
    "florería Ecuador",
    "Cálido Flower",
    "Urdesa",
  ],
  creator: "Cálido Flower",
  metadataBase: new URL(SITE_URL),
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon-16x16.png",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",

  // Open Graph - Redes Sociales
  openGraph: {
    type: "website",
    locale: "es_EC",
    url: SITE_URL,
    siteName: SITE_NAME,
    title: "Cálido Flower: Florería y regalos personalizados en Guayaquil Ecuador",
    description: "Descubre arreglos florales, ramos de rosas, flores naturales, globos y regalos personalizados en Guayaquil. En Cálido Flower creamos detalles especiales para cumpleaños, aniversarios, bodas y cualquier ocasión que merezca celebrarse",
    images: [
      {
        url: `${SITE_URL}/og-image.jpg`,
        width: 1200,
        height: 630,
        alt: "Cálido Flower - Florería & Regalos Personalizados",
        type: "image/jpeg",
      },
    ],
  },

  // Twitter Card
  twitter: {
    card: "summary_large_image",
    title: "Cálido Flower - Florería & Regalos Personalizados",
    description:
      "Flores frescas, globos y regalos personalizados para hacer especial cada ocasión. Urdesa - Guayaquil, Ecuador.",
    images: [`${SITE_URL}/twitter-image.jpg`],
  },

  // Canonícal URL
  alternates: {
    canonical: SITE_URL,
  },

  // Robots
  robots: {
    index: true,
    follow: true,
    nocache: false,
    googleBot: {
      index: true,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },

  // Verificación
  verification: {
    google: "tu-codigo-google-search-console", // Reemplazar con tu código
  },

  // Apple
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_NAME,
  },
};

// Viewport export - separate from metadata in Next.js 16
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  // Optimizaciones específicas para iOS Safari
  themeColor: "#f6f0e8",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${sourceSerif4.variable} ${cormorantGaramond.variable}`}>
      <head>
        {/* Google Analytics gtag.js - solo cargar si no es WebView para mejor rendimiento */}
        <script
          dangerouslySetInnerHTML={{
            __html: `
              // Detectar WebView para no cargar GA en navegadores in-app
              if (!navigator.userAgent.includes('Instagram') && 
                  !navigator.userAgent.includes('FBAN') && 
                  !navigator.userAgent.includes('FBAV') &&
                  !navigator.userAgent.includes('TikTok') &&
                  !navigator.userAgent.includes('Twitter') &&
                  !navigator.userAgent.includes('LinkedIn') &&
                  !navigator.userAgent.includes('wv')) {
                (function() {
                  var script = document.createElement('script');
                  script.async = true;
                  script.src = 'https://www.googletagmanager.com/gtag/js?id=G-YMXXBX61YT';
                  document.head.appendChild(script);
                  script.onload = function() {
                    window.dataLayer = window.dataLayer || [];
                    function gtag(){dataLayer.push(arguments);}
                    gtag('js', new Date());
                    gtag('config', 'G-YMXXBX61YT');
                  };
                })();
              }
            `,
          }}
        />
        {/* Iconos Material: preconnect reduce la latencia de la fuente de iconos */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/icon?family=Material+Icons+Round" rel="stylesheet" />
        
        <StructuredData />
      </head>
      <body className="relative">
        <ToastProvider>
          <OnboardingProvider>
            <LayoutContentClient>{children}</LayoutContentClient>
          </OnboardingProvider>
        </ToastProvider>
      </body>
    </html>
  );
}