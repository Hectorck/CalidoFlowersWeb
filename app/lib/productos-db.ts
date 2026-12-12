// Tipos
export interface StockVariant {
  talla?: string;
  color?: string;
  cantidad: number;
  attributes?: Record<string, string>;
  label?: string;
  variantKey?: string;
  imagenIndice?: number; // Índice de la imagen en el array de imágenes del producto
  precioTipoId?: string; // ID del tipo de precio al que aplica esta variación
}

export interface MultiPrecio {
  id: string;
  nombre: string;
  precio: number;
}

// Mapeo de variaciones fijas a tipos de precio
// Clave: "{attrId}:{valorNombre}", Valor: precioTipoId o "todos"
export interface VariacionFijaPrecioMap {
  [key: string]: string; // "todos" o el ID del tipo de precio
}

export interface Producto {
  id: string;
  slug?: string;
  nombre?: string;
  descripcion?: string;
  precio?: number;
  descuento?: number;
  stock?: number;
  isCamiseta?: boolean;
  hasVariations?: boolean;
  stockVariants?: StockVariant[];
  variationAttributeIds?: string[];
  tallas?: string[];
  colores?: string[];
  categoria?: string;
  subcategoria?: string;
  subsubcategoria?: string;
  tiposFlores?: string[];
  bodegaId?: string;
  bodegas?: string[];
  destacado?: boolean;
  createdAt?: number | Date;
  fechaCreacion?: any;
  multiPrecios?: MultiPrecio[]; // Tipos de precio múltiples (ej: globos con aire normal, con helio)
  variacionFijaPrecioMap?: VariacionFijaPrecioMap; // Mapeo de variaciones fijas a tipos de precio
  [key: string]: any;
}

/** Stock total: suma variantes si el producto tiene variantes con stock.
 *  Las variaciones fijas no tienen stock propio: se usa el stock general. */
export function getStockTotal(producto: Producto): number {
  const variants = Array.isArray(producto.stockVariants)
    ? producto.stockVariants
    : [];
  if (variants.length > 0) {
    return variants.reduce(
      (sum, v) => sum + Number(v?.cantidad || 0),
      0
    );
  }
  return Number(producto.stock ?? 0);
}

/** Visible en catálogo público (misma lógica que ProductoCard) */
export function productoTieneStockDisponible(producto: Producto): boolean {
  const variants = Array.isArray(producto.stockVariants)
    ? producto.stockVariants
    : [];
  if (variants.length > 0) {
    return getStockTotal(producto) > 0;
  }
  if (typeof producto.stock !== "number") return true;
  return producto.stock > 0;
}

// Helper para normalizar producto
function normalizeProducto(producto: any): any {
  // Normalizar createdAt
  if (!producto.createdAt) {
    if (producto.fechaCreacion && typeof producto.fechaCreacion.toMillis === 'function') {
      producto.createdAt = producto.fechaCreacion.toMillis();
    } else if (producto.fechaCreacion && typeof producto.fechaCreacion === 'number') {
      producto.createdAt = producto.fechaCreacion;
    } else {
      producto.createdAt = 0;
    }
  }
  
  // Generar slug si no existe y hay nombre
  if (!producto.slug && producto.nombre) {
    producto.slug = generateSlug(producto.nombre);
    // Guardar slug en la BD en segundo plano (sin bloquear)
    if (producto.id) {
      updateDoc(doc(db, COLLECTION, producto.id), { slug: producto.slug }).catch(err => {
        console.warn("Error guardando slug:", err);
      });
    }
  }
  
  // Generar descripción de SEO si no existe
  if (!producto.descripcion && producto.nombre) {
    producto.descripcion = `${producto.nombre}. Compras en todo el Ecuador, con envío a todas las regiones del país.`;
  }
  
  return producto;
}

// Helper para procesar un producto y generar slug si es necesario
function processProducto(producto: any): any {
  return normalizeProducto(producto);
}

function filtrarProductosConStock(productos: Producto[], opts: { incluirSinStock?: boolean } = {}) {
  if (opts.incluirSinStock) return productos;
  return productos.filter(productoTieneStockDisponible);
}

