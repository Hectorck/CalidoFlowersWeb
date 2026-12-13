"use client";

import React from "react";
import Image from "next/image";
import type { Blog, BlogBlock } from "../lib/blog-types";

export type BlogPreviewProps = {
  blog: Blog;
  device: "desktop" | "mobile";
};

function ArrowUpRight({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7 17 17 7" />
      <path d="M8 7h9v9" />
    </svg>
  );
}

function BagIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 7h12l1 13H5L6 7Z" />
      <path d="M9 10V6a3 3 0 0 1 6 0v4" />
    </svg>
  );
}

function renderBlock(block: BlogBlock, index: number) {
  if (block.type === "subtitle") {
    const style: React.CSSProperties = {
      color: block.style?.color,
      fontSize: block.style?.fontSize,
      fontWeight: (block.style?.fontWeight as any) || "600",
      textDecoration: block.style?.textDecoration,
    };
    return (
      <h2
        key={block.id || index}
        className="font-semibold mt-8 mb-4 text-slate-900 dark:text-white scroll-m-20"
        style={style}
      >
        {block.text}
      </h2>
    );
  }

  if (block.type === "paragraph") {
    const style: React.CSSProperties = {
      color: block.style?.color,
      fontSize: block.style?.fontSize,
      paddingBlock: block.style?.paddingBlock,
      backgroundColor: block.style?.backgroundColor,
    };
    return (
      <p
        key={block.id || index}
        className="text-base leading-7 mb-6 text-slate-700 dark:text-slate-300"
        style={style}
      >
        {block.text}
      </p>
    );
  }

  if (block.type === "image") {
    const style: React.CSSProperties = {
      borderRadius: block.style?.borderRadius,
      padding: block.style?.paddingBlock,
    };
    const productHref = block.productSlug
      ? `/product-detail/${block.productSlug}`
      : null;

    const hasLink = Boolean(productHref && block.url);

    const imageEl = block.url && (
      <Image
        src={block.url}
        alt={block.alt || block.productNombre || "Imagen del blog"}
        width={800}
        height={400}
        className={
          hasLink
            ? "w-full max-h-96 object-cover transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform group-hover:scale-[1.06] group-focus-visible:scale-[1.06] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            : "w-full rounded-lg max-h-96 object-cover shadow-md"
        }
        sizes="(max-width: 768px) 100vw, 800px"
        loading="lazy"
      />
    );

    return (
      <figure
        key={block.id || index}
        className="my-8 flex flex-col items-center"
        style={style}
      >
        {hasLink && imageEl ? (
          <a
            href={productHref!}
            target="_blank"
            rel="noopener noreferrer"
            className="group relative block w-full overflow-hidden rounded-2xl shadow-md transition-shadow duration-500 hover:shadow-2xl hover:shadow-black/25 focus-visible:shadow-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
            aria-label={`Ver producto: ${block.productNombre || "producto"}`}
          >
            {imageEl}

            {/* Velo inferior: da profundidad y asegura contraste del panel */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
            />

            {/* Destello de luz que cruza la imagen una vez al entrar */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent -translate-x-full opacity-0 group-hover:translate-x-[450%] group-hover:opacity-100 group-focus-visible:translate-x-[450%] group-focus-visible:opacity-100 transition-all duration-[1100ms] ease-out motion-reduce:hidden"
            />

            {/* Indicador discreto (siempre visible): avisa que la imagen es clickeable */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-slate-900 shadow-lg shadow-black/20 backdrop-blur-md transition-all duration-500 ease-out group-hover:-translate-y-2 group-hover:scale-75 group-hover:opacity-0 group-focus-visible:-translate-y-2 group-focus-visible:scale-75 group-focus-visible:opacity-0 [@media(hover:none)]:opacity-0"
            >
              <BagIcon className="h-[18px] w-[18px]" />
            </span>

            {/* Panel de vidrio que sube desde abajo */}
            <div
              className="pointer-events-none absolute inset-x-3 bottom-3 flex translate-y-[130%] items-center gap-4 rounded-xl border border-white/30 bg-white/80 p-2 pl-4 opacity-0 shadow-2xl shadow-black/30 backdrop-blur-xl transition-all duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 dark:border-white/15 dark:bg-slate-900/75 [@media(hover:none)]:translate-y-0 [@media(hover:none)]:opacity-100 motion-reduce:transition-opacity"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Ver producto
                </p>
                <p className="truncate text-sm font-semibold text-slate-900 dark:text-white sm:text-base">
                  {block.productNombre || "Ir al producto"}
                </p>
              </div>

              {/* Círculo de acción: se llena de color y la flecha cruza en diagonal */}
              <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-900 text-white transition-all duration-500 ease-out group-hover:scale-105 group-hover:bg-indigo-600 dark:bg-white dark:text-slate-900 dark:group-hover:bg-indigo-400 dark:group-hover:text-white">
                <ArrowUpRight className="absolute h-5 w-5 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-[180%] group-hover:-translate-y-[180%]" />
                <ArrowUpRight className="absolute h-5 w-5 -translate-x-[180%] translate-y-[180%] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0 group-hover:translate-y-0" />
              </span>
            </div>
          </a>
        ) : (
          imageEl
        )}
        {block.caption && (
          <figcaption className="mt-3 text-sm text-slate-500 dark:text-slate-400 text-center">
            {block.caption}
          </figcaption>
        )}
      </figure>
    );
  }

  if (block.type === "button") {
    const isWhatsapp = block.action !== "link";
    const phone = (block.whatsappPhone || "").replace(/\D/g, "");
    const href = isWhatsapp
      ? phone
        ? `https://wa.me/${phone}${block.whatsappMessage ? `?text=${encodeURIComponent(block.whatsappMessage)}` : ""}`
        : null
      : block.url?.trim() || null;

    if (!href) return null;

    const style: React.CSSProperties = {
      color: block.style?.color || "#ffffff",
      backgroundColor: block.style?.backgroundColor || "#e11d48",
      fontSize: block.style?.fontSize,
      fontWeight: block.style?.fontWeight || "bold",
      borderRadius: block.style?.borderRadius || "999px",
      padding: `${block.style?.paddingBlock || "12px"} ${block.style?.paddingInline || "28px"}`,
    };

    return (
      <div key={block.id || index} className="my-8 flex justify-center">
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 font-semibold shadow-md transition-all duration-300 hover:shadow-lg hover:-translate-y-0.5 hover:brightness-110"
          style={style}
        >
          {isWhatsapp && (
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
            </svg>
          )}
          {!isWhatsapp && (
            <ArrowUpRight className="h-4 w-4" />
          )}
          {block.label || (isWhatsapp ? "Escríbenos por WhatsApp" : "Ver más")}
        </a>
      </div>
    );
  }

  return null;
}

export default function BlogPreview({ blog, device }: BlogPreviewProps) {
  const wrapperClass =
    device === "mobile"
      ? "w-[390px] max-w-full mx-auto px-4 py-8"
      : "w-full max-w-3xl mx-auto px-4 py-12 lg:px-0";

  return (
    <article className={wrapperClass}>
      <header className="mb-12 border-b border-slate-200 dark:border-slate-800 pb-8">
        <h1 className="text-3xl md:text-4xl font-bold mb-4 text-slate-900 dark:text-white leading-tight">
          {blog.title || "(Sin título)"}
        </h1>
        {blog.description && (
          <p className="text-lg text-slate-600 dark:text-slate-400">
            {blog.description}
          </p>
        )}
      </header>

      <section className="prose prose-sm md:prose-base dark:prose-invert max-w-none">
        {Array.isArray(blog.blocks) && blog.blocks.length > 0 ? (
          blog.blocks.map(renderBlock)
        ) : (
          <div className="text-center py-12">
            <p className="text-slate-500 dark:text-slate-400">
              No hay contenido disponible en este blog.
            </p>
          </div>
        )}
      </section>
    </article>
  );
}