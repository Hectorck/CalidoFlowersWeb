import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = req.cookies.get("session");
  const roleCookie = req.cookies.get("role")?.value;

  const isAdminArea = pathname.startsWith("/admin");

  const redirectTo = (path: string) => NextResponse.redirect(new URL(path, req.url));

  // Debug logging
  console.log(`[proxy] pathname: ${pathname}, session: ${!!session}, role: ${roleCookie}`);

  // Sin sesión: se bloquea zona protegida (/admin) y se redirige al landing
  if (!session) {
    if (isAdminArea) {
      return redirectTo("/");
    }
    return NextResponse.next();
  }

  const role = roleCookie as "admin" | undefined;

  // Usuario autenticado sin rol definido: no puede entrar a /admin
  if (!role) {
    if (isAdminArea) {
      return redirectTo("/login");
    }
    return NextResponse.next();
  }

  // Admin autenticado: puede navegar todo (público + /admin).
  // Antes se le redirigía a /admin fuera de rutas públicas, lo que impedía
  // probar la tienda (ej. blog → producto) estando logueado como admin.
  if (role === "admin") {
    return NextResponse.next();
  }

  // Default allow
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/blogs/:path*",
    "/cart/:path*",
    "/product-detail/:path*",
    "/products-by-category/:path*",
    "/search-results/:path*",
    "/order-confirmation/:path*",
    "/settings/:path*",
    "/admin/:path*",
  ],
};
