"use client";

import React, {
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import ProductoCard from "../components/ProductoCard";
import type { Producto } from "../lib/productos-db";
import { productoTieneStockDisponible } from "../lib/productos-db";
import {
  mapCategorySnapshot,
  sortCategoriasByOrder,
  sameCategoryId,
  productMatchesCategoria,
  productMatchesSubcategoria,
  productMatchesSubsubcategoria,
} from "../lib/categorias-db";
import { collection, query, getDocs } from "firebase/firestore";
import { db } from "../lib/firebase";
import { obtenerTiposFlores } from "../lib/tipos-flores-db";
import { obtenerBodegas, type Bodega } from "../lib/bodegas-db";
import { generateSlug } from "../lib/slug-utils";

/* ───────────────────────── Constantes y helpers ───────────────────────── */

const DEFAULT_ORDEN = "price-high";

const ORDEN_OPTIONS = [
  { value: "price-high", label: "Mayor a menor precio" },
  { value: "price-low", label: "Menor a mayor precio" },
  { value: "newest", label: "Más nuevos" },
];

// Nombres antiguos de parámetros que también se leen (compatibilidad con links viejos)
const ALIASES: Record<string, string[]> = {
  cat: ["category"],
  sub: ["subcat", "subcategory"],
  subsub: ["subsubcat", "subsubcategory"],
  tipo: ["tipos"],
  q: ["buscar"],
  coleccion: ["bodega"],
};

const BORDER = "var(--color-paper-line)";

// Grilla: 2 cols (móvil) → 3 cols (tablet) → 4 cols (desktop)
const GRID_CLS = "grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4";

// Caché en sessionStorage (stale-while-revalidate)
const K_CATS = "prod:categorias";
const K_TIPOS = "prod:tipos";
const K_BODEGAS = "prod:bodegas";
const K_PRODS = "prod:productos";
const K_SCROLL = "productosScrollPosition";
const TTL_META = 10 * 60_000;
const TTL_PRODS = 2 * 60_000;
const FETCH_TIMEOUT = 12_000; // por intento
const FETCH_ATTEMPTS = 2; // 1 intento + 1 reintento
const META_TIMEOUT = 8_000; // Firestore (categorías, tipos, colecciones)
const MAX_CACHE_CHARS = 1_500_000; // evita bloquear Safari con JSON gigantes

/**
 * sessionStorage seguro: en Safari (iPad/iPhone) puede lanzar excepciones
 * (modo privado, bloqueo de cookies, cuota). Nunca debe tumbar la página.
 */
const store = {
  get(key: string): string | null {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      /* cuota llena o storage bloqueado: se ignora */
    }
  },
  remove(key: string) {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      /* se ignora */
    }
  },
};

function readCache<T>(key: string, ttl: number): T | null {
  try {
    const raw = store.get(key);
    if (!raw) return null;
    const { t, d } = JSON.parse(raw);
    if (typeof t !== "number" || Date.now() - t > ttl) return null;
    return d as T;
  } catch {
    return null;
  }
}

function writeCache(key: string, data: unknown) {
  try {
    const json = JSON.stringify({ t: Date.now(), d: data });
    if (json.length > MAX_CACHE_CHARS) return;
    store.set(key, json);
  } catch {
    /* se ignora */
  }
}

/** Evita que una promesa (p. ej. Firestore en Safari) se quede colgada para siempre */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = window.setTimeout(() => reject(new Error(`${label}: timeout`)), ms);
    promise.then(
      (v) => {
        window.clearTimeout(id);
        resolve(v);
      },
      (e) => {
        window.clearTimeout(id);
        reject(e);
      }
    );
  });
}

const norm = (s: unknown) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const finalPrice = (p: any) => {
  const base = Number(p.precio || 0);
  const d = Number(p.descuento || 0);
  return d > 0 && d < 100 ? base * (1 - d / 100) : base;
};

// createdAt puede ser number, Date, string o Timestamp de Firestore
const toMillis = (v: any): number => {
  if (!v) return 0;
  if (typeof v === "number") return v;
  if (typeof v.toMillis === "function") return v.toMillis();
  if (typeof v.seconds === "number") return v.seconds * 1000;
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? 0 : t;
};

function getPageList(total: number, current: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set([1, total, current, current - 1, current + 1]);
  const list = Array.from(set)
    .filter((n) => n >= 1 && n <= total)
    .sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  list.forEach((n, i) => {
    if (i > 0 && n - list[i - 1] > 1) out.push("…");
    out.push(n);
  });
  return out;
}

type Opt = { value: string; label: string };

type Indexed = {
  p: any;
  nombre: string;
  desc: string;
  price: number;
  created: number;
  tipos: string[];
};

/** Bloquea el scroll de fondo y cierra con Esc mientras `active` sea true */
function useModalBehavior(active: boolean, onClose: () => void) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [active, onClose]);
}

/* ───────────────────────── UI: piezas pequeñas ───────────────────────── */

const Chip = React.memo(function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-medium transition-all active:scale-95"
      style={{
        background: active ? "var(--color-blush)" : "var(--card)",
        borderColor: active ? "var(--color-blush)" : BORDER,
        color: "var(--color-ink)",
      }}
    >
      {active && <span className="material-icons-round text-[16px]">check</span>}
      {children}
    </button>
  );
});

const OptionList = React.memo(function OptionList({
  options,
  selected,
  onSelect,
}: {
  options: Opt[];
  selected: string;
  onSelect: (v: string) => void;
}) {
  return (
    <div role="listbox" className="flex flex-col gap-0.5">
      {options.map((o) => {
        const active = o.value === selected;
        return (
          <button
            key={o.value || "__all"}
            type="button"
            role="option"
            aria-selected={active}
            onClick={() => onSelect(o.value)}
            className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--color-cream-dark)]"
            style={{
              color: "var(--color-ink)",
              background: active ? "var(--color-blush)" : undefined,
              fontWeight: active ? 600 : 400,
            }}
          >
            <span>{o.label}</span>
            {active && <span className="material-icons-round text-[18px]">check</span>}
          </button>
        );
      })}
    </div>
  );
});

