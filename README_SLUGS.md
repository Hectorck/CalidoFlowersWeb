# Guía de Migración de Slugs para SEO

## Problema Actual

Los blogs y productos no tienen slugs en la base de datos, lo que causa errores de permisos cuando el frontend intenta generarlos automáticamente.

## Soluciones Disponibles

### Solución 1: Aplicar Reglas de Firebase (Recomendado)

**Pasos:**

1. Ve a la [Consola de Firebase](https://console.firebase.google.com/)
2. Selecciona tu proyecto
3. Ve a **Firestore Database** > **Reglas**
4. Copia el contenido de `firestore.rules.simple` (versión simplificada)
5. Pégalo en el editor de reglas
6. Haz clic en **Publicar**

**Qué hace:**
- Permite que el frontend actualice solo el campo `slug` sin ser admin
- Mantiene la seguridad (solo permite actualizar el campo específico)

### Solución 2: Ejecutar Script de Migración

**Desde la aplicación:**

1. Ve a `/admin/generate-slugs` en tu aplicación
2. Haz clic en "Generar todos los slugs"
3. Espera a que termine el proceso

**Desde la consola:**

```javascript
// En la consola del navegador, en la página de tu aplicación
await window.generateSlugs();
```

### Solución 3: Script con Credenciales de Admin

Si tienes credenciales de Firebase Admin:

1. Crea `firebase-service-account.json` con tus credenciales
2. Ejecuta: `node scripts/migrate-slugs-admin.js`

## Verificación

Después de aplicar cualquier solución:

1. **Blogs**: Ve a `/blogs` y verifica que se carguen correctamente
2. **Productos**: Ve a `/productos` y verifica que se carguen correctamente
3. **URLs**: Verifica que las URLs usen slugs en lugar de IDs

## Ejemplos de Slugs

- Blog "Mi Blog de Tecnología" → `mi-blog-de-tecnologia`
- Producto "Camiseta Azul" → `camiseta-azul`
- Si existe duplicado → `camiseta-azul-1`

## Troubleshooting

### Error: "Missing or insufficient permissions"

- **Causa**: Las reglas de Firebase no permiten la actualización
- **Solución**: Aplica las reglas de `firestore.rules.simple`

### Error: "Producto no encontrado"

- **Causa**: El slug no coincide con el producto
- **Solución**: Ejecuta el script de migración para generar slugs correctos

### Error: "Blog no encontrado"

- **Causa**: El slug no coincide con el blog
- **Solución**: Ejecuta el script de migración para generar slugs correctos
