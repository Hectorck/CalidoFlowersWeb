import React, { useEffect, useState } from "react";
import { db } from "../../lib/firebase";
import {
  collection,
  getDocs,
  setDoc,
  doc,
  deleteDoc,
  onSnapshot
} from "firebase/firestore";

const COLLECTION = "tipos-flores";

export default function TiposFloresAdminPanel() {
  const [tiposFlores, setTiposFlores] = useState([]);
  const [nuevoTipo, setNuevoTipo] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, COLLECTION), snap => {
      setTiposFlores(snap.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    });
    return () => unsub();
  }, []);

  const agregarTipoFlor = async () => {
    if (!nuevoTipo.trim()) return;
    setLoading(true);
    await setDoc(doc(db, COLLECTION, nuevoTipo.toLowerCase().replace(/\s+/g, "_")), {
      nombre: nuevoTipo
    });
    setNuevoTipo("");
    setLoading(false);
  };

  const eliminarTipoFlor = async (id) => {
    await deleteDoc(doc(db, COLLECTION, id));
  };

  return (
    <div className="max-w-xl mx-auto bg-white rounded-xl shadow p-6">
      <h2 className="text-xl font-bold mb-4 text-green-700">Gestión de Tipos de Flores</h2>
      <div className="flex gap-2 mb-4">
        <input
          type="text"
          className="flex-1 border rounded px-3 py-2"
          placeholder="Nuevo tipo de flor..."
          value={nuevoTipo}
          onChange={e => setNuevoTipo(e.target.value)}
        />
        <button
          className="bg-green-700 text-white px-4 py-2 rounded font-bold"
          onClick={agregarTipoFlor}
          disabled={loading}
        >
          Agregar tipo
        </button>
      </div>
      <ul className="divide-y">
        {tiposFlores.map(tipo => (
          <li key={tipo.id} className="py-2 flex items-center justify-between">
            <span className="font-semibold text-green-700">{tipo.nombre}</span>
            <button
              className="text-xs bg-red-100 text-red-700 px-2 py-1 rounded hover:bg-red-200"
              onClick={() => eliminarTipoFlor(tipo.id)}
            >
              Eliminar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
