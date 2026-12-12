import type { Metadata } from "next";
import { cache } from "react";
import { obtenerProductos, productoTieneStockDisponible } from "../../lib/productos-db";
import { db } from "../../lib/firebase";
import { collection, query, where, getDocs } from "firebase/firestore";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.calidoflower.com";

// ISR: Revalidar cada hora (3600 segundos)
export const revalidate = 3600;

// Permitir rutas dinámicas fuera de las estáticas generadas
export const dynamicParams = true;

interface Props {
  params: Promise<{ slug: string }>;
  children: React.ReactNode;
}

function slugify(text: string): string {
  return text
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function toAbsoluteUrl(url: string | undefined | null): string {
  if (!url) return `${SITE_URL}/default-product-image.jpg`;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("/")) return `${SITE_URL}${url}`;
  return `${SITE_URL}/${url}`;
}

async function findProducto(slugOrId: string) {
  const productos = await obtenerProductos();
  return productos.find(p => {
    const productSlug = p.slug || slugify(p.nombre || "");
    return productSlug === slugOrId || p.id === slugOrId;
  });
}

/** Mapa id de categoría → nombre, cacheado por request (evita queries repetidas) */
const getCategoriasNombres = cache(async () => {
  const map = new Map<string, string>();
  try {
    const snap = await getDocs(collection(db, "categorias"));
    snap.docs.forEach((d) => {
      const nombre = d.data()?.nombre;
      if (nombre) map.set(d.id, String(nombre).trim());
    });
  } catch {
    // Si falla, las descripciones simplemente omiten la categoría
  }
  return map;
});

async function categoriaNombreDe(producto: any): Promise<string | undefined> {
  const catId = producto?.categoria;
  if (!catId) return undefined;
  const map = await getCategoriasNombres();
  return map.get(String(catId));
}

async function getProductReviews(productId: string) {
  try {
    const q = query(
      collection(db, "product_reviews"),
      where("productId", "==", productId),
      where("approved", "==", true)
    );
    const snap = await getDocs(q);
    const reviews = snap.docs.map(d => d.data());
    if (reviews.length === 0) return null;
    const avg =
      reviews.reduce((sum: number, r: any) => sum + (r.rating || r.stars || 0), 0) /
      reviews.length;
    return { count: reviews.length, avg: Math.round(avg * 10) / 10 };
  } catch {
    return null;
  }
}

const BOILERPLATE_DESC =
  "Compras en todo el Ecuador, con envío a todas las regiones del país.";

/** Detecta la descripción plantilla autogenerada (nombre + texto de envío genérico) */
function isTemplateDescription(
  desc: string | undefined | null,
  nombre?: string
): boolean {
  const d = desc?.trim();
  if (!d) return true;
  if (d === `${nombre}. ${BOILERPLATE_DESC}`) return true;
  return d.includes(BOILERPLATE_DESC) && d.length < 160;
}

/** Quita el código interno final del nombre para metadatos SEO
 *  ("Trilogía Floral CF-011" → "Trilogía Floral"). No afecta H1 ni URLs. */
function nombreSEO(nombre: string): string {
  return nombre.replace(/\s+[A-Z]{2}-\d{3}\.?\s*$/, "").trim() || nombre;
}

function buildDescription(
  producto: any,
  categoriaNombre?: string,
  nombreOverride?: string
): string {
  const desc = producto.descripcion?.trim();
  const nombre = nombreOverride || producto.nombre || "este producto";

  // Si el producto tiene descripción propia (no la plantilla), usarla
  if (desc && !isTemplateDescription(desc, producto.nombre)) return desc;

  // Generar descripción única basada en nombre y categoría (nombre real, no ID)
  const categoria = categoriaNombre ? ` de ${categoriaNombre.toLowerCase()}` : "";
  return `Compra ${nombre}${categoria} en Calido Flower. Flores y regalos con envío a todo el Ecuador.`;
}

