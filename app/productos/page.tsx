import type { Metadata } from "next";
import { db as adminDb } from "../lib/firebase-admin";
import { productoTieneStockDisponible } from "../lib/productos-db";
import { obtenerCategorias } from "../lib/categorias-db";
import { obtenerBodegas } from "../lib/bodegas-db";
import { obtenerTiposFlores } from "../lib/tipos-flores-db";
import ProductosClient from "./ProductosClient";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.calidoflower.com";

export const metadata: Metadata = {
  title: "Productos",
  description:
    "Catálogo de flores, globos y regalos personalizados en Calido Flower. Compra online con envío a todo el Ecuador.",
  openGraph: {
    type: "website",
    url: `${SITE_URL}/productos`,
    title: "Productos | Calido Flower",
    description:
      "Catálogo de flores, globos y regalos personalizados con envío a todo el Ecuador.",
  },
  alternates: {
    canonical: `${SITE_URL}/productos`,
  },
};

/** Misma serialización que usa /api/catalog/products (Timestamps → millis) */
function serializeValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null || typeof value !== "object") return value;

  if (typeof (value as { toMillis?: () => number }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }

  if (Array.isArray(value)) return value.map(serializeValue);

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => [
      key,
      serializeValue(item),
    ])
  );
}

/** Convierte Timestamps de Firestore a strings serializables para RSC */
function sanitizeForRsc(value: any): any {
  return JSON.parse(
    JSON.stringify(value, (_key, v) =>
      v && typeof v === "object" && typeof v.toDate === "function"
        ? v.toDate().toISOString()
        : v
    )
  );
}

async function getProductosServer() {
  try {
    const snapshot = await adminDb.collection("productos").get();
    return snapshot.docs
      .map((document) => ({
        id: document.id,
        ...serializeValue(document.data()),
      }))
      .filter((p: any) => productoTieneStockDisponible(p));
  } catch (error) {
    console.error("[Productos SSR] Error cargando productos:", error);
    return null;
  }
}

export default async function ProductosPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  // Reconstruye la query string para que el cliente arranque con los mismos filtros
  const initialSearch = new URLSearchParams(
    Object.entries(sp).flatMap(([k, v]) =>
      Array.isArray(v) ? v.map((x) => [k, x] as [string, string]) : v ? [[k, v] as [string, string]] : []
    )
  ).toString();

  const [productos, categorias, bodegas, tipos] = await Promise.all([
    getProductosServer(),
    obtenerCategorias().catch((e) => {
      console.error("[Productos SSR] Error categorías:", e);
      return null;
    }),
    obtenerBodegas().catch((e) => {
      console.error("[Productos SSR] Error bodegas:", e);
      return null;
    }),
    obtenerTiposFlores()
      .then((list: any[]) =>
        Array.from(
          new Set(list.map((t: any) => t.nombre || t.id).filter(Boolean))
        ) as string[]
      )
      .catch((e) => {
        console.error("[Productos SSR] Error tipos:", e);
        return null;
      }),
  ]);

  return (
    <ProductosClient
      initialSearch={initialSearch}
      initialProductos={productos}
      initialCategorias={categorias ? sanitizeForRsc(categorias) : null}
      initialBodegas={bodegas ? sanitizeForRsc(bodegas) : null}
      initialTipos={tipos}
    />
  );
}
