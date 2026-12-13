"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useUser } from "../context/UserContext";
import { useTracking } from "../lib/useAnalytics";
import { useToast } from "../context/ToastContext";
import { getCatalogPricing } from "../lib/pricing";
import { generateSlug } from "../lib/slug-utils";

// Misma clave que usa la página /productos para restaurar el scroll al volver
const SCROLL_KEY = "productosScrollPosition";

// Las fuentes se cargan UNA sola vez con <link> (antes: @import dentro de cada tarjeta)
const FONTS_ID = "pc-fonts";
const FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400;1,600&family=Barlow:wght@400;500;600;700&display=swap";

function ensureFonts() {
  if (typeof document === "undefined" || document.getElementById(FONTS_ID)) return;
  const link = document.createElement("link");
  link.id = FONTS_ID;
  link.rel = "stylesheet";
  link.href = FONTS_HREF;
  document.head.appendChild(link);
}

const cardStyles = `
  @keyframes pc-fadeIn {
    from { opacity: 0; transform: translateY(12px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  /* ── wrapper ── */
  .pc-link {
    display: block;
    width: 100%;
    height: 100%;
    text-decoration: none;
    animation: pc-fadeIn 0.4s ease both;
  }

  @media (prefers-reduced-motion: reduce) {
    .pc-link { animation: none; }
  }

  /* ── card ── */
  .pc-card {
    position: relative;
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background: var(--card);
    overflow: hidden;
    cursor: pointer;
    border: 1px solid var(--border);
    transition: border-color 0.25s, box-shadow 0.25s;
  }

  /* Hover solo en dispositivos con puntero real (no iPad/móvil) */
  @media (hover: hover) {
    .pc-card:hover {
      border-color: var(--color-blush);
      box-shadow: 0 8px 40px rgba(0,0,0,0.08);
      box-shadow: 0 8px 40px color-mix(in srgb, var(--color-blush) 14%, transparent);
    }

    .pc-card:hover .pc-img-wrap img {
      transform: scale(1.06) !important;
    }

    .pc-card:hover .pc-fav {
      opacity: 1;
      transform: scale(1);
    }

    .pc-btn-cart:hover:not(:disabled),
    .pc-btn-eye:hover {
      background: rgba(42,36,33,0.1);
      border-color: rgba(42,36,33,0.5);
    }
  }

  /* ── imagen ── */
  .pc-img-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 1 / 1;
    background: var(--galleryImgBg);
    overflow: hidden;
    flex-shrink: 0;
  }

  /* Respaldo Safari < 15 (sin aspect-ratio): evita que la imagen fill colapse */
  @supports not (aspect-ratio: 1 / 1) {
    .pc-img-wrap::before {
      content: "";
      display: block;
      padding-top: 100%;
    }
  }

  .pc-img-wrap img {
    object-fit: contain !important;
    padding: 0% !important;
    transition: transform 0.55s cubic-bezier(0.25,0.46,0.45,0.94) !important;
  }

  /* ── badge descuento ── */
  .pc-badge-discount {
    position: absolute;
    top: 10px;
    left: 10px;
    z-index: 10;
    background: var(--color-butter);
    color: var(--color-ink);
    font-family: 'Barlow', sans-serif;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    padding: 3px 8px;
    border-radius: 2px;
  }

  /* ── sin stock overlay ── */
  .pc-no-stock {
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    left: 0;
    z-index: 10;
    background: rgba(246,240,232,0.72);
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .pc-no-stock span {
    font-family: 'Barlow', sans-serif;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--color-ink-soft);
    background: var(--card);
    border: 1px solid var(--border);
    padding: 5px 12px;
    border-radius: 2px;
  }

  /* ── fav btn (sin backdrop-filter: es muy costoso en iPad) ── */
  .pc-fav {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 20;
    width: 30px;
    height: 30px;
    border-radius: 50%;
    border: none;
    background: rgba(255,255,255,0.92);
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    opacity: 0;
    transform: scale(0.85);
    transition: opacity 0.2s, transform 0.2s, background 0.2s;
  }

  .pc-fav.is-fav {
    opacity: 1;
    transform: scale(1);
    background: var(--color-blush);
    color: var(--color-ink);
  }

  /* En táctiles el favorito siempre visible (no hay hover) */
  @media (hover: none) {
    .pc-fav {
      opacity: 1;
      transform: scale(1);
    }
  }

  /* ── barra info inferior ── */
  .pc-info {
    background: var(--color-blush);
    color: var(--color-ink);
    padding: 10px 12px 12px;
    display: flex;
    flex-direction: column;
    gap: 3px;
    flex: 1;
  }

  @media (min-width: 640px) {
    .pc-info {
      padding: 14px 16px 16px;
    }
  }

  /* nombre — cursiva serif */
  .pc-name {
    font-family: 'Cormorant Garamond', serif;
    font-style: italic;
    font-weight: 600;
    font-size: 13px;
    line-height: 1.3;
    color: var(--color-ink);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    text-decoration: underline;
    text-underline-offset: 2px;
    text-decoration-thickness: 1px;
    text-decoration-color: rgba(42,36,33,0.35);
    min-height: 2.6em;
    max-height: 2.6em;
    margin: 0;
  }

  @media (min-width: 640px) {
    .pc-name {
      font-size: 15px;
    }
  }

  /* precio */
  .pc-prices {
    display: flex;
    align-items: baseline;
    gap: 6px;
    margin-top: 2px;
    flex-wrap: wrap;
  }

  .pc-price-final {
    font-family: 'Barlow', sans-serif;
    font-weight: 700;
    font-size: 13px;
    color: var(--color-ink);
    letter-spacing: 0.02em;
  }

  @media (min-width: 640px) {
    .pc-price-final {
      font-size: 15px;
    }
  }

  .pc-price-old {
    font-family: 'Barlow', sans-serif;
    font-weight: 400;
    font-size: 11px;
    color: rgba(42,36,33,0.35);
    text-decoration: line-through;
  }

  .pc-price-currency {
    font-size: 0.8em;
    font-weight: 400;
    opacity: 0.6;
  }

  /* ── botones acción ── */
  .pc-actions {
    display: flex;
    gap: 6px;
    margin-top: 8px;
  }

  .pc-btn-cart {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    height: 30px;
    border: 1px solid rgba(42,36,33,0.2);
    background: transparent;
    color: var(--color-ink);
    font-family: 'Barlow', sans-serif;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    border-radius: 2px;
    cursor: pointer;
    transition: background 0.2s, border-color 0.2s;
  }

  .pc-btn-cart:disabled {
    opacity: 0.3;
    cursor: not-allowed;
  }

  .pc-btn-cart.in-cart {
    border-color: var(--color-butter);
    color: var(--color-ink);
  }

  .pc-btn-eye {
    width: 30px;
    height: 30px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px solid rgba(42,36,33,0.2);
    background: transparent;
    color: var(--color-ink);
    border-radius: 2px;
    cursor: pointer;
    transition: background 0.2s, border-color 0.2s;
  }
`;

