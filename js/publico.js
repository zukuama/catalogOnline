import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  collection,
  getDocs
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { FIREBASE_CONFIG } from "./config.js";

function configFirebaseValida() {
  return Boolean(
    FIREBASE_CONFIG &&
    FIREBASE_CONFIG.apiKey &&
    !String(FIREBASE_CONFIG.apiKey).startsWith("TU_") &&
    FIREBASE_CONFIG.projectId &&
    !String(FIREBASE_CONFIG.projectId).startsWith("TU_")
  );
}

function obtenerDbSeguro() {
  if (!configFirebaseValida()) return null;
  const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  return getFirestore(app);
}

export function obtenerTiendaIdDeUrl() {
  const params = new URLSearchParams(window.location.search);
  return (params.get("tienda") || "").trim();
}

export async function cargarTiendaPublica(tiendaId = obtenerTiendaIdDeUrl()) {
  if (!tiendaId) {
    return { modo: "local", tiendaId: "", config: null, productos: null };
  }

  const db = obtenerDbSeguro();
  if (!db) {
    return { modo: "local", tiendaId, config: null, productos: null };
  }

  const storeSnap = await getDoc(doc(db, "stores", tiendaId));
  if (!storeSnap.exists()) {
    return { modo: "no-encontrada", tiendaId, config: null, productos: [] };
  }

  const prodSnap = await getDocs(collection(db, "stores", tiendaId, "products"));
  const productos = prodSnap.docs
    .map(d => d.data())
    .filter(p => p && p.estado !== "oculto");

  const data = storeSnap.data() || {};
  return {
    modo: "remota",
    tiendaId,
    config: data.config || null,
    productos
  };
}

export async function aplicarCatalogoPublicoEnLocalStorage() {
  const res = await cargarTiendaPublica();
  if (res.modo !== "remota") return res;

  if (res.config) {
    localStorage.setItem("ajustesNegocio", JSON.stringify(res.config));
  }
  if (Array.isArray(res.productos)) {
    localStorage.setItem("productosCatalogo", JSON.stringify(res.productos));
  }
  return res;
}
