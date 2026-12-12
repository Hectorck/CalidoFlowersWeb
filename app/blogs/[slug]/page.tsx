import { getBlogBySlugOrId } from "../../lib/blogs-db";
import BlogDetailClient from "./BlogDetailClient";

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

export default async function BlogDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  let blog: any = null;
  try {
    blog = await getBlogBySlugOrId(slug);
  } catch (error) {
    console.error("Error precargando blog en servidor:", error);
  }

  return (
    <BlogDetailClient
      initialBlog={blog ? sanitizeForRsc(blog) : null}
      slug={slug}
    />
  );
}
