"use client";

import {
  obtenerProductoPorSlugOrId,
  obtenerProductosPorCategoria,
  obtenerProductosPorSubcategoria,
  obtenerProductosPorSubsubcategoria,
  type MultiPrecio,
} from "../../lib/productos-db";
import { obtenerAtributos } from "../../lib/atributos-db";
import { generateSlug } from "../../lib/slug-utils";
import VariationsManager from "../../components/VariationsManager";
import VariationSelector from "../../components/VariationSelector";
import React, { Suspense, useEffect, useState, use } from "react";
import { useUser } from "../../context/UserContext";
import { useToast } from "../../context/ToastContext";
import { useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import BottomBarPublic from "../../components/BottomBarPublic";
import dynamic from "next/dynamic";
import { getCartItemKey } from "../../context/userLocalStorage";
import { getCatalogPricing } from "../../lib/pricing";

// SSR habilitado: el contenido bajo el pliegue ya no debe retrasar el primer render,
// y Google necesita ver características y productos relacionados en el HTML
const Markdown = dynamic(() => import("../../components/Markdown"));
const RelatedProductsCarousel = dynamic(
  () => import("../../components/RelatedProductsCarousel")
);

/* ───────────────────────── Helpers: caché, timeouts ───────────────────────── */

const K_PRODS = "prod:productos"; // misma clave que usa /productos
const K_ATTRS = "detail:atributos";
const LIST_CACHE_MAX_AGE = 10 * 60_000;
const ATTRS_TTL = 10 * 60_000;
const PRODUCT_TIMEOUT = 10_000;
const RELATED_TIMEOUT = 8_000;
const ATTRS_TIMEOUT = 8_000;

// Productos ya visitados en esta sesión: volver atrás o reabrir es instantáneo
const productMemCache = new Map<string, any>();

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
      /* Safari privado / cuota: se ignora */
    }
  },
};

function readCache<T>(key: string, maxAge: number): T | null {
  try {
    const raw = store.get(key);
    if (!raw) return null;
    const { t, d } = JSON.parse(raw);
    if (typeof t !== "number" || Date.now() - t > maxAge) return null;
    return d as T;
  } catch {
    return null;
  }
}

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

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

/** Lista de productos que ya cargó la página /productos (si existe en sessionStorage) */
function readListCache(): any[] {
  const d = readCache<any[]>(K_PRODS, LIST_CACHE_MAX_AGE);
  return Array.isArray(d) ? d : [];
}

function readProductFromListCache(id: string): any | null {
  return readListCache().find((p) => String(p?.id) === String(id)) || null;
}

/** Relacionados calculados en memoria desde la lista ya cargada (sin consultas a Firestore) */
function relatedFromCache(prod: any): any[] {
  const list = readListCache().filter((p) => String(p?.id) !== String(prod.id));
  if (list.length === 0) return [];
  const same = (a: any, b: any) => a != null && b != null && String(a) === String(b);
  const levels: Array<(p: any) => boolean> = [];
  if (prod.subsubcategoria) levels.push((p) => same(p.subsubcategoria, prod.subsubcategoria));
  if (prod.subcategoria) levels.push((p) => same(p.subcategoria, prod.subcategoria));
  if (prod.categoria) levels.push((p) => same(p.categoria, prod.categoria));
  for (const match of levels) {
    const found = list.filter(match).slice(0, 10);
    if (found.length > 0) return found;
  }
  return [];
}

async function fetchProducto(id: string) {
  let lastErr: unknown;
  for (let i = 0; i < 2; i++) {
    try {
      return await withTimeout(obtenerProductoPorSlugOrId(id), PRODUCT_TIMEOUT, "producto");
    } catch (e) {
      lastErr = e;
      if (i === 0) await sleep(600);
    }
  }
  throw lastErr;
}

function normalizeAtributos(attrs: any[]): any[] {
  return (attrs || []).map((attr) => ({
    ...attr,
    valores: (attr.valores || []).map((v: any) => {
      if (typeof v === "string") return { nombre: v };
      const normalized: any = { nombre: v.nombre };
      if (v.precio !== undefined && v.precio !== null) normalized.precio = v.precio;
      return normalized;
    }),
  }));
}

/** matchMedia compatible con Safari/iPad antiguos (sin addEventListener en MediaQueryList) */
function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 768px)").matches
      : false
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    if (mq.addEventListener) mq.addEventListener("change", update);
    else (mq as any).addListener(update);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", update);
      else (mq as any).removeListener(update);
    };
  }, []);

  return isDesktop;
}

/* ───────────────────────── UI: esqueleto y tabs ───────────────────────── */

function DetailSkeleton() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]" aria-busy="true">
      <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
        <div className="h-9 w-48 rounded-full animate-pulse bg-[var(--card)]" />
      </div>
      <div className="max-w-5xl mx-auto w-full px-3 sm:px-6">
        <div className="flex flex-col md:flex-row gap-3 lg:gap-6">
          <div className="w-full md:w-[44%] flex flex-col gap-2">
            <div className="aspect-square rounded-2xl animate-pulse bg-[var(--card)] border border-[var(--border)]" />
            <div className="flex gap-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="w-16 h-16 rounded-xl animate-pulse bg-[var(--card)]" />
              ))}
            </div>
          </div>
          <div className="flex-1 flex flex-col gap-3">
            <div className="h-8 w-3/4 rounded animate-pulse bg-[var(--card)]" />
            <div className="h-4 w-1/4 rounded animate-pulse bg-[var(--card)]" />
            <div className="h-10 w-1/3 rounded animate-pulse bg-[var(--card)]" />
            <div className="h-24 w-full rounded-xl animate-pulse bg-[var(--card)]" />
            <div className="h-12 w-full rounded-xl animate-pulse bg-[var(--card)]" />
          </div>
        </div>
      </div>
    </div>
  );
}