function ProductoCard({
  producto,
  onClick,
  showCart = false,
  showEye = true,
  onAddCart,
  onEye,
  showFav = false,
  isCompact = true,
  index = 0,
  imagePriority,
}: {
  producto?: any;
  onClick?: any;
  showCart?: boolean;
  showEye?: boolean;
  onAddCart?: any;
  onEye?: any;
  showFav?: boolean;
  index?: number;
  isCompact?: boolean;
  imagePriority?: boolean;
} = {}): React.JSX.Element | null {
  // ── Todos los hooks SIEMPRE antes de cualquier return (reglas de hooks) ──
  const {
    isLogged,
    isAdmin,
    favoritos,
    addFavorito,
    removeFavorito,
    carrito,
    addCarrito,
    removeCarrito,
  } = useUser();
  const router = useRouter();
  const pathname = usePathname();
  const { trackProductClick } = useTracking();
  const { showToast } = useToast();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    ensureFonts();
  }, []);

  if (!producto || !producto.id) return null;

  const isFav = favoritos?.some((p: any) => p.id === producto.id);
  const inCart = carrito?.some((p: any) => p.id === producto.id);

  const hasVariations = producto?.hasVariations || producto?.isCamiseta || false;
  const variationAttributeIds = producto?.variationAttributeIds || [];
  const stockVariants = producto?.stockVariants || [];

  // Las variaciones fijas no tienen stock propio: si no hay variantes con
  // stock (stockVariants vacío) se usa el stock general del producto.
  const totalStock =
    stockVariants.length > 0
      ? stockVariants.reduce((sum: number, v: any) => sum + (v?.cantidad || 0), 0) || 0
      : producto?.stock ?? 0;
  const sinStock = totalStock === 0;

  const { basePrice, discount, hasDiscount, fakeOldPrice, finalPrice } =
    getCatalogPricing(producto);

  // usePathname funciona igual en servidor y cliente (evita error de hidratación)
  const inAdmin = Boolean(pathname?.startsWith("/admin")) || Boolean(isAdmin);
  // Usar slug si existe, si no generar desde nombre, si no usar ID
  const slug = producto.slug || (producto.nombre ? generateSlug(producto.nombre) : producto.id);
  const detailUrl = `${inAdmin ? "/admin" : ""}/product-detail/${slug}`;

  // Descripción corta para contexto semántico (SEO) — sin markdown ni nombre duplicado
  const descText = (() => {
    const raw = (producto.descripcion || "")
      .replace(/[#*_`>\[\]()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!raw) return "";
    const escaped = (producto.nombre || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const sinNombre = raw.replace(new RegExp(`^${escaped}\\s*[—–-]\\s*`, "i"), "");
    const text = sinNombre || raw;
    return text.length > 95 ? text.slice(0, 95).replace(/\s+\S*$/, "") + "…" : text;
  })();

  const imageSrc = imgFailed ? "/logoME.png" : producto.imagenes?.[0] || "/no-image.png";

  const saveScroll = () => {
    try {
      if (pathname?.startsWith("/productos")) {
        window.sessionStorage.setItem(SCROLL_KEY, String(window.scrollY));
      }
    } catch {
      /* Safari privado: se ignora */
    }
  };

  const track = () => {
    try {
      Promise.resolve(trackProductClick?.()).catch(console.error);
    } catch (err) {
      console.error(err);
    }
  };

  // IMPORTANTE: no se hace stopPropagation aquí. Si se detiene, el <Link> no
  // navega del lado del cliente y el navegador recarga toda la página.
  const handleCardClick = () => {
    saveScroll();
    track();
  };

  const handleFav = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    isFav ? removeFavorito(producto.id) : addFavorito(producto);
  };

  const handleCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (sinStock) return;

    if (hasVariations && variationAttributeIds.length > 0) {
      showToast("Selecciona las opciones en el detalle del producto", "info");
      saveScroll();
      router.push(detailUrl);
      return;
    }

    if (onAddCart) {
      onAddCart({
        ...producto,
        precioBase: basePrice,
        precioUnitario: finalPrice,
        descuento: hasDiscount ? discount : 0,
      });
      showToast("Añadido al carrito", "success");
      return;
    }

    if (inCart) {
      removeCarrito(producto.id);
      showToast("Eliminado del carrito", "info");
    } else {
      addCarrito({
        ...producto,
        cantidad: 1,
        precioBase: basePrice,
        precioUnitario: finalPrice,
        descuento: hasDiscount ? discount : 0,
      });
      showToast(`${producto.nombre} añadido al carrito`, "success");
    }
  };

  const handleEye = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (onEye) {
      onEye(producto);
      return;
    }
    // Antes solo registraba el clic y no navegaba (preventDefault anulaba el Link)
    saveScroll();
    track();
    router.push(detailUrl);
  };

  return (
    <>
      <style>{cardStyles}</style>
      <Link
        href={detailUrl}
        prefetch={false} // evita decenas de prefetch simultáneos (pesado en iPad)
        className="pc-link"
        style={{ animationDelay: `${Math.min(index, 8) * 60}ms` }}
      >
        <div className="pc-card" onClick={onClick || handleCardClick}>
          {/* ── IMAGEN ── */}
          <div className="pc-img-wrap">
            <Image
              src={imageSrc}
              alt={producto.nombre || "Producto"}
              fill
              sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
              className="object-contain"
              priority={imagePriority ?? index < 4}
              onError={() => {
                if (!imgFailed) setImgFailed(true);
              }}
            />

            {/* Badge descuento */}
            {hasDiscount && <div className="pc-badge-discount">-{discount}%</div>}

            {/* Sin stock */}
            {sinStock && (
              <div className="pc-no-stock">
                <span>Sin stock</span>
              </div>
            )}

            {/* Favorito */}
            {isLogged && (
              <button
                type="button"
                onClick={handleFav}
                className={`pc-fav${isFav ? " is-fav" : ""}`}
                title={isFav ? "Quitar de favoritos" : "Añadir a favoritos"}
                aria-label={isFav ? "Quitar de favoritos" : "Añadir a favoritos"}
              >
                <span className="material-icons-round" style={{ fontSize: 15 }}>
                  {isFav ? "favorite" : "favorite_border"}
                </span>
              </button>
            )}
          </div>

          {/* ── INFO ── */}
          <div className="pc-info">
            <p className="pc-name">{producto.nombre}</p>
            {descText && <span className="sr-only">{descText}</span>}

            <div className="pc-prices">
              {hasDiscount && (
                <span className="pc-price-old">${fakeOldPrice?.toFixed(2)}</span>
              )}
              <span className="pc-price-final">
                ${finalPrice.toFixed(2)} <span className="pc-price-currency">USD</span>
              </span>
            </div>

            {(showCart || showEye) && (
              <div className="pc-actions">
                {showCart && (
                  <button
                    type="button"
                    onClick={handleCart}
                    disabled={sinStock}
                    className={`pc-btn-cart${inCart ? " in-cart" : ""}`}
                  >
                    <span className="material-icons-round" style={{ fontSize: 13 }}>
                      {inCart ? "remove_shopping_cart" : "add_shopping_cart"}
                    </span>
                    {inCart ? "Quitar" : "Añadir"}
                  </button>
                )}
                {showEye && (
                  <button
                    type="button"
                    onClick={handleEye}
                    className="pc-btn-eye"
                    title="Ver detalle"
                    aria-label="Ver detalle"
                  >
                    <span className="material-icons-round" style={{ fontSize: 15 }}>
                      visibility
                    </span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </Link>
    </>
  );
}

export default React.memo(ProductoCard);