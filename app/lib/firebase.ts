// Inicialización de Firebase para el cliente (navegador)
import { initializeApp, getApps, getApp } from "firebase/app";

import { getAuth } from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  type Firestore,
} from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Solo inicializa si no hay apps
const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export { app };

/**
 * Firestore compatible con Safari / iPad:
 * - Sin persistencia en IndexedDB: en Safari puede bloquearse o tardar muchísimo
 *   y dejar las consultas (getDocs) colgadas para siempre.
 * - Caché en memoria: la página ya cachea en sessionStorage, no hace falta más.
 * - Auto-detección de long-polling: si WebChannel/WebSocket falla
 *   (Safari, redes con proxy, bloqueadores), cambia solo a long-polling.
 */
function createDb(): Firestore {
  try {
    return initializeFirestore(app, {
      localCache: memoryLocalCache(),
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    // Ya estaba inicializado (HMR en desarrollo o segunda carga del módulo)
    return getFirestore(app);
  }
}

export const auth = getAuth(app);
export const db = createDb();
export const storage = getStorage(app);