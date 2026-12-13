"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import Image from "next/image";
import InfoSlider from "./InfoSlider";
import { collection, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import {
  mapCategorySnapshot,
  sortCategoriasByOrder,
} from "../lib/categorias-db";
import { obtenerProductos } from "../lib/productos-db";
import { useUser } from "../context/UserContext";
import { productMatches } from "../lib/search-utils";
import { isWebViewOrLowPerformance } from "../lib/webview-detect";

// ─────────────────────────────────────────────
// Paleta de marca — Cálido Flower
// Fondos claros (crema / rosa / amarillo / salvia); la tinta oscura solo en textos
// ─────────────────────────────────────────────
const BRAND = {
  bg: "color-mix(in srgb, var(--background) 94%, transparent)",
  bgSolid: "var(--background, #ffffff)",
  bgSoft: "var(--card, #ffffff)",
  accent: "var(--color-sage-dark)",       // iconos decorativos
  blush: "var(--primary)",                // rosa de marca
  butter: "var(--secondary)",             // amarillo de marca
  border: "var(--border)",
  borderSoft: "color-mix(in srgb, var(--border) 70%, transparent)",
  text: "var(--foreground, #2d2a26)",     // tinta, solo texto
  textMuted: "var(--textSecondary)",
  inputBg: "color-mix(in srgb, var(--primary) 22%, var(--background))",
};

// ─────────────────────────────────────────────
// Acordeón de categorías para el drawer móvil
// ─────────────────────────────────────────────
function MobileCategoriesAccordion({ basePath }: { basePath: string }) {
  const [categorias, setCategorias] = React.useState<any[]>([]);
  const [openCat, setOpenCat] = React.useState<string | null>(null);
  const [openSub, setOpenSub] = React.useState<string | null>(null);

  React.useEffect(() => {
    const unsub = onSnapshot(collection(db, "categorias"), (snap) => {
      setCategorias(sortCategoriasByOrder(mapCategorySnapshot(snap.docs)));
    });
    return () => unsub();
  }, []);

  return (
    <div className="flex flex-col gap-1 my-3">
      <p className="text-xs font-semibold uppercase tracking-wider px-2 mb-1"
        style={{ color: BRAND.textMuted }}>
        Categorías
      </p>
      {categorias.map((cat) => (
        <div key={cat.id}>
          <button
            type="button"
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-primary/40"
            style={{ color: BRAND.text }}
            onClick={() =>
              setOpenCat(openCat === cat.id ? null : cat.id)
            }
          >
            <span className="flex items-center gap-2">
              {cat.icono && (
                <span className="material-icons-round text-base"
                  style={{ color: BRAND.accent }}>
                  {cat.icono}
                </span>
              )}
              {cat.nombre}
            </span>
            {cat.subcategorias?.length > 0 && (
              <span
                className="material-icons-round text-sm transition-transform duration-200"
                style={{
                  color: BRAND.text,
                  transform: openCat === cat.id ? "rotate(180deg)" : "rotate(0deg)",
                }}
              >
                arrow_drop_down
              </span>
            )}
          </button>

          {cat.subcategorias?.length > 0 && openCat === cat.id && (
            <div className="ml-4 mb-1 rounded-xl overflow-hidden border"
              style={{ borderColor: BRAND.border, background: BRAND.bgSoft }}>
              {cat.subcategorias.map((sub: any) => (
                <div key={sub.id}>
                  {sub.subcategorias?.length > 0 ? (
                    <>
                      <button
                        type="button"
                        className="w-full flex items-center justify-between px-3 py-2 text-sm transition-colors hover:bg-primary/30 rounded-md"
                        style={{ color: BRAND.text }}
                        onClick={() =>
                          setOpenSub(openSub === sub.id ? null : sub.id)
                        }
                      >
                        <span>{sub.nombre}</span>
                        <span
                          className="material-icons-round text-sm transition-transform duration-200"
                          style={{
                            color: BRAND.text,
                            transform:
                              openSub === sub.id
                                ? "rotate(180deg)"
                                : "rotate(0deg)",
                          }}
                        >
                          arrow_drop_down
                        </span>
                      </button>
                      {openSub === sub.id && (
                        <div className="ml-3 border-l"
                          style={{ borderColor: BRAND.border }}>
                          {sub.subcategorias.map((subsub: any) => (
                            <a
                              key={subsub.id}
                              href={`${basePath}?cat=${cat.id}&sub=${sub.id}&subsub=${subsub.id}`}
                              className="block px-4 py-2 text-xs transition-colors hover:bg-primary/30"
                              style={{ color: BRAND.textMuted }}
                            >
                              {subsub.nombre}
                            </a>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <a
                      href={`${basePath}?cat=${cat.id}&sub=${sub.id}`}
                      className="block px-3 py-2 text-sm transition-colors hover:bg-primary/30 rounded-md"
                      style={{ color: BRAND.text }}
                    >
                      {sub.nombre}
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {!cat.subcategorias?.length && openCat === cat.id && (
            <a
              href={`${basePath}?cat=${cat.id}`}
              className="block px-3 py-2 text-sm"
              style={{ color: BRAND.text }}
            >
              {cat.nombre}
            </a>
          )}
        </div>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
// Navbar principal
// ─────────────────────────────────────────────
export const Navbar = () => {
  const [mounted, setMounted] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [openCatId, setOpenCatId] = useState<string | null>(null);
  const [openSubId, setOpenSubId] = useState<string | null>(null);
  const { user, carrito } = useUser();
  const [windowWidth, setWindowWidth] = useState<number | null>(null);

  // Barra de búsqueda
  const [searchValue, setSearchValue] = useState("");
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  // Momento en que se abrió el drawer móvil (para ignorar taps "fantasma"
  // que llegan al backdrop recién montado y lo cerrarían al instante)
  const mobileOpenedAtRef = useRef(0);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  const openMobileMenu = useCallback(() => {
    console.log("[Navbar] click hamburguesa");
    mobileOpenedAtRef.current = Date.now();
    setMobileOpen(true);
  }, []);

  const closeMobileMenu = useCallback(() => {
    setMobileOpen(false);
  }, []);

  // Categorías integradas
  const [categorias, setCategorias] = useState<any[]>([]);

  useEffect(() => { setMounted(true); }, []);

  // Bloquear el scroll del body mientras el drawer móvil está abierto
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  // DIAGNÓSTICO TEMPORAL (borrar cuando funcione): muestra dónde quedó el drawer
  useEffect(() => {
    if (!mobileOpen) return;
    const raf = requestAnimationFrame(() => {
      const el = drawerRef.current;
      if (!el) {
        console.log("[Navbar] drawer NO está en el DOM");
        return;
      }
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      console.log("[Navbar] drawer rect", r.toJSON());
      console.log("[Navbar] drawer estilos", {
        position: cs.position,
        display: cs.display,
        visibility: cs.visibility,
        opacity: cs.opacity,
        zIndex: cs.zIndex,
        background: cs.backgroundColor,
      });
      console.log("[Navbar] viewport", window.innerWidth, window.innerHeight);
      console.log(
        "[Navbar] elemento encima en (20,200):",
        document.elementFromPoint(20, 200)
      );
      console.log("[Navbar] body transform/filter:", {
        transform: getComputedStyle(document.body).transform,
        filter: getComputedStyle(document.body).filter,
        willChange: getComputedStyle(document.body).willChange,
        contain: getComputedStyle(document.body).contain,
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [mobileOpen]);

  useEffect(() => {
    // Solo cargar productos para búsqueda en desktop y no en WebViews
    if (typeof window === 'undefined' || window.innerWidth < 1024 || isWebViewOrLowPerformance()) return;

    const loadProducts = () => {
      obtenerProductos().then((prods) => setAllProducts(prods));
    };
    const idleId = window.requestIdleCallback?.(loadProducts, { timeout: 2500 });
    const timeoutId = idleId === undefined ? window.setTimeout(loadProducts, 1200) : undefined;

    return () => {
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    // Solo suscribirse a categorías en desktop y no en WebViews
    if (typeof window === 'undefined' || window.innerWidth < 1024 || isWebViewOrLowPerformance()) return;

    let unsubscribe: (() => void) | undefined;
    const subscribeCategories = () => {
      unsubscribe = onSnapshot(collection(db, "categorias"), (snap) => {
        setCategorias(sortCategoriasByOrder(mapCategorySnapshot(snap.docs)));
      });
    };
    const idleId = window.requestIdleCallback?.(subscribeCategories, { timeout: 2500 });
    const timeoutId = idleId === undefined ? window.setTimeout(subscribeCategories, 1200) : undefined;

    return () => {
      unsubscribe?.();
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove("dark");
  }, []);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        searchOpen &&
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [searchOpen]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setWindowWidth(window.innerWidth);
      const handleResize = () => setWindowWidth(window.innerWidth);
      window.addEventListener("resize", handleResize);
      return () => window.removeEventListener("resize", handleResize);
    }
  }, []);

  useEffect(() => {
    const handleActivateSearch = () => {
      setSearchOpen(true);
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 100);
    };
    window.addEventListener("activateNavbarSearch", handleActivateSearch);
    return () => window.removeEventListener("activateNavbarSearch", handleActivateSearch);
  }, [windowWidth]);

  useEffect(() => {
    if (!searchValue.trim()) { setSuggestions([]); return; }
    setSearchLoading(true);
    const filtered = allProducts.filter((p) => productMatches(p, searchValue));
    setSuggestions(filtered.slice(0, 6));
    setSearchLoading(false);
  }, [searchValue, allProducts]);

  if (!mounted) return null;

  const isAdmin = user?.role === "admin";
  const basePath = isAdmin
    ? "/admin/products-by-category"
    : "/products-by-category";

  const links = [
    { href: "/", label: "Inicio" },
    { href: "/productos", label: "Catálogo" },
    { href: "/blogs", label: "Blogs" },

  ];


  const handleSearch = () => {
    if (!searchValue.trim()) return;
    let target = `/search-results?query=${encodeURIComponent(searchValue.trim())}`;
    if (isAdmin) target = `/admin/search-results?query=${encodeURIComponent(searchValue.trim())}`;
    window.location.href = target;
    setSearchValue("");
    setSuggestions([]);
  };

  // Marca: "Cálido" con "FLOWER" pequeño y espaciado, como el logotipo
  const BrandMark = ({ compact = false }: { compact?: boolean }) => (
    <span className="flex flex-col items-center leading-none whitespace-nowrap">
      <span
        className="font-heading"
        style={{
          color: BRAND.text,
          fontSize: compact ? "1.25rem" : undefined,
          letterSpacing: "0.01em",
        }}
      >
        <span className={compact ? "" : "text-2xl sm:text-3xl"}>Cálido</span>
      </span>
      <span
        className="uppercase"
        style={{
          color: BRAND.textMuted,
          fontSize: compact ? "0.5rem" : "0.6rem",
          letterSpacing: "0.38em",
          marginTop: 3,
          paddingLeft: "0.38em",
        }}
      >
        Flower
      </span>
    </span>
  );

  return (
    <>

      <nav
        id="main-navbar"
        className="sticky top-0 border-b py-3 shadow-sm backdrop-blur-md overflow-visible"
        style={{ background: BRAND.bg, borderColor: BRAND.border, zIndex: 10 }}
      >
        {/* ── Header principal ── */}
        <div
          className="relative flex items-center justify-between gap-4 px-4 py-2 lg:px-6 lg:py-2 overflow-visible"
          style={{ color: BRAND.text }}
        >
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              className="lg:hidden p-2 rounded-xl transition-colors text-foreground hover:bg-primary/40 relative"
              style={{ zIndex: 20, touchAction: "manipulation" }}
              onClick={openMobileMenu}
              aria-label="Abrir menú"
              aria-expanded={mobileOpen}
            >
              <span className="material-icons-round text-2xl">menu</span>
            </button>

            <div className="hidden lg:flex items-center">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="px-3 py-2 rounded-xl text-xxl font-medium text-foreground transition-colors hover:bg-primary/40 whitespace-nowrap text-body"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          {/* Brand: absolutely centered horizontally */}
          <div className="absolute inset-y-0 left-1/2 transform -translate-x-1/2 flex items-center pointer-events-none">
            <a
              href={user ? "/admin" : "/"}
              className="flex items-center gap-2 shrink-0 pointer-events-auto"
              aria-label="Cálido Flower — Inicio"
            >
              <BrandMark />
            </a>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 lg:gap-4 overflow-visible">
            <div className="relative" ref={searchContainerRef}>
              {!searchOpen ? (
                <button
                  type="button"
                  className="flex items-center justify-center w-10 h-10 rounded-xl text-foreground transition-colors hover:bg-primary/40"
                  onClick={() => setSearchOpen(true)}
                  aria-label="Buscar"
                >
                  <span className="material-icons-round text-2xl">search</span>
                </button>
              ) : (
                <form
                  className="absolute right-0 top-1/2 transform -translate-y-1/2 w-[min(75vw,300px)] md:w-[min(92vw,420px)] rounded-2xl border shadow-2xl z-50 overflow-hidden text-body"
                  style={{ background: BRAND.bgSoft, borderColor: BRAND.border }}
                  onSubmit={(e) => { e.preventDefault(); handleSearch(); }}
                >
                  <div
                    className="flex items-center gap-2 px-3 py-2 border-b"
                    style={{ background: BRAND.inputBg, borderColor: BRAND.border }}
                  >
                    <span className="material-icons-round text-lg" style={{ color: BRAND.textMuted }}>
                      search
                    </span>
                    <input
                      ref={searchInputRef}
                      type="text"
                      placeholder="Buscar un producto..."
                      className="bg-transparent outline-none text-sm flex-1 text-body"
                      style={{ color: BRAND.text, minWidth: 140 }}
                      autoComplete="off"
                      value={searchValue}
                      onChange={(e) => setSearchValue(e.target.value)}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSearchValue("");
                        setSuggestions([]);
                        setSearchOpen(false);
                      }}
                      className="rounded-full p-1 transition-colors"
                      style={{ color: BRAND.textMuted }}
                      aria-label="Cerrar búsqueda"
                    >
                      <span className="material-icons-round text-base">close</span>
                    </button>
                  </div>

                  {searchValue.trim() && (
                    <div className="max-h-75 overflow-y-auto">
                      {searchLoading ? (
                        <div className="p-4 text-center text-sm" style={{ color: BRAND.textMuted }}>
                          Buscando...
                        </div>
                      ) : suggestions.length > 0 ? (
                        suggestions.map((prod) => {
                          let href = `/product-detail/${prod.slug || prod.id}`;
                          if (isAdmin) href = `/admin/product-detail/${prod.slug || prod.id}`;
                          return (
                            <a
                              key={prod.id}
                              href={href}
                              className="flex items-center gap-3 px-4 py-2.5 transition-colors text-sm hover:bg-primary/30 text-body"
                              style={{ color: BRAND.text }}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                setSearchOpen(false);
                                setSearchValue("");
                              }}
                            >
                              {prod.imagen && (
                                <img
                                  src={prod.imagen}
                                  alt={prod.nombre}
                                  className="w-8 h-8 object-cover rounded-lg shrink-0"
                                />
                              )}
                              <span className="truncate flex-1">{prod.nombre}</span>
                              {prod.tiposFlores && prod.tiposFlores.length > 0 && (
                                <span className="text-xs shrink-0" style={{ color: BRAND.textMuted }}>
                                  {prod.tiposFlores[0]}
                                </span>
                              )}
                            </a>
                          );
                        })
                      ) : (
                        <div className="p-4 text-center text-sm" style={{ color: BRAND.textMuted }}>
                          Sin resultados
                        </div>
                      )}
                    </div>
                  )}
                </form>
              )}
            </div>
            <div className="relative flex flex-col items-center">
              <a
                href={user ? "/admin/cart" : "/cart"}
                className="flex items-center justify-center px-1 rounded-xl transition-colors text-foreground hover:bg-primary/40"
                aria-label="Carrito"
                data-onboarding="carrito"
              >
                <span className="material-icons-round text-xl">shopping_cart</span>
                {carrito && carrito.length > 0 && (
                  <span
                    className="absolute -top-2 -right-2 text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center border-2 z-10"
                    style={{ background: BRAND.blush, color: BRAND.text, borderColor: BRAND.bgSolid }}
                  >
                    {carrito.length}
                  </span>
                )}
              </a>
            </div>

            {user ? (
              <div className="relative" style={{ zIndex: 1000 }}>
                <button
                  type="button"
                  className="rounded-full transition-opacity hover:opacity-80"
                  onClick={() => setUserMenu(!userMenu)}
                  title="Opciones de usuario"
                  data-onboarding="usuario"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt="Foto de perfil"
                      className="w-9 h-9 rounded-full object-cover border-2"
                      style={{ borderColor: BRAND.blush }}
                    />
                  ) : (
                    <span className="material-icons-round text-3xl text-foreground">
                      account_circle
                    </span>
                  )}
                </button>

                {userMenu && (
                  <div
                    className="absolute right-0 mt-2 w-48 rounded-2xl border shadow-xl overflow-hidden"
                    style={{
                      background: BRAND.bgSoft,
                      borderColor: BRAND.border,
                      zIndex: 9999,
                    }}
                  >
                    <a
                      href="/admin/perfil"
                      className="flex items-center gap-2 px-4 py-3 text-sm transition-colors text-foreground hover:bg-primary/30 text-body"
                    >
                      <span className="material-icons-round text-base">person_outline</span>
                      Perfil
                    </a>
                    <a
                      href="/admin/config"
                      className="flex items-center gap-2 px-4 py-3 text-sm transition-colors text-foreground hover:bg-primary/30 text-body"
                    >
                      <span className="material-icons-round text-base">tune</span>
                      Configuración
                    </a>
                    <div className="border-t" style={{ borderColor: BRAND.border }} />
                    <button
                      type="button"
                      className="w-full flex items-center gap-2 px-4 py-3 text-sm text-left text-red-500 font-medium transition-colors hover:bg-primary/30 text-body"
                      onClick={async () => {
                        const { logoutUser } = await import("../lib/firebase-auth");
                        await logoutUser();
                        try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
                        window.location.href = "/";
                      }}
                    >
                      <span className="material-icons-round text-base">logout</span>
                      Cerrar sesión
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>

        <div className="hidden items-center justify-center gap-1 px-6 border-t flex-wrap" style={{ borderColor: BRAND.border }}>
          {/* Categorías dinámicas */}
          {categorias.map((cat) => (
            <div
              key={cat.id}
              className="relative group shrink-0"
              onMouseEnter={() => windowWidth !== null && windowWidth >= 1024 && setOpenCatId(cat.id)}
              onMouseLeave={() => windowWidth !== null && windowWidth >= 1024 && setOpenCatId(null)}
            >
              {cat.subcategorias?.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setOpenCatId(openCatId === cat.id ? null : cat.id)}
                  className="flex items-center gap-1 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors rounded-xl hover:bg-primary/40 text-foreground"
                >
                  {cat.icono && (
                    <span className="material-icons-round" style={{ fontSize: 15, color: BRAND.accent }}>{cat.icono}</span>
                  )}
                  <span className="text-foreground">{cat.nombre}</span>
                  <span
                    className="material-icons-round text-foreground transition-transform duration-200"
                    style={{ fontSize: 14, transform: openCatId === cat.id ? "rotate(180deg)" : "rotate(0deg)" }}
                  >
                    arrow_drop_down
                  </span>
                </button>
              ) : (
                <Link
                  href={`${basePath}?cat=${cat.id}`}
                  className="flex items-center gap-1 px-3 py-2.5 text-sm font-medium whitespace-nowrap transition-colors rounded-xl hover:bg-primary/40 text-foreground"
                >
                  {cat.icono && (
                    <span className="material-icons-round" style={{ fontSize: 15, color: BRAND.accent }}>{cat.icono}</span>
                  )}
                  <span className="text-foreground">{cat.nombre}</span>
                </Link>
              )}

              {/* Dropdown nivel 1 */}
              {cat.subcategorias?.length > 0 && (
                <div
                  className="absolute left-0 top-full min-w-52 rounded-2xl border shadow-xl py-1.5 z-50"
                  style={{
                    background: BRAND.bgSoft,
                    borderColor: BRAND.border,
                    opacity: openCatId === cat.id ? "1" : "0",
                    pointerEvents: openCatId === cat.id ? "auto" : "none",
                    transform: openCatId === cat.id ? "translateY(0)" : "translateY(-10px)",
                    transition: "all 150ms",
                  }}
                >
                  {cat.subcategorias.map((sub: any) => (
                    <div
                      key={sub.id}
                      className="relative group/sub"
                      onMouseEnter={() => windowWidth !== null && windowWidth >= 1024 && setOpenSubId(sub.id)}
                      onMouseLeave={() => windowWidth !== null && windowWidth >= 1024 && setOpenSubId(null)}
                    >
                      {sub.subcategorias?.length > 0 ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setOpenSubId(openSubId === sub.id ? null : sub.id)}
                            className="w-full flex items-center justify-between px-4 py-2.5 text-sm transition-colors hover:bg-primary/30 rounded-md"
                          >
                            <span style={{ color: BRAND.text }}>{sub.nombre}</span>
                            <span
                              className="material-icons-round text-sm transition-transform duration-200"
                              style={{ color: BRAND.accent, transform: openSubId === sub.id ? "rotate(90deg)" : "rotate(0deg)" }}
                            >
                              chevron_right
                            </span>
                          </button>

                          {/* Dropdown nivel 2 — sibling del botón, no anidado dentro (evita <a> dentro de <button>) */}
                          <div
                            className="absolute left-full top-0 ml-1 min-w-44 rounded-2xl border shadow-xl py-1.5 z-60"
                            style={{
                              background: BRAND.bgSoft,
                              borderColor: BRAND.border,
                              opacity: openSubId === sub.id ? "1" : "0",
                              pointerEvents: openSubId === sub.id ? "auto" : "none",
                              transform: openSubId === sub.id ? "translateX(0)" : "translateX(-10px)",
                              transition: "all 150ms",
                            }}
                          >
                            {sub.subcategorias.map((subsub: any) => (
                              <Link
                                key={subsub.id}
                                href={`${basePath}?cat=${cat.id}&sub=${sub.id}&subsub=${subsub.id}`}
                                className="block px-4 py-2.5 text-sm transition-colors hover:bg-primary/30"
                                style={{ color: BRAND.text }}
                              >
                                {subsub.nombre}
                              </Link>
                            ))}
                          </div>
                        </>
                      ) : (
                        <Link
                          href={`${basePath}?cat=${cat.id}&sub=${sub.id}`}
                          className="block px-4 py-2.5 text-sm transition-colors hover:bg-primary/30 rounded-md"
                          style={{ color: BRAND.text }}
                        >
                          {sub.nombre}
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </nav>

      {/* ══════════════════ MOBILE DRAWER ══════════════════ */}
      {/* Portal a document.body: garantiza que `fixed` sea relativo al viewport
          sin importar transforms/filters de ancestros (rompen position:fixed).
          Estructura: contenedor fixed → backdrop (hermano) + drawer (hermano).
          El backdrop cierra con onClick y descarta taps que lleguen en los
          primeros 350 ms tras abrir (taps fantasma en móviles/WebViews). */}
      {mobileOpen && createPortal(
        <div
          data-mobile-drawer-root
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 2147483647,
            transform: "none",
          }}
        >
          {/* Backdrop */}
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(0,0,0,0.35)",
            }}
            aria-hidden="true"
            onClick={() => {
              if (Date.now() - mobileOpenedAtRef.current < 350) return;
              closeMobileMenu();
            }}
          />

          {/* Drawer */}
          <div
            ref={drawerRef}
            data-mobile-drawer
            role="dialog"
            aria-modal="true"
            aria-label="Menú"
            className="shadow-2xl"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              bottom: 0,
              width: "85vw",
              maxWidth: 320,
              overflowY: "auto",
              display: "flex",
              flexDirection: "column",
              background: BRAND.bgSolid,
              color: BRAND.text,
              WebkitOverflowScrolling: "touch",
            }}
          >
            {/* Header drawer */}
            <div
              className="flex items-center justify-between px-5 py-4 border-b"
              style={{ borderColor: BRAND.border }}
            >
              <BrandMark compact />
              <button
                type="button"
                onClick={closeMobileMenu}
                className="p-1.5 rounded-xl transition-colors hover:bg-primary/40"
                style={{ color: BRAND.text }}
                aria-label="Cerrar menú"
              >
                <span className="material-icons-round text-xl">close</span>
              </button>
            </div>

            <div className="flex-1 px-4 pt-4 pb-24 flex flex-col gap-1">
              {/* Búsqueda móvil */}
              <form
                className="relative flex items-center gap-2 px-3 py-2 rounded-xl border mb-3"
                style={{ background: BRAND.inputBg, borderColor: BRAND.border }}
                onSubmit={(e) => {
                  e.preventDefault();
                  if (searchValue.trim()) {
                    handleSearch();
                    setMobileOpen(false);
                  }
                }}
              >
                <span className="material-icons-round text-lg" style={{ color: BRAND.textMuted }}>
                  search
                </span>
                <input
                  type="text"
                  placeholder="Buscar productos..."
                  className="bg-transparent outline-none text-sm flex-1"
                  style={{ color: BRAND.text }}
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  autoComplete="off"
                />

                {searchValue.trim() && (
                  <div
                    className="absolute left-0 top-full mt-1 w-full rounded-xl border shadow-xl z-50 overflow-hidden"
                    style={{
                      background: BRAND.bgSoft,
                      borderColor: BRAND.border,
                      maxHeight: 300,
                      overflowY: "auto",
                    }}
                  >
                    {searchLoading ? (
                      <div className="p-4 text-center text-sm" style={{ color: BRAND.textMuted }}>
                        Buscando...
                      </div>
                    ) : suggestions.length > 0 ? (
                      suggestions.map((prod) => {
                        let href = `/product-detail/${prod.slug || prod.id}`;
                        if (isAdmin) href = `/admin/product-detail/${prod.slug || prod.id}`;
                        return (
                          <a
                            key={prod.id}
                            href={href}
                            className="flex items-center gap-3 px-4 py-2.5 transition-colors text-sm hover:bg-primary/30"
                            style={{ color: BRAND.text }}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setMobileOpen(false);
                              setSearchValue("");
                            }}
                          >
                            {prod.imagen && (
                              <img
                                src={prod.imagen}
                                alt={prod.nombre}
                                className="w-8 h-8 object-cover rounded-lg shrink-0"
                              />
                            )}
                            <span className="truncate flex-1">{prod.nombre}</span>
                            {prod.tiposFlores && prod.tiposFlores.length > 0 && (
                              <span className="text-xs shrink-0" style={{ color: BRAND.textMuted }}>
                                {prod.tiposFlores[0]}
                              </span>
                            )}
                          </a>
                        );
                      })
                    ) : (
                      <div className="p-4 text-center text-sm" style={{ color: BRAND.textMuted }}>
                        Sin resultados
                      </div>
                    )}
                  </div>
                )}
              </form>

              {/* Links */}
              {links.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors hover:bg-primary/40"
                  style={{ color: BRAND.text }}
                >
                  {link.label}
                </a>
              ))}

              {/* Categorías en acordeón */}
              <MobileCategoriesAccordion basePath={basePath} />

              <div className="border-t my-2" style={{ borderColor: BRAND.border }} />

              {user && (
                <>
                  <a
                    href="/admin/perfil"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors hover:bg-primary/40"
                    style={{ color: BRAND.text }}
                  >
                    <span className="material-icons-round text-base">person</span>
                    Perfil
                  </a>
                  <a
                    href="/admin/config"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors hover:bg-primary/40"
                    style={{ color: BRAND.text }}
                  >
                    <span className="material-icons-round text-base">settings</span>
                    Configuración
                  </a>
                  <button
                    type="button"
                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left text-red-500 font-medium transition-colors hover:bg-primary/40"
                    onClick={async () => {
                      const { logoutUser } = await import("../lib/firebase-auth");
                      await logoutUser();
                      try { await fetch("/api/auth/logout", { method: "POST" }); } catch {}
                      window.location.href = "/";
                    }}
                  >
                    <span className="material-icons-round text-base">logout</span>
                    Cerrar sesión
                  </button>
                </>
              )}
            </div>
          </div>
        </div>,
        document.documentElement
      )}
    </>
  );
};

export default Navbar;