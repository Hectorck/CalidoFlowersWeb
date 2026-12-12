import { db } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
  Timestamp,
} from "firebase/firestore";
import type { Blog } from "./blog-types";
import { generateSlug, generateUniqueSlug } from "./slug-utils";

const COLLECTION = "blogs";

export async function getAllBlogsAdmin(): Promise<Blog[]> {
  const snap = await getDocs(collection(db, COLLECTION));
  const blogs = snap.docs.map((d) => {
    const data = d.data() as any;
    const blog = { id: d.id, ...data };
    
    // Generar slug si no existe y hay título
    if (!blog.slug && blog.title) {
      blog.slug = generateSlug(blog.title);
      // Guardar slug en la BD en segundo plano (sin bloquear)
      updateDoc(doc(db, COLLECTION, blog.id), { slug: blog.slug }).catch(err => {
        console.warn("Error guardando slug de blog:", err);
      });
    }
    
    return blog;
  }) as Blog[];
  return blogs.sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
}

export async function getPublishedBlogs(): Promise<Blog[]> {
  try {
    const q = query(
      collection(db, COLLECTION),
      where("status", "==", "published")
    );
    const snap = await getDocs(q);
    const blogs = snap.docs.map((d) => {
      const data = d.data() as any;
      const blog = { id: d.id, ...data };
      
      // Generar slug si no existe y hay título
      if (!blog.slug && blog.title) {
        blog.slug = generateSlug(blog.title);
        // Guardar slug en la BD en segundo plano (sin bloquear)
        updateDoc(doc(db, COLLECTION, blog.id), { slug: blog.slug }).catch(err => {
          console.warn("Error guardando slug de blog:", err);
        });
      }
      
      return blog;
    }) as Blog[];
    return blogs.sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
  } catch (error) {
    console.warn("Error en getPublishedBlogs, intentando obtener todos:", error);
    // Si falla la query, intentar obtener todos los blogs y filtrar en memoria
    try {
      const snap = await getDocs(collection(db, COLLECTION));
      const blogs = snap.docs
        .map((d) => {
          const data = d.data() as any;
          const blog = { id: d.id, ...data };
          
          // Generar slug si no existe y hay título
          if (!blog.slug && blog.title) {
            blog.slug = generateSlug(blog.title);
            // Guardar slug en la BD en segundo plano (sin bloquear)
            updateDoc(doc(db, COLLECTION, blog.id), { slug: blog.slug }).catch(err => {
              console.warn("Error guardando slug de blog:", err);
            });
          }
          
          return blog;
        })
        .filter((blog: any) => blog.status === "published") as Blog[];
      return blogs.sort((a, b) => (a.position ?? 999) - (b.position ?? 999));
    } catch (fallbackError) {
      console.error("Error obteniendo blogs publicados:", fallbackError);
      return [];
    }
  }
}

export async function getBlogById(id: string): Promise<Blog | null> {
  const ref = doc(db, COLLECTION, id);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data() as any;
  const blog = { id: snap.id, ...data };
  
  // NO generar slug automáticamente - solo usar el guardado en BD
  
  return blog as Blog;
}

export async function getBlogBySlug(slug: string): Promise<Blog | null> {
  const q = query(collection(db, COLLECTION), where("slug", "==", slug));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const doc = snap.docs[0];
  const data = doc.data() as any;
  const blog = { id: doc.id, ...data };
  
  // NO generar slug automáticamente - solo usar el guardado en BD
  
  return blog as Blog;
}

// Obtener blog por slug o ID (fallback para compatibilidad)
export async function getBlogBySlugOrId(slugOrId: string): Promise<Blog | null> {
  try {
    // Intentar obtener blogs publicados primero
    let publishedBlogs: Blog[] = [];
    try {
      publishedBlogs = await getPublishedBlogs();
    } catch (error) {
      console.warn("Error obteniendo blogs publicados:", error);
      // Si falla, intentar obtener todos los blogs (puede fallar si no es admin)
      try {
        publishedBlogs = await getAllBlogsAdmin();
      } catch (adminError) {
        console.warn("Error obteniendo todos los blogs:", adminError);
        return null;
      }
    }

    // Buscar por slug o ID - solo usar slugs guardados en BD
    const found = publishedBlogs.find(b => {
      return b.slug === slugOrId || b.id === slugOrId;
    });

    if (found) {
      // NO generar slug automáticamente - solo usar el guardado en BD
      return found;
    }

    return null;
  } catch (error) {
    console.error("Error en getBlogBySlugOrId:", error);
    return null;
  }
}

export async function saveBlog(data: Partial<Blog> & { id?: string }): Promise<Blog> {
  const now = Timestamp.now();
  
  // Usar el slug proporcionado o generar uno desde el título si no existe
  let slug = data.slug;
  if (!slug && data.title) {
    // Obtener todos los slugs existentes para asegurar unicidad
    const allBlogs = await getAllBlogsAdmin();
    const existingSlugs = allBlogs.map(b => b.slug).filter(Boolean);
    slug = generateUniqueSlug(data.title, existingSlugs);
  }

  if (data.id) {
    const { id, ...rest } = data;
    const ref = doc(db, COLLECTION, id);
    await updateDoc(ref, {
      ...rest,
      slug: slug || rest.slug,
      updatedAt: now,
    } as any);
    const updated = await getDoc(ref);
    return { id, ...(updated.data() as any) } as Blog;
  }

  const ref = await addDoc(collection(db, COLLECTION), {
    title: data.title || "",
    slug: slug || generateSlug(data.title || ""),
    description: data.description || "",
    blocks: data.blocks || [],
    featured: data.featured || false,
    status: data.status || "draft",
    createdAt: now,
    updatedAt: now,
  } as any);

  const snap = await getDoc(ref);
  return { id: ref.id, ...(snap.data() as any) } as Blog;
}

export async function deleteBlog(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, id));
}

export async function setFeaturedBlog(blogId: string): Promise<void> {
  const snap = await getDocs(collection(db, COLLECTION));
  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    batch.update(d.ref, { featured: d.id === blogId });
  });
  await batch.commit();
}

export async function removeFeaturedBlog(): Promise<void> {
  const snap = await getDocs(collection(db, COLLECTION));
  const batch = writeBatch(db);
  snap.docs.forEach((d) => {
    batch.update(d.ref, { featured: false });
  });
  await batch.commit();
}

export async function updateBlogPositions(blogIds: string[]): Promise<void> {
  const batch = writeBatch(db);
  blogIds.forEach((id, index) => {
    const ref = doc(db, COLLECTION, id);
    batch.update(ref, { position: index });
  });
  await batch.commit();
}