/** Recorta texto a ~max chars sin cortar palabras (para meta descriptions ~155-160) */
function truncateMeta(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > 60 ? cut.slice(0, lastSpace) : cut;
  return base.replace(/[.,;:!?-]+$/, "") + "…";
}

/** Meta description orientada a CTR: nombre + categoría + precio + entrega + contenido único */
function buildMetaDescription(
  producto: any,
  categoriaNombre: string | undefined,
  nombre: string,
  precioFormatted?: string
): string {
  const categoria = categoriaNombre ? ` de ${categoriaNombre.toLowerCase()}` : "";
  const lead = `${nombre}${categoria}${precioFormatted ? ` — ${precioFormatted}` : ""} | Entrega en Guayaquil`;

  const desc = producto.descripcion?.trim();
  const realDesc =
    desc && !isTemplateDescription(desc, producto.nombre) ? desc : "";

  if (realDesc) {
    return truncateMeta(`${lead}. ${realDesc}`);
  }
  return truncateMeta(
    `${lead}. Compra online en Cálido Flower con envío a todo el Ecuador.`
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const { slug } = await params;
    // Usar solo productos públicos para evitar problemas de permisos
    const producto = await findProducto(slug);

    if (!producto) {
      return {
        title: "Producto no encontrado",
        description: "El producto que buscas no existe.",
      };
    }

    const nombre = nombreSEO(producto.nombre || "Producto");
    const categoriaNombre = await categoriaNombreDe(producto);
    const canonicalSlug = producto.slug || slugify(producto.nombre || nombre);

    // Obtener precio para mostrar en metadata
    const precio = producto.precio ? Number(producto.precio) : undefined;
    const precioFinal = producto.descuento && precio
      ? precio * (1 - producto.descuento / 100)
      : precio;
    const precioFormatted = precioFinal ? `$${precioFinal.toFixed(2)}` : undefined;
    const metaDescription = buildMetaDescription(
      producto,
      categoriaNombre,
      nombre,
      precioFormatted
    );
    
    // Obtener todas las imágenes del producto (URLs absolutas)
    const imagenes = Array.isArray(producto.imagenes) ? producto.imagenes : [];
    const imagenesAbsolutas = imagenes.map(toAbsoluteUrl);
    const primeraImagen = imagenesAbsolutas[0] || `${SITE_URL}/default-product-image.jpg`;

    // Construir keywords basadas en categorías
    const keywords = [
      nombre.toLowerCase(),
      categoriaNombre?.toLowerCase(),
      producto.subcategoria?.toLowerCase(),
      "tienda",
      "comprar online",
      "ecuador",
    ].filter(Boolean);

    return {
      title: `${nombre}${precioFormatted ? ` - ${precioFormatted}` : ""} | ${categoriaNombre || "Florería"} en Guayaquil`,
      description: metaDescription,
      keywords: keywords,
      robots: {
        index: true,
        follow: true,
        googleBot: {
          index: true,
          follow: true,
          "max-image-preview": "large",
          "max-snippet": -1,
        },
      },
      openGraph: {
        type: "website",
        url: `${SITE_URL}/product-detail/${canonicalSlug}`,
        title: nombre,
        description: metaDescription,
        images: imagenesAbsolutas.length > 0 
          ? imagenesAbsolutas.map((img: string) => ({
              url: img,
              width: 1200,
              height: 630,
              alt: nombre,
            }))
          : [
              {
                url: primeraImagen,
                width: 1200,
                height: 630,
                alt: nombre,
              },
            ],
        productAvailability: productoTieneStockDisponible(producto) ? "in stock" : "out of stock",
        productCondition: "new",
        productPrice: precioFormatted,
        productPriceCurrency: "USD",
      },
      twitter: {
        card: "summary_large_image",
        title: nombre,
        description: metaDescription,
        images: [primeraImagen],
      },
      alternates: {
        canonical: `${SITE_URL}/product-detail/${canonicalSlug}`,
      },
    };
  } catch (error) {
    console.error("Error generando metadata del producto:", error);
    return {
      title: "Producto",
      description: "Cargando producto...",
    };
  }
}

