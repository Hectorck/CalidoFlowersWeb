import type { Metadata } from "next";
import { getPublishedBlogs } from "../../lib/blogs-db";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.calidoflower.com";

// ISR: Revalidar cada hora (3600 segundos)
export const revalidate = 3600;

// Permitir rutas dinámicas fuera de las estáticas generadas
export const dynamicParams = true;

interface Props {
  params: Promise<{ slug: string }>;
  children: React.ReactNode;
}

// Helper function to safely convert Firestore Timestamp to ISO string
function convertToISOString(timestamp: any): string | undefined {
  if (!timestamp) return undefined;
  
  if (timestamp._seconds !== undefined) {
    return new Date(timestamp._seconds * 1000 + (timestamp._nanoseconds || 0) / 1_000_000).toISOString();
  }
  
  if (timestamp instanceof Date) {
    return timestamp.toISOString();
  }
  
  if (typeof timestamp === 'number') {
    return new Date(timestamp).toISOString();
  }
  
  if (typeof timestamp === 'string') {
    try {
      return new Date(timestamp).toISOString();
    } catch {
      return undefined;
    }
  }
  
  return undefined;
}

/** Recorta texto a ~max chars sin cortar palabras (meta description ~155) */
function truncateMeta(text: string, max = 155): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  const base = lastSpace > 60 ? cut.slice(0, lastSpace) : cut;
  return base.replace(/[.,;:!?-]+$/, "") + "…";
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const { slug } = await params;
    let publishedBlogs: any[] = [];
    try {
      publishedBlogs = await getPublishedBlogs();
    } catch (error) {
      console.warn("Error obteniendo blogs para metadata:", error);
      return {
        title: "Artículo",
        description: "Cargando artículo...",
      };
    }
    
    const blog = publishedBlogs.find(b => {
      return b.slug === slug || b.id === slug;
    });

    if (!blog) {
      return {
        title: "Artículo no encontrado",
        description: "El artículo que buscas no existe.",
      };
    }

    const description = truncateMeta(
      blog.description || "Artículo de Calido Flower"
    );
    
    // Obtener la primera imagen del blog para OpenGraph
    const firstImageBlock = blog.blocks?.find((b: any) => b.type === "image");
    const imageUrl = firstImageBlock?.url || `${SITE_URL}/default-blog-image.jpg`;
    const imageAlt = firstImageBlock?.alt || blog.title;

    return {
      title: blog.title,
      description: description,
      keywords: ["blog", "artículo", "Calido Flower", "flores", "regalos"],
      openGraph: {
        type: "article",
        url: `${SITE_URL}/blogs/${slug}`,
        title: blog.title,
        description: description,
        images: [
          {
            url: imageUrl,
            width: 1200,
            height: 630,
            alt: imageAlt,
          },
        ],
        publishedTime: convertToISOString(blog.createdAt),
        modifiedTime: convertToISOString(blog.updatedAt),
        authors: ["Calido Flower"],
      },
      twitter: {
        card: "summary_large_image",
        title: blog.title,
        description: description,
        images: [imageUrl],
      },
      alternates: {
        canonical: `${SITE_URL}/blogs/${slug}`,
      },
    };
  } catch (error) {
    console.error("Error generando metadata:", error);
    return {
      title: "Artículo",
      description: "Artículo de Calido Flower",
    };
  }
}

export default async function BlogLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const jsonLd = await buildBlogJsonLd(params);
  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      )}
      {children}
    </>
  );
}

async function buildBlogJsonLd(params: Promise<{ slug: string }>) {
  try {
    const { slug } = await params;
    let publishedBlogs: any[] = [];
    try {
      publishedBlogs = await getPublishedBlogs();
    } catch (error) {
      console.warn("Error obteniendo blogs para JSON-LD:", error);
      return null;
    }

    const blog = publishedBlogs.find(b => {
      return b.slug === slug || b.id === slug;
    });

    if (!blog) return null;

    const firstImageBlock = blog.blocks?.find((b: any) => b.type === "image");
    const imageUrl = firstImageBlock?.url || `${SITE_URL}/default-blog-image.jpg`;

    return {
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: blog.title,
      description: blog.description,
      image: imageUrl,
      url: `${SITE_URL}/blogs/${slug}`,
      datePublished: convertToISOString(blog.createdAt),
      dateModified: convertToISOString(blog.updatedAt),
      author: {
        "@type": "Organization",
        name: "Calido Flower",
      },
      publisher: {
        "@type": "Organization",
        name: "Calido Flower",
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/logo.png`,
        },
      },
    };
  } catch (error) {
    console.error("Error generando JSON-LD:", error);
    return null;
  }
}
