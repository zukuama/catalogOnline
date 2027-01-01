import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  collection,
  getDocs,
  writeBatch
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { FIREBASE_CONFIG } from "./config.js";

const app = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(app);
export const db = getFirestore(app);

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const TOKEN_KEY = "catalog_drive_token";
const FOLDER_KEY = "catalog_drive_folder_id";

export function obtenerTokenDrive() {
  return sessionStorage.getItem(TOKEN_KEY) || "";
}

export function guardarTokenDrive(token) {
  if (token) sessionStorage.setItem(TOKEN_KEY, token);
}

export function limpiarSesionDrive() {
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(FOLDER_KEY);
}

export function observarUsuario(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function loginGoogleConDrive(forcePrompt = false) {
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_SCOPE);
  if (forcePrompt) {
    provider.setCustomParameters({ prompt: "consent" });
  }

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken || "";
  if (token) guardarTokenDrive(token);

  // Asegurar documento base de la tienda para el uid del propietario
  const storeRef = doc(db, "stores", result.user.uid);
  const snap = await getDoc(storeRef);
  if (!snap.exists()) {
    await setDoc(storeRef, {
      ownerUid: result.user.uid,
      ownerEmail: result.user.email || "",
      ownerName: result.user.displayName || "",
      creadoEn: Date.now(),
      actualizadoEn: Date.now()
    });
  }

  return { user: result.user, accessToken: token };
}

export async function cerrarSesionGoogle() {
  limpiarSesionDrive();
  await signOut(auth);
}

function dataUrlABlob(dataUrl) {
  const [meta, base64] = dataUrl.split(",");
  const mimeMatch = meta.match(/data:(.*?);base64/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function asegurarCarpetaDrive(token) {
  const cached = sessionStorage.getItem(FOLDER_KEY);
  if (cached) return cached;

  const query = encodeURIComponent(
    "name='CatalogOnline_Fotos' and mimeType='application/vnd.google-apps.folder' and trashed=false"
  );
  const buscar = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (buscar.status === 401) throw new Error("DRIVE_TOKEN_EXPIRED");
  if (!buscar.ok) throw new Error("No se pudo consultar la carpeta en Google Drive.");

  const data = await buscar.json();
  if (data.files && data.files.length > 0) {
    sessionStorage.setItem(FOLDER_KEY, data.files[0].id);
    return data.files[0].id;
  }

  const crear = await fetch("https://www.googleapis.com/drive/v3/files", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "CatalogOnline_Fotos",
      mimeType: "application/vnd.google-apps.folder"
    })
  });
  if (!crear.ok) throw new Error("No se pudo crear la carpeta CatalogOnline_Fotos.");
  const creada = await crear.json();
  sessionStorage.setItem(FOLDER_KEY, creada.id);
  return creada.id;
}

export async function subirImagenADrive(dataUrl, nombreArchivo, existingFileId = "") {
  if (!dataUrl || !dataUrl.startsWith("data:")) {
    return { url: dataUrl || "", fileId: existingFileId || "" };
  }

  let token = obtenerTokenDrive();
  if (!token) {
    const authRes = await loginGoogleConDrive(false);
    token = authRes.accessToken;
    if (!token) throw new Error("DRIVE_TOKEN_EXPIRED");
  }

  const folderId = await asegurarCarpetaDrive(token);
  const blob = dataUrlABlob(dataUrl);
  const metadata = {
    name: nombreArchivo,
    mimeType: blob.type || "image/jpeg"
  };

  let endpoint = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id";
  let method = "POST";

  if (existingFileId) {
    endpoint = `https://www.googleapis.com/upload/drive/v3/files/${existingFileId}?uploadType=multipart&fields=id`;
    method = "PATCH";
  } else {
    metadata.parents = [folderId];
  }

  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append("file", blob);

  let res = await fetch(endpoint, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    body: form
  });

  if (res.status === 401) {
    const reAuth = await loginGoogleConDrive(true);
    token = reAuth.accessToken;
    if (!token) throw new Error("DRIVE_TOKEN_EXPIRED");
    res = await fetch(endpoint, {
      method,
      headers: { Authorization: `Bearer ${token}` },
      body: form
    });
  }

  if (!res.ok) {
    throw new Error(`Error al subir foto a Drive (${res.status})`);
  }

  const archivo = await res.json();
  const fileId = archivo.id;

  // Permiso de lectura público solo para que el comprador vea la foto en el catálogo
  await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ role: "reader", type: "anyone" })
  });

  return {
    fileId,
    url: `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`
  };
}

export async function sincronizarCatalogoFirestore(uid, ajustes, productos, borradosCodigos = []) {
  const storeRef = doc(db, "stores", uid);
  await setDoc(storeRef, {
    ownerUid: uid,
    config: ajustes,
    actualizadoEn: Date.now()
  }, { merge: true });

  const batch = writeBatch(db);
  for (const p of productos) {
    const pRef = doc(db, "stores", uid, "products", p.codigo);
    batch.set(pRef, p, { merge: true });
  }
  for (const codigo of borradosCodigos) {
    const pRef = doc(db, "stores", uid, "products", codigo);
    batch.delete(pRef);
  }
  await batch.commit();
}

export async function cargarCatalogoRemoto(uid) {
  const storeSnap = await getDoc(doc(db, "stores", uid));
  const prodSnap = await getDocs(collection(db, "stores", uid, "products"));
  const productos = prodSnap.docs.map(d => d.data());
  const config = storeSnap.exists() ? (storeSnap.data().config || null) : null;
  return { config, productos };
}
