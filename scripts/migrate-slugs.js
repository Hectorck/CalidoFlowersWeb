/**
 * Script para migrar productos y blogs existentes a usar slugs
 * Ejecutar con: node scripts/migrate-slugs.js
 */

const { initializeApp, cert } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
const { generateSlug, generateUniqueSlug } = require('../app/lib/slug-utils');

// Configuración de Firebase Admin (necesitas tener las credenciales)
// Si no tienes credenciales de admin, puedes usar el SDK de cliente desde Node.js
const serviceAccount = require('./firebase-service-account.json');

const app = initializeApp({
  credential: cert(serviceAccount),
});

const db = getFirestore(app);

async function migrateProducts() {
  console.log('Migrando productos...');
  const productosSnapshot = await db.collection('productos').get();
  const productos = productosSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  
  let count = 0;
  for (const producto of productos) {
    if (!producto.slug && producto.nombre) {
      // Obtener todos los slugs existentes para asegurar unicidad
      const existingSlugs = productos
        .map(p => p.slug)
        .filter(Boolean);
      
      const slug = generateUniqueSlug(producto.nombre, existingSlugs);
      
      await db.collection('productos').doc(producto.id).update({ slug });
      console.log(`Producto "${producto.nombre}" -> slug: ${slug}`);
      count++;
    }
  }
  
  console.log(`Productos migrados: ${count}`);
}

async function migrateBlogs() {
  console.log('Migrando blogs...');
  const blogsSnapshot = await db.collection('blogs').get();
  const blogs = blogsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
  
  let count = 0;
  for (const blog of blogs) {
    if (!blog.slug && blog.title) {
      // Obtener todos los slugs existentes para asegurar unicidad
      const existingSlugs = blogs
        .map(b => b.slug)
        .filter(Boolean);
      
      const slug = generateUniqueSlug(blog.title, existingSlugs);
      
      await db.collection('blogs').doc(blog.id).update({ slug });
      console.log(`Blog "${blog.title}" -> slug: ${slug}`);
      count++;
    }
  }
  
  console.log(`Blogs migrados: ${count}`);
}

async function main() {
  try {
    await migrateProducts();
    await migrateBlogs();
    console.log('Migración completada exitosamente!');
  } catch (error) {
    console.error('Error durante la migración:', error);
    process.exit(1);
  }
}

main();
