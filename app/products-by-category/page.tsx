"use client";
import BottomBarPublic from "../components/BottomBarPublic";
import ProductoCard from "../components/ProductoCard";
import FilterDropdown from "../components/FilterDropdown";
import { Loading3DIcon } from "../components/Loading3DIcon";
import { useRouter, useSearchParams } from "next/navigation";

import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { obtenerProductos } from "../lib/productos-db";
import { obtenerTiposFlores } from "../lib/tipos-flores-db";

import { productoTieneStockDisponible } from "../lib/productos-db";
import {
  obtenerCategorias,
  mapCategorySnapshot,
  sortCategoriasByOrder,
  sameCategoryId,
  productMatchesCategoria,
  productMatchesSubcategoria,
  productMatchesSubsubcategoria,
} from "../lib/categorias-db";
import { useUser } from "../context/UserContext";
import { collection, query, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";

export default function ProductsByCategoryPage() {
  // Estado para el mapeo de nombres
  const [catMap, setCatMap] = useState<any>({});
  const [subcatMap, setSubcatMap] = useState<any>({});
  const [subsubcatMap, setSubsubcatMap] = useState<any>({});
  const router = useRouter();

  useEffect(() => {
    async function fetchCategorias() {
      const cats = await obtenerCategorias();
      const catObj: any = {};
      const subcatObj: any = {};
      const subsubcatObj: any = {};
      cats.forEach((cat: any) => {
        catObj[cat.id] = cat.nombre || cat.id;
        if (cat.subcategorias) {
          cat.subcategorias.forEach((sub: any) => {
            subcatObj[sub.id] = sub.nombre || sub.id;
            if (sub.subcategorias) {
              sub.subcategorias.forEach((subsub: any) => {
                subsubcatObj[subsub.id] = subsub.nombre || subsub.id;
              });
            }
          });
        }
      });
      setCatMap(catObj);
      setSubcatMap(subcatObj);
      setSubsubcatMap(subsubcatObj);
    }
    fetchCategorias();
  }, []);

  function getCategoryName(id: string) {
    return catMap[id] || id;
  }
  function getSubcategoryName(id: string) {
    return subcatMap[id] || id;
  }
  function getSubsubcategoryName(id: string) {
    return subsubcatMap[id] || id;
  }



  const isLogged = useUser();
  const searchParams = useSearchParams();

  const categoriaFromUrl = (searchParams?.get("cat") || searchParams?.get("category") || "").trim();
  const subcategoriaFromUrl = (searchParams?.get("subcat") || searchParams?.get("subcategory") || searchParams?.get("sub") || "").trim();
  const subsubcategoriaFromUrl = (searchParams?.get("subsubcat") || searchParams?.get("subsubcategory") || searchParams?.get("subsub") || "").trim();

  // Estado local: responde al click al instante (router.push a veces no actualiza searchParams en la misma ruta)
  const [filterCat, setFilterCat] = useState(categoriaFromUrl);
  const [filterSub, setFilterSub] = useState(subcategoriaFromUrl);
  const [filterSubsub, setFilterSubsub] = useState(subsubcategoriaFromUrl);

  useEffect(() => {
    setFilterCat(categoriaFromUrl);
    setFilterSub(subcategoriaFromUrl);
    setFilterSubsub(subsubcategoriaFromUrl);
  }, [categoriaFromUrl, subcategoriaFromUrl, subsubcategoriaFromUrl]);

  const categoriaId = filterCat;
  const subcategoriaId = filterSub;
  const subsubcategoriaId = filterSubsub;
  
  // Leer parámetros de precio DIRECTAMENTE desde URL
  const urlMinPrice = searchParams?.get("minPrice") || "";
  const urlMaxPrice = searchParams?.get("maxPrice") || "";

  // --- Estados de datos ---
  const [productos, setProductos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isMounted, setIsMounted] = useState(false);

  // --- Estados de filtros ---
  const [search, setSearch] = useState("");
  const [precioMin, setPrecioMin] = useState("");
  const [precioMax, setPrecioMax] = useState("");
  const [orden, setOrden] = useState("price-high");
  const [tipoFlor, setTipoFlor] = useState("");
  const [tiposFlores, setTiposFlores] = useState<string[]>([]);
  const [showPrecio, setShowPrecio] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [categorias, setCategorias] = useState<any[]>([]);
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  // 1. Control de Montaje - Inicializa filtros desde URL
  useEffect(() => {
    setIsMounted(true);
    const loggedIn = Boolean(localStorage.getItem("token"));
    setIsAuthenticated(loggedIn);
    
    // Sincronizar filtros de precio desde URL params después del montaje
    const minPrice = searchParams?.get("minPrice") || "";
    const maxPrice = searchParams?.get("maxPrice") || "";
    if (minPrice) setPrecioMin(minPrice);
    if (maxPrice) setPrecioMax(maxPrice);
    
    // Mostrar los inputs de precio si hay parámetros en la URL
    if (minPrice || maxPrice) {
      setShowPrecio(true);
    }
  }, [searchParams]);

  const selectCategoria = useCallback(
    (catId: string) => {
      setFilterCat(catId);
      setFilterSub("");
      setFilterSubsub("");
      const url = catId
        ? `/products-by-category?cat=${encodeURIComponent(catId)}`
        : "/products-by-category";
      router.replace(url, { scroll: false });
    },
    [router]
  );

  const selectTodas = useCallback(() => {
    setFilterCat("");
    setFilterSub("");
    setFilterSubsub("");
    router.replace("/products-by-category", { scroll: false });
  }, [router]);

  // 2. Suscribirse al catálogo. El filtro de categoría se aplica localmente.
  useEffect(() => {
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    fetch("/api/catalog/products", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Catalog API: ${response.status}`);
        return (await response.json()) as { products?: any[] };
      })
      .then((payload) => {
        const allProducts = Array.isArray(payload.products)
          ? payload.products.filter(productoTieneStockDisponible)
          : [];
        setProductos(allProducts);
      })
      .catch((error: unknown) => {
        if ((error as { name?: string })?.name !== "AbortError") {
          console.error("Error cargando productos:", error);
          setProductos([]);
        }
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        setLoading(false);
      });

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, []);

  // 2.5. Cargar categorías
  useEffect(() => {
    const categoriasRef = collection(db, "categorias");
    const q = query(categoriasRef);

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setCategorias(sortCategoriasByOrder(mapCategorySnapshot(snapshot.docs)));
    });

    return () => unsubscribe();
  }, []);

  // 2.6. Cargar tipos de flores
  useEffect(() => {
    obtenerTiposFlores().then(tipos => {
      setTiposFlores(tipos.map(t => t.nombre || t.id));
    });
  }, []);

  // 3. Filtrado y orden (Memoizado)
  const productosFiltrados = useMemo(() => {
    // Usar URL params primero, luego estado local como fallback
    const effectiveMin = urlMinPrice || precioMin;
    const effectiveMax = urlMaxPrice || precioMax;

    const minNum = effectiveMin && effectiveMin !== "" ? parseFloat(effectiveMin) : null;
    const maxNum = effectiveMax && effectiveMax !== "" ? parseFloat(effectiveMax) : null;

    const filtered = productos
      .filter((p: any) => {
        // Filtrado estricto por ID
        if (categoriaId && categorias.length > 0) {
          if (!productMatchesCategoria(p, categoriaId, categorias)) return false;
          if (
            subcategoriaId &&
            !productMatchesSubcategoria(
              p,
              categoriaId,
              subcategoriaId,
              categorias
            )
          ) {
            return false;
          }
          if (
            subsubcategoriaId &&
            !productMatchesSubsubcategoria(
              p,
              categoriaId,
              subcategoriaId,
              subsubcategoriaId,
              categorias
            )
          ) {
            return false;
          }
        } else if (categoriaId) {
          if (!sameCategoryId(p.categoria, categoriaId)) return false;
        }

        const texto = search.toLowerCase().trim();
        const matchTexto =
          !texto ||
          (p.nombre?.toLowerCase() || "").includes(texto) ||
          (p.descripcion?.toLowerCase() || "").includes(texto);

        const basePrice = Number(p.precio || 0);

        const matchMin = minNum === null || basePrice >= minNum;
        const matchMax = maxNum === null || basePrice <= maxNum;

        const coincideTipoFlor = !tipoFlor || (p.tiposFlores && p.tiposFlores.includes(tipoFlor));

        return matchTexto && matchMin && matchMax && coincideTipoFlor;
      })
      .sort((a: any, b: any) => {
        const basePrice = (p: any) => Number(p.precio || 0);
        if (orden === "price-low") return basePrice(a) - basePrice(b);
        if (orden === "price-high") return basePrice(b) - basePrice(a);
        return (new Date(b.createdAt).getTime() || 0) - (new Date(a.createdAt).getTime() || 0);
      });
    return filtered;
  }, [productos, categoriaId, subcategoriaId, subsubcategoriaId, categorias, search, precioMin, precioMax, orden, urlMinPrice, urlMaxPrice, tipoFlor]);

  const hasFilters = !!(search || precioMin || precioMax || orden !== "newest");




  
    // --- Paginación responsive: 10 productos en móvil, cols*3 en desktop ---
    const [currentPage, setCurrentPage] = useState(1);
    const getProductsPerPage = () => {
      if (typeof window !== 'undefined') {
        if (window.innerWidth < 640) return 10; // móvil
        if (window.innerWidth >= 1024) return 5 * 3; // lg: 4 cols x 3 filas
        if (window.innerWidth >= 768) return 10; // md: 3 cols x 3 filas
        if (window.innerWidth >= 640) return 2 * 3; // sm: 2 cols x 3 filas
      }
      return 10;
    };
    const [productsPerPage, setProductsPerPage] = useState(getProductsPerPage());
    useEffect(() => {
      function handleResize() {
        setProductsPerPage(getProductsPerPage());
      }
      window.addEventListener('resize', handleResize);
      handleResize();
      return () => window.removeEventListener('resize', handleResize);
    }, []);
    
    const totalPages = Math.ceil(productosFiltrados.length / productsPerPage);
    
    // Resetear a página 1 cuando cambia el filtro
    useEffect(() => {
      setCurrentPage(1);
    }, [productosFiltrados.length, categoriaId, subcategoriaId, subsubcategoriaId, urlMinPrice, urlMaxPrice, search, tipoFlor]);
    
    const paginatedProducts = useMemo(() => {
      return productosFiltrados.slice((currentPage - 1) * productsPerPage, currentPage * productsPerPage);
    }, [productosFiltrados, currentPage, productsPerPage]);


  const clearFilters = useCallback(() => {
    setSearch("");
    setPrecioMin("");
    setPrecioMax("");
    setOrden("newest");
  }, []);

  // --- Helpers de Estilo ---
  const chip = (active: boolean) =>
    `flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium transition-all cursor-pointer select-none whitespace-nowrap ${
      active
        ? "bg-black border-black text-white shadow-sm"
        : "bg-white border-slate-300 text-slate-900 hover:border-black/60 hover:shadow-sm"
    }`;

  const inputCls =
    "px-4 py-2.5 rounded-xl border text-sm transition-all";

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--color-cream)", color: "var(--color-ink)" }}>
        <BottomBarPublic />


      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 flex-1">
        {/* Cabecera */}
        {(categoriaId || subcategoriaId || subsubcategoriaId) && (
          <div className="mb-6">
            <nav className="flex items-center gap-1 text-xs mb-2 select-none" style={{ color: "var(--color-ink-soft)" }}>
              <span className="hover:underline cursor-pointer" onClick={() => window.location.href = '/products-by-category'}>Categorías</span>
              {categoriaId && (
                <>
                  <span className="mx-1">›</span>
                  <span className="hover:underline cursor-pointer" onClick={() => window.location.href = `/products-by-category?cat=${encodeURIComponent(categoriaId)}`}>{getCategoryName(categoriaId)}</span>
                </>
              )}
              {subcategoriaId && (
                <>
                  <span className="mx-1">›</span>
                  <span className="hover:underline cursor-pointer" onClick={() => window.location.href = `/products-by-category?cat=${encodeURIComponent(categoriaId)}&subcat=${encodeURIComponent(subcategoriaId)}`}>{getSubcategoryName(subcategoriaId)}</span>
                </>
              )}
              {subsubcategoriaId && (
                <>
                  <span className="mx-1">›</span>
                  <span className="font-semibold" style={{ color: "var(--color-ink)" }}>{getSubsubcategoryName(subsubcategoriaId)}</span>
                </>
              )}
            </nav>
            <h1 className="text-2xl sm:text-3xl font-bold leading-tight" style={{ fontFamily: "var(--font-heading-family)", color: "var(--color-ink)" }}>
              {subsubcategoriaId
                ? getSubsubcategoryName(subsubcategoriaId)
                : subcategoriaId
                  ? getSubcategoryName(subcategoriaId)
                  : getCategoryName(categoriaId)}
            </h1>
          </div>
        )}

        {/* Filtros horizontales */}
        <div className="rounded-2xl px-5 py-4 mb-8 space-y-4" style={{ background: "var(--card)", borderColor: "var(--color-paper-line)" }}>
          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-48 max-w-[min(75vw,320px)] sm:max-w-md">
              <span className="material-icons-round absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "var(--color-ink-soft)" }}>
                search
              </span>
              <input
                type="text"
                placeholder="Buscar productos..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={`${inputCls} w-full pl-10 pr-10`}
                style={{
                  borderColor: "var(--color-paper-line)",
                  background: "var(--card)",
                  color: "var(--color-ink)",
                }}
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute right-2.5 top-1/2 -translate-y-1/2 hover:opacity-70" style={{ color: "var(--color-ink-soft)" }}>
                  <span className="material-icons-round text-[18px]">close</span>
                </button>
              )}
            </div>

            <FilterDropdown
              label="Categorías"
              icon="category"
              options={[
                { value: "", label: "Todas" },
                ...categorias.map(cat => ({ value: cat.id, label: cat.nombre }))
              ]}
              selectedValue={categoriaId}
              onSelect={selectCategoria}
            />

            {tiposFlores.length > 0 && (
              <FilterDropdown
                label="Tipos de flores"
                icon="local_florist"
                options={[
                  { value: "", label: "Todos" },
                  ...tiposFlores.map(tipo => ({ value: tipo, label: tipo }))
                ]}
                selectedValue={tipoFlor}
                onSelect={setTipoFlor}
              />
            )}

            <FilterDropdown
              label="Precio"
              icon="attach_money"
              options={[
                { value: "price-high", label: "Mayor a menor" },
                { value: "price-low", label: "Menor a mayor" },
                { value: "newest", label: "Más nuevos" }
              ]}
              selectedValue={orden}
              onSelect={setOrden}
            />
          </div>
        </div>

        {/* Grid de productos o Loading */}
        {(!isMounted || loading) ? (
          <div className="flex flex-col items-center justify-center py-32 transition-opacity duration-500">
            <Loading3DIcon />
            <p className="text-xs mt-6 font-medium tracking-widest uppercase" style={{ color: "var(--color-ink-soft)" }}>Cargando catálogo</p>
          </div>
        ) : productosFiltrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: "var(--color-blush)" }}>
              <span className="material-icons-round text-3xl" style={{ color: "var(--color-ink)" }}>search_off</span>
            </div>
            <div>
              <p className="font-semibold" style={{ color: "var(--color-ink)" }}>Sin resultados</p>
              <p className="text-sm mt-1 max-w-60" style={{ color: "var(--color-ink-soft)" }}>Prueba otros términos o ajusta los filtros</p>
            </div>
          </div>
        ) : (
          <>
            <div className={`grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 animate-in fade-in duration-700`}>
              {paginatedProducts.map((p: any) => (
                <ProductoCard
                  key={p.id}
                  producto={p}
                  showCart
                  showEye
                  showFav={isAuthenticated}
                  isCompact={false}
                />
              ))}
            </div>
            {/* Paginación */}
            {totalPages > 1 && (
              <div className="flex flex-wrap justify-center items-center gap-2 mt-10 select-none w-full">
                <button
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-all disabled:opacity-40"
                  style={{
                    background: "var(--card)",
                    borderColor: "var(--color-paper-line)",
                    color: "var(--color-ink)",
                  }}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  Anterior
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                      currentPage === n ? "" : ""
                    }`}
                    style={{
                      background: currentPage === n ? "var(--color-blush)" : "var(--card)",
                      borderColor: "var(--color-paper-line)",
                      color: "var(--color-ink)",
                    }}
                    onClick={() => setCurrentPage(n)}
                  >
                    {n}
                  </button>
                ))}
                <button
                  className="px-4 py-2 rounded-lg text-sm font-medium transition-all disabled:opacity-40"
                  style={{
                    background: "var(--card)",
                    borderColor: "var(--color-paper-line)",
                    color: "var(--color-ink)",
                  }}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  Siguiente
                </button>
              </div>
            )}
          </>
        )}
      </main>
      
    </div>
    
  );
}

