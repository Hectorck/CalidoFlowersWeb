# Configuración de Reglas de Firebase

## Aplicar las reglas de Firestore

Para aplicar las reglas de Firestore que permiten la actualización automática de slugs:

1. Ve a la [Consola de Firebase](https://console.firebase.google.com/)
2. Selecciona tu proyecto
3. Ve a **Firestore Database** > **Reglas**
4. Copia y pega el contenido del archivo `firestore.rules` en el editor
5. Haz clic en **Publicar**

## Cambios realizados

Las reglas ahora permiten:
- **Productos**: Actualizar solo el campo `slug` sin ser admin (para generar slugs automáticamente)
- **Blogs**: Actualizar solo el campo `slug` en blogs publicados sin ser admin

Esto permite que el frontend genere slugs SEO-friendly automáticamente sin requerir permisos de admin.

## Seguridad

Las reglas son seguras porque:
- Solo permiten actualizar el campo `slug` específico
- No permiten modificar otros campos del documento
- Los admins mantienen control total sobre create/update/delete