function CaracteristicasTabs({
  variant,
  items,
  active,
  onToggle,
  format,
}: {
  variant: "desktop" | "mobile";
  items: string[];
  active: boolean;
  onToggle: () => void;
  format: (t: string) => string;
}) {
  if (items.length === 0) return null;
  const isDesktop = variant === "desktop";

  return (
    <div className={isDesktop ? "flex mt-0 flex-col gap-0 py-18" : "mt-0 flex flex-col gap-0"}>
      <div className="flex rounded-xl overflow-hidden border border-slate-200 dark:border-white/[0.08]">
        <button
          onClick={onToggle}
          className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-all ${
            isDesktop
              ? active
                ? "bg-[var(--primary)] text-[var(--primaryForeground)]"
                : "bg-[var(--card)] text-[var(--text)] hover:bg-[var(--bgSecondary)]"
              : active
              ? "bg-black text-white"
              : "bg-white text-slate-600 hover:bg-slate-50"
          }`}
        >
          <span className="material-icons-round text-[16px]">list_alt</span>
          Características
        </button>
      </div>

      {active && (
        <div
          className={
            isDesktop
              ? "border border-t-0 border-[var(--border)] rounded-b-xl px-4 py-2 bg-[var(--bgSecondary)]"
              : "border border-t-0 border-slate-200 dark:border-white/[0.08] rounded-b-xl px-4 py-2 bg-slate-50 dark:bg-white/[0.02]"
          }
        >
          <ul className="space-y-1">
            {items.map((c, idx) => (
              <li key={idx} className="flex items-start gap-2.5 text-sm text-black/80 dark:text-white/80">
                <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-white/20 mt-2 flex-shrink-0" />
                <div className="flex-1 block">
                  <Markdown>{format(c)}</Markdown>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────── Página ───────────────────────── */

function ProductDetailContent({
  initialProducto = null,
  initialRelacionados = null,
  initialCategoriaNombre = null,
}: {
  initialProducto?: any;
  initialRelacionados?: any[] | null;
  initialCategoriaNombre?: string | null;
}) {
  const params = useParams();
  const slug = params?.slug as string;
  const [relacionados, setRelacionados] = useState<any[]>(initialRelacionados || []);

  // Solo usar el producto del servidor si corresponde al slug actual
  // (el componente se reutiliza al navegar entre productos)
  const seed =
    initialProducto &&
    (String(initialProducto.slug || "") === slug ||
      String(initialProducto.id) === slug ||
      generateSlug(String(initialProducto.nombre || "")) === slug)
      ? initialProducto
      : null;

  const [producto, setProducto] = useState<any>(seed);
  const [imgIdx, setImgIdx] = useState(0);
  const [mainImage, setMainImage] = useState<string | null>(null); // Imagen principal (puede ser de variación)
  const [cantidad, setCantidad] = useState(1);
  const [loading, setLoading] = useState(!seed);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeTab, setActiveTab] = useState<"caracteristicas" | null>("caracteristicas");
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string>>({});
  const variationStorageKey = `product_variations_${producto?.id}`;
  const [currentStock, setCurrentStock] = useState(0);
  const [atributos, setAtributos] = useState<Record<string, string>>({}); // Mapeo de ID -> nombre
  const [atributosData, setAtributosData] = useState<any[]>([]); // Datos completos de atributos con precios
  const [personalizacionValues, setPersonalizacionValues] = useState<Record<string, string>>({});
  const [selectedPrecioId, setSelectedPrecioId] = useState<string>(""); // ID del tipo de precio seleccionado

  const {
    isLogged, isAdmin,
    favoritos, addFavorito, removeFavorito,
    carrito, addCarrito, removeCarrito,
  } = useUser();

  const { showToast } = useToast();
  const isDesktop = useIsDesktop();

  const productId: string | null = slug || null;

  const variantAttrValue = (v: any): string =>
    typeof v === "object" && v !== null ? String(v.nombre ?? "") : String(v ?? "");

  /* ---- Carga del producto: caché instantánea + revalidación en segundo plano ---- */
  useEffect(() => {
    let cancelled = false;

    // Reinicia el estado de UI al cambiar de producto (el componente se reutiliza)
    setLoadError(false);
    setImgIdx(0);
    setMainImage(null);
    setCantidad(1);
    setSelectedVariations({});
    setSelectedPrecioId("");
    setPersonalizacionValues({});

    if (!productId) {
      setProducto(null);
      setRelacionados([]);
      setLoading(false);
      return;
    }

    const cached =
      productMemCache.get(productId) ||
      readProductFromListCache(productId) ||
      seed;
    if (cached) {
      setProducto(cached);
      setLoading(false);
    } else {
      setProducto(null);
      setLoading(true);
    }

    (async () => {
      try {
        const fresh = await fetchProducto(productId);
        if (cancelled) return;
        if (fresh) {
          productMemCache.set(productId, fresh);
          setProducto(fresh);
        } else {
          productMemCache.delete(productId);
          setProducto(null);
        }
      } catch (err) {
        if (cancelled) return;
        console.error("Error cargando producto:", err);
        if (!cached) setLoadError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [productId, reloadKey, seed]);

  /* ---- Relacionados: ya NO bloquean la página (antes eran 1-3 consultas en cadena) ---- */
  useEffect(() => {
    if (!producto?.id) {
      setRelacionados([]);
      return;
    }
    let cancelled = false;

    const fromCache = relatedFromCache(producto);
    if (fromCache.length > 0) {
      setRelacionados(fromCache);
      return;
    }

    setRelacionados([]);
    (async () => {
      try {
        // Las tres consultas en paralelo; se usa la primera con resultados en orden de prioridad
        const queries: Promise<any[]>[] = [
          producto.subsubcategoria && producto.subcategoria && producto.categoria
            ? withTimeout(
                obtenerProductosPorSubsubcategoria(
                  producto.subsubcategoria,
                  producto.subcategoria,
                  producto.categoria,
                  producto.id
                ),
                RELATED_TIMEOUT,
                "rel-subsub"
              ).catch(() => [])
            : Promise.resolve([]),
          producto.subcategoria && producto.categoria
            ? withTimeout(
                obtenerProductosPorSubcategoria(
                  producto.subcategoria,
                  producto.categoria,
                  producto.id
                ),
                RELATED_TIMEOUT,
                "rel-sub"
              ).catch(() => [])
            : Promise.resolve([]),
          producto.categoria
            ? withTimeout(
                obtenerProductosPorCategoria(producto.categoria),
                RELATED_TIMEOUT,
                "rel-cat"
              )
                .catch(() => [])
                .then((r: any[]) =>
                  (r || []).filter((p: any) => p.id !== producto.id).slice(0, 10)
                )
            : Promise.resolve([]),
        ];
        const [bySubsub, bySub, byCat] = await Promise.all(queries);
        if (cancelled) return;
        const rel = [bySubsub, bySub, byCat].find((r) => Array.isArray(r) && r.length > 0) || [];
        setRelacionados(rel);
      } catch {
        if (!cancelled) setRelacionados([]);
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [producto?.id]);

  /* ---- Atributos (con caché de sesión y timeout) ---- */
  useEffect(() => {
    let cancelled = false;

    const apply = (normalized: any[]) => {
      const mapping: Record<string, string> = {};
      normalized.forEach((attr: any) => {
        mapping[attr.id] = attr.nombre;
      });
      setAtributos(mapping);
      setAtributosData(normalized);
    };

    const cached = readCache<any[]>(K_ATTRS, ATTRS_TTL);
    if (cached) {
      apply(cached);
      return;
    }

    withTimeout(obtenerAtributos(), ATTRS_TIMEOUT, "atributos")
      .then((attrs) => {
        if (cancelled) return;
        const normalized = normalizeAtributos(attrs);
        apply(normalized);
        try {
          store.set(K_ATTRS, JSON.stringify({ t: Date.now(), d: normalized }));
        } catch {
          /* se ignora */
        }
      })
      .catch((err) => console.error("Error cargando atributos:", err));

    return () => {
      cancelled = true;
    };
  }, []);

  // Actualizar imagen principal cuando cambia la variación seleccionada
  useEffect(() => {
    if (!producto?.stockVariants) {
      setMainImage(null);
      return;
    }

    const variationAttributeIds = producto?.variationAttributeIds || [];
    const hasStockAttrs = variationAttributeIds.length > 0;

    if (!hasStockAttrs) {
      setMainImage(null);
      return;
    }

    const matchingVariant = producto.stockVariants.find((variant: any) => {
      if (!variant.attributes) return false;
      return variationAttributeIds.every(
        (attrId: string) => variantAttrValue(variant.attributes[attrId]) === selectedVariations[attrId]
      );
    });

    if (
      matchingVariant?.imagenIndice !== undefined &&
      matchingVariant.imagenIndice !== null &&
      producto.imagenes?.[matchingVariant.imagenIndice]
    ) {
      setMainImage(producto.imagenes[matchingVariant.imagenIndice]);
    } else {
      setMainImage(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVariations, producto?.stockVariants, producto?.variationAttributeIds, producto?.imagenes]);

  // Cargar variaciones guardadas (debe ir ANTES del efecto que guarda)
  useEffect(() => {
    if (!producto?.id) return;

    try {
      const saved = localStorage.getItem(variationStorageKey);
      if (saved) {
        setSelectedVariations(JSON.parse(saved));
      }
    } catch (err) {
      console.error("Error cargando variaciones guardadas:", err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [producto?.id]);

  useEffect(() => {
    if (!producto?.id) return;

    try {
      localStorage.setItem(variationStorageKey, JSON.stringify(selectedVariations));
    } catch (err) {
      console.error("Error guardando variaciones:", err);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedVariations, producto?.id]);

  // Seleccionar por defecto el primer tipo de precio cuando el producto tiene multiprecios
  useEffect(() => {
    if (!producto?.multiPrecios || producto.multiPrecios.length === 0) {
      setSelectedPrecioId("");
      return;
    }

    if (!selectedPrecioId) {
      setSelectedPrecioId(producto.multiPrecios[0].id);
    }
  }, [producto?.multiPrecios, selectedPrecioId]);

  // Limpiar variaciones cuando cambia el tipo de precio seleccionado
  useEffect(() => {
    if (!selectedPrecioId || !producto?.variacionFijaPrecioMap) {
      return;
    }

    const variacionFijaPrecioMap = producto.variacionFijaPrecioMap;
    const allIds = [
      ...(producto?.variationAttributeIds || []),
      ...(producto?.fixedVariationAttributeIds || []),
    ];

    const newSelections = { ...selectedVariations };
    let hasChanges = false;

    allIds.forEach((attrId: string) => {
      const valorSeleccionado = selectedVariations[attrId];
      if (!valorSeleccionado) return;

      const mapKey = `${attrId}:${valorSeleccionado}`;
      const precioTipoId = variacionFijaPrecioMap[mapKey];

      if (precioTipoId && precioTipoId !== "todos" && precioTipoId !== selectedPrecioId) {
        delete newSelections[attrId];
        hasChanges = true;
      }
    });

    if (hasChanges) {
      setSelectedVariations(newSelections);
      setCantidad(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPrecioId, producto?.variacionFijaPrecioMap, producto?.variationAttributeIds, producto?.fixedVariationAttributeIds]);

  // ── Estados de carga / error ─────────────────────────────────────────────
  if (loading) {
    return <DetailSkeleton />;
  }

  if (loadError && !producto) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center mt-2 gap-3 px-4 text-center">
        <span className="material-icons-round text-5xl text-slate-200 dark:text-white/10">wifi_off</span>
        <p className="text-slate-500 dark:text-white/40 font-medium">No pudimos cargar el producto</p>
        <p className="text-sm text-slate-400 dark:text-white/30">Revisa tu conexión e inténtalo de nuevo.</p>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="rounded-full px-5 py-2.5 text-sm font-semibold border transition-all hover:shadow-md active:scale-95"
          style={{ background: "var(--card)", color: "var(--text)", borderColor: "var(--border)" }}
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (!producto) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center mt-2 gap-3">
        <span className="material-icons-round text-5xl text-slate-200 dark:text-white/10">inventory_2</span>
        <p className="text-slate-400 dark:text-white/30 font-medium">Producto no encontrado</p>
      </div>
    );
  }

  // ── Derivados ────────────────────────────────────────────────────────────
  const imagenes: string[] = Array.isArray(producto.imagenes) ? producto.imagenes : [];
  const mainSrc = mainImage || imagenes[imgIdx] || "/no-image.png";

  // SEO: nombre sin código interno + categoría para alt e intro indexable
  const nombreSEO = (producto.nombre || "")
    .replace(/\s+[A-Z]{2}-\d{3}\.?\s*$/, "")
    .trim() || producto.nombre;
  const categoriaLabel = initialCategoriaNombre
    ? initialCategoriaNombre.toLowerCase()
    : null;
  const seoAlt = categoriaLabel
    ? `${nombreSEO} - ${categoriaLabel} en Guayaquil | Cálido Flower`
    : `${nombreSEO} | Cálido Flower`;

  const hasVariations = producto?.hasVariations || producto?.isCamiseta || false;
  const variationAttributeIds = producto?.variationAttributeIds || [];
  const fixedAttributeIds = producto?.fixedVariationAttributeIds || [];
  const stockVariants = producto?.stockVariants || [];
  const hasStockAttrs = variationAttributeIds.length > 0;
  const hasFixedAttrs = fixedAttributeIds.length > 0;
  const hasAnyVariations = hasVariations && (hasStockAttrs || hasFixedAttrs);
  const allVariationIds = [...variationAttributeIds, ...fixedAttributeIds];
  const allVariationsSelected =
    allVariationIds.length === 0 || allVariationIds.every((attrId) => selectedVariations[attrId]);

  // Calcular maxCantidad basado en currentStock (que es actualizado por VariationsManager)
  // Las variaciones fijas no tienen stock propio: usan el stock general o el de la variante normal
  const maxCantidad = hasStockAttrs ? currentStock : producto?.stock || 0;

  const isFav = favoritos?.some((p: any) => p.id === producto?.id);

  // Generar cartKey basado en variaciones seleccionadas
  const generateCartKey = () => {
    if (!hasAnyVariations) return producto.id;
    if (allVariationIds.length === 0) return producto.id;
    if (!allVariationsSelected) return null;

    const values = allVariationIds.map((attrId) => selectedVariations[attrId]).join(":");
    return `${producto.id}:${values}`;
  };

  const currentCartKey = generateCartKey();
  const inCart = currentCartKey
    ? carrito?.some((p: any) => getCartItemKey(p) === currentCartKey)
    : false;

  // Detectar si es un producto de ensambles (subcategoría 1775935523162)
  const isEnsamblesProduct = producto.subcategoria === "1775935523162";
  const imageContainerWidthClass = isEnsamblesProduct ? "md:w-[60%]" : "md:w-[44%]";

  // Precio base: si hay multiprecios, el del tipo seleccionado
  const basePrice = (() => {
    if (producto?.multiPrecios && producto.multiPrecios.length > 0 && selectedPrecioId) {
      const selectedPrecio = producto.multiPrecios.find((mp: MultiPrecio) => mp.id === selectedPrecioId);
      if (selectedPrecio) {
        return selectedPrecio.precio;
      }
    }
    return Number(producto?.precio || 0);
  })();

  // Precio extra de variaciones seleccionadas
  const variationPriceExtra = (() => {
    if (!hasAnyVariations) return 0;
    if (allVariationIds.length === 0) return 0;
    if (!allVariationsSelected) return 0;

    let precioExtra = 0;

    allVariationIds.forEach((attrId) => {
      const valorSeleccionado = selectedVariations[attrId];
      if (!valorSeleccionado) return;

      const attr = atributosData.find((a: any) => a.id === attrId);
      if (!attr) return;

      const valor = attr.valores?.find((v: any) => v.nombre === valorSeleccionado);
      if (valor?.precio !== undefined && valor.precio !== null && valor.precio > 0) {
        precioExtra += valor.precio;
      }
    });

    return precioExtra;
  })();

  const totalPrice = basePrice + variationPriceExtra;

  const { discount, hasDiscount, fakeOldPrice, finalPrice } = getCatalogPricing({
    ...producto,
    precio: totalPrice,
  });

  const needsSelection = hasAnyVariations && allVariationIds.length > 0 && !allVariationsSelected;

  // Stock general del producto (considera variantes) para mostrar disponibilidad
  // aunque aún no se hayan elegido las opciones
  const stockDisponibleGeneral = (() => {
    if (stockVariants.length > 0) {
      return stockVariants.some((v: any) => Number(v?.cantidad || 0) > 0);
    }
    if (typeof producto?.stock !== "number") return true;
    return producto.stock > 0;
  })();

  const handleAddCart = () => {
    // Validar variaciones si el producto las tiene
    if (hasAnyVariations && allVariationIds.length > 0 && !allVariationsSelected) {
      showToast("Por favor selecciona todas las opciones", "error");
      return;
    }

    // Validar campos de personalización si el producto es personalizado
    if (producto?.personalizado && producto?.camposPersonalizacion) {
      const camposRequeridos = producto.camposPersonalizacion.filter((campo: any) => campo.requerido !== false);
      const camposFaltantes = camposRequeridos.filter(
        (campo: any) => !personalizacionValues[campo.id] || personalizacionValues[campo.id].trim() === ""
      );

      if (camposFaltantes.length > 0) {
        showToast("Por favor completa los campos requeridos de personalización", "error");
        return;
      }
    }

    if (inCart && currentCartKey) {
      removeCarrito(currentCartKey);
      showToast("Eliminado del carrito", "info");
    } else if (currentCartKey) {
      const matchingVariant =
        hasStockAttrs &&
        producto?.stockVariants?.find((variant: any) => {
          if (!variant.attributes) return false;
          return variationAttributeIds.every(
            (attrId: string) => variantAttrValue(variant.attributes[attrId]) === selectedVariations[attrId]
          );
        });

      const cartItem = {
        ...producto,
        cantidad,
        precioBase: basePrice,
        precioVariaciones: variationPriceExtra,
        precioUnitario: finalPrice,
        stock: maxCantidad,
        ...(hasAnyVariations && {
          selectedVariations,
          variationAttributeIds,
          fixedVariationAttributeIds: hasFixedAttrs ? fixedAttributeIds : undefined,
        }),
        ...(producto?.personalizado && { personalizacionValues }),
        ...(matchingVariant?.imagenIndice !== undefined && { imagenIndiceVariacion: matchingVariant.imagenIndice }),
        ...(selectedPrecioId && {
          selectedPrecioId,
          selectedPrecioNombre: producto.multiPrecios?.find((mp: MultiPrecio) => mp.id === selectedPrecioId)?.nombre,
        }),
        cartKey: currentCartKey,
      };
      addCarrito(cartItem);
      showToast(`${producto.nombre} añadido al carrito`, "success");
    }
  };

  const handleFav = () => {
    isFav ? removeFavorito(producto.id) : addFavorito(producto);
  };

  const parseDesc = (text: string) => {
    if (!text) return [];
    const lines = text.split(/\r?\n/);
    const items: { text: string; sub: string[] }[] = [];
    let current: string | null = null;
    let sub: string[] = [];
    lines.forEach((line) => {
      const l = line.trim();
      if (!l) return;
      if (l.startsWith("»")) {
        if (current !== null) { items.push({ text: current, sub }); sub = []; }
        current = l.replace(/^»+/, "").trim();
      } else if (l.startsWith("–")) {
        sub.push(l.replace(/^–+/, "").trim());
      } else {
        if (sub.length > 0) sub[sub.length - 1] += " " + l;
        else if (current !== null) current += " " + l;
      }
    });
    if (current !== null) items.push({ text: current, sub });
    return items;
  };

  // Ocultar la descripción plantilla autogenerada (nombre + texto de envío genérico)
  const rawDescripcion: string = (() => {
    const d = (producto.descripcion || "").trim();
    if (!d) return "";
    if (
      d.includes("Compras en todo el Ecuador, con envío a todas las regiones del país.") &&
      d.length < 160
    ) {
      return "";
    }
    return producto.descripcion || "";
  })();
  const descItems = parseDesc(rawDescripcion);

  // Convierte texto entre comillas dobles a negrita (markdown)
  const formatWithBoldQuotes = (text: string) => {
    if (!text) return "";
    return text.replace(/"([^"]+)"/g, "**$1**");
  };

  // Características como array (si viene como string, una por línea)
  const caracteristicasArray: string[] = (() => {
    if (!producto.caracteristicas) return [];
    if (Array.isArray(producto.caracteristicas)) return producto.caracteristicas;
    if (typeof producto.caracteristicas === "string") {
      const text = producto.caracteristicas.trim();
      if (!text) return [];
      return text.split(/\r?\n|\r/).filter((c: string) => c.trim());
    }
    return [];
  })();

  const hasCaracteristicas = caracteristicasArray.length > 0;

  const handleTabToggle = (tab: "caracteristicas") => {
    setActiveTab((prev) => (prev === tab ? null : tab));
  };

  const addCartDisabled = maxCantidad === 0 || needsSelection;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)] transition-colors">
      <BottomBarPublic />

      {/* Botón "Mira más productos" */}
      <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
        <Link
          href={isAdmin ? "/admin/productos" : "/productos"}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all hover:scale-105"
          style={{
            background: "var(--card)",
            color: "var(--text)",
            border: "1px solid var(--border)",
          }}
        >
          <span className="material-icons-round text-[18px]">arrow_back</span>
          Mira más productos
        </Link>
      </div>

      <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-0 sm:py-1">
        <div className="flex flex-col md:flex-row gap-3 lg:gap-6">

          {/* ══ GALERÍA + TABS ══════════════════════════════════════ */}
          <div className={`w-full ${imageContainerWidthClass} flex flex-col gap-1`}>

            {/* Imagen principal (next/image: optimizada, responsive y con prioridad) */}
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-[var(--card)] border border-[var(--border)]">
              {hasDiscount && (
                <span className="absolute top-3 left-3 z-10 bg-[var(--secondary)] text-[var(--secondaryForeground)] text-xs font-bold px-2 py-0.5 rounded-full">
                  -{discount}%
                </span>
              )}
              <Image
                src={mainSrc}
                alt={seoAlt}
                fill
                priority
                sizes="(max-width: 768px) 100vw, 50vw"
                className="object-contain p-5"
              />
              {!mainImage && imagenes.length > 1 && imgIdx > 0 && (
                <button
                  onClick={() => setImgIdx(imgIdx - 1)}
                  aria-label="Imagen anterior"
                  className="absolute left-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[var(--card)] border border-[var(--border)] shadow flex items-center justify-center hover:scale-105 transition-transform"
                >
                  <span className="material-icons-round text-slate-600 dark:text-white/70 text-lg">chevron_left</span>
                </button>
              )}
              {!mainImage && imagenes.length > 1 && imgIdx < imagenes.length - 1 && (
                <button
                  onClick={() => setImgIdx(imgIdx + 1)}
                  aria-label="Imagen siguiente"
                  className="absolute right-2 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-[var(--card)] border border-[var(--border)] shadow flex items-center justify-center hover:scale-105 transition-transform"
                >
                  <span className="material-icons-round text-slate-600 dark:text-white/70 text-lg">chevron_right</span>
                </button>
              )}
            </div>

            {/* Miniaturas (pequeñas y diferidas; antes cargaban cada foto a tamaño completo) */}
            {(imagenes.length > 1 || mainImage) && (
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {mainImage && (
                  <button
                    onClick={() => {}}
                    className="relative flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all bg-[var(--bgSecondary)] border-slate-400 dark:border-white/30 scale-105"
                  >
                    <Image src={mainImage} alt="Variación" fill sizes="64px" className="object-contain p-1.5" />
                  </button>
                )}
                {imagenes.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setImgIdx(idx);
                      setMainImage(null);
                    }}
                    className={`relative flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all bg-[var(--bgSecondary)] ${
                      !mainImage && imgIdx === idx
                        ? "border-slate-400 dark:border-white/30 scale-105"
                        : "border-transparent opacity-50 hover:opacity-80"
                    }`}
                  >
                    <Image src={img} alt="" fill sizes="64px" loading="lazy" className="object-contain p-1.5" />
                  </button>
                ))}
              </div>
            )}

            {/* ── TABS: Características — solo desktop (se renderiza una sola vez) ───── */}
            {isDesktop && (
              <CaracteristicasTabs
                variant="desktop"
                items={caracteristicasArray}
                active={activeTab === "caracteristicas"}
                onToggle={() => handleTabToggle("caracteristicas")}
                format={formatWithBoldQuotes}
              />
            )}
          </div>

          {/* ══ INFO ════════════════════════════════════════════════ */}
          <div className="flex-1 flex flex-col gap-1 min-w-0">

            {/* Nombre + SKU */}
            <div>
              <h1
                className="text-2xl sm:text-3xl font-bold leading-tight text-slate-800 dark:text-white break-words max-w-full whitespace-pre-line"
                style={{ wordBreak: "break-word", maxWidth: "100%" }}
                title={producto.nombre}
              >
                {producto.nombre}
              </h1>
              {producto.sku && (
                <p className="text-xs text-slate-400 dark:text-white/20 mt-1.5">
                  SKU: {producto.sku}
                </p>
              )}
              {/* Línea SEO: palabras clave comerciales de forma natural */}
              <p className="text-xs sm:text-sm text-slate-500 dark:text-white/40 mt-1.5">
                {categoriaLabel
                  ? `${categoriaLabel.charAt(0).toUpperCase() + categoriaLabel.slice(1)} en Guayaquil con entrega a domicilio en todo el Ecuador.`
                  : "Entrega a domicilio en Guayaquil y todo el Ecuador."}
              </p>
            </div>

            <div className="flex items-baseline gap-3 flex-wrap">
              {hasDiscount && finalPrice !== 0 && (
                <span className="text-sm text-slate-400 dark:text-white/20 line-through">
                  ${fakeOldPrice?.toFixed(2)}
                </span>
              )}
              <span className="text-3xl font-extrabold text-slate-800 dark:text-white">
                {finalPrice === 0 ? "Consulte el precio" : `$${finalPrice.toFixed(2)}`}
              </span>
              {hasDiscount && finalPrice !== 0 && (
                <span className="text-xs font-semibold text-red-500 bg-red-50 dark:bg-red-400/10 px-2 py-0.5 rounded-full">
                  {discount}% OFF
                </span>
              )}
            </div>

            <div className="h-px bg-slate-100 dark:bg-white/[0.06]" />

            {/* Stock */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 dark:text-white/30 font-medium">Disponibilidad:</span>
              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  needsSelection
                    ? stockDisponibleGeneral
                      ? "bg-green-50 dark:bg-green-400/10 text-green-700 dark:text-green-400"
                      : "bg-red-50 dark:bg-red-400/10 text-red-600 dark:text-red-400"
                    : maxCantidad > 0
                    ? "bg-green-50 dark:bg-green-400/10 text-green-700 dark:text-green-400"
                    : "bg-red-50 dark:bg-red-400/10 text-red-600 dark:text-red-400"
                }`}
              >
                {needsSelection
                  ? stockDisponibleGeneral
                    ? "Disponible — selecciona opciones"
                    : "Sin stock"
                  : maxCantidad > 0
                  ? `${maxCantidad} en stock`
                  : "Sin stock"}
              </span>
            </div>

            {/* Selector de tipos de precio (multiprecios) */}
            {producto?.multiPrecios && producto.multiPrecios.length > 0 && (
              <div className="space-y-4 border-t border-slate-100 dark:border-white/6 pt-4">
                <VariationSelector
                  label="Tipo de precio"
                  options={producto.multiPrecios.map((mp: MultiPrecio) => mp.nombre)}
                  selectedValue={
                    selectedPrecioId
                      ? producto.multiPrecios.find((mp: MultiPrecio) => mp.id === selectedPrecioId)?.nombre || ""
                      : ""
                  }
                  onSelect={(value: string) => {
                    const selectedPrecio = producto.multiPrecios.find((mp: MultiPrecio) => mp.nombre === value);
                    if (selectedPrecio) {
                      setSelectedPrecioId(selectedPrecio.id);
                      setCantidad(1);
                    }
                  }}
                />
              </div>
            )}

            {/* Selectors de variaciones */}
            {hasVariations && variationAttributeIds.length > 0 && (
              <VariationsManager
                stockVariants={stockVariants}
                variationAttributeIds={variationAttributeIds}
                attributeNames={atributos}
                attributesData={atributosData}
                selectedVariations={selectedVariations}
                onVariationChange={(attrId: string, value: string) => {
                  setSelectedVariations((prev) => ({ ...prev, [attrId]: value }));
                  setCantidad(1);
                }}
                onStockChange={setCurrentStock}
                variacionFijaPrecioMap={producto?.variacionFijaPrecioMap || {}}
                selectedPrecioId={selectedPrecioId}
                multiPrecios={producto?.multiPrecios || []}
              />
            )}

            {/* Selectores de variaciones fijas (debajo de las normales, sin stock propio) */}
            {hasFixedAttrs && (
              <div className="space-y-4 border-t border-slate-100 dark:border-white/6 pt-4">
                {fixedAttributeIds.map((attrId: string) => {
                  const attr = atributosData.find((a: any) => a.id === attrId);
                  // Sin datos del atributo no mostrar el ID interno de Firestore
                  if (!attr) return null;
                  const variacionFijaPrecioMap = producto?.variacionFijaPrecioMap || {};

                  // Filtrar opciones según el tipo de precio seleccionado
                  const options = (attr?.valores || [])
                    .map((v: any) => {
                      const valorNombre = typeof v === "string" ? v : v.nombre;
                      const mapKey = `${attrId}:${valorNombre}`;
                      const precioTipoId = variacionFijaPrecioMap[mapKey];

                      if (producto?.multiPrecios && producto.multiPrecios.length > 0 && selectedPrecioId) {
                        if (precioTipoId) {
                          if (precioTipoId !== "todos" && precioTipoId !== selectedPrecioId) {
                            return null;
                          }
                        }
                      }

                      return valorNombre;
                    })
                    .filter((opt: any) => opt !== null);

                  if (options.length === 0) {
                    return null;
                  }

                  return (
                    <VariationSelector
                      key={attrId}
                      label={attr.nombre || "Opción"}
                      options={options}
                      selectedValue={selectedVariations[attrId] || ""}
                      onSelect={(value: string) => {
                        setSelectedVariations((prev) => ({ ...prev, [attrId]: value }));
                        setCantidad(1);
                      }}
                    />
                  );
                })}
              </div>
            )}

            {/* Desglose de precios de variaciones */}
            {hasAnyVariations && allVariationIds.length > 0 && (
              <div className="mt-4 space-y-2">
                {variationPriceExtra > 0 && (
                  <div className="text-sm md:text-base text-slate-600 dark:text-white/50 space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span>Precio base:</span>
                      <span className="font-semibold">
                        {basePrice === 0 ? "Consulte el precio" : `$${basePrice.toFixed(2)}`}
                      </span>
                    </div>
                    {allVariationIds.map((attrId) => {
                      const valorSeleccionado = selectedVariations[attrId];
                      if (!valorSeleccionado) return null;

                      const attr = atributosData.find((a: any) => a.id === attrId);
                      if (!attr) return null;

                      const valor = attr.valores?.find((v: any) => v.nombre === valorSeleccionado);
                      if (!valor?.precio || valor.precio <= 0) return null;

                      return (
                        <div key={attrId} className="flex justify-between gap-2">
                          <span className="truncate">+ {attr.nombre}: {valorSeleccionado}</span>
                          <span className="font-semibold whitespace-nowrap">+$ {valor.precio.toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Línea horizontal */}
                <div className="h-px bg-slate-200 dark:bg-white/10 my-3" />

                {/* Precio total */}
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-3">
                  <span className="text-sm md:text-base font-semibold text-slate-700 dark:text-white/80">Precio total:</span>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    {hasDiscount && finalPrice !== 0 && (
                      <span className="text-xs md:text-sm text-slate-400 dark:text-white/20 line-through">
                        ${fakeOldPrice?.toFixed(2)}
                      </span>
                    )}
                    <span className="text-3xl md:text-4xl font-extrabold text-slate-800 dark:text-white">
                      {finalPrice === 0 ? "Consulte el precio" : `$${finalPrice.toFixed(2)}`}
                    </span>
                    {hasDiscount && finalPrice !== 0 && (
                      <span className="text-xs md:text-sm font-semibold text-red-500 bg-red-50 dark:bg-red-400/10 px-2 md:px-3 py-0.5 md:py-1 rounded-full">
                        {discount}% OFF
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Campos de personalización */}
            {producto?.personalizado && producto?.camposPersonalizacion && producto.camposPersonalizacion.length > 0 && (
              <div className="mt-6 rounded-xl border p-4" style={{ borderColor: "var(--border)", background: "var(--bgSecondary)" }}>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: "#92400e" }}>
                  <span className="material-icons-round text-base">auto_awesome</span>
                  Personalización
                </h3>
                <div className="space-y-3">
                  {producto.camposPersonalizacion.map((campo: any) => (
                    <div key={campo.id}>
                      <label className="block text-xs font-medium mb-1" style={{ color: "var(--text)" }}>
                        {campo.nombre}
                        {campo.requerido !== false && <span className="text-red-500 ml-1">*</span>}
                      </label>
                      {campo.tipo === "texto" ? (
                        <input
                          type="text"
                          value={personalizacionValues[campo.id] || ""}
                          onChange={(e) => setPersonalizacionValues((prev) => ({ ...prev, [campo.id]: e.target.value }))}
                          placeholder={`Ingresa ${campo.nombre.toLowerCase()}`}
                          className="w-full rounded-lg border px-3 py-2 text-base sm:text-sm outline-none focus:ring-2"
                          style={{ borderColor: "var(--border)", background: "var(--background)", color: "var(--text)" }}
                        />
                      ) : campo.tipo === "numero" ? (
                        <input
                          type="number"
                          inputMode="decimal"
                          value={personalizacionValues[campo.id] || ""}
                          onChange={(e) => setPersonalizacionValues((prev) => ({ ...prev, [campo.id]: e.target.value }))}
                          placeholder={`Ingresa ${campo.nombre.toLowerCase()}`}
                          className="w-full rounded-lg border px-3 py-2 text-base sm:text-sm outline-none focus:ring-2"
                          style={{ borderColor: "var(--border)", background: "var(--background)", color: "var(--text)" }}
                        />
                      ) : campo.tipo === "fecha" ? (
                        <input
                          type="date"
                          value={personalizacionValues[campo.id] || ""}
                          onChange={(e) => setPersonalizacionValues((prev) => ({ ...prev, [campo.id]: e.target.value }))}
                          className="w-full rounded-lg border px-3 py-2 text-base sm:text-sm outline-none focus:ring-2"
                          style={{ borderColor: "var(--border)", background: "var(--background)", color: "var(--text)" }}
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Cantidad */}
            {maxCantidad > 0 && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 dark:text-white/30 font-medium">Cantidad:</span>
                <div className="flex items-center bg-[var(--bgSecondary)] rounded-xl p-1 gap-1">
                  <button
                    onClick={() => setCantidad((v) => Math.max(1, v - 1))}
                    aria-label="Disminuir cantidad"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-white/60 hover:bg-white dark:hover:bg-white/10 font-bold text-lg transition-colors"
                  >−</button>
                  <span className="w-9 text-center text-sm font-semibold text-slate-800 dark:text-white">
                    {cantidad}
                  </span>
                  <button
                    onClick={() => setCantidad((v) => Math.min(maxCantidad, v + 1))}
                    aria-label="Aumentar cantidad"
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-white/60 hover:bg-white dark:hover:bg-white/10 font-bold text-lg transition-colors"
                  >+</button>
                </div>
              </div>
            )}

            {/* Acciones */}
            <div className="flex gap-2">
              <button
                onClick={handleAddCart}
                disabled={addCartDisabled}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border transition-all ${
                  addCartDisabled
                    ? "bg-white text-slate-300 border-slate-200 cursor-not-allowed opacity-50 shadow-none"
                    : inCart
                    ? "bg-[var(--card)] text-[var(--text)] border-[var(--primary)] hover:border-[var(--primaryHover)] hover:shadow-md"
                    : "bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[var(--primary)] hover:shadow-md"
                }`}
              >
                <span className="material-icons-round text-[18px]">
                  {inCart ? "remove_shopping_cart" : "add_shopping_cart"}
                </span>
                {inCart ? "Quitar del carrito" : "Añadir al carrito"}
              </button>

              {isLogged && (
                <button
                  onClick={handleFav}
                  className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 transition-all ${
                    isFav
                      ? "bg-red-500 text-white shadow"
                      : "bg-[var(--card)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)] hover:shadow-sm"
                  }`}
                  title={isFav ? "Quitar de favoritos" : "Agregar a favoritos"}
                  aria-label={isFav ? "Quitar de favoritos" : "Agregar a favoritos"}
                >
                  <span className="material-icons-round text-xl">
                    {isFav ? "favorite" : "favorite_border"}
                  </span>
                </button>
              )}
            </div>

            {/* Descripción debajo de Añadir al carrito */}
            {rawDescripcion.trim() && (
              <div className="mt-0">
                <h2 className="text-lg font-semibold mb-2 text-black dark:text-white">Descripción del producto</h2>
                {descItems.length > 0 &&
                (descItems.length > 1 || descItems[0].sub.length > 0 || descItems[0].text !== rawDescripcion.trim()) ? (
                  <ul className="space-y-2">
                    {descItems.map((item, idx) => (
                      <li key={idx} className="flex gap-2 text-sm text-black/80 dark:text-white/80 leading-relaxed">
                        <span className="text-slate-300 dark:text-white/20 flex-shrink-0 mt-0.5">›</span>
                        <span>
                          {item.text}
                          {item.sub.length > 0 && (
                            <ul className="mt-1 space-y-0.5 ml-3">
                              {item.sub.map((s, j) => (
                                <li key={j} className="flex gap-1.5 text-slate-400 dark:text-white/35">
                                  <span className="flex-shrink-0">–</span>{s}
                                </li>
                              ))}
                            </ul>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-black/80 dark:text-white/80 leading-relaxed whitespace-pre-line">
                    {rawDescripcion}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── TABS móvil: debajo de info, encima de relacionados (se renderiza una sola vez) ── */}
      {!isDesktop && (
        <CaracteristicasTabs
          variant="mobile"
          items={caracteristicasArray}
          active={activeTab === "caracteristicas"}
          onToggle={() => handleTabToggle("caracteristicas")}
          format={formatWithBoldQuotes}
        />
      )}

      {/* Productos relacionados */}
      <div className="max-w-7xl mx-auto w-full px-1 sm:px-3 pb-4 pt-0 overflow-x-hidden">
        <RelatedProductsCarousel productos={relacionados} title="Productos relacionados" />
      </div>
    </div>
  );
}

export default function ProductDetailClient({
  initialProducto = null,
  initialRelacionados = null,
  initialCategoriaNombre = null,
}: {
  initialProducto?: any;
  initialRelacionados?: any[] | null;
  initialCategoriaNombre?: string | null;
}) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <ProductDetailContent
        initialProducto={initialProducto}
        initialRelacionados={initialRelacionados}
        initialCategoriaNombre={initialCategoriaNombre}
      />
    </Suspense>
  );
}