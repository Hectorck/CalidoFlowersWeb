"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { useTracking } from "../lib/useAnalytics";
import WhatsAppFloatingButton from "./WhatsAppFloatingButton";
import styles from "./Footer.module.css";

const IconInstagram = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
  </svg>
);

const IconFacebook = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
    <path d="M22 12.061C22 6.505 17.523 2 12 2S2 6.505 2 12.061c0 5.022 3.657 9.184 8.438 9.939v-7.03H7.898v-2.909h2.54V9.845c0-2.53 1.492-3.93 3.777-3.93 1.094 0 2.238.197 2.238.197v2.475h-1.26c-1.243 0-1.63.775-1.63 1.57v1.884h2.773l-.443 2.909h-2.33V22c4.78-.755 8.438-4.917 8.438-9.939z" />
  </svg>
);

const IconWhatsApp = () => (
  <svg viewBox="0 0 32 32" width="15" height="15" fill="currentColor">
    <path d="M19.11 17.205c-.372 0-1.088 1.39-1.518 1.39a.63.63 0 0 1-.315-.1c-.802-.402-1.504-.817-2.163-1.447-.545-.516-1.146-1.29-1.46-1.963a.426.426 0 0 1-.073-.215c0-.33.99-.945.99-1.49 0-.143-.73-2.09-.832-2.335-.143-.372-.214-.487-.6-.487-.187 0-.36-.043-.53-.043-.302 0-.53.115-.746.315-.688.645-1.032 1.318-1.06 2.264v.114c-.015.99.472 1.977 1.017 2.78 1.23 1.82 2.506 3.41 4.554 4.34.616.287 2.035.888 2.722.888.817 0 2.15-.515 2.478-1.318.13-.33.244-.73.244-1.088 0-.058 0-.144-.03-.215-.1-.172-2.434-1.39-2.678-1.39zm-2.908 7.593c-1.747 0-3.48-.53-4.942-1.49L7.793 24.41l1.132-3.337a8.955 8.955 0 0 1-1.72-5.272c0-4.955 4.04-8.995 8.997-8.995S25.2 10.845 25.2 15.8c0 4.958-4.04 8.998-8.998 8.998zm0-19.798c-5.96 0-10.8 4.842-10.8 10.8 0 1.964.53 3.898 1.546 5.574L5 27.176l5.974-1.92a10.807 10.807 0 0 0 16.03-9.455c0-5.958-4.842-10.8-10.802-10.8z" />
  </svg>
);

const IconLocation = () => (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor">
    <path d="M12 2c-4.42 0-8 3.58-8 8 0 5.5 8 12 8 12s8-6.5 8-12c0-4.42-3.58-8-8-8zm0 10.8a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6z" />
  </svg>
);

const socialLinks = [
  { href: "https://www.instagram.com/calidoflower/", label: "Instagram", Icon: IconInstagram },
  { href: "https://wa.me/5930979025033", label: "WhatsApp", Icon: IconWhatsApp },
];

const WHATSAPP_NUMBER = "5930979025033"; // solo números, con código de país, sin '+' ni espacios
const WHATSAPP_DISPLAY = "+593 97 902 5033"; // como se muestra al usuario
const MAPS_URL = "https://maps.app.goo.gl/FiuXBs5VQ9qVUtFo7?g_st=ic";
const Footer: React.FC = () => {
  const pathname = usePathname();
  const { trackLinkClick } = useTracking();

  const showWhatsAppFloating = pathname && !pathname.startsWith("/admin");

  return (
    <>
      <footer className={styles.pdxFooter} style={{ position: "relative", zIndex: -1 }}>
        <div className={styles.ftGlowLeft} />
        <div className={styles.ftGlowRight} />

        {/* Main row */}
        <div className={styles.ftMain}>
          <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-8 items-center">

            {/* Columna 1: Información de la tienda */}
            <div className="flex flex-col items-center md:items-start text-center md:text-left gap-1">
              <span className="text-base font-bold tracking-wide" style={{ color: "var(--color-ink)" }}>
                Cálido Flower
              </span>
              <span className="text-xs" style={{ color: "var(--color-ink-soft)" }}>
                Florería &amp; Regalos Personalizados
              </span>
              <p className="text-xs mt-1 max-w-[220px]" style={{ color: "var(--color-ink-soft)" }}>
                Flores, globos y regalos personalizados para hacer especial cada ocasión.
              </p>
            </div>

            {/* Columna 2: Redes sociales */}
            <div className="w-full flex justify-center">
              <ul className={styles.ftSocials}>
                {socialLinks.map(({ href, label, Icon }) => (
                  <li key={label}>
                    <a
                      href={href}
                      className={styles.ftSocialsLink}
                      target="_blank"
                      rel="noreferrer"
                      title={label}
                      onClick={() => trackLinkClick().catch(console.error)}
                    >
                      <Icon />
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Columna 3: Información de contacto */}
            <div className="flex flex-col items-center md:items-end gap-2.5">
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-xs transition-colors"
                style={{ color: "var(--color-ink-soft)" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-ink)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-ink-soft)")}
                onClick={() => trackLinkClick().catch(console.error)}
              >
                <IconWhatsApp />
                <span>{WHATSAPP_DISPLAY}</span>
              </a>

              <a
                href={MAPS_URL}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 text-xs transition-colors"
                style={{ color: "var(--color-ink-soft)" }}
                onMouseEnter={(e) => (e.currentTarget.style.color = "var(--color-ink)")}
                onMouseLeave={(e) => (e.currentTarget.style.color = "var(--color-ink-soft)")}
                onClick={() => trackLinkClick().catch(console.error)}
              >
                <IconLocation />
                <span>Urdesa - Guayaquil, Ecuador</span>
              </a>
            </div>
          </div>
        </div>

        {/* Divider */}
        <div className={styles.ftDivider} />

        {/* Copyright row */}
        <div className={styles.ftCopyRow}>
          <p className={styles.ftCopyText}>
            © {new Date().getFullYear()} Cálido Flower. Todos los derechos reservados.
          </p>
          <div className={styles.ftCopyRight}>
            <div className={styles.ftBadge}>
              <div className={styles.ftBadgeDot} />
              Hecho en Ecuador
            </div>
            <a
              href="https://www.instagram.com/hector.cobena/"
              target="_blank"
              rel="noreferrer"
              className={styles.ftDevLink}
              onClick={() => trackLinkClick().catch(console.error)}
            >
              Desarrollado por Héctor Cobeña
            </a>
          </div>
        </div>

        {showWhatsAppFloating && <WhatsAppFloatingButton />}
      </footer>
    </>
  );
};

export default Footer;