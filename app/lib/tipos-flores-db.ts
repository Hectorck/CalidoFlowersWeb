import { db } from "./firebase";
import {
  collection,
  getDocs,
  setDoc,
  doc,
  deleteDoc,
  onSnapshot
} from "firebase/firestore";

const COLLECTION = "tipos-flores";

export async function obtenerTiposFlores() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
}

export async function guardarTipoFlor(nombre) {
  await setDoc(doc(db, COLLECTION, nombre.toLowerCase().replace(/\s+/g, "_")), { nombre });
}

export async function eliminarTipoFlor(id) {
  await deleteDoc(doc(db, COLLECTION, id));
}
