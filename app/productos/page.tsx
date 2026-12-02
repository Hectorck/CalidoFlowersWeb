"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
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
import { collection, query, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { obtenerTiposFlores } from "../lib/tipos-flores-db";
import { obtenerBodegas, type Bodega } from "../lib/bodegas-db";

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

/* ───────────────────────── UI: piezas pequeñas ───────────────────────── */

function Chip({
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
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-medium transition-all active:scale-95"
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
}

function OptionList({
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
}

/** Dropdown que se abre con CLICK/TAP (no hover) y se cierra al tocar fuera o con Esc */
function Popover({
  label,
  icon,
  valueLabel,
  children,
}: {
  label: string;
  icon: string;
  valueLabel?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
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
        <span className="max-w-[160px] truncate">
          {active ? valueLabel : label}
        </span>
        <span
          className="material-icons-round text-[18px] transition-transform"
          style={{ transform: open ? "rotate(180deg)" : undefined }}
        >
          expand_more
        </span>
      </button>

      {open && (
        <div
          className="absolute left-0 top-full z-40 mt-2 max-h-80 min-w-[240px] max-w-[320px] overflow-y-auto rounded-2xl border p-2 shadow-xl animate-in fade-in zoom-in-95 duration-150"
          style={{ background: "var(--card)", borderColor: BORDER }}
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h3
      className="mb-3 text-xs font-semibold uppercase tracking-[0.18em]"
      style={{ color: "var(--color-ink-soft)" }}
    >
      {children}
    </h3>
  );
}

/* ───────────────────────── Modal: Seleccione una colección ───────────────────────── */

function ColeccionSelector({
  bodegas,
  loaded,
  selectedId,
  onSelect,
  onClose,
}: {
  bodegas: Bodega[];
  loaded: boolean;
  selectedId: string;
  onSelect: (b: Bodega) => void;
  onClose: () => void;
}) {
  // Bloquea el scroll de fondo y permite cerrar con Esc
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-500"
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-colecciones"
    >
      {/* Fondo: difumina el catálogo y cierra al tocar fuera */}
      <div
        className="absolute inset-0 bg-black/25 backdrop-blur-md"
        onClick={onClose}
      />

      <div className="relative w-full max-w-lg animate-in zoom-in-95 slide-in-from-bottom-6 duration-700">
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
            type="button"
            aria-label="Cerrar y ver todo el catálogo"
            onClick={onClose}
            className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full transition-all hover:scale-105 hover:bg-[var(--color-cream-dark)]"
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
              Seleccione una colección
            </h2>
            <p className="mt-2 text-sm" style={{ color: "var(--color-ink-soft)" }}>
              Elige una para ver sus productos exclusivos
            </p>
          </div>

          {/* Lista */}
          {!loaded ? (
            <div className="space-y-3">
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
                No hay colecciones disponibles en este momento
              </p>
            </div>
          ) : (
            <div className="max-h-[50vh] space-y-3 overflow-y-auto pr-1 [scrollbar-width:thin]">
              {bodegas.map((b, i) => {
                const active = b.id === selectedId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onSelect(b)}
                    style={{
                      animationDelay: `${150 + i * 90}ms`,
                      background: active ? "var(--color-blush)" : "var(--card)",
                      borderColor: active ? "var(--color-blush)" : BORDER,
                      color: "var(--color-ink)",
                    }}
                    className="group relative flex w-full items-center gap-4 overflow-hidden rounded-2xl border p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg hover:bg-[var(--color-cream-dark)] active:scale-[0.98] animate-in fade-in slide-in-from-bottom-3 fill-mode-both duration-500"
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
              className="text-sm underline underline-offset-4 transition-opacity hover:opacity-70"
              style={{ color: "var(--color-ink-soft)" }}
            >
              Ver todo el catálogo
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Página ───────────────────────── */

function ProductosContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const gridTopRef = useRef<HTMLDivElement>(null);

  /* ---- Filtros leídos desde la URL (fuente de la verdad) ---- */
  const getParam = (...keys: string[]) => {
    for (const k of keys) {
      const v = searchParams?.get(k);
      if (v && v.trim()) return v.trim();
    }
    return "";
  };

  const categoria = getParam("cat", "category");
  const subcategoria = getParam("sub", "subcat", "subcategory");
  const subsubcategoria = getParam("subsub", "subsubcat", "subsubcategory");
  const tipoFlor = getParam("tipo", "tipos");
  const bodega = getParam("coleccion", "bodega");
  const q = getParam("q", "buscar");
  const precioMin = getParam("min");
  const precioMax = getParam("max");
  const orden = getParam("orden") || DEFAULT_ORDEN;
  const pageFromUrl = parseInt(getParam("page"), 10) || 1;

  /* ---- Estado de datos ---- */
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [tiposFlores, setTiposFlores] = useState<string[]>([]);
  const [bodegas, setBodegas] = useState<Bodega[]>([]);
  const [bodegasLoaded, setBodegasLoaded] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [categorias, setCategorias] = useState<any[]>([]);
  const [productsPerPage, setProductsPerPage] = useState(10);
  const [sheetOpen, setSheetOpen] = useState(false);
  // El selector se muestra de entrada si no viene una colección en la URL
  const [selectorOpen, setSelectorOpen] = useState(!bodega);

  /* ---- Actualizar la URL ---- */
  const updateParams = useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const params = new URLSearchParams(searchParams?.toString() || "");
      Object.entries(patch).forEach(([key, value]) => {
        [key, ...(ALIASES[key] || [])].forEach((k) => params.delete(k));
        if (value) params.set(key, value);
      });
      if (!("page" in patch)) params.delete("page"); // al cambiar filtros vuelve a la página 1
      const qs = params.toString();
      router.replace(qs ? `/productos?${qs}` : "/productos", { scroll: false });
    },
    [router, searchParams]
  );
  const updateRef = useRef(updateParams);
  updateRef.current = updateParams;

  /* ---- Selector de colecciones ---- */
  // Se muestra siempre al entrar a /productos sin colección en la URL
  const closeSelector = useCallback(() => {
    setSelectorOpen(false);
  }, []);

  const chooseBodega = (b: Bodega) => {
    updateParams({ coleccion: b.id });
    setSelectorOpen(false);
  };

  // Si la colección de la URL no existe, volvemos a pedir que elija una
  useEffect(() => {
    if (!bodegasLoaded || !bodega || bodegas.length === 0) return;
    if (!bodegas.some((b) => b.id === bodega)) {
      updateRef.current({ coleccion: null });
      setSelectorOpen(true);
    }
  }, [bodegasLoaded, bodega, bodegas]);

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
      updateRef.current({ q: v || null });
    }, 350);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  /* ---- Precio (se aplica al salir del campo o con Enter) ---- */
  const [minInput, setMinInput] = useState(precioMin);
  const [maxInput, setMaxInput] = useState(precioMax);
  useEffect(() => setMinInput(precioMin), [precioMin]);
  useEffect(() => setMaxInput(precioMax), [precioMax]);

  const commitPrice = () => {
    const mn = minInput.trim();
    const mx = maxInput.trim();
    if (mn === precioMin && mx === precioMax) return;
    updateParams({ min: mn || null, max: mx || null });
  };

  /* ---- Acciones de filtro ---- */
  const selectCategoria = (id: string) =>
    updateParams({ cat: id || null, sub: null, subsub: null });
  const selectSub = (id: string) => updateParams({ sub: id || null, subsub: null });
  const selectTipo = (v: string) => updateParams({ tipo: v || null });
  const selectOrden = (v: string) =>
    updateParams({ orden: v === DEFAULT_ORDEN ? null : v });

  const clearAll = () => {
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
  };

  const goToPage = (n: number) => {
    updateParams({ page: n > 1 ? String(n) : null });
    gridTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  /* ---- Carga de datos ---- */
  useEffect(() => {
    const categoriasRef = collection(db, "categorias");
    const unsubscribe = onSnapshot(query(categoriasRef), (snapshot) => {
      setCategorias(sortCategoriasByOrder(mapCategorySnapshot(snapshot.docs)));
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    obtenerTiposFlores().then((tipos) => {
      setTiposFlores(tipos.map((t) => t.nombre || t.id));
    });
    obtenerBodegas()
      .then((bs) => setBodegas(bs))
      .catch(() => setBodegas([]))
      .finally(() => setBodegasLoaded(true));
  }, []);

  useEffect(() => {
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    fetch("/api/catalog/products", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Catalog API: ${response.status}`);
        return (await response.json()) as { products?: Producto[] };
      })
      .then((payload) => {
        const all = Array.isArray(payload.products)
          ? payload.products.filter(productoTieneStockDisponible)
          : [];
        setProductos(all);
      })
      .catch((error: unknown) => {
        if ((error as { name?: string })?.name !== "AbortError") {
          console.error("Error cargando productos:", error);
          setProductos([]);
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        setLoading(false);
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    setIsAuthenticated(Boolean(localStorage.getItem("token")));
  }, []);

  /* ---- Productos por página según pantalla ---- */
  useEffect(() => {
    const calc = () => {
      const w = window.innerWidth;
      if (w < 640) return 10;
      if (w >= 1024) return 16;
      if (w >= 768) return 12;
      return 8;
    };
    const onResize = () => setProductsPerPage(calc());
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  /* ---- Bloquear scroll cuando el panel móvil está abierto ---- */
  useEffect(() => {
    if (!sheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSheetOpen(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [sheetOpen]);

  /* ---- Filtrado y orden ---- */
  const productosFiltrados = useMemo(() => {
    const texto = norm(q);
    const min = precioMin ? parseFloat(precioMin) : null;
    const max = precioMax ? parseFloat(precioMax) : null;
    const tipoNorm = norm(tipoFlor);

    return productos
      .filter((p: any) => {
        if (categoria && categorias.length > 0) {
          if (!productMatchesCategoria(p, categoria, categorias)) return false;
        } else if (categoria && !sameCategoryId(p.categoria, categoria)) {
          return false;
        }

        if (subcategoria && categorias.length > 0) {
          if (!productMatchesSubcategoria(p, categoria, subcategoria, categorias))
            return false;
        } else if (subcategoria && !sameCategoryId(p.subcategoria, subcategoria)) {
          return false;
        }

        if (subsubcategoria && categorias.length > 0) {
          if (
            !productMatchesSubsubcategoria(
              p,
              categoria,
              subcategoria,
              subsubcategoria,
              categorias
            )
          )
            return false;
        } else if (
          subsubcategoria &&
          !sameCategoryId(p.subsubcategoria, subsubcategoria)
        ) {
          return false;
        }

        if (
          texto &&
          !norm(p.nombre).includes(texto) &&
          !norm(p.descripcion).includes(texto)
        )
          return false;

        const fp = finalPrice(p);
        if (min !== null && !Number.isNaN(min) && fp < min) return false;
        if (max !== null && !Number.isNaN(max) && fp > max) return false;

        if (
          tipoNorm &&
          !(Array.isArray(p.tiposFlores) && p.tiposFlores.some((t: string) => norm(t) === tipoNorm))
        )
          return false;

        if (bodega) {
          const enBodegas = Array.isArray(p.bodegas) && p.bodegas.includes(bodega);
          if (!enBodegas && p.bodegaId !== bodega) return false;
        }

        return true;
      })
      .sort((a: any, b: any) => {
        if (orden === "price-low") return finalPrice(a) - finalPrice(b);
        if (orden === "price-high") return finalPrice(b) - finalPrice(a);
        if (a.createdAt && b.createdAt) return b.createdAt - a.createdAt;
        return 0;
      });
  }, [
    productos,
    categoria,
    subcategoria,
    subsubcategoria,
    categorias,
    q,
    precioMin,
    precioMax,
    orden,
    tipoFlor,
    bodega,
  ]);

  const totalPages = Math.max(1, Math.ceil(productosFiltrados.length / productsPerPage));
  const currentPage = Math.min(Math.max(1, pageFromUrl), totalPages);
  const paginatedProducts = productosFiltrados.slice(
    (currentPage - 1) * productsPerPage,
    currentPage * productsPerPage
  );

  /* ---- Datos derivados para la UI ---- */
  const selectedCat = categorias.find((c) => sameCategoryId(c.id, categoria));
  const subOptions: any[] = selectedCat?.subcategorias || [];
  const selectedSub = subOptions.find((s) => sameCategoryId(s.id, subcategoria));
  const tipoLabel =
    tiposFlores.find((t) => norm(t) === norm(tipoFlor)) || tipoFlor;
  const selectedBodega = bodegas.find((b) => b.id === bodega);
  const bodegaLabel = selectedBodega?.nombre || bodega;

  const catOptions: Opt[] = [
    { value: "", label: "Todas" },
    ...categorias.map((c) => ({ value: c.id, label: c.nombre })),
  ];
  const subOpts: Opt[] = [
    { value: "", label: "Todas" },
    ...subOptions.map((s) => ({ value: s.id, label: s.nombre })),
  ];
  const tipoOpts: Opt[] = [
    { value: "", label: "Todos" },
    ...tiposFlores.map((t) => ({ value: t, label: t })),
  ];

  const priceLabel =
    precioMin && precioMax
      ? `$${precioMin} – $${precioMax}`
      : precioMin
      ? `Desde $${precioMin}`
      : precioMax
      ? `Hasta $${precioMax}`
      : "";

  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (bodega)
    activeChips.push({
      key: "coleccion",
      label: bodegaLabel,
      clear: () => updateParams({ coleccion: null }),
    });
  if (categoria)
    activeChips.push({
      key: "cat",
      label: selectedCat?.nombre || categoria,
      clear: () => selectCategoria(""),
    });
  if (subcategoria)
    activeChips.push({
      key: "sub",
      label: selectedSub?.nombre || subcategoria,
      clear: () => selectSub(""),
    });
  if (tipoFlor)
    activeChips.push({ key: "tipo", label: tipoLabel, clear: () => selectTipo("") });
  if (priceLabel)
    activeChips.push({
      key: "precio",
      label: priceLabel,
      clear: () => updateParams({ min: null, max: null }),
    });
  if (q)
    activeChips.push({
      key: "q",
      label: `“${q}”`,
      clear: () => {
        setSearchInput("");
        updateParams({ q: null });
      },
    });

  const activeCount = activeChips.length;
  const ordenLabel = ORDEN_OPTIONS.find((o) => o.value === orden)?.label || "";

  /* ---- Campos de precio (reutilizados en desktop y móvil) ---- */
  const priceFields = (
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
            placeholder={f.ph}
            value={f.v}
            onChange={(e) => f.set(e.target.value.replace(/[^\d.]/g, ""))}
            onBlur={commitPrice}
            onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            className="w-full rounded-xl border py-2.5 pl-7 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-black/10"
            style={{
              background: "var(--card)",
              borderColor: BORDER,
              color: "var(--color-ink)",
            }}
          />
        </div>
      ))}
    </div>
  );

  /* ───────────────────────── Render ───────────────────────── */
  return (
    <div
      className="min-h-screen flex flex-col"
      style={{ background: "var(--color-cream)", color: "var(--color-ink)" }}
    >
      {/* Modal de colecciones: aparece de entrada sobre el catálogo difuminado */}
      {selectorOpen && (
        <ColeccionSelector
          bodegas={bodegas}
          loaded={bodegasLoaded}
          selectedId={bodega}
          onSelect={chooseBodega}
          onClose={closeSelector}
        />
      )}

      <main
        aria-hidden={selectorOpen}
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 sm:py-12"
      >
        {/* ───── Colección activa (acceso directo al selector) ───── */}
        {bodegasLoaded && bodegas.length > 0 && (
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
                Colección
              </span>
              <span className="block truncate text-base font-semibold">
                {selectedBodega ? selectedBodega.nombre : "Todas las colecciones"}
              </span>
              {selectedBodega && (
                <span className="text-xs" style={{ color: "var(--color-ink-soft)" }}>
                  Entrega en {selectedBodega.tiempoEntrega}h
                </span>
              )}
            </span>
            <span className="inline-flex items-center gap-1 text-sm font-medium">
              <span className="hidden sm:inline">
                {selectedBodega ? "Cambiar" : "Elegir colección"}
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
                type="text"
                placeholder="Buscar productos..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="w-full rounded-xl border py-2.5 pl-10 pr-10 text-sm transition-all focus:outline-none focus:ring-2 focus:ring-black/10"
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
                  onClick={() => {
                    setSearchInput("");
                    updateParams({ q: null });
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 hover:opacity-70"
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
                  className="ml-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold"
                  style={{ background: "var(--color-cream)", color: "var(--color-ink)" }}
                >
                  {activeCount}
                </span>
              )}
            </button>

            {/* Desktop: dropdowns por click */}
            <div className="hidden flex-wrap items-center gap-3 md:flex">
              <Popover
                label="Categorías"
                icon="category"
                valueLabel={categoria ? selectedCat?.nombre || categoria : undefined}
              >
                {(close) => (
                  <OptionList
                    options={catOptions}
                    selected={categoria}
                    onSelect={(v) => {
                      selectCategoria(v);
                      close();
                    }}
                  />
                )}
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

              <Popover label="Precio" icon="attach_money" valueLabel={priceLabel || undefined}>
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

              <Popover label="Ordenar" icon="swap_vert" valueLabel={ordenLabel}>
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

          {/* Móvil: carrusel rápido de categorías (sin hover, solo tap) */}
          {categorias.length > 0 && (
            <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden">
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
            {!loading && (
              <span
                className="ml-auto text-sm"
                style={{ color: "var(--color-ink-soft)" }}
              >
                {productosFiltrados.length}{" "}
                {productosFiltrados.length === 1 ? "producto" : "productos"}
              </span>
            )}
          </div>
        </div>

        {/* ───── Resultados ───── */}
        {loading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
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
                  <div
                    className="mt-1 h-6 w-1/3 rounded"
                    style={{ background: "var(--color-butter)" }}
                  />
                </div>
              </div>
            ))}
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
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 animate-in fade-in duration-700">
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
                      className="h-10 min-w-10 rounded-lg border px-3 text-sm font-medium transition-all"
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
          className="fixed inset-0 z-[90] flex items-end md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filtros"
        >
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-200"
            onClick={() => setSheetOpen(false)}
          />

          <div
            className="relative flex max-h-[88vh] w-full flex-col rounded-t-3xl animate-in slide-in-from-bottom duration-300"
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
                  onClick={() => setSheetOpen(false)}
                  className="flex h-9 w-9 items-center justify-center rounded-full"
                  style={{ background: "var(--card)", color: "var(--color-ink)" }}
                >
                  <span className="material-icons-round text-[20px]">close</span>
                </button>
              </div>
            </div>

            {/* Contenido desplazable */}
            <div className="flex-1 space-y-7 overflow-y-auto px-5 pb-6">
              <section>
                <SectionTitle>Categorías</SectionTitle>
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
                paddingBottom: "max(1rem, env(safe-area-inset-bottom))",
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
                  setSheetOpen(false);
                }}
                className="flex-1 rounded-xl py-3 text-sm font-semibold transition-all active:scale-[0.98]"
                style={{ background: "var(--color-blush)", color: "var(--color-ink)" }}
              >
                Ver {productosFiltrados.length}{" "}
                {productosFiltrados.length === 1 ? "producto" : "productos"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProductosPage() {
  // useSearchParams necesita Suspense en el App Router para que el build no falle
  return (
    <Suspense fallback={null}>
      <ProductosContent />
    </Suspense>
  );
}