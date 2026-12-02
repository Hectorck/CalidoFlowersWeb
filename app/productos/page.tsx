"use client";
import { useRouter, useSearchParams } from "next/navigation";
import ProductoCard from "../components/ProductoCard";
import FilterDropdown from "../components/FilterDropdown";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import type { Producto } from "../lib/productos-db";
import { productoTieneStockDisponible } from "../lib/productos-db";
import {
  mapCategorySnapshot,
  sortCategoriasByOrder,
  sameCategoryId,
  productMatchesCategoria,
  productMatchesSubcategoria,
  productMatchesSubsubcategoria,
} from "../lib/categorias-db";
import { collection, query, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { obtenerProductos } from "../lib/productos-db";
import { obtenerTiposFlores } from "../lib/tipos-flores-db";

export default function ProductosPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const categoriaFromUrl = (
    searchParams?.get("cat") ||
    searchParams?.get("category") ||
    ""
  ).trim();
  const subcategoriaFromUrl = (
    searchParams?.get("subcat") ||
    searchParams?.get("subcategory") ||
    searchParams?.get("sub") ||
    ""
  ).trim();
  const subsubcategoriaFromUrl = (
    searchParams?.get("subsubcat") ||
    searchParams?.get("subsubcategory") ||
    searchParams?.get("subsub") ||
    ""
  ).trim();

  const [filterCat, setFilterCat] = useState(categoriaFromUrl);
  const [filterSub, setFilterSub] = useState(subcategoriaFromUrl);
  const [filterSubsub, setFilterSubsub] = useState(subsubcategoriaFromUrl);

  useEffect(() => {
    setFilterCat(categoriaFromUrl);
    setFilterSub(subcategoriaFromUrl);
    setFilterSubsub(subsubcategoriaFromUrl);
  }, [categoriaFromUrl, subcategoriaFromUrl, subsubcategoriaFromUrl]);

  const categoria = filterCat;
  const subcategoria = filterSub;
  const subsubcategoria = filterSubsub;

  const [currentPage, setCurrentPage] = useState(1);
  const [productos, setProductos] = useState<Producto[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [precioMin, setPrecioMin] = useState("");
  const [precioMax, setPrecioMax] = useState("");
  const [orden, setOrden] = useState("price-high");
  const [tipoFlor, setTipoFlor] = useState("");
  const [tiposFlores, setTiposFlores] = useState<string[]>([]);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [categorias, setCategorias] = useState<any[]>([]);
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const categoriasRef = collection(db, "categorias");
    const unsubscribe = onSnapshot(query(categoriasRef), (snapshot) => {
      setCategorias(sortCategoriasByOrder(mapCategorySnapshot(snapshot.docs)));
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    obtenerTiposFlores().then(tipos => {
      setTiposFlores(tipos.map(t => t.nombre || t.id));
    });
  }, []);

  const selectCategoria = useCallback(
    (catId: string) => {
      setFilterCat(catId);
      setFilterSub("");
      setFilterSubsub("");
      const url = catId
        ? `/productos?cat=${encodeURIComponent(catId)}`
        : "/productos";
      router.replace(url, { scroll: false });
    },
    [router]
  );

  const selectTodas = useCallback(() => {
    setFilterCat("");
    setFilterSub("");
    setFilterSubsub("");
    router.replace("/productos", { scroll: false });
  }, [router]);

  useEffect(() => {
    setLoading(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 12000);

    fetch("/api/catalog/products", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Catalog API: ${response.status}`);
        return (await response.json()) as { products?: Producto[] };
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

  useEffect(() => {
    const loggedIn = Boolean(localStorage.getItem("token"));
    setIsAuthenticated(loggedIn);
  }, []);

  const productosFiltrados = useMemo(() => {
    return productos
      .filter((p: any) => {
        if (categoria && categorias.length > 0) {
          if (!productMatchesCategoria(p, categoria, categorias)) return false;
        } else if (categoria && !sameCategoryId(p.categoria, categoria)) {
          return false;
        }

        if (subcategoria && categorias.length > 0) {
          if (
            !productMatchesSubcategoria(
              p,
              categoria,
              subcategoria,
              categorias
            )
          ) {
            return false;
          }
        } else if (subcategoria && !sameCategoryId(p.subcategoria, subcategoria)) {
          return false;
        }

        if (subsubcategoria && categorias.length > 0) {
          if (
            !productMatchesSubsubcategoria(
              p,
              categoria,
              subcategoria,
              subsubcategoria,
              categorias
            )
          ) {
            return false;
          }
        } else if (
          subsubcategoria &&
          !sameCategoryId(p.subsubcategoria, subsubcategoria)
        ) {
          return false;
        }

        const texto = search.toLowerCase().trim();
        const matchTexto =
          !texto ||
          (p.nombre?.toLowerCase() || "").includes(texto) ||
          (p.descripcion?.toLowerCase() || "").includes(texto);

        const base = Number(p.precio || 0);
        const disc = Number(p.descuento || 0);
        const finalPrice =
          disc > 0 && disc < 100 ? base * (1 - disc / 100) : base;

        const min = precioMin ? parseFloat(precioMin) : null;
        const max = precioMax ? parseFloat(precioMax) : null;
        const matchMin = min === null || finalPrice >= min;
        const matchMax = max === null || finalPrice <= max;

        const coincideTipoFlor = !tipoFlor || (p.tiposFlores && p.tiposFlores.includes(tipoFlor));

        return matchTexto && matchMin && matchMax && coincideTipoFlor;
      })
      .sort((a: any, b: any) => {
        const fp = (p: any) => {
          const base = Number(p.precio || 0);
          const d = Number(p.descuento || 0);
          return d > 0 && d < 100 ? base * (1 - d / 100) : base;
        };

        if (orden === "price-low") return fp(a) - fp(b);
        if (orden === "price-high") return fp(b) - fp(a);
        if (a.createdAt && b.createdAt) return b.createdAt - a.createdAt;
        return 0;
      });
  }, [
    productos,
    categoria,
    subcategoria,
    subsubcategoria,
    categorias,
    search,
    precioMin,
    precioMax,
    orden,
    tipoFlor,
  ]);

  const getProductsPerPage = () => {
    if (typeof window !== "undefined") {
      if (window.innerWidth < 640) return 10;
      if (window.innerWidth >= 1024) return 15;
      if (window.innerWidth >= 768) return 10;
      if (window.innerWidth >= 640) return 6;
    }
    return 10;
  };
  const [productsPerPage, setProductsPerPage] = useState(getProductsPerPage());

  useEffect(() => {
    function handleResize() {
      setProductsPerPage(getProductsPerPage());
    }
    window.addEventListener("resize", handleResize);
    handleResize();
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const totalPages = Math.ceil(productosFiltrados.length / productsPerPage);
  const paginatedProducts = productosFiltrados.slice(
    (currentPage - 1) * productsPerPage,
    currentPage * productsPerPage
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [productosFiltrados.length, categoria, subcategoria, subsubcategoria, search, precioMin, precioMax, tipoFlor]);

  const hasFilters = !!(search || precioMin || precioMax || orden !== "newest");

  const clearFilters = useCallback(() => {
    setSearch("");
    setPrecioMin("");
    setPrecioMax("");
    setOrden("newest");
  }, []);

  const inputCls =
    "px-4 py-2.5 rounded-xl border text-sm transition-all";
  const inputStyle = {
    borderColor: "var(--color-paper-line)",
    background: "var(--card)",
    color: "var(--color-ink)",
    boxShadow: "none",
  };

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--color-cream)", color: "var(--color-ink)" }}>
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 flex-1">
        {/* Header con título */}
        <div className="mb-8">
          <h1 className="text-3xl sm:text-4xl font-bold mb-2" style={{ fontFamily: "var(--font-heading-family)", color: "var(--color-ink)" }}>
            Nuestros Productos
          </h1>
          <p className="text-base" style={{ color: "var(--color-ink-soft)" }}>
            Descubre nuestra selección de flores, globos y regalos personalizados
          </p>
        </div>

        {/* Barra de filtros */}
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
                style={inputStyle}
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 hover:opacity-70"
                  style={{ color: "var(--color-ink-soft)" }}
                >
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
              selectedValue={categoria}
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

        {loading ? (
  <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
    {Array.from({ length: 8 }).map((_, i) => (
      <div key={i} className="rounded-xl overflow-hidden" style={{ background: "var(--card)", borderColor: "var(--color-paper-line)" }}>
        <div className="w-full aspect-square" style={{ background: "var(--color-cream-dark)" }} />
        <div className="p-3 sm:p-4 flex flex-col gap-2">
          <div className="h-4 rounded w-3/4" style={{ background: "var(--color-paper-line)" }} />
          <div className="h-4 rounded w-1/2" style={{ background: "var(--color-paper-line)" }} />
          <div className="h-6 rounded w-1/3 mt-1" style={{ background: "var(--color-butter)" }} />
        </div>
      </div>
    ))}
  </div>
  ) : productosFiltrados.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: "var(--color-blush)" }}>
              <span className="material-icons-round text-3xl" style={{ color: "var(--color-ink)" }}>
                search_off
              </span>
            </div>
            <div>
              <p className="font-semibold" style={{ color: "var(--color-ink)" }}>Sin resultados</p>
              <p className="text-sm mt-1 max-w-60" style={{ color: "var(--color-ink-soft)" }}>
                {categoria
                  ? `No hay productos en "${categorias.find((c) => sameCategoryId(c.id, categoria))?.nombre || "esta categoría"}".`
                  : "Prueba otros términos o ajusta los filtros"}
              </p>
            </div>
            {hasFilters && (
              <button
                onClick={clearFilters}
                className="text-sm underline underline-offset-2"
                style={{ color: "var(--color-blush)" }}
              >
                Limpiar filtros
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 animate-in fade-in duration-700">
              {paginatedProducts.map((p: any, index: number) => (
                <ProductoCard
                  key={p.id}
                  producto={p}
                  index={index}
                  showCart
                  showEye
                  showFav={isAuthenticated}
                  isCompact={false}
                />
              ))}
            </div>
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
