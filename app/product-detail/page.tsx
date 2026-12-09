"use client";

import { obtenerProductoPorId, obtenerProductosPorCategoria, obtenerProductosPorSubcategoria, obtenerProductosPorSubsubcategoria, type MultiPrecio, type VariacionFijaPrecioMap } from "../lib/productos-db";
import { obtenerAtributos } from "../lib/atributos-db";
import { Loading3DIcon } from "../components/Loading3DIcon";
import ProductoCard from "../components/ProductoCard";
import RelatedProductsCarousel from "../components/RelatedProductsCarousel";
import VariationsManager from "../components/VariationsManager";
import VariationSelector from "../components/VariationSelector";
import React, { useState, useEffect } from "react";
import { useUser } from "../context/UserContext";
import { useToast } from "../context/ToastContext";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import BottomBarPublic from "../components/BottomBarPublic";
import dynamic from "next/dynamic";
import { getCartItemKey } from "../context/userLocalStorage";
import { getCatalogPricing } from "../lib/pricing";

const Markdown = dynamic(() => import("../components/Markdown"), { ssr: false });

export default function ProductDetailPage({ params }) {
  const [relacionados, setRelacionados] = useState([]);
  const [producto, setProducto] = useState(null);
  const [imgIdx, setImgIdx] = useState(0);
  const [mainImage, setMainImage] = useState<string | null>(null); // Imagen principal (puede ser de variación)
  const [cantidad, setCantidad] = useState(1);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"caracteristicas" | null>("caracteristicas");
  const [selectedVariations, setSelectedVariations] = useState<Record<string, string>>({});
  const variationStorageKey = `product_variations_${producto?.id}`;
  const [currentStock, setCurrentStock] = useState(0);
  const [atributos, setAtributos] = useState<Record<string, string>>({}); // Mapeo de ID -> nombre
  const [atributosData, setAtributosData] = useState<any[]>([]); // Datos completos de atributos con precios
  const [personalizacionValues, setPersonalizacionValues] = useState<Record<string, string>>({});
  const [selectedPrecioId, setSelectedPrecioId] = useState<string>(""); // ID del tipo de precio seleccionado
  const [lastLoadedId, setLastLoadedId] = useState<string | null>(null); // Para evitar recargas duplicadas

  const {
    isLogged, user, isAdmin,
    favoritos, addFavorito, removeFavorito,
    carrito, addCarrito, removeCarrito,
  } = useUser();

  const { showToast } = useToast();

  const searchParams = useSearchParams();

  const variantAttrValue = (v: any): string =>
    typeof v === "object" && v !== null ? String(v.nombre ?? "") : String(v ?? "");

  // Actualizar imagen principal cuando cambia la variación seleccionada
  useEffect(() => {
    if (!producto?.stockVariants) {
      setMainImage(null);
      return;
    }

    const variationAttributeIds = producto?.variationAttributeIds || [];
    const hasStockAttrs = variationAttributeIds.length > 0;

    if (!hasStockAttrs) {
      setMainImage(null);
      return;
    }

    const matchingVariant = producto.stockVariants.find((variant: any) => {
      if (!variant.attributes) return false;
      return variationAttributeIds.every(
        (attrId) => variantAttrValue(variant.attributes[attrId]) === selectedVariations[attrId]
      );
    });

    if (matchingVariant?.imagenIndice !== undefined && matchingVariant.imagenIndice !== null && producto.imagenes?.[matchingVariant.imagenIndice]) {
      setMainImage(producto.imagenes[matchingVariant.imagenIndice]);
    } else {
      setMainImage(null);
    }
  }, [selectedVariations, producto?.stockVariants, producto?.variationAttributeIds, producto?.imagenes]);

  // Cargar atributos disponibles
  useEffect(() => {
    obtenerAtributos()
      .then((attrs) => {
        const mapping: Record<string, string> = {};
        // Normalizar valores al nuevo formato
        const normalized = attrs.map(attr => ({
          ...attr,
          valores: (attr.valores || []).map((v: any) => {
            if (typeof v === 'string') {
              return { nombre: v };
            }
            // Eliminar precio si es undefined
            const normalized: any = { nombre: v.nombre };
            if (v.precio !== undefined && v.precio !== null) {
              normalized.precio = v.precio;
            }
            return normalized;
          })
        }));

        normalized.forEach((attr: any) => {
          mapping[attr.id] = attr.nombre;
        });
        setAtributos(mapping);
        setAtributosData(normalized);
      })
      .catch((err) => console.error("Error cargando atributos:", err));
  }, []);



  useEffect(() => {
    if (!producto?.id) return;

    try {
      const saved = localStorage.getItem(variationStorageKey);

      if (saved) {
        const parsed = JSON.parse(saved);

        setSelectedVariations(parsed);
      }
    } catch (err) {
      console.error("Error cargando variaciones guardadas:", err);
    }
  }, [producto?.id]);



  useEffect(() => {
  if (!producto?.id) return;

  try {
    localStorage.setItem(
      variationStorageKey,
      JSON.stringify(selectedVariations)
    );
  } catch (err) {
    console.error("Error guardando variaciones:", err);
  }
}, [selectedVariations, producto?.id]);

  // Seleccionar por defecto el primer tipo de precio cuando el producto tiene multiprecios
  useEffect(() => {
    if (!producto?.multiPrecios || producto.multiPrecios.length === 0) {
      setSelectedPrecioId("");
      return;
    }

    // Si no hay un precio seleccionado, seleccionar el primero
    if (!selectedPrecioId) {
      setSelectedPrecioId(producto.multiPrecios[0].id);
    }
  }, [producto?.multiPrecios, selectedPrecioId]);

  // Limpiar variaciones cuando cambia el tipo de precio seleccionado
  useEffect(() => {
    if (!selectedPrecioId || !producto?.variacionFijaPrecioMap) {
      return;
    }

    const variacionFijaPrecioMap = producto.variacionFijaPrecioMap;
    const allVariationIds = [...(producto?.variationAttributeIds || []), ...(producto?.fixedVariationAttributeIds || [])];

    // Para cada atributo, verificar si la selección actual sigue siendo válida
    const newSelections = { ...selectedVariations };
    let hasChanges = false;

    allVariationIds.forEach((attrId: string) => {
      const valorSeleccionado = selectedVariations[attrId];
      if (!valorSeleccionado) return;

      const mapKey = `${attrId}:${valorSeleccionado}`;
      const precioTipoId = variacionFijaPrecioMap[mapKey];

      // Si la variación no aplica al tipo de precio seleccionado, limpiarla
      if (precioTipoId && precioTipoId !== "todos" && precioTipoId !== selectedPrecioId) {
        delete newSelections[attrId];
        hasChanges = true;
      }
    });

    if (hasChanges) {
      setSelectedVariations(newSelections);
      setCantidad(1);
    }
  }, [selectedPrecioId, producto?.variacionFijaPrecioMap, producto?.variationAttributeIds, producto?.fixedVariationAttributeIds]);



  useEffect(() => {
    async function fetchProducto() {
      const id = params?.id || searchParams.get("id");
      
      // Evitar recargar si es el mismo producto (problema al regresar en el historial)
      if (id === lastLoadedId && producto) {
        return;
      }
      
      setLoading(true);
      if (!id) { setProducto(null); setRelacionados([]); setLoading(false); return; }
      
      // Cargar producto principal
      const prod = await obtenerProductoPorId(id);
      setProducto(prod);
      setLastLoadedId(id); // Guardar el ID cargado
      
      // Cargar relacionados después de tener el producto
      if (prod) {
        let rel = [];
        console.log("[RELACIONADOS] subsubcategoria:", prod.subsubcategoria, "subcategoria:", prod.subcategoria, "categoria:", prod.categoria);
        
        // Intentar subsubcategoria primero
        if (prod.subsubcategoria) {
          rel = await obtenerProductosPorSubsubcategoria(prod.subsubcategoria, prod.id, 10);
          console.log("[RELACIONADOS] encontrados por subsubcategoria:", rel);
        }
        
        // Fallback a subcategoria si no hay resultados
        if ((!rel || rel.length === 0) && prod.subcategoria) {
          rel = await obtenerProductosPorSubcategoria(prod.subcategoria, prod.id, 10);
          console.log("[RELACIONADOS] encontrados por subcategoria:", rel);
        }
        
        // Fallback a categoria si aún no hay resultados
        if ((!rel || rel.length === 0) && prod.categoria) {
          rel = await obtenerProductosPorCategoria(prod.categoria, prod.id, 10);
          console.log("[RELACIONADOS] encontrados por categoria:", rel);
        }
        
        setRelacionados(rel);
      } else {
        setRelacionados([]);
      }
      
      setLoading(false);
    }
    fetchProducto();
    // eslint-disable-next-line
  }, [params?.id, searchParams]);



  // ── Loading skeleton ─────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center mt-2">
        <Loading3DIcon />
        <span className="mt-4 text-slate-400 dark:text-white/30 text-sm">Cargando producto...</span>
      </div>
    );
  }

  if (!producto) {
    return (
      <div className="min-h-screen bg-[var(--bg)] flex flex-col items-center justify-center mt-2 gap-3">
        <span className="material-icons-round text-5xl text-slate-200 dark:text-white/10">inventory_2</span>
        <p className="text-slate-400 dark:text-white/30 font-medium">Producto no encontrado</p>
      </div>
    );
  }

  // ── Derivados ────────────────────────────────────────────────────────────
  const hasVariations = producto?.hasVariations || producto?.isCamiseta || false;
  const variationAttributeIds = producto?.variationAttributeIds || [];
  const fixedAttributeIds = producto?.fixedVariationAttributeIds || [];
  const stockVariants = producto?.stockVariants || [];
  const hasStockAttrs = variationAttributeIds.length > 0;
  const hasFixedAttrs = fixedAttributeIds.length > 0;
  const hasAnyVariations = hasVariations && (hasStockAttrs || hasFixedAttrs);
  const allVariationIds = [...variationAttributeIds, ...fixedAttributeIds];

  // Calcular maxCantidad basado en currentStock (que es actualizado por VariationsManager)
  // Las variaciones fijas no tienen stock propio: usan el stock general o el de la variante normal
  const maxCantidad = hasStockAttrs ? currentStock : (producto?.stock || 0);
  
  const isFav = favoritos?.some((p) => p.id === producto?.id);
  
  // Generar cartKey basado en variaciones seleccionadas
  const generateCartKey = () => {
    if (!hasAnyVariations) return producto.id;
    if (allVariationIds.length === 0) return producto.id;

    // Verificar que todas las variaciones estén seleccionadas
    const allSelected = allVariationIds.every(attrId => selectedVariations[attrId]);
    if (!allSelected) return null;

    // Generar key con valores de variaciones
    const values = allVariationIds.map(attrId => selectedVariations[attrId]).join(":");
    return `${producto.id}:${values}`;
  };
  
  const currentCartKey = generateCartKey();
  const inCart = currentCartKey ? carrito?.some((p) => getCartItemKey(p) === currentCartKey) : false;
  
  // Detectar si es un producto de ensambles (subcategoría 1775935523162)
  const isEnsamblesProduct = producto.subcategoria === "1775935523162";
  const imageContainerWidthClass = isEnsamblesProduct ? "md:w-[60%]" : "md:w-[44%]";

  // Obtener precio base del producto (sin variaciones)
  // Si el producto tiene multiprecios, usar el precio del tipo seleccionado
  const basePrice = (() => {
    if (producto?.multiPrecios && producto.multiPrecios.length > 0 && selectedPrecioId) {
      const selectedPrecio = producto.multiPrecios.find((mp: MultiPrecio) => mp.id === selectedPrecioId);
      if (selectedPrecio) {
        return selectedPrecio.precio;
      }
    }
    return Number(producto?.precio || 0);
  })();

  // Calcular precio extra de variaciones seleccionadas
  const variationPriceExtra = (() => {
    if (!hasAnyVariations) return 0;
    if (allVariationIds.length === 0) return 0;

    // Verificar que todas las variaciones estén seleccionadas
    const allSelected = allVariationIds.every(attrId => selectedVariations[attrId]);
    if (!allSelected) return 0;

    let precioExtra = 0;

    allVariationIds.forEach(attrId => {
      const valorSeleccionado = selectedVariations[attrId];
      if (!valorSeleccionado) return;

      const attr = atributosData.find((a: any) => a.id === attrId);
      if (!attr) return;

      const valor = attr.valores?.find((v: any) => v.nombre === valorSeleccionado);
      if (valor?.precio !== undefined && valor.precio !== null && valor.precio > 0) {
        precioExtra += valor.precio;
      }
    });

    return precioExtra;
  })();

  // Calcular precio total (base + extra de variaciones)
  const totalPrice = basePrice + variationPriceExtra;

  const { discount, hasDiscount, fakeOldPrice, finalPrice } = getCatalogPricing({
    ...producto,
    precio: totalPrice,
  });

  // Función para encontrar la imagen de la variante seleccionada
  const getVariationImage = (): string | undefined => {
    if (!hasStockAttrs || !producto?.stockVariants) return undefined;

    const matchingVariant = producto.stockVariants.find((variant: any) => {
      if (!variant.attributes) return false;
      return variationAttributeIds.every(
        (attrId) => variantAttrValue(variant.attributes[attrId]) === selectedVariations[attrId]
      );
    });

    if (matchingVariant?.imagenIndice !== undefined && matchingVariant.imagenIndice !== null && producto.imagenes?.[matchingVariant.imagenIndice]) {
      return producto.imagenes[matchingVariant.imagenIndice];
    }

    return undefined;
  };

  const handleAddCart = () => {
    // Validar variaciones si el producto las tiene
    if (hasAnyVariations && allVariationIds.length > 0) {
      const allSelected = allVariationIds.every(attrId => selectedVariations[attrId]);
      if (!allSelected) {
        showToast("Por favor selecciona todas las opciones", "error");
        return;
      }
    }

    // Validar campos de personalización si el producto es personalizado
    if ((producto as any)?.personalizado && (producto as any)?.camposPersonalizacion) {
      const camposPersonalizacion = (producto as any).camposPersonalizacion;
      const camposRequeridos = camposPersonalizacion.filter((campo: any) => campo.requerido !== false);
      const camposFaltantes = camposRequeridos.filter((campo: any) => !personalizacionValues[campo.id] || personalizacionValues[campo.id].trim() === "");

      if (camposFaltantes.length > 0) {
        showToast("Por favor completa los campos requeridos de personalización", "error");
        return;
      }
    }

    if (inCart && currentCartKey) {
      removeCarrito(currentCartKey);
      showToast("Eliminado del carrito", "info");
    } else if (currentCartKey) {
      const matchingVariant = hasStockAttrs && producto?.stockVariants?.find((variant: any) => {
        if (!variant.attributes) return false;
        return variationAttributeIds.every(
          (attrId) => variantAttrValue(variant.attributes[attrId]) === selectedVariations[attrId]
        );
      });

      const cartItem = {
        ...producto,
        cantidad,
        precioBase: basePrice,
        precioVariaciones: variationPriceExtra,
        precioUnitario: finalPrice,
        stock: maxCantidad,
        ...(hasAnyVariations && { selectedVariations, variationAttributeIds, fixedVariationAttributeIds: hasFixedAttrs ? fixedAttributeIds : undefined }),
        ...(producto as any)?.personalizado && { personalizacionValues },
        ...(matchingVariant?.imagenIndice !== undefined && { imagenIndiceVariacion: matchingVariant.imagenIndice }),
        ...(selectedPrecioId && {
          selectedPrecioId,
          selectedPrecioNombre: producto.multiPrecios?.find((mp: MultiPrecio) => mp.id === selectedPrecioId)?.nombre
        }),
        cartKey: currentCartKey,
      };
      addCarrito(cartItem);
      showToast(`${producto.nombre} añadido al carrito`, "success");
    }
  };
  const handleFav = () => {
    isFav ? removeFavorito(producto.id) : addFavorito(producto);
  };

  const parseDesc = (text: string) => {
    if (!text) return [];
    const lines = text.split(/\r?\n/);
    const items: { text: string; sub: string[] }[] = [];
    let current: string | null = null;
    let sub: string[] = [];
    lines.forEach((line) => {
      const l = line.trim();
      if (!l) return;
      if (l.startsWith("»")) {
        if (current !== null) { items.push({ text: current, sub }); sub = []; }
        current = l.replace(/^»+/, "").trim();
      } else if (l.startsWith("–")) {
        sub.push(l.replace(/^–+/, "").trim());
      } else {
        if (sub.length > 0) sub[sub.length - 1] += " " + l;
        else if (current !== null) current += " " + l;
      }
    });
    if (current !== null) items.push({ text: current, sub });
    return items;
  };

  const descItems = parseDesc((producto as any).descripcion || "");
  const rawDescripcion = (producto as any).descripcion || "";

  // Función para convertir texto entre comillas dobles a negrita
  const formatWithBoldQuotes = (text: string) => {
    if (!text) return "";
    // Reemplaza "texto" por **texto** (formato markdown)
    return text.replace(/"([^"]+)"/g, '**$1**');
  };

  // Convertir características a array si es string con saltos de línea
  const caracteristicasArray = (() => {
    if (!producto.caracteristicas) return [];

    // Si es array, usar tal cual
    if (Array.isArray(producto.caracteristicas)) {
      return producto.caracteristicas;
    }

    // Si es string, dividir por saltos de línea
    if (typeof producto.caracteristicas === 'string') {
      const text = producto.caracteristicas.trim();
      if (!text) return [];

      // Dividir por saltos de línea (\n, \r\n, o \r)
      const lines = text.split(/\r?\n|\r/).filter(c => c.trim());
      return lines;
    }

    return [];
  })();

  const hasCaracteristicas = caracteristicasArray.length > 0;

  const handleTabToggle = (tab: "caracteristicas") => {
    setActiveTab((prev) => (prev === tab ? null : tab));
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)] transition-colors">
      <BottomBarPublic/>

      {/* Botón "Mira más productos" */}
      <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-3">
        <Link
          href={isAdmin ? "/admin/productos" : "/productos"}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-medium transition-all hover:scale-105"
          style={{
            background: "var(--card)",
            color: "var(--text)",
            border: "1px solid var(--border)"
          }}
        >
          <span className="material-icons-round text-[18px]">arrow_back</span>
          Mira más productos
        </Link>
      </div>

      <div className="max-w-5xl mx-auto w-full px-3 sm:px-6 py-0 sm:py-1">
        <div className="flex flex-col md:flex-row gap-3 lg:gap-6">

          {/* ══ GALERÍA + TABS ══════════════════════════════════════ */}
          <div className={`w-full ${imageContainerWidthClass} flex flex-col gap-1`}>

            {/* Imagen principal */}
            <div className="relative aspect-square rounded-2xl overflow-hidden bg-[var(--card)] border border-[var(--border)]">
              {hasDiscount && (
                <span className="absolute top-3 left-3 z-10 bg-[var(--secondary)] text-[var(--secondaryForeground)] text-xs font-bold px-2 py-0.5 rounded-full">
                  -{discount}%
                </span>
              )}
              <img
                src={mainImage || producto.imagenes[imgIdx]}
                alt={producto.nombre}
                className="w-full h-full object-contain p-5"
              />
              {!mainImage && producto.imagenes.length > 1 && imgIdx > 0 && (
                <button
                  onClick={() => setImgIdx(imgIdx - 1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[var(--card)] border border-[var(--border)] shadow flex items-center justify-center hover:scale-105 transition-transform"
                >
                  <span className="material-icons-round text-slate-600 dark:text-white/70 text-lg">chevron_left</span>
                </button>
              )}
              {!mainImage && producto.imagenes.length > 1 && imgIdx < producto.imagenes.length - 1 && (
                <button
                  onClick={() => setImgIdx(imgIdx + 1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[var(--card)] border border-[var(--border)] shadow flex items-center justify-center hover:scale-105 transition-transform"
                >
                  <span className="material-icons-round text-slate-600 dark:text-white/70 text-lg">chevron_right</span>
                </button>
              )}
            </div>

            {/* Miniaturas */}
            {(producto.imagenes.length > 1 || mainImage) && (
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                {mainImage && (
                  <button
                    onClick={() => {}}
                    className={`flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all bg-[var(--bgSecondary)] border-slate-400 dark:border-white/30 scale-105`}
                  >
                    <img src={mainImage} alt="Variación" className="w-full h-full object-contain p-1.5" />
                  </button>
                )}
                {producto.imagenes.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setImgIdx(idx);
                      setMainImage(null);
                    }}
                    className={`flex-shrink-0 w-16 h-16 rounded-xl overflow-hidden border-2 transition-all bg-[var(--bgSecondary)] ${
                      !mainImage && imgIdx === idx
                        ? "border-slate-400 dark:border-white/30 scale-105"
                        : "border-transparent opacity-50 hover:opacity-80"
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-contain p-1.5" />
                  </button>
                ))}
              </div>
            )}

            {/* ── TABS: Características — solo desktop ───── */}
            <div className="hidden md:flex mt-0 flex-col gap-0 py-18">
              {/* Botones tab */}
              <div className="flex rounded-xl overflow-hidden border border-slate-200 dark:border-white/[0.08]">
                {hasCaracteristicas && (
                  <button
                    onClick={() => handleTabToggle("caracteristicas")}
                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-all ${
                      activeTab === "caracteristicas"
                            ? "bg-[var(--primary)] text-[var(--primaryForeground)]"
                            : "bg-[var(--card)] text-[var(--text)] hover:bg-[var(--bgSecondary)]"
                    }`}
                  >
                    <span className="material-icons-round text-[16px]">list_alt</span>
                    Características
                  </button>
                )}
              </div>

              {/* Panel de contenido del tab activo */}
              {activeTab && (
                <div className="border border-t-0 border-[var(--border)] rounded-b-xl px-4 py-2 bg-[var(--bgSecondary)]">

                  {/* Panel: Características */}
                  {activeTab === "caracteristicas" && hasCaracteristicas && (
                    <ul className="space-y-1">
                      {caracteristicasArray.map((c, idx) => (
                        <li key={idx} className="flex items-start gap-2.5 text-sm text-black/80 dark:text-white/80">
                          <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-white/20 mt-2 flex-shrink-0" />
                          <div className="flex-1 block">
                            <Markdown>{formatWithBoldQuotes(c)}</Markdown>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}

                </div>
              )}
            </div>
            {/* ── FIN TABS ─────────────────────────────────────────── */}

          </div>

          {/* ══ INFO ════════════════════════════════════════════════ */}
          <div className="flex-1 flex flex-col gap-1 min-w-0">

            {/* Nombre + SKU */}
            <div>
              <h1
                className="text-2xl sm:text-3xl font-bold leading-tight text-slate-800 dark:text-white break-words max-w-full whitespace-pre-line"
                style={{ wordBreak: "break-word", maxWidth: "100%" }}
                title={producto.nombre}
              >
                {producto.nombre}
              </h1>
              <p className="text-xs text-slate-400 dark:text-white/20 mt-1.5">
                SKU: {producto.sku || producto.id}
              </p>
            </div>

            <div className="flex items-baseline gap-3 flex-wrap">
              {hasDiscount && finalPrice !== 0 && (
                <span className="text-sm text-slate-400 dark:text-white/20 line-through">
                  ${fakeOldPrice?.toFixed(2)}
                </span>
              )}
              <span className="text-3xl font-extrabold text-slate-800 dark:text-white">
                {finalPrice === 0 ? "Consulte el precio" : `$${finalPrice.toFixed(2)}`}
              </span>
              {hasDiscount && finalPrice !== 0 && (
                <span className="text-xs font-semibold text-red-500 bg-red-50 dark:bg-red-400/10 px-2 py-0.5 rounded-full">
                  {discount}% OFF
                </span>
              )}
            </div>

            <div className="h-px bg-slate-100 dark:bg-white/[0.06]" />

            {/* Stock */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 dark:text-white/30 font-medium">Disponibilidad:</span>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                hasAnyVariations && allVariationIds.length > 0 && !allVariationIds.every(attrId => selectedVariations[attrId])
                  ? "bg-blue-50 dark:bg-blue-400/10 text-blue-600 dark:text-blue-400"
                  : maxCantidad > 0
                  ? "bg-green-50 dark:bg-green-400/10 text-green-700 dark:text-green-400"
                  : "bg-red-50 dark:bg-red-400/10 text-red-600 dark:text-red-400"
              }`}>
                {hasAnyVariations && allVariationIds.length > 0 && !allVariationIds.every(attrId => selectedVariations[attrId])
                  ? "Selecciona opciones para ver stock"
                  : maxCantidad > 0
                  ? `${maxCantidad} en stock`
                  : "Sin stock"}
              </span>
            </div>

            {/* Selector de tipos de precio (multiprecios) */}
            {producto?.multiPrecios && producto.multiPrecios.length > 0 && (
              <div className="space-y-4 border-t border-slate-100 dark:border-white/6 pt-4">
                <VariationSelector
                  label="Tipo de precio"
                  options={producto.multiPrecios.map((mp: MultiPrecio) => mp.nombre)}
                  selectedValue={selectedPrecioId ? producto.multiPrecios.find((mp: MultiPrecio) => mp.id === selectedPrecioId)?.nombre || "" : ""}
                  onSelect={(value) => {
                    const selectedPrecio = producto.multiPrecios.find((mp: MultiPrecio) => mp.nombre === value);
                    if (selectedPrecio) {
                      setSelectedPrecioId(selectedPrecio.id);
                      setCantidad(1);
                    }
                  }}
                />
              </div>
            )}

            {/* Selectors de variaciones */}
            {hasVariations && variationAttributeIds.length > 0 && (
              <VariationsManager
                stockVariants={stockVariants}
                variationAttributeIds={variationAttributeIds}
                attributeNames={atributos}
                attributesData={atributosData}
                selectedVariations={selectedVariations}
                onVariationChange={(attrId, value) => {
                  setSelectedVariations(prev => {
                    const updated = {
                      ...prev,
                      [attrId]: value
                    };

                    return updated;
                  });

                  setCantidad(1);
                }}
                onStockChange={setCurrentStock}
                variacionFijaPrecioMap={(producto as any)?.variacionFijaPrecioMap || {}}
                selectedPrecioId={selectedPrecioId}
                multiPrecios={producto?.multiPrecios || []}
              />
            )}

            {/* Selectores de variaciones fijas (debajo de las normales, sin stock propio) */}
            {hasFixedAttrs && (
              <div className="space-y-4 border-t border-slate-100 dark:border-white/6 pt-4">
                {fixedAttributeIds.map((attrId) => {
                  const attr = atributosData.find((a: any) => a.id === attrId);
                  const variacionFijaPrecioMap = (producto as any)?.variacionFijaPrecioMap || {};

                  // Filtrar opciones según el tipo de precio seleccionado
                  const options = (attr?.valores || [])
                    .map((v: any) => {
                      const valorNombre = typeof v === "string" ? v : v.nombre;
                      const mapKey = `${attrId}:${valorNombre}`;
                      const precioTipoId = variacionFijaPrecioMap[mapKey];

                      // Si hay multiprecios y hay un tipo seleccionado, filtrar
                      if (producto?.multiPrecios && producto.multiPrecios.length > 0 && selectedPrecioId) {
                        // Si el valor está configurado en el mapa
                        if (precioTipoId) {
                          // Mostrar solo si es "todos" o coincide con el tipo seleccionado
                          if (precioTipoId !== "todos" && precioTipoId !== selectedPrecioId) {
                            return null;
                          }
                        }
                        // Si NO está configurado en el mapa, mostrar para todos (comportamiento por defecto)
                      }

                      return valorNombre;
                    })
                    .filter((opt: any) => opt !== null);

                  // Si no hay opciones después del filtrado, no mostrar el selector
                  if (options.length === 0) {
                    return null;
                  }

                  return (
                    <VariationSelector
                      key={attrId}
                      label={attr?.nombre || attrId}
                      options={options}
                      selectedValue={selectedVariations[attrId] || ""}
                      onSelect={(value) => {
                        setSelectedVariations((prev) => ({ ...prev, [attrId]: value }));
                        setCantidad(1);
                      }}
                    />
                  );
                })}
              </div>
            )}

            {/* Desglose de precios de variaciones */}
            {hasAnyVariations && allVariationIds.length > 0 && (
              <div className="mt-4 space-y-2">
                {variationPriceExtra > 0 && (
                  <div className="text-sm md:text-base text-slate-600 dark:text-white/50 space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span>Precio base:</span>
                      <span className="font-semibold">{basePrice === 0 ? "Consulte el precio" : `$${basePrice.toFixed(2)}`}</span>
                    </div>
                    {allVariationIds.map(attrId => {
                      const valorSeleccionado = selectedVariations[attrId];
                      if (!valorSeleccionado) return null;

                      const attr = atributosData.find((a: any) => a.id === attrId);
                      if (!attr) return null;

                      const valor = attr.valores?.find((v: any) => v.nombre === valorSeleccionado);
                      if (!valor?.precio || valor.precio <= 0) return null;

                      return (
                        <div key={attrId} className="flex justify-between gap-2">
                          <span className="truncate">+ {attr.nombre}: {valorSeleccionado}</span>
                          <span className="font-semibold whitespace-nowrap">+$ {valor.precio.toFixed(2)}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Línea horizontal */}
                <div className="h-px bg-slate-200 dark:bg-white/10 my-3" />

                {/* Precio total */}
                <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-3">
                  <span className="text-sm md:text-base font-semibold text-slate-700 dark:text-white/80">Precio total:</span>
                  <div className="flex items-baseline gap-2 flex-wrap">
                    {hasDiscount && finalPrice !== 0 && (
                      <span className="text-xs md:text-sm text-slate-400 dark:text-white/20 line-through">
                        ${fakeOldPrice?.toFixed(2)}
                      </span>
                    )}
                    <span className="text-3xl md:text-4xl font-extrabold text-slate-800 dark:text-white">
                      {finalPrice === 0 ? "Consulte el precio" : `$${finalPrice.toFixed(2)}`}
                    </span>
                    {hasDiscount && finalPrice !== 0 && (
                      <span className="text-xs md:text-sm font-semibold text-red-500 bg-red-50 dark:bg-red-400/10 px-2 md:px-3 py-0.5 md:py-1 rounded-full">
                        {discount}% OFF
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Campos de personalización */}
            {(producto as any)?.personalizado && (producto as any)?.camposPersonalizacion && (producto as any).camposPersonalizacion.length > 0 && (
              <div className="mt-6 rounded-xl border p-4" style={{ borderColor: "var(--border)", background: "var(--bgSecondary)" }}>
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: "#92400e" }}>
                  <span className="material-icons-round text-base">auto_awesome</span>
                  Personalización
                </h3>
                <div className="space-y-3">
                  {(producto as any).camposPersonalizacion.map((campo: any) => (
                    <div key={campo.id}>
                      <label className="block text-xs font-medium mb-1" style={{ color: "var(--text)" }}>
                        {campo.nombre}
                        {campo.requerido !== false && <span className="text-red-500 ml-1">*</span>}
                      </label>
                      {campo.tipo === "texto" ? (
                        <input
                          type="text"
                          value={personalizacionValues[campo.id] || ""}
                          onChange={(e) => setPersonalizacionValues(prev => ({ ...prev, [campo.id]: e.target.value }))}
                          placeholder={`Ingresa ${campo.nombre.toLowerCase()}`}
                          className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
                          style={{ borderColor: "var(--border)", background: "var(--background)", color: "var(--text)" }}
                        />
                      ) : campo.tipo === "numero" ? (
                        <input
                          type="number"
                          value={personalizacionValues[campo.id] || ""}
                          onChange={(e) => setPersonalizacionValues(prev => ({ ...prev, [campo.id]: e.target.value }))}
                          placeholder={`Ingresa ${campo.nombre.toLowerCase()}`}
                          className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
                          style={{ borderColor: "var(--border)", background: "var(--background)", color: "var(--text)" }}
                        />
                      ) : campo.tipo === "fecha" ? (
                        <input
                          type="date"
                          value={personalizacionValues[campo.id] || ""}
                          onChange={(e) => setPersonalizacionValues(prev => ({ ...prev, [campo.id]: e.target.value }))}
                          className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:ring-2"
                          style={{ borderColor: "var(--border)", background: "var(--background)", color: "var(--text)" }}
                        />
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Cantidad */}
            {maxCantidad > 0 && (
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 dark:text-white/30 font-medium">Cantidad:</span>
                <div className="flex items-center bg-[var(--bgSecondary)] rounded-xl p-1 gap-1">
                  <button
                    onClick={() => setCantidad((v) => Math.max(1, v - 1))}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-white/60 hover:bg-white dark:hover:bg-white/10 font-bold text-lg transition-colors"
                  >−</button>
                  <span className="w-9 text-center text-sm font-semibold text-slate-800 dark:text-white">
                    {cantidad}
                  </span>
                  <button
                    onClick={() => setCantidad((v) => Math.min(maxCantidad, v + 1))}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 dark:text-white/60 hover:bg-white dark:hover:bg-white/10 font-bold text-lg transition-colors"
                  >+</button>
                </div>
              </div>
            )}

            {/* Acciones */}
            <div className="flex gap-2">
              <button
                onClick={handleAddCart}
                disabled={maxCantidad === 0 || (hasAnyVariations && allVariationIds.length > 0 && !allVariationIds.every(attrId => selectedVariations[attrId]))}
                className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-sm font-bold border transition-all ${
                  maxCantidad === 0 || (hasAnyVariations && allVariationIds.length > 0 && !allVariationIds.every(attrId => selectedVariations[attrId]))
                    ? "bg-white text-slate-300 border-slate-200 cursor-not-allowed opacity-50 shadow-none"
                    : inCart
                      ? "bg-[var(--card)] text-[var(--text)] border-[var(--primary)] hover:border-[var(--primaryHover)] hover:shadow-md"
                      : "bg-[var(--card)] text-[var(--text)] border-[var(--border)] hover:border-[var(--primary)] hover:shadow-md"
                }`}
              >
                <span className="material-icons-round text-[18px]">
                  {inCart ? "remove_shopping_cart" : "add_shopping_cart"}
                </span>
                {inCart ? "Quitar del carrito" : "Añadir al carrito"}
              </button>

              {isLogged && (
                <button
                  onClick={handleFav}
                  className={`w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0 transition-all ${
                    isFav
                      ? "bg-red-500 text-white shadow"
                      : "bg-[var(--card)] border border-[var(--border)] text-[var(--text)] hover:border-[var(--primary)] hover:text-[var(--primary)] hover:shadow-sm"
                  }`}
                  title={isFav ? "Quitar de favoritos" : "Agregar a favoritos"}
                >
                  <span className="material-icons-round text-xl">
                    {isFav ? "favorite" : "favorite_border"}
                  </span>
                </button>
              )}
            </div>

            {/* Descripción debajo de Añadir al carrito */}
            {rawDescripcion.trim() && (
            <div className="mt-0">
              <h2 className="text-lg font-semibold mb-2 text-black dark:text-white">Descripción del producto</h2>
              {descItems.length > 0 && (descItems.length > 1 || descItems[0].sub.length > 0 || descItems[0].text !== rawDescripcion.trim()) ? (
                  <ul className="space-y-2">
                    {descItems.map((item, idx) => (
                      <li key={idx} className="flex gap-2 text-sm text-black/80 dark:text-white/80 leading-relaxed">
                        <span className="text-slate-300 dark:text-white/20 flex-shrink-0 mt-0.5">›</span>
                        <span>
                          {item.text}
                          {item.sub.length > 0 && (
                            <ul className="mt-1 space-y-0.5 ml-3">
                              {item.sub.map((s, j) => (
                                <li key={j} className="flex gap-1.5 text-slate-400 dark:text-white/35">
                                  <span className="flex-shrink-0">–</span>{s}
                                </li>
                              ))}
                            </ul>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-black/80 dark:text-white/80 leading-relaxed whitespace-pre-line">{rawDescripcion}</p>
              )}
            </div>
            )}

            {/* Descripción */}
            {descItems.length > 0 && (
              <ul className="space-y-2">
                <h1 className="text-black bg-text-white">Descripción:</h1>
                {descItems.map((item, idx) => (
                  <li key={idx} className="flex gap-2 text-sm text-black/80 dark:text-white/80 leading-relaxed">
                    <span className="text-slate-300 dark:text-white/20 flex-shrink-0 mt-0.5">›</span>
                    <span>
                      {item.text}
                      {item.sub.length > 0 && (
                        <ul className="mt-1 space-y-0.5 ml-3">
                          {item.sub.map((s, j) => (
                            <li key={j} className="flex gap-1.5 text-slate-400 dark:text-white/35">
                              <span className="flex-shrink-0">–</span>{s}
                            </li>
                          ))}
                        </ul>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

        </div>
      </div>

        {/* ── TABS móvil: debajo de info, encima de relacionados ── */}
        <div className="md:hidden mt-0 flex flex-col gap-0">
          <div className="flex rounded-xl overflow-hidden border border-slate-200 dark:border-white/[0.08]">
            {hasCaracteristicas && (
              <button
                onClick={() => handleTabToggle("caracteristicas")}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-all ${
                  activeTab === "caracteristicas"
                    ? "bg-black text-white"
                    : "bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                <span className="material-icons-round text-[16px]">list_alt</span>
                Características
              </button>
            )}
          </div>

          {activeTab && (
            <div className="border border-t-0 border-slate-200 dark:border-white/[0.08] rounded-b-xl px-4 py-2 bg-slate-50 dark:bg-white/[0.02]">
              {activeTab === "caracteristicas" && hasCaracteristicas && (
                <ul className="space-y-1">
                  {caracteristicasArray.map((c, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 text-sm text-black/80 dark:text-white/80">
                      <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-white/20 mt-2 flex-shrink-0" />
                      <div className="flex-1 block">
                        <Markdown>{formatWithBoldQuotes(c)}</Markdown>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
        {/* ── FIN TABS móvil ───────────────────────────────────── */}

      {/* Productos relacionados */}
      <div className="max-w-7xl mx-auto w-full px-1 sm:px-3 pb-4 pt-0 overflow-x-hidden">
        <RelatedProductsCarousel productos={relacionados} title="Productos relacionados" />
      </div>
    </div>
  );
}