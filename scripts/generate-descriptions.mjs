/**
 * Genera descripciones únicas para productos que no tienen `descripcion`.
 * Uso: node scripts/generate-descriptions.mjs [--apply]
 * Sin --apply solo imprime lo que generaría (dry-run).
 */
import admin from "firebase-admin";
import { config } from "dotenv";
import { readFileSync } from "fs";

config({ path: ".env.local" });
config();

const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
admin.initializeApp({
  credential: admin.credential.cert({
    projectId: process.env.FIREBASE_PROJECT_ID,
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
    privateKey,
  }),
});
const db = admin.firestore();
const APPLY = process.argv.includes("--apply");

const BOILERPLATE =
  "Compras en todo el Ecuador, con envío a todas las regiones del país.";

function nombreLimpio(nombre = "") {
  return nombre
    .replace(/\s+[A-Z]{2}-\d{3}\.?\s*$/, "")
    .replace(/[.\s]+$/, "")
    .trim() || nombre;
}

function esPlantilla(desc = "") {
  const d = desc.trim();
  return !d || (d.includes(BOILERPLATE) && d.length < 160);
}

/** Limpia una característica: '"Clave:" valor' → 'valor'.
 *  Descarta entradas que son solo una etiqueta sin valor. */
function cleanCaracteristica(s) {
  let t = String(s).trim();
  t = t.replace(/^"/, "").replace(/"$/, "");
  const m = t.match(/^[^:]+:\s*"?([\s\S]*)"?$/);
  if (m) {
    if (!m[1] || m[1].trim().length <= 10) return ""; // solo etiqueta, sin valor
    t = m[1].trim();
  }
  t = t.replace(/^"|"$/g, "").replace(/:+$/, "").trim();
  return t;
}

function capitalizar(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function generarDescripcion(producto, catNombre, subcatNombre) {
  const nombre = nombreLimpio(producto.nombre);
  const tipo = (subcatNombre || catNombre || "").trim();

  const caracts = (Array.isArray(producto.caracteristicas)
    ? producto.caracteristicas
    : producto.caracteristicas
      ? [producto.caracteristicas]
      : []
  )
    .map(cleanCaracteristica)
    .filter((c) => c && c.length > 10);

  const frases = [];
  // Frase de apertura con nombre + tipo (sin problema de concordancia plural)
  if (tipo) {
    frases.push(`${nombre} — ${tipo} de Calido Flower.`);
  } else {
    frases.push(`${nombre} disponible en Calido Flower.`);
  }

  // Hasta 2 características como frases descriptivas
  for (const c of caracts.slice(0, 2)) {
    const limpia = c.replace(/\.+$/, "");
    frases.push(capitalizar(limpia) + ".");
    if (frases.join(" ").length > 380) break;
  }

  // Si excede ~480 chars, quitar la última frase característica
  let desc = frases.join(" ").replace(/\s+/g, " ").trim();
  if (desc.length > 480 && frases.length > 2) {
    desc = frases.slice(0, -1).join(" ").trim();
  }
  if (!desc.endsWith(".")) desc += ".";
  return desc.slice(0, 500);
}

async function main() {
  // Mapas de categorías (id → nombre) en 3 niveles
  const catSnap = await db.collection("categorias").get();
  const catMap = {};
  const subMap = {};
  const subsubMap = {};
  catSnap.docs.forEach((doc) => {
    const c = doc.data();
    catMap[doc.id] = c.nombre || doc.id;
    (c.subcategorias || []).forEach((sub) => {
      subMap[sub.id] = sub.nombre || sub.id;
      (sub.subcategorias || []).forEach((ss) => {
        subsubMap[ss.id] = ss.nombre || ss.id;
      });
    });
  });

  const snap = await db.collection("productos").get();
  const pendientes = [];
  snap.docs.forEach((doc) => {
    const p = { id: doc.id, ...doc.data() };
    if (esPlantilla(p.descripcion)) pendientes.push(p);
  });

  console.log(`Productos a actualizar: ${pendientes.length}`);
  if (!APPLY) console.log("(dry-run — usa --apply para escribir)\n");

  let ok = 0;
  for (const p of pendientes) {
    const catNombre = catMap[p.categoria] || "";
    const subcatNombre =
      subMap[p.subcategoria] || subsubMap[p.subsubcategoria] || "";
    const desc = generarDescripcion(p, catNombre, subcatNombre);
    console.log(`\n[${p.id}] ${p.nombre}`);
    console.log(`  → ${desc}`);
    if (APPLY) {
      await db.collection("productos").doc(p.id).update({ descripcion: desc });
      ok++;
    }
  }
  if (APPLY) console.log(`\n✅ ${ok} descripciones guardadas`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
