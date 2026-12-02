import { db } from "./firebase";
import { collection, addDoc, getDocs, doc, updateDoc, arrayUnion, serverTimestamp, deleteDoc, arrayRemove, getDoc } from "firebase/firestore";

const COLLECTION = "atributos";

export type ValorAtributo = {
  nombre: string;
  precio?: number;
};

export type Atributo = {
  id?: string;
  nombre: string;
  valores: ValorAtributo[];
  createdAt?: number;
  fechaCreacion?: any;
};

export async function obtenerAtributos(): Promise<Atributo[]> {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map(d => ({ id: d.id, ...(d.data() as any) }));
}

export async function crearAtributo(nombre: string): Promise<string> {
  const docRef = await addDoc(collection(db, COLLECTION), {
    nombre,
    valores: [] as ValorAtributo[],
    createdAt: Date.now(),
    fechaCreacion: serverTimestamp(),
  });
  return docRef.id;
}

export async function agregarValorAtributo(atributoId: string, valor: string): Promise<void> {
  const ref = doc(db, COLLECTION, atributoId);
  await updateDoc(ref, {
    valores: arrayUnion({ nombre: valor } as ValorAtributo),
  });
}

export async function eliminarValorAtributo(atributoId: string, valor: string): Promise<void> {
  const ref = doc(db, COLLECTION, atributoId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Atributo no encontrado');
  const data = snap.data() as any;
  const valoresRaw = Array.isArray(data.valores) ? data.valores : [];

  // Normalizar valores al nuevo formato y limpiar precios undefined
  const valores: ValorAtributo[] = valoresRaw.map((v: any) => {
    if (typeof v === 'string') {
      return { nombre: v };
    }
    // Eliminar precio si es undefined
    const normalized: ValorAtributo = { nombre: v.nombre };
    if (v.precio !== undefined && v.precio !== null) {
      normalized.precio = v.precio;
    }
    return normalized;
  });

  const filtered = valores.filter(v => v.nombre !== valor);
  await updateDoc(ref, { valores: filtered });
}

export async function renombrarValorAtributo(atributoId: string, oldValue: string, newValue: string): Promise<void> {
  const ref = doc(db, COLLECTION, atributoId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Atributo no encontrado');
  const data = snap.data() as any;
  const valoresRaw = Array.isArray(data.valores) ? data.valores : [];

  // Normalizar y limpiar valores
  const valores: ValorAtributo[] = valoresRaw.map((v: any) => {
    if (typeof v === 'string') {
      return { nombre: v };
    }
    const cleaned: ValorAtributo = { nombre: v.nombre };
    if (v.precio !== undefined && v.precio !== null) {
      cleaned.precio = v.precio;
    }
    return cleaned;
  });

  const idx = valores.findIndex(v => v.nombre === oldValue);
  if (idx === -1) throw new Error('Valor no encontrado');
  valores[idx].nombre = newValue;

  // Limpiar undefined antes de enviar
  const cleanValores = valores.map((v: any) => {
    const cleaned: any = { nombre: v.nombre };
    if (v.precio !== undefined && v.precio !== null) {
      cleaned.precio = v.precio;
    }
    return cleaned;
  });

  await updateDoc(ref, { valores: cleanValores });
}

export async function actualizarAtributo(id: string, data: Partial<Atributo>) {
  const ref = doc(db, COLLECTION, id);
  await updateDoc(ref, data as any);
}

export async function eliminarAtributo(id: string): Promise<void> {
  const ref = doc(db, COLLECTION, id);
  await deleteDoc(ref);
}

export async function actualizarPrecioValorAtributo(atributoId: string, valorNombre: string, precio?: number): Promise<void> {
  const ref = doc(db, COLLECTION, atributoId);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Atributo no encontrado');
  const data = snap.data() as any;
  const valoresRaw = Array.isArray(data.valores) ? data.valores : [];

  // Normalizar valores al nuevo formato (convertir strings a objetos)
  const valores: ValorAtributo[] = valoresRaw.map((v: any) => {
    if (typeof v === 'string') {
      return { nombre: v };
    }
    return v;
  });

  const idx = valores.findIndex(v => v.nombre === valorNombre);
  if (idx === -1) throw new Error('Valor no encontrado');

  // Si precio es undefined, eliminar el campo precio
  if (precio === undefined) {
    delete valores[idx].precio;
  } else {
    valores[idx].precio = precio;
  }

  // Limpiar undefined recursivamente antes de enviar
  const cleanValores = valores.map((v: any) => {
    const cleaned: any = { nombre: v.nombre };
    if (v.precio !== undefined && v.precio !== null) {
      cleaned.precio = v.precio;
    }
    return cleaned;
  });

  // Usar una función de limpieza profunda para todo el objeto
  const cleanData = cleanUndefinedDeep({ valores: cleanValores });

  await updateDoc(ref, cleanData);
}

// Función auxiliar para limpiar undefined recursivamente
function cleanUndefinedDeep(obj: any): any {
  if (Array.isArray(obj)) {
    return obj.map(cleanUndefinedDeep);
  } else if (obj && typeof obj === "object") {
    return Object.fromEntries(
      Object.entries(obj)
        .filter(([_, v]) => v !== undefined)
        .map(([k, v]) => [k, cleanUndefinedDeep(v)])
    );
  }
  return obj;
}
