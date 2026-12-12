import HomeClient from "./HomeClient";
import { getPublishedLandingServer } from "./lib/landing-server";
import { obtenerProductos } from "./lib/productos-db";

export const revalidate = 1800;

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

/** Misma lógica que HomeClient: productos recientes (createdAt desc, top 10) */
async function getFeaturedProductsServer() {
  try {
    const products = await obtenerProductos();
    const toTime = (v: any) =>
      typeof v?.toMillis === "function"
        ? v.toMillis()
        : typeof v === "number"
          ? v
          : v instanceof Date
            ? v.getTime()
            : 0;
    return (products || [])
      .filter((p: any) => p?.id)
      .sort((a: any, b: any) => toTime(b.createdAt) - toTime(a.createdAt))
      .slice(0, 10);
  } catch (error) {
    console.error("Error precargando productos destacados:", error);
    return null;
  }
}

export default async function Home() {
  const [initialLanding, initialFeaturedProducts] = await Promise.all([
    getPublishedLandingServer(),
    getFeaturedProductsServer(),
  ]);

  return (
    <HomeClient
      initialLanding={initialLanding}
      initialFeaturedProducts={
        initialFeaturedProducts ? initialFeaturedProducts.map(sanitizeForRsc) : null
      }
    />
  );
}
