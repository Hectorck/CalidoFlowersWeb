"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTracking } from "../lib/useAnalytics";
import WhatsAppFloatingButton from "./WhatsAppFloatingButton";
import styles from "./Footer.module.css";

// ─────────────────────────────────────────────
// Íconos
// ─────────────────────────────────────────────
const IconInstagram = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
  </svg>
);

const IconWhatsApp = () => (
  <svg viewBox="0 0 32 32" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M19.11 17.205c-.372 0-1.088 1.39-1.518 1.39a.63.63 0 0 1-.315-.1c-.802-.402-1.504-.817-2.163-1.447-.545-.516-1.146-1.29-1.46-1.963a.426.426 0 0 1-.073-.215c0-.33.99-.945.99-1.49 0-.143-.73-2.09-.832-2.335-.143-.372-.214-.487-.6-.487-.187 0-.36-.043-.53-.043-.302 0-.53.115-.746.315-.688.645-1.032 1.318-1.06 2.264v.114c-.015.99.472 1.977 1.017 2.78 1.23 1.82 2.506 3.41 4.554 4.34.616.287 2.035.888 2.722.888.817 0 2.15-.515 2.478-1.318.13-.33.244-.73.244-1.088 0-.058 0-.144-.03-.215-.1-.172-2.434-1.39-2.678-1.39zm-2.908 7.593c-1.747 0-3.48-.53-4.942-1.49L7.793 24.41l1.132-3.337a8.955 8.955 0 0 1-1.72-5.272c0-4.955 4.04-8.995 8.997-8.995S25.2 10.845 25.2 15.8c0 4.958-4.04 8.998-8.998 8.998zm0-19.798c-5.96 0-10.8 4.842-10.8 10.8 0 1.964.53 3.898 1.546 5.574L5 27.176l5.974-1.92a10.807 10.807 0 0 0 16.03-9.455c0-5.958-4.842-10.8-10.802-10.8z" />
  </svg>
);

const IconLocation = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M12 2c-4.42 0-8 3.58-8 8 0 5.5 8 12 8 12s8-6.5 8-12c0-4.42-3.58-8-8-8zm0 10.8a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6z" />
  </svg>
);

const IconArrow = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

