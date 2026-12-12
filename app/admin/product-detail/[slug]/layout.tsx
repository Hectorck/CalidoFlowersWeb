import type { Metadata } from "next";
import { obtenerProductoPorSlugOrId } from "../../../lib/productos-db";
import { use } from "react";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.calidoflower.com";

// ISR: Revalidar cada hora (3600 segundos)
export const revalidate = 3600;

// Permitir rutas dinámicas fuera de las estáticas generadas
export const dynamicParams = true;

interface Props {
  params: Promise<{ slug: string }>;
  children: React.ReactNode;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const { slug } = await params;
    const producto = await obtenerProductoPorSlugOrId(slug);

    if (!producto) {
      return {
        title: "Producto no encontrado | Calido Flower",
        description: "El producto que buscas no existe.",
      };
    }

    const nombre = producto.nombre || "Producto";
    const descripcion = producto.descripcion || `Descubre ${nombre} en Calido Flower`;
    
    // Obtener precio para mostrar en metadata
    const precio = producto.precio ? `$${producto.precio}` : undefined;
    const precioFinal = producto.descuento 
      ? `$${Math.round(producto.precio * (1 - producto.descuento / 100))}` 
      : precio;
    
    // Obtener todas las imágenes del producto
    const imagenes = Array.isArray(producto.imagenes) ? producto.imagenes : [];
    const primeraImagen = imagenes[0] || `${SITE_URL}/default-product-image.jpg`;

    // Construir keywords basadas en categorías
    const keywords = [
      nombre.toLowerCase(),
      producto.categoria?.toLowerCase(),
      producto.subcategoria?.toLowerCase(),
      "tienda",
      "comprar online",
    ].filter(Boolean);

    return {
      title: `${nombre} | Calido Flower`,
      description: descripcion,
      keywords: keywords,
      openGraph: {
        type: "website",
        url: `${SITE_URL}/product-detail/${slug}`,
        title: nombre,
        description: descripcion,
        images: imagenes.length > 0 
          ? imagenes.map((img: string) => ({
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
        productAvailability: producto.stock && producto.stock > 0 ? "in stock" : "out of stock",
        productCondition: "new",
        productPrice: precioFinal,
        productPriceCurrency: "CLP",
      },
      twitter: {
        card: "summary_large_image",
        title: nombre,
        description: descripcion,
        images: [primeraImagen],
      },
      alternates: {
        canonical: `${SITE_URL}/product-detail/${slug}`,
      },
    };
  } catch (error) {
    console.error("Error generando metadata del producto:", error);
    return {
      title: "Producto | Calido Flower",
      description: "Cargando producto...",
    };
  }
}

export default function ProductLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  return (
    <>
      <ProductJsonLd params={params} />
      {children}
    </>
  );
}

async function ProductJsonLd({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const producto = await obtenerProductoPorSlugOrId(slug);

  if (!producto) return null;

  const nombre = producto.nombre || "Producto";
  const descripcion = producto.descripcion || "";
  const imagenes = Array.isArray(producto.imagenes) ? producto.imagenes : [];
  const primeraImagen = imagenes[0] || `${SITE_URL}/default-product-image.jpg`;
  
  const precio = producto.precio || 0;
  const precioFinal = producto.descuento 
    ? precio * (1 - producto.descuento / 100)
    : precio;
  
  const availability = producto.stock && producto.stock > 0 
    ? "https://schema.org/InStock" 
    : "https://schema.org/OutOfStock";

  const jsonLd = {
    "@context": "https://schema.org/",
    "@type": "Product",
    name: nombre,
    description: descripcion,
    image: imagenes.length > 0 ? imagenes : [primeraImagen],
    url: `${SITE_URL}/product-detail/${slug}`,
    offers: {
      "@type": "Offer",
      url: `${SITE_URL}/product-detail/${slug}`,
      priceCurrency: "CLP",
      price: precioFinal,
      priceValidUntil: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      availability: availability,
      itemCondition: "https://schema.org/NewCondition",
    },
    brand: {
      "@type": "Brand",
      name: "Calido Flower",
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
