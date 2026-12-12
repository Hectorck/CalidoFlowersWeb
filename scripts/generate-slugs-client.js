/**
 * Script para generar slugs de blogs y productos usando el SDK de cliente
 * Ejecutar en el navegador o en Node.js con las credenciales del cliente
 * 
 * Este script se puede ejecutar desde la consola del navegador en la aplicación
 */

// Este script debe ejecutarse en el contexto de la aplicación Next.js
// donde Firebase ya está configurado

async function generateSlugsForBlogs() {
  console.log('Generando slugs para blogs...');
  
  try {
    const { getAllBlogsAdmin, saveBlog } = await import('../app/lib/blogs-db');
    const { generateUniqueSlug } = await import('../app/lib/slug-utils');
    
    const blogs = await getAllBlogsAdmin();
    let count = 0;
    
    for (const blog of blogs) {
      if (!blog.slug && blog.title) {
        // Obtener todos los slugs existentes
        const existingSlugs = blogs
          .map(b => b.slug)
          .filter(Boolean);
        
        const slug = generateUniqueSlug(blog.title, existingSlugs);
        
        // Intentar guardar el slug
        try {
          await saveBlog({ id: blog.id, slug });
          console.log(`Blog "${blog.title}" -> slug: ${slug}`);
          count++;
        } catch (error) {
          console.warn(`No se pudo guardar slug para blog "${blog.title}":`, error);
        }
      }
    }
    
    console.log(`Blogs procesados: ${count}`);
  } catch (error) {
    console.error('Error generando slugs para blogs:', error);
  }
}

async function generateSlugsForProducts() {
  console.log('Generando slugs para productos...');
  
  try {
    const { obtenerProductos, actualizarProducto } = await import('../app/lib/productos-db');
    const { generateUniqueSlug } = await import('../app/lib/slug-utils');
    
    const productos = await obtenerProductos({ incluirSinStock: true });
    let count = 0;
    
    for (const producto of productos) {
      if (!producto.slug && producto.nombre) {
        // Obtener todos los slugs existentes
        const existingSlugs = productos
          .map(p => p.slug)
          .filter(Boolean);
        
        const slug = generateUniqueSlug(producto.nombre, existingSlugs);
        
        // Intentar guardar el slug
        try {
          await actualizarProducto(producto.id, { slug });
          console.log(`Producto "${producto.nombre}" -> slug: ${slug}`);
          count++;
        } catch (error) {
          console.warn(`No se pudo guardar slug para producto "${producto.nombre}":`, error);
        }
      }
    }
    
    console.log(`Productos procesados: ${count}`);
  } catch (error) {
    console.error('Error generando slugs para productos:', error);
  }
}

// Función principal
async function main() {
  console.log('Iniciando generación de slugs...');
  await generateSlugsForBlogs();
  await generateSlugsForProducts();
  console.log('Generación de slugs completada!');
}

// Exportar para uso en la aplicación
export { generateSlugsForBlogs, generateSlugsForProducts, main };

// Si se ejecuta directamente
if (typeof window !== 'undefined') {
  // En el navegador
  window.generateSlugs = main;
  console.log('Para generar slugs, ejecuta: generateSlugs()');
}