// ─────────────────────────────────────────────
// Datos de contacto
// ─────────────────────────────────────────────
const WHATSAPP_NUMBER = "5930979025033"; // solo números, con código de país, sin '+' ni espacios
const WHATSAPP_DISPLAY = "+593 97 902 5033"; // como se muestra al usuario
const WHATSAPP_MESSAGE = "Hola Cálido Flower, me gustaría información sobre un arreglo o regalo personalizado.";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(WHATSAPP_MESSAGE)}`;
const INSTAGRAM_URL = "https://www.instagram.com/calidoflower/";
const INSTAGRAM_HANDLE = "@calidoflower";
const MAPS_URL = "https://maps.app.goo.gl/FiuXBs5VQ9qVUtFo7?g_st=ic";
const LOCATION_TEXT = "Urdesa - Guayaquil, Ecuador";

const socialLinks = [
  { href: INSTAGRAM_URL, label: "Instagram", Icon: IconInstagram },
  { href: WHATSAPP_URL, label: "WhatsApp", Icon: IconWhatsApp },
];

const navLinks = [
  { href: "/", label: "Inicio" },
  { href: "/productos", label: "Catálogo" },
  { href: "/blogs", label: "Blogs" },
];

const Footer: React.FC = () => {
  const pathname = usePathname();
  const { trackLinkClick } = useTracking();

  const showWhatsAppFloating = pathname && !pathname.startsWith("/admin");

  // El tracking nunca debe bloquear la navegación del enlace
  const track = () => {
    try {
      Promise.resolve(trackLinkClick()).catch(console.error);
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <>
      <footer className={styles.footer}>
        <div className={styles.glowLeft} aria-hidden="true" />
        <div className={styles.glowRight} aria-hidden="true" />

        <div className={styles.inner}>
          {/* ── Banda de llamada a la acción ── */}
          <section className={styles.cta}>
            <div className={styles.ctaCopy}>
              <p className={styles.ctaEyebrow}>Hacemos especial cada ocasión</p>
              <h2 className={styles.ctaTitle}>¿Buscas el detalle perfecto?</h2>
              <p className={styles.ctaText}>
                Cuéntanos qué celebras y armamos un arreglo hecho a tu medida.
              </p>
            </div>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noreferrer"
              className={styles.ctaButton}
              onClick={track}
            >
              <IconWhatsApp />
              <span>Escríbenos por WhatsApp</span>
              <IconArrow />
            </a>
          </section>

          {/* ── Columnas ── */}
          <div className={styles.grid}>
            {/* Marca */}
            <div className={styles.brandCol}>
              <span className={styles.brandMark}>
                <span className={styles.brandName}>Cálido</span>
                <span className={styles.brandSub}>Flower</span>
              </span>
              <p className={styles.brandTagline}>Florería &amp; Regalos Personalizados</p>
              <p className={styles.brandDesc}>
                Flores, globos y regalos personalizados para hacer especial cada ocasión.
              </p>

              <ul className={styles.socials}>
                {socialLinks.map(({ href, label, Icon }) => (
                  <li key={label}>
                    <a
                      href={href}
                      className={styles.socialLink}
                      target="_blank"
                      rel="noreferrer"
                      title={label}
                      aria-label={label}
                      onClick={track}
                    >
                      <Icon />
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Navegación */}
            <nav className={styles.col} aria-label="Enlaces del footer">
              <span className={styles.colLabel}>Explora</span>
              <ul className={styles.links}>
                {navLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className={styles.link}>
                      <span className={styles.linkDot} aria-hidden="true" />
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Contacto */}
            <div className={styles.col}>
              <span className={styles.colLabel}>Contacto</span>
              <ul className={styles.contactList}>
                <li>
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.contactItem}
                    onClick={track}
                  >
                    <span className={styles.contactIcon}><IconWhatsApp /></span>
                    <span className={styles.contactText}>
                      <span className={styles.contactLabel}>WhatsApp</span>
                      <span className={styles.contactValue}>{WHATSAPP_DISPLAY}</span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href={INSTAGRAM_URL}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.contactItem}
                    onClick={track}
                  >
                    <span className={styles.contactIcon}><IconInstagram /></span>
                    <span className={styles.contactText}>
                      <span className={styles.contactLabel}>Instagram</span>
                      <span className={styles.contactValue}>{INSTAGRAM_HANDLE}</span>
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    href={MAPS_URL}
                    target="_blank"
                    rel="noreferrer"
                    className={styles.contactItem}
                    onClick={track}
                  >
                    <span className={styles.contactIcon}><IconLocation /></span>
                    <span className={styles.contactText}>
                      <span className={styles.contactLabel}>Ubicación</span>
                      <span className={styles.contactValue}>{LOCATION_TEXT}</span>
                    </span>
                  </a>
                </li>
              </ul>
            </div>
          </div>

          {/* ── Divisor ── */}
          <div className={styles.divider} />

          {/* ── Copyright ── */}
          <div className={styles.bottom}>
            <p className={styles.copyText}>
              © {new Date().getFullYear()} Cálido Flower. Todos los derechos reservados.
            </p>
            <div className={styles.bottomRight}>
              <div className={styles.badge}>
                <span className={styles.badgeDot} />
                Hecho en Ecuador
              </div>
              <span itemScope itemType="https://schema.org/Organization">
                <a
                  itemProp="url"
                  href="https://nexel-ec.vercel.app/proyectos/pagina-web-calido-flower"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.devLink}
                  title="Caso de éxito: Tienda virtual Cálido Flower desarrollada por Nexel"
                  onClick={track}
                >
                  Desarrollado por <span itemProp="name">Nexel</span>
                </a>
              </span>
            </div>
          </div>
        </div>
      </footer>

      {/* Fuera del <footer>: así no queda atrapado en su stacking context ni lo recorta su overflow */}
      {showWhatsAppFloating && <WhatsAppFloatingButton />}
    </>
  );
};

export default Footer;