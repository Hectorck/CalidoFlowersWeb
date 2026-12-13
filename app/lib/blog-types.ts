import type { Timestamp } from "firebase/firestore";
import type { LandingFieldStyle } from "./landing-types";

export type BlogBlockType = "subtitle" | "paragraph" | "image" | "button";

export type BlogFieldStyle = LandingFieldStyle;

export type BlogBlock =
  | {
      id: string;
      type: "subtitle";
      text: string;
      style?: BlogFieldStyle;
    }
  | {
      id: string;
      type: "paragraph";
      text: string;
      style?: BlogFieldStyle;
    }
  | {
      id: string;
      type: "image";
      url: string;
      alt?: string;
      caption?: string;
      /** Producto vinculado: al hacer clic la imagen abre su ficha en otra pestaña */
      productId?: string;
      productSlug?: string;
      productNombre?: string;
      style?: BlogFieldStyle;
    }
  | {
      id: string;
      type: "button";
      /** Texto visible del botón */
      label: string;
      /** Destino del clic: WhatsApp o enlace externo */
      action: "whatsapp" | "link";
      /** Solo para action="whatsapp": número con código de país (ej. 593987654321) */
      whatsappPhone?: string;
      /** Solo para action="whatsapp": mensaje pre-llenado */
      whatsappMessage?: string;
      /** Solo para action="link": URL destino */
      url?: string;
      style?: BlogFieldStyle;
    };

export interface Blog {
  id: string;
  slug: string;
  title: string;
  description: string;
  blocks: BlogBlock[];
  featured?: boolean;
  status: "draft" | "published";
  position?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}
