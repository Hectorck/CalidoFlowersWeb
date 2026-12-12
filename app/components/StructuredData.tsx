/**
 * Componente para agregar estructuras de datos JSON-LD (Schema.org)
 * Esto ayuda a Google a entender mejor tu sitio
 */

export function StructuredData() {
  const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || `https://${process.env.NEXT_PUBLIC_DOMAIN || "www.calidoflower.com"}`;

  const organizationSchema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Cálido Flower",
    url: SITE_URL,
    logo: `${SITE_URL}/logo.png`,
    description: "Florería y tienda de regalos personalizados en Guayaquil, Ecuador. Flores frescas, globos y detalles para hacer especial cada ocasión.",
    sameAs: [
      "https://www.instagram.com/calidoflower/",
    ],
    address: {
      "@type": "PostalAddress",
      addressCountry: "EC",
      addressLocality: "Guayaquil",
      addressRegion: "Guayas",
    },
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "Customer Service",
      telephone: "+593-99-993-69105",
    },
  };

  const websiteSchema = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Cálido Flower",
    url: SITE_URL,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${SITE_URL}/search-results?query={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };

  const localBusinessSchema = {
    "@context": "https://schema.org",
    "@type": "Florist",
    name: "Cálido Flower",
    image: `${SITE_URL}/logo.png`,
    description:
      "Florería y tienda de regalos personalizados en Urdesa, Guayaquil, Ecuador. Flores frescas, globos y detalles para hacer especial cada ocasión.",
    address: {
      "@type": "PostalAddress",
      streetAddress: "Urdesa",
      addressLocality: "Guayaquil",
      addressRegion: "Guayas",
      addressCountry: "EC",
    },
    telephone: "+593-99-993-69105",
    openingHoursSpecification: {
      "@type": "OpeningHoursSpecification",
      dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"],
      opens: "09:00",
      closes: "20:00",
    },
    areaServed: "EC",
    priceRange: "$$",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(organizationSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(websiteSchema),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(localBusinessSchema),
        }}
      />
    </>
  );
}