// Obtener productos por subcategoría (usando los campos reales de Firestore)
// Si opts.incluirSinStock es true, no filtra por stock (solo para admin/inventario)
export async function obtenerProductosPorSubcategoria(subcategoria, categoria, excludeId = null, opts = {}) {
  // Filtra por subcategoria y categoria
  const q = query(
    collection(db, COLLECTION),
    where("subcategoria", "==", subcategoria),
    where("categoria", "==", categoria)
  );
  const snapshot = await getDocs(q);
  let productos = snapshot.docs.map(doc => {
    const data = doc.data();
    const producto = { id: doc.id, ...data };
    return processProducto(producto);
  });
  
  productos = filtrarProductosConStock(productos, opts);
  if (excludeId) productos = productos.filter(p => p.id !== excludeId);
  return productos;
}

// Obtener productos por subsubcategoría (último nivel, usando los campos reales de Firestore)
export async function obtenerProductosPorSubsubcategoria(subsubcategoria, subcategoria, categoria, excludeId = null, opts = {}) {
  // Filtra por subsubcategoria, subcategoria y categoria
  const q = query(
    collection(db, COLLECTION),
    where("subsubcategoria", "==", subsubcategoria),
    where("subcategoria", "==", subcategoria),
    where("categoria", "==", categoria)
  );
  const snapshot = await getDocs(q);
  let productos = snapshot.docs.map(doc => {
    const data = doc.data();
    const producto = { id: doc.id, ...data };
    return processProducto(producto);
  });
  
  productos = filtrarProductosConStock(productos, opts);
  if (excludeId) productos = productos.filter(p => p.id !== excludeId);
  return productos;
}
import { db } from "./firebase";
import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot
} from "firebase/firestore";
import { generateSlug, generateUniqueSlug } from "./slug-utils";

const COLLECTION = "productos";

// Obtener productos por bodega (soporta multi-bodega: campo `bodegas` array
// y `bodegaId` legacy para productos antiguos)
export async function obtenerProductosPorBodega(bodegaId: string, opts: any = {}) {
  const snapshot = await getDocs(collection(db, COLLECTION));
  let productos = snapshot.docs
    .map(doc => {
      const data = doc.data();
      const producto = { id: doc.id, ...data };
      return processProducto(producto);
    })
    .filter((p: any) =>
      (Array.isArray(p.bodegas) && p.bodegas.includes(bodegaId)) ||
      p.bodegaId === bodegaId
    );

  return filtrarProductosConStock(productos, opts);
}

// Elimina recursivamente los campos undefined de un objeto
function cleanUndefinedDeep(obj: any): any {
  if (Array.isArray(obj)) {
    return obj.map(cleanUndefinedDeep);
  } else if (obj && typeof obj === "object") {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([_, v]) => v !== undefined)
        .map(([k, v]) => [k, cleanUndefinedDeep(v)])
    );
  }
  return obj;
}

// Crear producto
import { serverTimestamp } from "firebase/firestore";

export async function crearProducto(producto: Producto): Promise<Producto> {
  const cleanProducto = cleanUndefinedDeep(producto);
  
  // Generar slug si no existe y hay nombre
  let slug = cleanProducto.slug;
  if (!slug && cleanProducto.nombre) {
    // Obtener todos los productos para asegurar unicidad del slug
    const allProductos = await obtenerProductos({ incluirSinStock: true });
    const existingSlugs = allProductos.map(p => p.slug).filter(Boolean);
    slug = generateUniqueSlug(cleanProducto.nombre, existingSlugs);
  }
  
  // Agregar campo de fecha de creación (timestamp en ms para ordenamiento)
  const productoConFecha = {
    ...cleanProducto,
    slug: slug || (cleanProducto.nombre ? generateSlug(cleanProducto.nombre) : ""),
    createdAt: Date.now(),
    fechaCreacion: serverTimestamp(),
  };
  const docRef = await addDoc(collection(db, COLLECTION), productoConFecha);
  return { ...cleanProducto, id: docRef.id, slug: productoConFecha.slug, createdAt: Date.now() };
}

