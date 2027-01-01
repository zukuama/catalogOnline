import { USUARIO_LOCAL } from "./config.js";

const KEY = "catalogo_sesion_local";

export function loginLocal(email, password) {
  const u = USUARIO_LOCAL;
  if (!u) throw new Error("Falta USUARIO_LOCAL en config.js");

  const correo = email.trim().toLowerCase();

  // SOLO PARA PRUEBAS: correo y contraseña vacíos = entra directo.
  // Borrar este bloque antes de publicar o entregar.
  const esPrueba = correo === "" && password === "";

  if (!esPrueba && (correo !== u.email.toLowerCase() || password !== u.password)) {
    throw new Error("Correo o contraseña incorrectos.");
  }

  sessionStorage.setItem(KEY, JSON.stringify({
    email: u.email,
    nombre: u.nombre || "Admin"
  }));
}

export function usuarioLocalActual() {
  try { return JSON.parse(sessionStorage.getItem(KEY)); } catch { return null; }
}

export function logoutLocal() {
  sessionStorage.removeItem(KEY);
}