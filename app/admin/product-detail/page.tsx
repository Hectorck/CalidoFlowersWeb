"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { obtenerProductoPorId } from "../../lib/productos-db";

// Este archivo es un redirect para compatibilidad con enlaces antiguos (?id=)
// Redirige a la nueva ruta con slug (/admin/product-detail/[slug])
export default function AdminProductDetailRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const id = searchParams.get("id");

  useEffect(() => {
    async function redirect() {
      if (!id) {
        router.replace("/admin/productos");
        return;
      }

      try {
        const producto = await obtenerProductoPorId(id);
        if (producto?.slug) {
          router.replace(`/admin/product-detail/${producto.slug}`);
        } else {
          // Si no tiene slug, redirigir al listado
          router.replace("/admin/productos");
        }
      } catch (error) {
        console.error("Error redirigiendo:", error);
        router.replace("/admin/productos");
      }
    }

    redirect();
  }, [id, router]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600 mx-auto"></div>
        <p className="mt-4 text-slate-600">Redirigiendo...</p>
      </div>
    </div>
  );
}
