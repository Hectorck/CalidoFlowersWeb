"use client";
import BottomBarPublic from "../components/BottomBarPublic";
import FilterDropdown from "../components/FilterDropdown";
import { useUser } from "../context/UserContext";
import { useEffect, useState, useMemo, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import ProductoCard from "../components/ProductoCard";
import { Loading3DIcon } from "../components/Loading3DIcon";
import { obtenerProductos } from "../lib/productos-db";
import { productMatches } from "../lib/search-utils";
import {
  mapCategorySnapshot,
  sortCategoriasByOrder,
  sameCategoryId,
} from "../lib/categorias-db";
import { collection, query, onSnapshot } from "firebase/firestore";
import { db } from "../lib/firebase";
import { obtenerTiposFlores } from "../lib/tipos-flores-db";


export default function SearchResultsPage() {
  const searchParams = useSearchParams();
  const queryParam = searchParams?.get("query") || "";
  const categoriaId = (searchParams?.get("cat") || searchParams?.get("category") || "").trim();
  const isLogger = useUser();

  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState(queryParam);
  const [precioMin, setPrecioMin] = useState("");
  const [precioMax, setPrecioMax] = useState("");
  const [orden, setOrden] = useState("price-high");
  const [tipoFlor, setTipoFlor] = useState("");
  const [tiposFlores, setTiposFlores] = useState([]);
  const [categorias, setCategorias] = useState<any[]>([]);
  const categoriesScrollRef = useRef<HTMLDivElement>(null);

  // 🔥 Cargar productos
  useEffect(() => {
    async function fetchProductos() {
      setLoading(true);
      const prods = await obtenerProductos();
      setProductos(prods);
      setLoading(false);
    }
    fetchProductos();
  }, []);

  // 🔥 Cargar tipos de flores
  useEffect(() => {
    obtenerTiposFlores().then(tipos => {
      setTiposFlores(tipos.map(t => t.nombre || t.id));
    });
  }, []);

  // 🔥 Cargar categorías
  useEffect(() => {
    const categoriasRef = collection(db, "categorias");
    const q = query(categoriasRef);
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setCategorias(sortCategoriasByOrder(mapCategorySnapshot(snapshot.docs)));
    });

    return () => unsubscribe();
  }, []);

  // 🔥 Filtrado
  const productosFiltrados = useMemo(() => {
    return productos
      .filter(p => {
        const coincideTexto = productMatches(p, search);
        const coincideTipoFlor = !tipoFlor || (p.tiposFlores && p.tiposFlores.includes(tipoFlor));
        const coincideCategoria =
          !categoriaId || sameCategoryId(p.categoria, categoriaId);

        const basePrice = Number(p.precio || 0);
        const discount = Number(p.descuento || 0);
        const finalPrice = discount > 0 && discount < 100 ? basePrice * (1 - discount / 100) : basePrice;

        const min = precioMin ? parseFloat(precioMin) : null;
        const max = precioMax ? parseFloat(precioMax) : null;
        const matchMin = min === null || finalPrice >= min;
        const matchMax = max === null || finalPrice <= max;

        return coincideTexto && coincideTipoFlor && coincideCategoria && matchMin && matchMax;
      })
      .sort((a, b) => {
        const getFinalPrice = (p: any) => {
          const base = Number(p.precio || 0);
          const disc = Number(p.descuento || 0);
          return disc > 0 && disc < 100 ? base * (1 - disc / 100) : base;
        };
        if (orden === "price-low") return getFinalPrice(a) - getFinalPrice(b);
        if (orden === "price-high") return getFinalPrice(b) - getFinalPrice(a);
        if (a.createdAt && b.createdAt) return b.createdAt - a.createdAt;
        return 0;
      });
  }, [productos, search, precioMin, precioMax, orden, tipoFlor, categoriaId]);



      // --- Paginación responsive: 10 productos en móvil, cols*3 en desktop ---
      const [currentPage, setCurrentPage] = useState(1);
      const getProductsPerPage = () => {
        if (typeof window !== 'undefined') {
          if (window.innerWidth < 640) return 10; // móvil
          if (window.innerWidth >= 1024) return 15; // lg: 4 cols x 3 filas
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
      const paginatedProducts = productosFiltrados.slice((currentPage - 1) * productsPerPage, currentPage * productsPerPage);



  const hasFilters = search || precioMin || precioMax || tipoFlor || orden !== "newest";
  const clearFilters = useCallback(() => {
    setSearch("");
    setPrecioMin("");
    setPrecioMax("");
    setTipoFlor("");
    setOrden("newest");
  }, []);

  const inputClass =
    "w-[min(75vw,300px)] sm:w-[400px] px-4 py-2.5 rounded-xl border text-xs sm:text-sm transition-all";

  // 🔥 FilterPanel memoizado para no perder foco
  const FilterPanel = useMemo(() => (
    <div className="rounded-2xl px-5 py-4 space-y-4" style={{ background: "var(--card)", borderColor: "var(--color-paper-line)" }}>
      <div>
        <label className="text-xs font-semibold mb-1 sm:mb-2 block" style={{ color: "var(--color-ink)" }}>Buscar</label>
        <input
          type="text"
          placeholder="Nombre, descripción o categoría..."
          className={inputClass}
          style={{
            borderColor: "var(--color-paper-line)",
            background: "var(--card)",
            color: "var(--color-ink)",
          }}
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {tiposFlores.length > 0 && (
          <FilterDropdown
            label="Tipo de flor"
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
  ), [search, tipoFlor, tiposFlores, orden]);

  return (
    <div className="min-h-screen flex flex-col" style={{ background: "var(--color-cream)", color: "var(--color-ink)" }}>
      <BottomBarPublic/>

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 flex-1">
        <div className="mb-6">
          {FilterPanel}
        </div>

        {/*Buscador de productos */}
        {categorias.length > 0 && (
          <div className="mb-6 overflow-x-auto pb-2" ref={categoriesScrollRef}>
            <div className="flex gap-2 min-w-max">
              <button
                onClick={() => {
                   window.location.href = `/search-results?query=${encodeURIComponent(queryParam)}`;
                }}
                className={`px-4 py-2 rounded-full whitespace-nowrap font-medium text-sm transition-all ${
                  !categoriaId
                    ? ""
                    : ""
                }`}
                style={{
                  background: !categoriaId ? "var(--color-blush)" : "var(--card)",
                  borderColor: "var(--color-paper-line)",
                  color: "var(--color-ink)",
                }}
              >
                Todas
              </button>
              {categorias.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    window.location.href = `/search-results?query=${encodeURIComponent(queryParam)}&cat=${encodeURIComponent(cat.id)}`;
                  }}
                  className={`px-4 py-2 rounded-full whitespace-nowrap font-medium text-sm transition-all ${
                    categoriaId === cat.id
                      ? ""
                      : ""
                  }`}
                  style={{
                    background: categoriaId === cat.id ? "var(--color-blush)" : "var(--card)",
                    borderColor: "var(--color-paper-line)",
                    color: "var(--color-ink)",
                  }}
                >
                  {cat.icono && <span className="mr-1">🏷️</span>}
                  {cat.nombre}
                </button>
              ))}
            </div>
          </div>
        )}

            {loading ? (
              <div className="flex flex-col items-center justify-center py-24">
                <Loading3DIcon />
              </div>
            ) : productosFiltrados.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
                <div className="w-16 h-16 rounded-2xl flex items-center justify-center" style={{ background: "var(--color-blush)" }}>
                  <span className="material-icons-round text-3xl" style={{ color: "var(--color-ink)" }}>search_off</span>
                </div>
                <div>
                  <p className="font-semibold" style={{ color: "var(--color-ink)" }}>No hay resultados</p>
                  <p className="text-sm mt-1" style={{ color: "var(--color-ink-soft)" }}>No hay productos que coincidan con tu búsqueda</p>
                </div>
              </div>
            ) : (
          <>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 animate-in fade-in duration-700">              {paginatedProducts.map((p: any) => (
                <ProductoCard
                  key={p.id}
                  producto={p}
                  showCart
                  showEye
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