// Obtener todos los productos
// Si opts.incluirSinStock es true, no filtra por stock (solo para admin/inventario)
export async function obtenerProductos(opts = {}) {
  const snapshot = await getDocs(collection(db, COLLECTION));
  let productos = snapshot.docs.map(doc => {
    const data = doc.data();
    const producto = { id: doc.id, ...data };
    return processProducto(producto);
  });
  
  return filtrarProductosConStock(productos, opts);
}

// Obtener productos por categoría (usando el campo real de Firestore)
// Si opts.incluirSinStock es true, no filtra por stock (solo para admin/inventario)
export async function obtenerProductosPorCategoria(categoria, opts = {}) {
  if (!categoria) return [];

  const categoriaNorm = String(categoria).trim();
  const q = query(
    collection(db, COLLECTION),
    where("categoria", "==", categoriaNorm)
  );
  const snapshot = await getDocs(q);

  let productos = snapshot.docs.map((doc) => {
    const data = doc.data();
    return processProducto({ id: doc.id, ...data });
  });

  // Si no hay resultados con el ID exacto, buscar en toda la colección
  // (productos legacy pueden tener guardado el nombre en vez del id)
  if (productos.length === 0) {
    const allSnap = await getDocs(collection(db, COLLECTION));
    const needle = categoriaNorm.toLowerCase();
    productos = allSnap.docs
      .map((doc) => processProducto({ id: doc.id, ...doc.data() }))
      .filter(
        (p) =>
          String(p.categoria || "").trim().toLowerCase() === needle
      );
  }

  return filtrarProductosConStock(productos, opts);
}



// Obtener producto por ID
export async function obtenerProductoPorId(id: string): Promise<Producto | null> {
  const docSnap = await getDoc(doc(db, COLLECTION, id));
  if (!docSnap.exists()) return null;
  return processProducto({ id: docSnap.id, ...docSnap.data() });
}

// Obtener producto por slug
export async function obtenerProductoPorSlug(slug: string): Promise<Producto | null> {
  const q = query(collection(db, COLLECTION), where("slug", "==", slug));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  const doc = snap.docs[0];
  return processProducto({ id: doc.id, ...doc.data() });
}

// Obtener producto por slug o ID (fallback para compatibilidad)
export async function obtenerProductoPorSlugOrId(slugOrId: string): Promise<Producto | null> {
  try {
    // Usar solo productos públicos para evitar problemas de permisos
    const productos = await obtenerProductos();
    
    // Buscar por slug o ID - solo usar slugs guardados en BD
    const found = productos.find(p => {
      return p.slug === slugOrId || p.id === slugOrId;
    });
    
    if (found) {
      // NO generar slug automáticamente - solo usar el guardado en BD
      return processProducto(found);
    }
    
    return null;
  } catch (error) {
    console.error("Error en obtenerProductoPorSlugOrId:", error);
    return null;
  }
}

// Actualizar producto
export async function actualizarProducto(id: string, data: Partial<Producto>): Promise<void> {
  // Generar slug si no existe y hay nombre
  const updateData: any = { ...data };
  if (!updateData.slug && updateData.nombre) {
    updateData.slug = generateSlug(updateData.nombre);
  }
  await updateDoc(doc(db, COLLECTION, id), cleanUndefinedDeep(updateData));
}

// Eliminar producto
export async function eliminarProducto(id: string): Promise<void> {
  await deleteDoc(doc(db, COLLECTION, id));
}

// Obtener productos destacados
export async function obtenerProductosDestacados(opts = {}) {
  const q = query(collection(db, COLLECTION), where("destacado", "==", true));
  const snapshot = await getDocs(q);
  let productos = snapshot.docs.map(doc => {
    const data = doc.data();
    const producto = { id: doc.id, ...data };
    return processProducto(producto);
  });
  
  return filtrarProductosConStock(productos, opts);
}

// Escuchar cambios en tiempo real de productos destacados
export function onProductosDestacadosChange(
  callback: (productos: Producto[]) => void,
  opts = {}
) {
  const q = query(collection(db, COLLECTION), where("destacado", "==", true));
  
  return onSnapshot(q, (snapshot) => {
    let productos = snapshot.docs.map(doc => {
      const data = doc.data();
      const producto = { id: doc.id, ...data };
      return processProducto(producto);
    });
    
    callback(filtrarProductosConStock(productos, opts));
  });
}