export default async function ProductLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const producto = await findProducto(slug);
  const jsonLdEntries = [
    await buildProductJsonLd(producto),
    await buildBreadcrumbJsonLd(producto, slug),
  ].filter(Boolean);
  return (
    <>
      {jsonLdEntries.map((jsonLd, i) => (
        <script
          key={i}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      ))}
      {children}
    </>
  );
}

async function buildBreadcrumbJsonLd(producto: any, slug: string) {
  if (!producto) return null;
  try {
    const nombre = nombreSEO(producto.nombre || "Producto");
    const categoriaNombre = await categoriaNombreDe(producto);
    const canonicalSlug = producto.slug || slugify(producto.nombre || nombre);

    const items: any[] = [
      { name: "Inicio", item: `${SITE_URL}/` },
      { name: "Productos", item: `${SITE_URL}/productos` },
    ];

    if (producto.categoria) {
      items.push({
        name: categoriaNombre || "Categoría",
        item: `${SITE_URL}/products-by-category?cat=${encodeURIComponent(producto.categoria)}`,
      });
    }

    items.push({
      name: nombre,
      item: `${SITE_URL}/product-detail/${canonicalSlug}`,
    });

    return {
      "@context": "https://schema.org/",
      "@type": "BreadcrumbList",
      itemListElement: items.map((entry, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: entry.name,
        item: entry.item,
      })),
    };
  } catch (error) {
    console.error("Error generando BreadcrumbList:", error);
    return null;
  }
}

async function buildProductJsonLd(producto: any) {
  try {
    if (!producto) return null;

    const nombre = producto.nombre || "Producto";
    const categoriaNombre = await categoriaNombreDe(producto);
    const descripcion = buildDescription(producto, categoriaNombre, nombreSEO(nombre));
    const canonicalSlug = producto.slug || slugify(nombre);
    const imagenes = Array.isArray(producto.imagenes) ? producto.imagenes : [];
    const imagenesAbsolutas = imagenes.map(toAbsoluteUrl);
    const primeraImagen = imagenesAbsolutas[0] || `${SITE_URL}/default-product-image.jpg`;
    
    const precio = Number(producto.precio) || 0;
    const precioFinal = producto.descuento
      ? precio * (1 - producto.descuento / 100)
      : precio;
    
    const availability = productoTieneStockDisponible(producto)
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock";
    
    // Reseñas aprobadas para aggregateRating
    const reviews = await getProductReviews(producto.id);

    const jsonLd: any = {
      "@context": "https://schema.org/",
      "@type": "Product",
      name: nombre,
      description: descripcion,
      category: categoriaNombre || undefined,
      image: imagenesAbsolutas.length > 0 ? imagenesAbsolutas : [primeraImagen],
      url: `${SITE_URL}/product-detail/${canonicalSlug}`,
      sku: producto.sku || undefined,
      mpn: producto.sku || undefined,
      offers: {
        "@type": "Offer",
        url: `${SITE_URL}/product-detail/${canonicalSlug}`,
        priceCurrency: "USD",
        price: precioFinal.toFixed(2),
        priceValidUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
        availability: availability,
        itemCondition: "https://schema.org/NewCondition",
        seller: {
          "@type": "Organization",
          name: "Calido Flower",
        },
      },
      brand: {
        "@type": "Brand",
        name: "Calido Flower",
      },
    };

    if (reviews) {
      jsonLd.aggregateRating = {
        "@type": "AggregateRating",
        ratingValue: reviews.avg,
        reviewCount: reviews.count,
        bestRating: 5,
        worstRating: 1,
      };
    }

    return jsonLd;
  } catch (error) {
    console.error("Error generando JSON-LD del producto:", error);
    return null;
  }
}
