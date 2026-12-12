"use client";

import { useEffect, useState } from "react";
import { getBlogBySlugOrId } from "../../lib/blogs-db";
import type { Blog } from "../../lib/blog-types";
import BlogPreview from "../BlogPreview";

export default function BlogDetailClient({
  initialBlog = null,
  slug,
}: {
  initialBlog?: Blog | null;
  slug: string;
}) {
  const [blog, setBlog] = useState<Blog | null>(initialBlog);
  const [loading, setLoading] = useState(!initialBlog);

  // Revalidación en segundo plano: el servidor ya entregó el contenido,
  // aquí solo se refresca por si hubo cambios desde el ISR.
  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!slug) return;
      const data = await getBlogBySlugOrId(slug);
      if (cancelled) return;
      setBlog(data);
      setLoading(false);
    }
    if (!initialBlog) {
      setLoading(true);
      load();
    } else {
      // Con datos del servidor: revalidar sin mostrar skeleton
      load();
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  return (
    <div
      style={{
        background: "var(--bg)",
        color: "var(--text)",
      }}
      className="min-h-screen flex flex-col"
    >
      <main className="max-w-3xl mx-auto px-4 py-8 lg:px-6 flex-1 w-full">
        {loading ? (
          <div className="text-center py-16">
            <span
              className="material-icons-round animate-spin text-4xl"
              style={{ color: "var(--textSecondary)" }}
            >
              sync
            </span>
            <p className="mt-4" style={{ color: "var(--textSecondary)" }}>
              Cargando artículo...
            </p>
          </div>
        ) : !blog ? (
          <div className="text-center py-16">
            <span
              className="material-icons-round text-6xl opacity-30"
              style={{ color: "var(--textSecondary)" }}
            >
              article
            </span>
            <h2 className="text-2xl font-bold mt-4" style={{ color: "var(--text)" }}>
              Artículo no encontrado
            </h2>
          </div>
        ) : (
          <BlogPreview blog={blog} device="desktop" />
        )}
      </main>
    </div>
  );
}
