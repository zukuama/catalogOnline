const ajustesGuardados = JSON.parse(localStorage.getItem("ajustesNegocio") || "{}");

// Completá estos datos con los de tu proyecto en Firebase Console -> Configuración del proyecto
export const FIREBASE_CONFIG = {
  apiKey: "TU_API_KEY",
  authDomain: "TU_PROYECTO.firebaseapp.com",
  projectId: "TU_PROJECT_ID",
  storageBucket: "TU_PROYECTO.appspot.com",
  messagingSenderId: "TU_SENDER_ID",
  appId: "TU_APP_ID"
};

// Solo para entrar sin internet mientras desarrollás. Sacalo antes de vender/entregar.
export const USUARIO_LOCAL = {
  email: "damian.t.e.sena@gmail.com",
  password: "samuel12",
  nombre: "Admin"
};

export const CONFIG_BASE = {
  negocio: "Mi Negocio",
  slogan: "Pedí desde el catálogo y te lo llevamos",
  moneda: "$",
  whatsapp: "5491164032664",
  color: "#16a34a",
  fotoNegocio: "",
  fotoNegocioDriveId: "",
  infoNegocio: "",
  mostrarFoto: true,
  mostrarSlogan: true,
  mostrarInfo: true,
  horarioApertura: "09:00",
  horarioCierre: "21:00",
  mostrarHorario: true,
  banner: "",
  bannerDriveId: "",
  bannerTexto: "",
  mostrarBanner: true
};

export const CONFIG = {
  ...CONFIG_BASE,
  ...ajustesGuardados
};

export function guardarAjustes(ajustes) {
  const fusion = { ...CONFIG, ...ajustes };
  Object.assign(CONFIG, fusion);
  localStorage.setItem("ajustesNegocio", JSON.stringify(fusion));
  return fusion;
}