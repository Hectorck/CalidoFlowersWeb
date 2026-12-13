import {
  obtenerProductos,
  obtenerProductosPorCategoria,
  obtenerProductosPorSubcategoria,
  obtenerProductosPorSubsubcategoria,
} from "../../lib/productos-db";
import { generateSlug } from "../../lib/slug-utils";
import { obtenerCategorias } from "../../lib/categorias-db";
import ProductDetailClient from "./ProductDetailClient";

// Mismo ISR que el layout: la página se regenera cada hora
export const revalidate = 3600;
export const dynamicParams = true;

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

export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let producto: any = null;
  let relacionados: any[] | null = null;
  let categoriaNombre: string | null = null;
  try {
    const productos = await obtenerProductos();
    producto = productos.find((p: any) => {
      const productSlug = p.slug || generateSlug(p.nombre || "");
      return productSlug === slug || p.id === slug;
    }) || null;

    // Nombre legible de la categoría para alt/SEO en el cliente
    if (producto?.categoria) {
      try {
        const cats = await obtenerCategorias();
        const cat = (cats || []).find(
          (c: any) => String(c?.id) === String(producto.categoria)
        );
        categoriaNombre = cat?.nombre?.trim() || null;
      } catch {}
    }

    // Productos relacionados (misma prioridad que el cliente: subsub → sub → categoría)
    if (producto?.id) {
      relacionados = await getRelacionadosServer(producto);
    }
  } catch (error) {
    console.error("Error precargando producto en servidor:", error);
  }

  return (
    <ProductDetailClient
      initialProducto={producto ? sanitizeForRsc(producto) : null}
      initialRelacionados={relacionados ? relacionados.map(sanitizeForRsc) : null}
      initialCategoriaNombre={categoriaNombre}
    />
  );
}

/** Replica la lógica de relacionados del cliente con las firmas correctas */
async function getRelacionadosServer(producto: any): Promise<any[]> {
  try {
    const excludeId = producto.id;
    const [bySubsub, bySub] = await Promise.all([
      producto.subsubcategoria && producto.subcategoria && producto.categoria
        ? obtenerProductosPorSubsubcategoria(
            producto.subsubcategoria,
            producto.subcategoria,
            producto.categoria,
            excludeId
          ).catch(() => [])
        : Promise.resolve([]),
      producto.subcategoria && producto.categoria
        ? obtenerProductosPorSubcategoria(
            producto.subcategoria,
            producto.categoria,
            excludeId
          ).catch(() => [])
        : Promise.resolve([]),
    ]);

    const rel = [bySubsub, bySub].find((r) => Array.isArray(r) && r.length > 0);
    if (rel) return rel.slice(0, 10);

    if (producto.categoria) {
      const byCat = await obtenerProductosPorCategoria(producto.categoria).catch(() => []);
      return (byCat || [])
        .filter((p: any) => p.id !== excludeId)
        .slice(0, 10);
    }
    return [];
  } catch {
    return [];
  }
}
