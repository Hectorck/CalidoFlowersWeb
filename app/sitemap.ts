import { MetadataRoute } from 'next';
import admin from './lib/firebase-admin';
import { getFirestore } from 'firebase-admin/firestore';

// Inicializar Firebase Admin (si no está ya inicializado)
let db: any;
try {
  db = getFirestore(admin.app());
} catch (error) {
  console.log('Firebase Admin init (sitemap):', error);
}

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.calidoflower.com';

// Regenerar cada hora para incluir productos/blogs nuevos sin redesplegar
export const revalidate = 3600;

/** Convierte Timestamps de Firestore / Date / string / number a Date válida */
function toDate(value: any): Date {
  if (!value) return new Date();
  if (typeof value.toDate === "function") return value.toDate();
  if (value instanceof Date) return value;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const routes: MetadataRoute.Sitemap = [
    // Rutas estáticas principales
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${BASE_URL}/productos`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/blogs`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${BASE_URL}/contactanos`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${BASE_URL}/politicas/privacidad`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/politicas/terminos-y-condiciones`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
    {
      url: `${BASE_URL}/politicas/politicasEnvio`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.3,
    },
  ];

  try {
    // Agregar URLs dinámicas de productos
    const productosSnapshot = await db.collection('productos').get();
    const productosUrls = productosSnapshot.docs.map((doc: any) => {
      const data = doc.data();
      const slug = data.slug || doc.id;
      return {
        url: `${BASE_URL}/product-detail/${slug}`,
        lastModified: toDate(data.updatedAt || data.createdAt),
        changeFrequency: 'weekly' as const,
        priority: 0.8,
      };
    });
    routes.push(...productosUrls);

    // Agregar URLs dinámicas de blogs publicados
    const blogsSnapshot = await db
      .collection('blogs')
      .where('status', '==', 'published')
      .get();
    const blogsUrls = blogsSnapshot.docs.map((doc: any) => {
      const data = doc.data();
      const slug = data.slug || doc.id;
      return {
        url: `${BASE_URL}/blogs/${slug}`,
        lastModified: toDate(data.updatedAt || data.createdAt || data.fecha),
        changeFrequency: 'weekly' as const,
        priority: 0.7,
      };
    });
    routes.push(...blogsUrls);

    // Agregar URLs dinámicas de categorías
    const categoriasSnapshot = await db.collection('categorias').get();
    const categoriasUrls = categoriasSnapshot.docs
      .map((doc: any) => {
        const urls = [];
        const categoria = doc.data();
        // URL principal de la categoría
        urls.push({
          url: `${BASE_URL}/products-by-category?cat=${encodeURIComponent(doc.id)}`,
          lastModified: toDate(categoria.updatedAt),
          changeFrequency: 'weekly' as const,
          priority: 0.7,
        });
        // URLs de subcategorías (el filtro espera el ID, no el nombre)
        if (categoria.subcategorias && Array.isArray(categoria.subcategorias)) {
          categoria.subcategorias.forEach((sub: any) => {
            urls.push({
              url: `${BASE_URL}/products-by-category?cat=${encodeURIComponent(doc.id)}&subcat=${encodeURIComponent(sub.id || "")}`,
              lastModified: toDate(categoria.updatedAt),
              changeFrequency: 'weekly' as const,
              priority: 0.6,
            });
          });
        }
        return urls;
      })
      .flat();
    routes.push(...categoriasUrls);
  } catch (error) {
    console.error('Error generando sitemap:', error);
    // Continuar sin URLs dinámicas si hay error
  }

  return routes;
}
