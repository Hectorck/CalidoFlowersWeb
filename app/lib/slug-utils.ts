/**
 * Utilidades para generar y gestionar slugs SEO-friendly
 */

/**
 * Convierte un texto en un slug URL-friendly
 * - Convierte a minúsculas
 * - Reemplaza espacios y caracteres especiales con guiones
 * - Elimina caracteres no alfanuméricos (excepto guiones)
 * - Elimina guiones duplicados
 * - Limita la longitud
 */
export function generateSlug(text: string, maxLength: number = 100): string {
  if (!text) return '';

  // Convertir a minúsculas
  let slug = text.toLowerCase();

  // Reemplazar espacios y caracteres especiales con guiones
  slug = slug
    .normalize('NFD') // Normalizar caracteres acentuados
    .replace(/[\u0300-\u036f]/g, '') // Eliminar diacríticos
    .replace(/[^a-z0-9\s-]/g, '') // Eliminar caracteres no alfanuméricos (excepto espacios y guiones)
    .trim() // Eliminar espacios al inicio y final
    .replace(/\s+/g, '-') // Reemplazar espacios con guiones
    .replace(/-+/g, '-'); // Eliminar guiones duplicados

  // Limitar longitud
  if (slug.length > maxLength) {
    slug = slug.substring(0, maxLength).replace(/-+$/, ''); // Eliminar guion final si se cortó
  }

  return slug;
}

/**
 * Genera un slug único asegurando que no exista en una lista de slugs existentes
 * Si el slug ya existe, agrega un sufijo numérico
 */
export function generateUniqueSlug(
  text: string,
  existingSlugs: string[],
  maxLength: number = 100
): string {
  let baseSlug = generateSlug(text, maxLength);
  let uniqueSlug = baseSlug;
  let counter = 1;

  // Si el slug base ya existe, agregar sufijo numérico
  while (existingSlugs.includes(uniqueSlug)) {
    const suffix = `-${counter}`;
    // Ajustar la longitud del base slug para dejar espacio para el sufijo
    const availableLength = maxLength - suffix.length;
    const trimmedBase = baseSlug.substring(0, availableLength);
    uniqueSlug = `${trimmedBase}${suffix}`;
    counter++;
  }

  return uniqueSlug;
}
