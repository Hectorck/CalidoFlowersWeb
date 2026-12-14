"use client";

import { useEffect, useMemo, useState } from "react";

import BottomBarPublic from "./components/BottomBarPublic";
import WhatsAppFloatingButton from "./components/WhatsAppFloatingButton";
import { SectionRenderer } from "./landing/sectionRegistry";
import { getLandingPage } from "./lib/landing-db";
import { obtenerProductos } from "./lib/productos-db";
import type { LandingSection } from "./lib/landing-types";
import { useUser } from "./context/UserContext";

export type InitialLanding = {
  hero?: Record<string, unknown> | null;
  sections?: LandingSection[];
  featuredProducts?: string[];
};

export default function HomeClient({
  initialLanding,
  initialFeaturedProducts = null,
}: {
  initialLanding?: InitialLanding | null;
  initialFeaturedProducts?: any[] | null;
}) {
  const { isLogged } = useUser();
  const [landing, setLanding] = useState<InitialLanding | null>(initialLanding || null);
  const [featuredProductsResolved, setFeaturedProductsResolved] = useState<any[]>(
    initialFeaturedProducts || []
  );
  const [loading, setLoading] = useState(!initialLanding);

  useEffect(() => {
    let mounted = true;

    const loadProducts = async () => {
      try {
        if (!initialLanding) {
          const data = await getLandingPage();
          if (mounted) {
            setLanding(data);
            setLoading(false);
          }
        } else {
          setLoading(false);
        }

        const products = await obtenerProductos();
        const recentProducts = (products || [])
          .filter((product: any) => product?.id)
          .sort((a: any, b: any) => (b.createdAt || 0) - (a.createdAt || 0))
          .slice(0, 10);

        if (mounted) setFeaturedProductsResolved(recentProducts);
      } catch (error) {
        console.error("Error cargando contenido de la landing:", error);
        if (mounted) {
          setFeaturedProductsResolved([]);
          setLoading(false);
        }
      }
    };

    loadProducts();
    return () => {
      mounted = false;
    };
  }, [initialLanding]);

  const landingSections = useMemo(() => {
    const sections = landing?.sections ?? [];
    const heroSection = landing?.hero
      ? [{ id: "landing-hero", type: "hero", props: landing.hero, order: -1, hidden: false } as LandingSection]
      : [];

    return [...heroSection, ...sections]
      .filter((section) => !section.hidden)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [landing]);

  const renderedSections = useMemo(() => {
    const featuredCategoryItemsFromProducts = featuredProductsResolved
      .map((product: any) => {
        const categoryId = String(product?.categoria || "").trim();
        if (!categoryId) return null;
        return {
          id: categoryId,
          title: categoryId,
          image: product?.imagenes?.[0] || product?.imagen || null,
          link: `/products-by-category?cat=${encodeURIComponent(categoryId)}`,
        };
      })
      .filter(Boolean)
      .filter((item: any, index: number, array: any[]) =>
        array.findIndex((candidate: any) => candidate.id === item.id) === index
      );

    return landingSections.map((section) => {
      if (section.type === "featuredProducts") {
        return {
          ...section,
          props: { ...(section.props || {}), products: featuredProductsResolved },
        } as LandingSection;
      }

      if (section.type === "featuredCategories") {
        const existingItems = Array.isArray((section.props as any)?.items)
          ? (section.props as any).items
          : [];
        return {
          ...section,
          props: {
            ...(section.props || {}),
            items: existingItems.length > 0 ? existingItems : featuredCategoryItemsFromProducts,
          },
        } as LandingSection;
      }

      return section;
    });
  }, [landingSections, featuredProductsResolved]);

  const lastHeroIndex = useMemo(() => {
    let last = -1;
    landingSections.forEach((section, index) => {
      if (section.type === "hero") last = index;
    });
    return last;
  }, [landingSections]);

  const hasHeroTitle = useMemo(() => {
    const heroSection = landingSections.find((s) => s.type === "hero");
    if (!heroSection) return false;
    const props: any = heroSection.props || {};
    if (Array.isArray(props.items) && props.items.length > 0) {
      return props.items.some((item: any) => item?.title);
    }
    return Boolean(props.title);
  }, [landingSections]);

  return (
    <>
      <WhatsAppFloatingButton />
      <main className="min-h-screen w-full" style={{ background: "var(--bg)", color: "var(--text)" }}>
        {!hasHeroTitle && (
          <h1 className="sr-only">Cálido Flower - Florería & Regalos Personalizados</h1>
        )}
        {loading ? (
          <div
            className="w-full relative overflow-hidden"
            style={{ aspectRatio: "2400 / 1000", minHeight: "300px", background: "var(--bgSecondary)" }}
          />
        ) : renderedSections.length > 0 ? (
          <div className="flex flex-col">
            {renderedSections.map((section, index) => (
              <SectionRenderer
                key={section.id}
                section={section}
                isLastHero={section.type === "hero" && index === lastHeroIndex}
              />
            ))}
          </div>
        ) : (
          <div className="flex min-h-screen items-center justify-center px-6 text-center text-sm text-slate-500">
            No hay secciones publicadas para mostrar.
          </div>
        )}

        {/* Bloque de contenido SEO: texto indexable sobre el negocio, ubicación y servicios - oculto visualmente pero accesible para SEO */}
        <section
          className="px-4 sm:px-6 py-12"
          aria-label="Sobre Cálido Flower"
          style={{
            position: "absolute",
            width: "1px",
            height: "1px",
            padding: "0",
            margin: "-1px",
            overflow: "hidden",
            clip: "rect(0, 0, 0, 0)",
            whiteSpace: "nowrap",
            borderWidth: "0"
          }}
        >
          <div className="max-w-3xl mx-auto text-center space-y-4">
            <h2
              className="text-xl sm:text-2xl font-semibold"
              style={{ color: "var(--text)" }}
            >
              Florería y regalos personalizados en Guayaquil
            </h2>
            <p
              className="text-sm sm:text-base leading-relaxed"
              style={{ color: "var(--textSecondary, #7a6e66)" }}
            >
              Cálido Flower es una florería ubicada en Urdesa, Guayaquil, especializada en
              arreglos florales personalizados, ramos de rosas y hortensias, centros de mesa
              y decoraciones para eventos. Elaboramos flores para cumpleaños, aniversarios,
              bodas, graduaciones y fechas especiales, además de globos personalizados y
              regalos para ocasiones como San Valentín, el Día de la Madre y Navidad.
            </p>
            <p
              className="text-sm sm:text-base leading-relaxed"
              style={{ color: "var(--textSecondary, #7a6e66)" }}
            >
              Realizamos entrega de flores a domicilio en Guayaquil y todo el Ecuador, con
              envíos el mismo día para urgencias. Explora nuestro{" "}
              <a href="/productos" className="underline" style={{ color: "var(--primary)" }}>
                catálogo de flores y regalos
              </a>{" "}
              o conoce las{" "}
              <a
                href="/products-by-category"
                className="underline"
                style={{ color: "var(--primary)" }}
              >
                categorías de arreglos florales
              </a>
              . También puedes visitarnos en nuestro{" "}
              <a href="/contactanos" className="underline" style={{ color: "var(--primary)" }}>
                local en Urdesa
              </a>{" "}
              o escribirnos por WhatsApp para pedir tu arreglo favorito.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