/** Dropdown que se abre con CLICK/TAP (no hover) y se cierra al tocar fuera o con Esc */
function Popover({
  label,
  icon,
  valueLabel,
  align = "left",
  children,
}: {
  label: string;
  icon: string;
  valueLabel?: string;
  align?: "left" | "right";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const active = !!valueLabel;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-all hover:shadow-sm"
        style={{
          background: active ? "var(--color-blush)" : "var(--card)",
          borderColor: active ? "var(--color-blush)" : BORDER,
          color: "var(--color-ink)",
        }}
      >
        <span className="material-icons-round text-[18px]">{icon}</span>
        <span className="max-w-[160px] truncate">{active ? valueLabel : label}</span>
        <span
          className="material-icons-round text-[18px] transition-transform"
          style={{ transform: open ? "rotate(180deg)" : undefined }}
        >
          expand_more
        </span>
      </button>

      {open && (
        <div
          className={`absolute ${
            align === "right" ? "right-0" : "left-0"
          } top-full z-40 mt-2 max-h-80 min-w-[240px] max-w-[min(320px,calc(100vw-2rem))] overflow-y-auto rounded-2xl border p-2 shadow-xl animate-in fade-in zoom-in-95 duration-150 motion-reduce:animate-none`}
          style={{ background: "var(--card)", borderColor: BORDER }}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

const SectionTitle = React.memo(function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3
      className="mb-3 text-xs font-semibold uppercase tracking-[0.18em]"
      style={{ color: "var(--color-ink-soft)" }}
    >
      {children}
    </h3>
  );
});

/* ───────────────────────── Modal: Seleccione una colección ───────────────────────── */

const ColeccionSelector = React.memo(function ColeccionSelector({
  bodegas,
  loading,
  selectedId,
  onSelect,
  onClose,
}: {
  bodegas: Bodega[];
  loading: boolean;
  selectedId: string;
  onSelect: (b: Bodega) => void;
  onClose: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);

  useModalBehavior(true, onClose);

  // Lleva el foco al diálogo (accesibilidad / teclado)
  useEffect(() => {
    closeRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 pt-20 sm:p-6 sm:pt-24 animate-in fade-in duration-500 motion-reduce:animate-none"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-colecciones"
    >
      {/* Fondo: difumina el catálogo y cierra al tocar fuera */}
      <div className="absolute inset-0 bg-black/25 backdrop-blur-md" onClick={onClose} />

      <div className="relative w-full max-w-lg animate-in zoom-in-95 slide-in-from-bottom-6 duration-700 motion-reduce:animate-none">
        {/* Manchas de acuarela detrás de la tarjeta */}
        <div
          className="pointer-events-none absolute -left-10 -top-10 h-44 w-44 rounded-full opacity-70 blur-3xl"
          style={{ background: "var(--color-blush)" }}
        />
        <div
          className="pointer-events-none absolute -bottom-10 -right-8 h-44 w-44 rounded-full opacity-70 blur-3xl"
          style={{ background: "var(--color-butter)" }}
        />

        <div
          className="relative rounded-[28px] border px-5 py-7 shadow-2xl sm:px-8 sm:py-9"
          style={{ background: "var(--card)", borderColor: BORDER }}
        >
          {/* Cerrar */}
          <button
            ref={closeRef}
            type="button"
            aria-label="Cerrar y ver todo el catálogo"
            onClick={onClose}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full transition-all hover:scale-105 hover:bg-[var(--color-cream-dark)]"
            style={{ color: "var(--color-ink)" }}
          >
            <span className="material-icons-round text-[20px]">close</span>
          </button>

          {/* Encabezado */}
          <div className="mb-6 text-center sm:mb-7">
            <div
              className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl shadow-md"
              style={{ background: "var(--color-blush)", color: "var(--color-ink)" }}
            >
              <span className="material-icons-round text-3xl">local_florist</span>
            </div>
            <h2
              id="titulo-colecciones"
              className="text-2xl font-bold tracking-tight sm:text-3xl"
              style={{ fontFamily: "var(--font-heading-family)", color: "var(--color-ink)" }}
            >
              Colecciones destacadas
            </h2>
            <p className="mt-2 text-sm" style={{ color: "var(--color-ink-soft)" }}>
              Elige una colección especial para ver sus productos
            </p>
          </div>

          {/* Lista */}
          {loading ? (
            <div className="space-y-3" aria-busy="true">
              {Array.from({ length: 3 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[72px] animate-pulse rounded-2xl"
                  style={{ background: "var(--color-cream-dark)" }}
                />
              ))}
            </div>
          ) : bodegas.length === 0 ? (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <span
                className="material-icons-round text-4xl"
                style={{ color: "var(--color-ink-soft)" }}
              >
                inventory_2
              </span>
              <p className="text-sm" style={{ color: "var(--color-ink-soft)" }}>
                No hay colecciones destacadas en este momento
              </p>
              <p className="text-xs" style={{ color: "var(--color-ink-soft)" }}>
                Usa el filtro de colecciones para ver todas las disponibles
              </p>
            </div>
          ) : (
            // vh como respaldo para Safari < 15.4; dvh cuando el navegador lo soporta
            <div className="max-h-[50vh] space-y-3 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin] supports-[height:100dvh]:max-h-[50dvh]">
              {bodegas.map((b, i) => {
                const active = b.id === selectedId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelect(b)}
                    style={{
                      animationDelay: `${150 + Math.min(i, 8) * 70}ms`,
                      background: active ? "var(--color-blush)" : "var(--card)",
                      borderColor: active ? "var(--color-blush)" : BORDER,
                      color: "var(--color-ink)",
                    }}
                    className="group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:bg-[var(--color-cream-dark)] hover:shadow-lg active:scale-[0.98] animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500 motion-reduce:animate-none"
                  >
                    <div
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-sm font-bold transition-colors"
                      style={{
                        background: active ? "var(--card)" : "var(--color-blush)",
                        color: "var(--color-ink)",
                      }}
                    >
                      {active ? (
                        <span className="material-icons-round text-[20px]">check</span>
                      ) : (
                        i + 1
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate text-base font-semibold">{b.nombre}</h3>
                        {b.esNuevaColeccion && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                            style={{ background: "var(--color-butter)", color: "var(--color-ink)" }}
                          >
                            Nueva
                          </span>
                        )}
                      </div>
                      <p
                        className="mt-0.5 flex items-center gap-1 text-xs"
                        style={{ color: "var(--color-ink-soft)" }}
                      >
                        <span className="material-icons-round text-[14px]">schedule</span>
                        Entrega en {b.tiempoEntrega}h
                      </p>
                    </div>

                    <span
                      className="material-icons-round transition-transform duration-300 group-hover:translate-x-1"
                      style={{ color: "var(--color-ink-soft)" }}
                    >
                      arrow_forward
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Salida: ver todo sin escoger */}
          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={onClose}
              className="px-2 py-2 text-sm underline underline-offset-4 transition-opacity hover:opacity-70"
              style={{ color: "var(--color-ink-soft)" }}
            >
              Ver todo el catálogo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});

/* ───────────────────────── Página ───────────────────────── */

interface ProductosClientProps {
  initialSearch?: string;
  initialProductos?: Producto[] | null;
  initialCategorias?: any[] | null;
  initialBodegas?: Bodega[] | null;
  initialTipos?: string[] | null;
}

interface Filters {
  cat: string;
  sub: string;
  subsub: string;
  tipo: string;
  coleccion: string;
  q: string;
  min: string;
  max: string;
  orden: string;
  page: number;
}

/** Parsea la query string con los mismos alias que antes usaba useSearchParams */
function parseFilters(search: string): Filters {
  const sp = new URLSearchParams(search || "");
  const get = (...keys: string[]) => {
    for (const k of keys) {
      const v = sp.get(k);
      if (v && v.trim()) return v.trim();
    }
    return "";
  };
  return {
    cat: get("cat", "category"),
    sub: get("sub", "subcat", "subcategory"),
    subsub: get("subsub", "subsubcat", "subsubcategory"),
    tipo: get("tipo", "tipos"),
    coleccion: get("coleccion", "bodega"),
    q: get("q", "buscar"),
    min: get("min"),
    max: get("max"),
    orden: get("orden") || DEFAULT_ORDEN,
    page: parseInt(get("page"), 10) || 1,
  };
}

function ProductosContent({
  initialSearch = "",
  initialProductos = null,
  initialCategorias = null,
  initialBodegas = null,
  initialTipos = null,
}: ProductosClientProps) {
  const router = useRouter();
  const gridTopRef = useRef<HTMLDivElement>(null);

  /* ---- Filtros: estado local sincronizado con la URL ----
     Antes se leían de useSearchParams (CSR); ahora la URL sigue siendo
     actualizable vía router.replace y el estado se resincroniza en popstate. */
  const [urlSearch, setUrlSearch] = useState(initialSearch);
  const urlParamsRef = useRef(new URLSearchParams(initialSearch));
  const filters = useMemo(() => parseFilters(urlSearch), [urlSearch]);

  useEffect(() => {
    const onPop = () => {
      const qs = window.location.search.replace(/^\?/, "");
      urlParamsRef.current = new URLSearchParams(qs);
      setUrlSearch(qs);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  /* ---- Guardar scroll antes de navegar a product-detail ---- */
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      const link = target?.closest?.('a[href*="product-detail"]');
      if (link) store.set(K_SCROLL, String(window.scrollY));
    };
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  const categoria = filters.cat;
  const subcategoria = filters.sub;
  const subsubcategoria = filters.subsub;
  const tipoFlor = filters.tipo;
  const bodega = filters.coleccion;
  const q = filters.q;
  const precioMin = filters.min;
  const precioMax = filters.max;
  const orden = filters.orden;
  const pageFromUrl = filters.page;

  /* ---- Estado de datos (sembrado desde el servidor cuando existe) ---- */
  const [productos, setProductos] = useState<Producto[]>(initialProductos || []);
  const [loading, setLoading] = useState(!initialProductos?.length);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [tiposFlores, setTiposFlores] = useState<string[]>(initialTipos || []);
  const [bodegas, setBodegas] = useState<Bodega[]>(initialBodegas || []);
  const [bodegasLoading, setBodegasLoading] = useState(!initialBodegas?.length);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [categorias, setCategorias] = useState<any[]>(initialCategorias || []);
  const [categoriasLoading, setCategoriasLoading] = useState(!initialCategorias?.length);
  const [productsPerPage, setProductsPerPage] = useState(10);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [selectorOpen, setSelectorOpen] = useState(false);

  /* ---- Restaurar scroll al volver (cuando ya hay productos pintados) ---- */
  const scrollRestored = useRef(false);
  useEffect(() => {
    if (loading || scrollRestored.current) return;
    scrollRestored.current = true;
    const saved = store.get(K_SCROLL);
    if (!saved) return;
    store.remove(K_SCROLL);
    const y = parseInt(saved, 10);
    if (!Number.isNaN(y)) requestAnimationFrame(() => window.scrollTo(0, y));
  }, [loading]);

  /* ---- Datos derivados ---- */
  const bodegasDestacadas = useMemo(
    () => bodegas.filter((b) => b.esDestacada),
    [bodegas]
  );

  /* ---- Actualizar la URL y el estado de filtros ---- */
  const updateParams = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const params = new URLSearchParams(urlParamsRef.current.toString());
      Object.entries(patch).forEach(([key, value]) => {
        [key, ...(ALIASES[key] || [])].forEach((k) => params.delete(k));
        if (value) params.set(key, value);
      });
      if (!("page" in patch)) params.delete("page"); // al cambiar filtros vuelve a la página 1
      urlParamsRef.current = params;
      const qs = params.toString();
      setUrlSearch(qs);
      startTransition(() => {
        router.replace(qs ? `/productos?${qs}` : "/productos", { scroll: false });
      });
    },
    [router]
  );

  /* ---- Selector de colecciones ---- */
  const closeSelector = useCallback(() => setSelectorOpen(false), []);

  const chooseBodega = useCallback(
    (b: Bodega) => {
      // Usar el nombre de la bodega en la URL en lugar del ID
      const slug = generateSlug(b.nombre);
      updateParams({ coleccion: slug });
      setSelectorOpen(false);
    },
    [updateParams]
  );

  // Se abre UNA sola vez al entrar sin colección (o con una inválida).
  // Usar un ref evita que se reabra al cerrarlo con "Ver todo el catálogo".
  const selectorHandled = useRef(false);
  useEffect(() => {
    if (bodegasLoading || selectorHandled.current) return;
    selectorHandled.current = true;
    // Solo abrir el modal si hay colecciones destacadas disponibles
    if (bodegasDestacadas.length === 0) return;
    if (!bodega) setSelectorOpen(true);
  }, [bodegasLoading, bodegasDestacadas.length, bodega]);

  // Si la colección de la URL no existe, la limpiamos
  useEffect(() => {
    if (bodegasLoading || !bodega || bodegas.length === 0) return;
    // Convertir slug del nombre a ID de bodega
    const bodegaObj = bodegas.find(b => {
      const slug = generateSlug(b.nombre);
      return slug === bodega || b.id === bodega;
    });
    if (!bodegaObj) {
      updateParams({ coleccion: null });
    }
  }, [bodegasLoading, bodega, bodegas, updateParams]);

  /* ---- Búsqueda con debounce (sincronizada con ?q=) ---- */
  const [searchInput, setSearchInput] = useState(q);
  const pushedQ = useRef(q);

  useEffect(() => {
    if (q !== pushedQ.current) {
      pushedQ.current = q;
      setSearchInput(q);
    }
  }, [q]);

  useEffect(() => {
    const v = searchInput.trim();
    if (v === pushedQ.current) return;
    const t = window.setTimeout(() => {
      pushedQ.current = v;
      updateParams({ q: v || null });
    }, 350);
    return () => window.clearTimeout(t);
  }, [searchInput, updateParams]);

  const clearSearch = useCallback(() => {
    setSearchInput("");
    pushedQ.current = "";
    updateParams({ q: null });
  }, [updateParams]);

  /* ---- Precio (se aplica al salir del campo o con Enter) ---- */
  const [minInput, setMinInput] = useState(precioMin);
  const [maxInput, setMaxInput] = useState(precioMax);
  useEffect(() => {
    setMinInput(precioMin);
  }, [precioMin]);
  useEffect(() => {
    setMaxInput(precioMax);
  }, [precioMax]);

  const commitPrice = useCallback(() => {
    let mn = minInput.trim();
    let mx = maxInput.trim();
    if (mn && mx && parseFloat(mn) > parseFloat(mx)) [mn, mx] = [mx, mn];
    if (mn === precioMin && mx === precioMax) return;
    updateParams({ min: mn || null, max: mx || null });
  }, [minInput, maxInput, precioMin, precioMax, updateParams]);

  /* ---- Acciones de filtro ---- */
  const selectCategoria = useCallback(
    (id: string) => updateParams({ cat: id || null, sub: null, subsub: null }),
    [updateParams]
  );
  const selectSub = useCallback(
    (id: string) => updateParams({ sub: id || null, subsub: null }),
    [updateParams]
  );
  const selectSubsub = useCallback(
    (id: string) => updateParams({ subsub: id || null }),
    [updateParams]
  );
  const selectTipo = useCallback((v: string) => updateParams({ tipo: v || null }), [updateParams]);
  const selectColeccion = useCallback((v: string) => updateParams({ coleccion: v || null }), [updateParams]);
  const selectOrden = useCallback(
    (v: string) => updateParams({ orden: v === DEFAULT_ORDEN ? null : v }),
    [updateParams]
  );

  const clearAll = useCallback(() => {
    setSearchInput("");
    pushedQ.current = "";
    updateParams({
      cat: null,
      sub: null,
      subsub: null,
      tipo: null,
      coleccion: null,
      q: null,
      min: null,
      max: null,
    });
  }, [updateParams]);

  const goToPage = useCallback(
    (n: number) => {
      updateParams({ page: n > 1 ? String(n) : null });
      gridTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    [updateParams]
  );

  const closeSheet = useCallback(() => setSheetOpen(false), []);
  useModalBehavior(sheetOpen, closeSheet);

  /* ---- Carga de datos: categorías, tipos y colecciones (en paralelo, con timeout) ---- */
  useEffect(() => {
    let cancelled = false;

    // Categorías
    const cachedCats = readCache<any[]>(K_CATS, TTL_META);
    if (cachedCats) {
      setCategorias(cachedCats);
      setCategoriasLoading(false);
    } else {
      withTimeout(getDocs(query(collection(db, "categorias"))), META_TIMEOUT, "categorias")
        .then((snapshot) => {
          if (cancelled) return;
          const list = sortCategoriasByOrder(mapCategorySnapshot(snapshot.docs));
          setCategorias(list);
          writeCache(K_CATS, list);
        })
        .catch((err) => console.error("Error cargando categorías:", err))
        .finally(() => {
          if (!cancelled) setCategoriasLoading(false);
        });
    }

    // Tipos de flores
    const cachedTipos = readCache<string[]>(K_TIPOS, TTL_META);
    if (cachedTipos) {
      setTiposFlores(cachedTipos);
    } else {
      withTimeout(obtenerTiposFlores(), META_TIMEOUT, "tipos")
        .then((tipos) => {
          if (cancelled) return;
          const names = Array.from(
            new Set(tipos.map((t: any) => t.nombre || t.id).filter(Boolean))
          ) as string[];
          setTiposFlores(names);
          writeCache(K_TIPOS, names);
        })
        .catch((err) => console.error("Error cargando tipos:", err));
    }

    // Colecciones (bodegas)
    const cachedBodegas = readCache<Bodega[]>(K_BODEGAS, TTL_META);
    if (cachedBodegas) {
      setBodegas(cachedBodegas);
      setBodegasLoading(false);
    } else {
      withTimeout(obtenerBodegas(), META_TIMEOUT, "bodegas")
        .then((list) => {
          if (cancelled) return;
          setBodegas(list);
          writeCache(K_BODEGAS, list);
        })
        .catch((err) => console.error("Error cargando colecciones:", err))
        .finally(() => {
          if (!cancelled) setBodegasLoading(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, []);

  /* ---- Carga de productos: caché al instante, revalida en segundo plano, con reintento ---- */
  useEffect(() => {
    let cancelled = false;
    let current: AbortController | null = null;
    const hasAbort = typeof AbortController !== "undefined";

    const cached = readCache<Producto[]>(K_PRODS, TTL_PRODS);
    if (cached) {
      setProductos(cached);
      setLoading(false);
    } else if (!initialProductos?.length) {
      setLoading(true);
    }
    setLoadError(false);

    const attempt = async (n: number): Promise<Producto[]> => {
      const controller = hasAbort ? new AbortController() : null;
      current = controller;
      const timer = window.setTimeout(() => controller?.abort(), FETCH_TIMEOUT);
      try {
        const response = await fetch(
          "/api/catalog/products",
          controller ? { signal: controller.signal } : undefined
        );
        if (!response.ok) throw new Error(`Catalog API: ${response.status}`);
        const payload = (await response.json()) as { products?: Producto[] };
        return Array.isArray(payload.products)
          ? payload.products.filter(productoTieneStockDisponible)
          : [];
      } catch (error) {
        window.clearTimeout(timer);
        if (cancelled || n >= FETCH_ATTEMPTS) throw error;
        await new Promise((r) => window.setTimeout(r, 700 * n));
        if (cancelled) throw error;
        return attempt(n + 1);
      } finally {
        window.clearTimeout(timer);
      }
    };

    attempt(1)
      .then((all) => {
        if (cancelled) return;
        setProductos(all);
        writeCache(K_PRODS, all);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Error cargando productos:", error);
        if (!cached) {
          setProductos([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      current?.abort();
    };
  }, [reloadKey]);

  useEffect(() => {
    try {
      setIsAuthenticated(Boolean(localStorage.getItem("token")));
    } catch {
      setIsAuthenticated(false);
    }
  }, []);

  /* ---- Productos por página según pantalla (alineado con la grilla 2/3/4 cols) ---- */
  useEffect(() => {
    let raf = 0;
    const apply = () => {
      const w = window.innerWidth;
      setProductsPerPage(w < 640 ? 10 : w < 768 ? 8 : w < 1024 ? 12 : 16);
    };
    const onResize = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, []);

  /* ---- Índice de productos: se calcula una sola vez por carga de datos ---- */
  const indexed: Indexed[] = useMemo(
    () =>
      productos.map((p: any) => ({
        p,
        nombre: norm(p.nombre),
        desc: norm(p.descripcion),
        price: finalPrice(p),
        created: toMillis(p.createdAt),
        tipos: Array.isArray(p.tiposFlores) ? p.tiposFlores.map((t: string) => norm(t)) : [],
      })),
    [productos]
  );

  // Categorías normalizadas (una vez por cambio de categorías, fuera del filtrado)
  const categoriasNorm = useMemo(
    () =>
      categorias.map((cat: any) => ({
        ...cat,
        nombreNorm: norm(cat.nombre),
        subcategoriasNorm: (cat.subcategorias || []).map((sub: any) => ({
          ...sub,
          nombreNorm: norm(sub.nombre),
          subsubcategoriasNorm: (sub.subsubcategorias || []).map((subsub: any) => ({
            ...subsub,
            nombreNorm: norm(subsub.nombre),
          })),
        })),
      })),
    [categorias]
  );

  /* ---- Filtrado y orden ---- */
  const productosFiltrados = useMemo(() => {
    const tokens = norm(q).split(/\s+/).filter(Boolean);
    let min = precioMin ? parseFloat(precioMin) : null;
    let max = precioMax ? parseFloat(precioMax) : null;
    if (min !== null && Number.isNaN(min)) min = null;
    if (max !== null && Number.isNaN(max)) max = null;
    if (min !== null && max !== null && min > max) [min, max] = [max, min];
    const tipoNorm = norm(tipoFlor);
    const hasCategorias = categorias.length > 0;

    const result = indexed.filter(({ p, nombre, desc, price, tipos }) => {
      if (categoria) {
        if (hasCategorias) {
          if (!productMatchesCategoria(p, categoria, categoriasNorm)) return false;
        } else if (!sameCategoryId(p.categoria, categoria)) {
          return false;
        }
      }

      if (subcategoria) {
        if (hasCategorias) {
          if (!productMatchesSubcategoria(p, categoria, subcategoria, categoriasNorm))
            return false;
        } else if (!sameCategoryId(p.subcategoria, subcategoria)) {
          return false;
        }
      }

      if (subsubcategoria) {
        if (hasCategorias) {
          if (
            !productMatchesSubsubcategoria(
              p,
              categoria,
              subcategoria,
              subsubcategoria,
              categoriasNorm
            )
          )
            return false;
        } else if (!sameCategoryId(p.subsubcategoria, subsubcategoria)) {
          return false;
        }
      }

      // Búsqueda: todas las palabras deben aparecer en nombre o descripción
      if (tokens.length && !tokens.every((t) => nombre.includes(t) || desc.includes(t)))
        return false;

      if (min !== null && price < min) return false;
      if (max !== null && price > max) return false;

      if (tipoNorm && !tipos.includes(tipoNorm)) return false;

      if (bodega) {
        // Convertir slug del nombre a ID de bodega
        const bodegaObj = bodegas.find(b => {
          const slug = generateSlug(b.nombre);
          return slug === bodega || b.id === bodega;
        });
        const bodegaId = bodegaObj?.id || bodega;
        
        const enBodegas = Array.isArray(p.bodegas) && p.bodegas.includes(bodegaId);
        if (!enBodegas && p.bodegaId !== bodegaId) return false;
      }

      return true;
    });

    if (orden === "price-low") result.sort((a, b) => a.price - b.price);
    else if (orden === "price-high") result.sort((a, b) => b.price - a.price);
    else result.sort((a, b) => b.created - a.created);

    return result.map((x) => x.p as Producto);
  }, [
    indexed,
    categoria,
    subcategoria,
    subsubcategoria,
    categorias.length,
    categoriasNorm,
    q,
    precioMin,
    precioMax,
    orden,
    tipoFlor,
    bodega,
  ]);

  const totalPages = Math.max(1, Math.ceil(productosFiltrados.length / productsPerPage));
  const currentPage = Math.min(Math.max(1, pageFromUrl), totalPages);
  const paginatedProducts = useMemo(
    () =>
      productosFiltrados.slice(
        (currentPage - 1) * productsPerPage,
        currentPage * productsPerPage
      ),
    [productosFiltrados, currentPage, productsPerPage]
  );

  /* ---- Datos derivados para la UI ---- */
  const selectedCat = useMemo(
    () => categorias.find((c) => sameCategoryId(c.id, categoria)),
    [categorias, categoria]
  );
  const subOptions: any[] = useMemo(() => selectedCat?.subcategorias || [], [selectedCat]);
  const selectedSub = useMemo(
    () => subOptions.find((s) => sameCategoryId(s.id, subcategoria)),
    [subOptions, subcategoria]
  );
  const subsubOptions: any[] = useMemo(() => selectedSub?.subsubcategorias || [], [selectedSub]);
  const selectedSubsub = useMemo(
    () => subsubOptions.find((s) => sameCategoryId(s.id, subsubcategoria)),
    [subsubOptions, subsubcategoria]
  );
  const tipoLabel = useMemo(
    () => tiposFlores.find((t) => norm(t) === norm(tipoFlor)) || tipoFlor,
    [tiposFlores, tipoFlor]
  );
  const selectedBodega = useMemo(() => {
    // Convertir slug del nombre a ID de bodega
    return bodegas.find(b => {
      const slug = generateSlug(b.nombre);
      return slug === bodega || b.id === bodega;
    });
  }, [bodegas, bodega]);
  const bodegaLabel = selectedBodega?.nombre || (bodega ? "Colección" : "");

  const catOptions: Opt[] = useMemo(
    () => [{ value: "", label: "Todas" }, ...categorias.map((c) => ({ value: c.id, label: c.nombre }))],
    [categorias]
  );

  const subOpts: Opt[] = useMemo(
    () => [{ value: "", label: "Todas" }, ...subOptions.map((s) => ({ value: s.id, label: s.nombre }))],
    [subOptions]
  );

  const subsubOpts: Opt[] = useMemo(
    () => [
      { value: "", label: "Todas" },
      ...subsubOptions.map((s) => ({ value: s.id, label: s.nombre })),
    ],
    [subsubOptions]
  );

  const tipoOpts: Opt[] = useMemo(
    () => [{ value: "", label: "Todos" }, ...tiposFlores.map((t) => ({ value: t, label: t }))],
    [tiposFlores]
  );

  const coleccionOpts: Opt[] = useMemo(
    () => [{ value: "", label: "Todas" }, ...bodegas.map((b) => ({ value: b.id, label: b.nombre }))],
    [bodegas]
  );

  const priceLabel = useMemo(
    () =>
      precioMin && precioMax
        ? `$${precioMin} – $${precioMax}`
        : precioMin
        ? `Desde $${precioMin}`
        : precioMax
        ? `Hasta $${precioMax}`
        : "",
    [precioMin, precioMax]
  );

  const activeChips: { key: string; label: string; clear: () => void }[] = useMemo(() => {
    const chips: { key: string; label: string; clear: () => void }[] = [];
    if (bodega)
      chips.push({
        key: "coleccion",
        label: bodegaLabel,
        clear: () => updateParams({ coleccion: null }),
      });
    if (categoria)
      chips.push({
        key: "cat",
        label: selectedCat?.nombre || categoria,
        clear: () => selectCategoria(""),
      });
    if (subcategoria)
      chips.push({
        key: "sub",
        label: selectedSub?.nombre || subcategoria,
        clear: () => selectSub(""),
      });
    if (subsubcategoria)
      chips.push({
        key: "subsub",
        label: selectedSubsub?.nombre || subsubcategoria,
        clear: () => selectSubsub(""),
      });
    if (tipoFlor) chips.push({ key: "tipo", label: tipoLabel, clear: () => selectTipo("") });
    if (priceLabel)
      chips.push({
        key: "precio",
        label: priceLabel,
        clear: () => updateParams({ min: null, max: null }),
      });
    if (q) chips.push({ key: "q", label: `“${q}”`, clear: clearSearch });
    return chips;
  }, [
    bodega,
    categoria,
    subcategoria,
    subsubcategoria,
    tipoFlor,
    priceLabel,
    q,
    bodegaLabel,
    selectedCat,
    selectedSub,
    selectedSubsub,
    tipoLabel,
    updateParams,
    selectCategoria,
    selectSub,
    selectSubsub,
    selectTipo,
    clearSearch,
  ]);

  const ordenLabel = useMemo(
    () => ORDEN_OPTIONS.find((o) => o.value === orden)?.label || "",
    [orden]
  );
  const activeCount = activeChips.length;
  const countLabel = `${productosFiltrados.length} ${
    productosFiltrados.length === 1 ? "producto" : "productos"
  }`;

  /* ---- Campos de precio (reutilizados en desktop y móvil) ---- */
  const priceFields = useMemo(
    () => (
      <div className="flex items-center gap-2">
        {[
          { v: minInput, set: setMinInput, ph: "Mín." },
          { v: maxInput, set: setMaxInput, ph: "Máx." },
        ].map((f, i) => (
          <div key={i} className="relative flex-1">
            <span
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm"
              style={{ color: "var(--color-ink-soft)" }}
            >
              $
            </span>
            <input
              type="text"
              inputMode="decimal"
              enterKeyHint="done"
              placeholder={f.ph}
              aria-label={f.ph === "Mín." ? "Precio mínimo" : "Precio máximo"}
              value={f.v}
              onChange={(e) => f.set(e.target.value.replace(/[^\d.]/g, ""))}
              onBlur={commitPrice}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="w-full rounded-xl border py-2.5 pl-7 pr-3 text-base focus:outline-none focus:ring-2 focus:ring-black/10 sm:text-sm"
              style={{
                background: "var(--card)",
                borderColor: BORDER,
                color: "var(--color-ink)",
              }}
            />
          </div>
        ))}
      </div>
    ),
    [minInput, maxInput, commitPrice]
  );

  /* ───────────────────────── Render ───────────────────────── */
  return (
    <div
      className="flex min-h-screen flex-col"
      style={{ background: "var(--color-cream)", color: "var(--color-ink)" }}
    >
      {/* Modal de colecciones: aparece de entrada sobre el catálogo difuminado */}
      {selectorOpen && (
        <ColeccionSelector
          bodegas={bodegasDestacadas}
          loading={bodegasLoading}
          selectedId={selectedBodega?.id || bodega}
          onSelect={chooseBodega}
          onClose={closeSelector}
        />
      )}

      <main
        aria-hidden={selectorOpen}
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-12"
      >
        {/* ───── Colección activa (acceso directo al selector) ───── */}
        {!bodegasLoading && bodegasDestacadas.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectorOpen(true)}
            className="group mb-4 flex w-full items-center gap-4 rounded-2xl border px-4 py-3.5 text-left transition-all hover:shadow-md sm:px-5"
            style={{
              background: selectedBodega ? "var(--color-blush)" : "var(--card)",
              borderColor: selectedBodega ? "var(--color-blush)" : BORDER,
              color: "var(--color-ink)",
            }}
          >
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
              style={{ background: "var(--card)" }}
            >
              <span className="material-icons-round text-[22px]">local_florist</span>
            </span>
            <span className="min-w-0 flex-1">
              <span
                className="block text-[11px] font-semibold uppercase tracking-[0.18em]"
                style={{ color: "var(--color-ink-soft)" }}
              >
                Colección destacada
              </span>
              <span className="block truncate text-base font-semibold">
                {selectedBodega ? selectedBodega.nombre : "Ver colecciones destacadas"}
              </span>
              {selectedBodega && (
                <span className="text-xs" style={{ color: "var(--color-ink-soft)" }}>
                  Entrega en {selectedBodega.tiempoEntrega}h
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-medium">
              <span className="hidden sm:inline">
                {selectedBodega ? "Cambiar" : "Elegir"}
              </span>
              <span className="material-icons-round text-[20px] transition-transform group-hover:translate-x-0.5">
                swap_horiz
              </span>
            </span>
          </button>
        )}

        {/* ───── Barra de filtros ───── */}
        <div
          className="mb-4 rounded-2xl border px-4 py-4 sm:px-5"
          style={{ background: "var(--card)", borderColor: BORDER }}
        >
          <div className="flex flex-wrap items-center gap-3">
            {/* Buscador */}
            <div className="relative min-w-0 flex-1 basis-56 sm:max-w-md">
              <span
                className="material-icons-round pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px]"
                style={{ color: "var(--color-ink-soft)" }}
              >
                search
              </span>
              <input
                type="search"
                enterKeyHint="search"
                autoComplete="off"
                autoCorrect="off"
                placeholder="Buscar productos..."
                aria-label="Buscar productos"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full rounded-xl border py-2.5 pl-10 pr-10 text-base transition-all focus:outline-none focus:ring-2 focus:ring-black/10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
                style={{
                  background: "var(--card)",
                  borderColor: BORDER,
                  color: "var(--color-ink)",
                }}
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Borrar búsqueda"
                  onClick={clearSearch}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center hover:opacity-70"
                  style={{ color: "var(--color-ink-soft)" }}
                >
                  <span className="material-icons-round text-[18px]">close</span>
                </button>
              )}
            </div>

            {/* Móvil: botón que abre el panel de filtros */}
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="relative inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium md:hidden"
              style={{
                background: activeCount ? "var(--color-blush)" : "var(--card)",
                borderColor: activeCount ? "var(--color-blush)" : BORDER,
                color: "var(--color-ink)",
              }}
            >
              <span className="material-icons-round text-[18px]">tune</span>
              Filtros
              {activeCount > 0 && (
                <span
                  className="ml-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-bold"
                  style={{ background: "var(--color-cream)", color: "var(--color-ink)" }}
                >
                  {activeCount}
                </span>
              )}
            </button>

            {/* Desktop/tablet: dropdowns por click */}
            <div className="hidden flex-wrap items-center gap-3 md:flex">
              <Popover
                label="Categorías"
                icon="category"
                valueLabel={categoria ? selectedCat?.nombre || categoria : undefined}
              >
                {(close) =>
                  categoriasLoading ? (
                    <div className="space-y-1 p-2">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <div
                          key={i}
                          className="h-8 animate-pulse rounded-lg"
                          style={{ background: "var(--color-cream-dark)" }}
                        />
                      ))}
                    </div>
                  ) : (
                    <OptionList
                      options={catOptions}
                      selected={categoria}
                      onSelect={(v) => {
                        selectCategoria(v);
                        close();
                      }}
                    />
                  )
                }
              </Popover>

              {subOptions.length > 0 && (
                <Popover
                  label="Subcategorías"
                  icon="account_tree"
                  valueLabel={subcategoria ? selectedSub?.nombre || subcategoria : undefined}
                >
                  {(close) => (
                    <OptionList
                      options={subOpts}
                      selected={subcategoria}
                      onSelect={(v) => {
                        selectSub(v);
                        close();
                      }}
                    />
                  )}
                </Popover>
              )}

              {subsubOptions.length > 0 && (
                <Popover
                  label="Línea"
                  icon="subdirectory_arrow_right"
                  valueLabel={
                    subsubcategoria ? selectedSubsub?.nombre || subsubcategoria : undefined
                  }
                >
                  {(close) => (
                    <OptionList
                      options={subsubOpts}
                      selected={subsubcategoria}
                      onSelect={(v) => {
                        selectSubsub(v);
                        close();
                      }}
                    />
                  )}
                </Popover>
              )}

              {tiposFlores.length > 0 && (
                <Popover
                  label="Tipos de flores"
                  icon="local_florist"
                  valueLabel={tipoFlor ? tipoLabel : undefined}
                >
                  {(close) => (
                    <OptionList
                      options={tipoOpts}
                      selected={tipoFlor}
                      onSelect={(v) => {
                        selectTipo(v);
                        close();
                      }}
                    />
                  )}
                </Popover>
              )}

              {bodegas.length > 0 && (
                <Popover
                  label="Colecciones"
                  icon="collections"
                  valueLabel={bodega ? bodegaLabel : undefined}
                >
                  {(close) => (
                    <OptionList
                      options={coleccionOpts}
                      selected={bodega}
                      onSelect={(v) => {
                        selectColeccion(v);
                        close();
                      }}
                    />
                  )}
                </Popover>
              )}

              <Popover
                label="Precio"
                icon="attach_money"
                valueLabel={priceLabel || undefined}
                align="right"
              >
                {(close) => (
                  <div className="p-1">
                    {priceFields}
                    <div className="mt-3 flex justify-end gap-2">
                      {(precioMin || precioMax) && (
                        <button
                          type="button"
                          onClick={() => {
                            setMinInput("");
                            setMaxInput("");
                            updateParams({ min: null, max: null });
                            close();
                          }}
                          className="rounded-lg px-3 py-2 text-sm hover:bg-[var(--color-cream-dark)]"
                          style={{ color: "var(--color-ink)" }}
                        >
                          Quitar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          commitPrice();
                          close();
                        }}
                        className="rounded-lg px-4 py-2 text-sm font-semibold"
                        style={{ background: "var(--color-blush)", color: "var(--color-ink)" }}
                      >
                        Aplicar
                      </button>
                    </div>
                  </div>
                )}
              </Popover>

              <Popover label="Ordenar" icon="swap_vert" valueLabel={ordenLabel} align="right">
                {(close) => (
                  <OptionList
                    options={ORDEN_OPTIONS}
                    selected={orden}
                    onSelect={(v) => {
                      selectOrden(v);
                      close();
                    }}
                  />
                )}
              </Popover>
            </div>
          </div>

          {/* Móvil: carrusel rápido de categorías (solo tap) */}
          {categoriasLoading ? (
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 w-20 shrink-0 animate-pulse rounded-full"
                  style={{ background: "var(--color-cream-dark)" }}
                />
              ))}
            </div>
          ) : (
            categorias.length > 0 && (
              <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
                <Chip active={!categoria} onClick={() => selectCategoria("")}>
                  Todas
                </Chip>
                {categorias.map((c) => (
                  <Chip
                    key={c.id}
                    active={sameCategoryId(c.id, categoria)}
                    onClick={() => selectCategoria(c.id)}
                  >
                    {c.nombre}
                  </Chip>
                ))}
              </div>
            )
          )}

          {/* Móvil: carrusel rápido de colecciones (solo tap) */}
          {bodegas.length > 0 && (
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto overscroll-x-contain px-4 pb-1 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
              <Chip active={!bodega} onClick={() => selectColeccion("")}>
                Todas
              </Chip>
              {bodegas.map((b) => (
                <Chip
                  key={b.id}
                  active={selectedBodega?.id === b.id}
                  onClick={() => {
                    const slug = generateSlug(b.nombre);
                    selectColeccion(slug);
                  }}
                >
                  {b.nombre}
                </Chip>
              ))}
            </div>
          )}
        </div>

        {/* ───── Filtros activos + contador ───── */}
        <div ref={gridTopRef} className="mb-5 scroll-mt-4">
          <div className="flex flex-wrap items-center gap-2">
            {activeChips.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={c.clear}
                className="group inline-flex items-center gap-1.5 rounded-full border py-1.5 pl-3.5 pr-2.5 text-sm font-medium transition-all hover:shadow-sm"
                style={{
                  background: "var(--color-blush)",
                  borderColor: "var(--color-blush)",
                  color: "var(--color-ink)",
                }}
                aria-label={`Quitar filtro ${c.label}`}
              >
                {c.label}
                <span className="material-icons-round text-[16px] opacity-60 group-hover:opacity-100">
                  close
                </span>
              </button>
            ))}
            {activeCount > 1 && (
              <button
                type="button"
                onClick={clearAll}
                className="px-2 py-1.5 text-sm underline underline-offset-2"
                style={{ color: "var(--color-ink-soft)" }}
              >
                Limpiar todo
              </button>
            )}
            {!loading && !loadError && (
              <span
                className="ml-auto text-sm"
                style={{ color: "var(--color-ink-soft)" }}
                aria-live="polite"
              >
                {countLabel}
              </span>
            )}
          </div>
        </div>

        {/* ───── Resultados ───── */}
        {loading ? (
          <ProductsSkeleton />
        ) : loadError && productos.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl"
              style={{ background: "var(--color-blush)" }}
            >
              <span
                className="material-icons-round text-3xl"
                style={{ color: "var(--color-ink)" }}
              >
                wifi_off
              </span>
            </div>
            <div>
              <p className="font-semibold" style={{ color: "var(--color-ink)" }}>
                No pudimos cargar el catálogo
              </p>
              <p
                className="mx-auto mt-1 max-w-xs text-sm"
                style={{ color: "var(--color-ink-soft)" }}
              >
                Revisa tu conexión e inténtalo de nuevo.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="rounded-full px-5 py-2.5 text-sm font-semibold transition-all hover:shadow-md active:scale-95"
              style={{ background: "var(--color-blush)", color: "var(--color-ink)" }}
            >
              Reintentar
            </button>
          </div>
        ) : productosFiltrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
            <div
              className="flex h-16 w-16 items-center justify-center rounded-2xl"
              style={{ background: "var(--color-blush)" }}
            >
              <span
                className="material-icons-round text-3xl"
                style={{ color: "var(--color-ink)" }}
              >
                search_off
              </span>
            </div>
            <div>
              <p className="font-semibold" style={{ color: "var(--color-ink)" }}>
                Sin resultados
              </p>
              <p
                className="mx-auto mt-1 max-w-xs text-sm"
                style={{ color: "var(--color-ink-soft)" }}
              >
                No encontramos productos con esos filtros. Prueba con otros términos o quita
                algún filtro.
              </p>
            </div>
            {activeCount > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="rounded-full px-5 py-2.5 text-sm font-semibold transition-all hover:shadow-md active:scale-95"
                style={{ background: "var(--color-blush)", color: "var(--color-ink)" }}
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <div className={`${GRID_CLS} animate-in fade-in duration-500 motion-reduce:animate-none`}>
              {paginatedProducts.map((p: any, index: number) => (
                <ProductoCard
                  key={p.id}
                  producto={p}
                  index={index}
                  showCart
                  showEye
                  showFav={isAuthenticated}
                  isCompact={false}
                />
              ))}
            </div>

            {totalPages > 1 && (
              <nav
                aria-label="Paginación"
                className="mt-10 flex w-full select-none flex-wrap items-center justify-center gap-2"
              >
                <button
                  type="button"
                  aria-label="Página anterior"
                  className="inline-flex h-10 items-center gap-1 rounded-lg border px-3 text-sm font-medium transition-all disabled:opacity-40"
                  style={{
                    background: "var(--card)",
                    borderColor: BORDER,
                    color: "var(--color-ink)",
                  }}
                  onClick={() => goToPage(currentPage - 1)}
                  disabled={currentPage === 1}
                >
                  <span className="material-icons-round text-[20px]">chevron_left</span>
                  <span className="hidden sm:inline">Anterior</span>
                </button>

                {getPageList(totalPages, currentPage).map((n, i) =>
                  n === "…" ? (
                    <span
                      key={`dots-${i}`}
                      className="px-1"
                      style={{ color: "var(--color-ink-soft)" }}
                    >
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      aria-current={currentPage === n ? "page" : undefined}
                      aria-label={`Página ${n}`}
                      className="h-10 min-w-[40px] rounded-lg border px-3 text-sm font-medium transition-all"
                      style={{
                        background: currentPage === n ? "var(--color-blush)" : "var(--card)",
                        borderColor: currentPage === n ? "var(--color-blush)" : BORDER,
                        color: "var(--color-ink)",
                        fontWeight: currentPage === n ? 700 : 500,
                      }}
                      onClick={() => goToPage(n)}
                    >
                      {n}
                    </button>
                  )
                )}

                <button
                  type="button"
                  aria-label="Página siguiente"
                  className="inline-flex h-10 items-center gap-1 rounded-lg border px-3 text-sm font-medium transition-all disabled:opacity-40"
                  style={{
                    background: "var(--card)",
                    borderColor: BORDER,
                    color: "var(--color-ink)",
                  }}
                  onClick={() => goToPage(currentPage + 1)}
                  disabled={currentPage === totalPages}
                >
                  <span className="hidden sm:inline">Siguiente</span>
                  <span className="material-icons-round text-[20px]">chevron_right</span>
                </button>
              </nav>
            )}
          </>
        )}
      </main>

      {/* ───── Panel de filtros para móvil (bottom sheet) ───── */}
      {sheetOpen && (
        <div
          className="fixed inset-0 z-[10000] flex items-end md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filtros"
        >
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200 motion-reduce:animate-none"
            onClick={closeSheet}
          />

          <div
            className="relative flex max-h-[85vh] w-full flex-col rounded-t-3xl animate-in slide-in-from-bottom duration-300 motion-reduce:animate-none supports-[height:100dvh]:max-h-[88dvh]"
            style={{ background: "var(--color-cream)" }}
          >
            {/* Manija + título */}
            <div className="px-5 pb-3 pt-3">
              <div
                className="mx-auto mb-3 h-1.5 w-10 rounded-full"
                style={{ background: BORDER }}
              />
              <div className="flex items-center justify-between">
                <h2
                  className="text-xl font-bold"
                  style={{ fontFamily: "var(--font-heading-family)", color: "var(--color-ink)" }}
                >
                  Filtros
                </h2>
                <button
                  type="button"
                  aria-label="Cerrar filtros"
                  onClick={closeSheet}
                  className="flex h-10 w-10 items-center justify-center rounded-full"
                  style={{ background: "var(--card)", color: "var(--color-ink)" }}
                >
                  <span className="material-icons-round text-[20px]">close</span>
                </button>
              </div>
            </div>

            {/* Contenido desplazable */}
            <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-6">
              <section>
                <SectionTitle>Categorías</SectionTitle>
                {categoriasLoading ? (
                  <div className="flex flex-wrap gap-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <div
                        key={i}
                        className="h-10 w-20 animate-pulse rounded-full"
                        style={{ background: "var(--color-cream-dark)" }}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {catOptions.map((o) => (
                      <Chip
                        key={o.value || "__all"}
                        active={o.value === categoria}
                        onClick={() => selectCategoria(o.value)}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </div>
                )}
              </section>

              {subOptions.length > 0 && (
                <section>
                  <SectionTitle>Subcategorías</SectionTitle>
                  <div className="flex flex-wrap gap-2">
                    {subOpts.map((o) => (
                      <Chip
                        key={o.value || "__all"}
                        active={o.value === subcategoria}
                        onClick={() => selectSub(o.value)}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </div>
                </section>
              )}

              {subsubOptions.length > 0 && (
                <section>
                  <SectionTitle>Línea</SectionTitle>
                  <div className="flex flex-wrap gap-2">
                    {subsubOpts.map((o) => (
                      <Chip
                        key={o.value || "__all"}
                        active={o.value === subsubcategoria}
                        onClick={() => selectSubsub(o.value)}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </div>
                </section>
              )}

              {tiposFlores.length > 0 && (
                <section>
                  <SectionTitle>Tipos de flores</SectionTitle>
                  <div className="flex flex-wrap gap-2">
                    {tipoOpts.map((o) => (
                      <Chip
                        key={o.value || "__all"}
                        active={norm(o.value) === norm(tipoFlor)}
                        onClick={() => selectTipo(o.value)}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </div>
                </section>
              )}

              {bodegas.length > 0 && (
                <section>
                  <SectionTitle>Colecciones</SectionTitle>
                  <div className="flex flex-wrap gap-2">
                    {coleccionOpts.map((o) => {
                      // Convertir slug del nombre a ID de bodega
                      const bodegaObj = bodegas.find(b => {
                        const slug = generateSlug(b.nombre);
                        return slug === bodega || b.id === bodega;
                      });
                      const bodegaId = bodegaObj?.id || bodega;
                      const isActive = o.value === "" ? !bodega : o.value === bodegaId;
                      return (
                        <Chip
                          key={o.value || "__all"}
                          active={isActive}
                          onClick={() => {
                            if (o.value) {
                              const b = bodegas.find(b => b.id === o.value);
                              if (b) {
                                const slug = generateSlug(b.nombre);
                                selectColeccion(slug);
                              }
                            } else {
                              selectColeccion("");
                            }
                          }}
                        >
                          {o.label}
                        </Chip>
                      );
                    })}
                  </div>
                </section>
              )}

              <section>
                <SectionTitle>Precio</SectionTitle>
                {priceFields}
              </section>

              <section>
                <SectionTitle>Ordenar por</SectionTitle>
                <div className="flex flex-wrap gap-2">
                  {ORDEN_OPTIONS.map((o) => (
                    <Chip
                      key={o.value}
                      active={o.value === orden}
                      onClick={() => selectOrden(o.value)}
                    >
                      {o.label}
                    </Chip>
                  ))}
                </div>
              </section>
            </div>

            {/* Pie fijo */}
            <div
              className="flex items-center gap-3 border-t px-5 py-4"
              style={{
                borderColor: BORDER,
                background: "var(--color-cream)",
                paddingBottom: "calc(max(1rem, env(safe-area-inset-bottom)) + 50px)", // +50px para compensar el BottomBar
              }}
            >
              {activeCount > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  className="rounded-xl px-4 py-3 text-sm font-medium underline underline-offset-2"
                  style={{ color: "var(--color-ink)" }}
                >
                  Limpiar
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  commitPrice();
                  closeSheet();
                }}
                className="flex-1 rounded-xl py-3 text-sm font-semibold transition-all active:scale-[0.98]"
                style={{ background: "var(--color-blush)", color: "var(--color-ink)" }}
              >
                Ver {countLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Esqueleto de la grilla (se reutiliza en la carga de productos y en el fallback de Suspense) */
function ProductsSkeleton() {
  return (
    <div className={GRID_CLS} aria-busy="true">
      {Array.from({ length: 8 }).map((_, i) => (
        <div
          key={i}
          className="animate-pulse overflow-hidden rounded-xl"
          style={{ background: "var(--card)" }}
        >
          <div
            className="aspect-square w-full"
            style={{ background: "var(--color-cream-dark)" }}
          />
          <div className="flex flex-col gap-2 p-3 sm:p-4">
            <div className="h-4 w-3/4 rounded" style={{ background: BORDER }} />
            <div className="h-4 w-1/2 rounded" style={{ background: BORDER }} />
            <div className="mt-1 h-6 w-1/3 rounded" style={{ background: "var(--color-butter)" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ProductosClient(props: ProductosClientProps) {
  return <ProductosContent {...props} />;
}