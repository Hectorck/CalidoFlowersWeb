# Migración de Slugs para SEO

## Problema

Los blogs y productos existentes no tienen slugs en la base de datos, lo que causa errores de permisos cuando el frontend intenta generarlos automáticamente.

## Solución

### Opción 1: Aplicar reglas de Firebase (Recomendado)

1. Ve a la [Consola de Firebase](https://console.firebase.google.com/)
2. Selecciona tu proyecto
3. Ve a **Firestore Database** > **Reglas**
4. Copia y pega el contenido del archivo `firestore.rules` en el editor
5. Haz clic en **Publicar**

Las nuevas reglas permiten que el frontend actualice solo el campo `slug` sin ser admin.

### Opción 2: Ejecutar script de migración

Si prefieres generar los slugs una vez y guardarlos permanentemente:

1. Crea un archivo `firebase-service-account.json` con las credenciales de tu proyecto Firebase
2. Ejecuta el script:
   ```bash
   node scripts/migrate-slugs-admin.js
   ```

Este script generará slugs para todos los blogs y productos que no los tengan y los guardará en la base de datos.

## Cómo funcionan los slugs

- **Blogs**: El slug se genera desde el título del blog (ej: "Mi Blog" -> "mi-blog")
- **Productos**: El slug se genera desde el nombre del producto (ej: "Camiseta Azul" -> "camiseta-azul")
- Si el slug ya existe, se agrega un número (ej: "mi-blog-1")

## Verificación

Después de aplicar las reglas o ejecutar el script, verifica que:
1. Los blogs se carguen correctamente en `/blogs`
2. Los productos se carguen correctamente en `/productos`
3. Las URLs usen slugs en lugar de IDs
