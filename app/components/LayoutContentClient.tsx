"use client";
import { useOnboarding } from "../context/OnboardingContext";
import { usePathname } from "next/navigation";
import { UserProvider } from "../context/UserContext";
import Navbar from "./Navbar";
import Footer from "./Footer";
import ToastContainer from "./ToastContainer";
import BottomBarPublic from "./BottomBarPublic";
import { useTrackPageView } from "../lib/useAnalytics";
import { useEffect } from "react";

export default function LayoutContentClient({ children }: { children: React.ReactNode }) {
  const { showWelcomeGlobal } = useOnboarding();
  const pathname = usePathname();

  // Track page views globally
  useTrackPageView();

  // Configurar scroll restoration manual para evitar problemas al regresar
  useEffect(() => {
    if (typeof window !== "undefined") {
      // Restaurar scroll manualmente al regresar
      window.history.scrollRestoration = "manual";
      
      // Guardar posición del scroll antes de navegar
      const handleBeforeUnload = () => {
        sessionStorage.setItem("scrollPosition", window.scrollY.toString());
      };
      
      // Restaurar scroll al cargar la página
      const savedScroll = sessionStorage.getItem("scrollPosition");
      if (savedScroll) {
        window.scrollTo(0, parseInt(savedScroll, 10));
        sessionStorage.removeItem("scrollPosition");
      }
      
      window.addEventListener("beforeunload", handleBeforeUnload);
      return () => {
        window.removeEventListener("beforeunload", handleBeforeUnload);
      };
    }
  }, [pathname]);

  // Si estamos en /login y showWelcomeGlobal, solo renderiza children (el modal)
  if (pathname === "/login" && showWelcomeGlobal) {
    return <>{children}</>;
  }
  return (
    <>
      <UserProvider>
        <ToastContainer />
        <Navbar />
        {children}
        <Footer />
      </UserProvider>
      <BottomBarPublic />
    </>
  );
}
