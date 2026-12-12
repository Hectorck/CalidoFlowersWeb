import type { Metadata } from "next";
import { getPublishedBlogs } from "../lib/blogs-db";
import BlogsClient from "./BlogsClient";

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://www.calidoflower.com";

// ISR: la lista se regenera cada hora
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Blog",
  description:
    "Artículos, tutoriales y noticias sobre flores, regalos y celebraciones en Calido Flower.",
  openGraph: {
    type: "website",
    url: `${SITE_URL}/blogs`,
    title: "Blog | Calido Flower",
    description:
      "Artículos, tutoriales y noticias sobre flores, regalos y celebraciones.",
  },
  alternates: {
    canonical: `${SITE_URL}/blogs`,
  },
};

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

export default async function BlogsPage() {
  let blogs: any[] = [];
  try {
    blogs = await getPublishedBlogs();
  } catch (error) {
    console.error("Error precargando blogs en servidor:", error);
  }

  return (
    <BlogsClient
      initialBlogs={blogs.length ? blogs.map(sanitizeForRsc) : null}
    />
  );
}
