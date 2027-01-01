import { CONFIG, FIREBASE_CONFIG } from "./config.js";
import { activarLoggerGlobal, logError } from "./logger.js";
import { loginLocal, usuarioLocalActual } from "./auth-local.js";

activarLoggerGlobal();

const $ = (id) => document.getElementById(id);

document.documentElement.style.setProperty("--principal", CONFIG.color);

function configPareceReal() {
  const k = FIREBASE_CONFIG?.apiKey || "";
  const d = FIREBASE_CONFIG?.authDomain || "";
  return Boolean(k && d && !k.startsWith("TU_") && !d.includes("tu_proyecto"));
}

function setEstado(msg, esError = false) {
  const el = $("login-estado");
  if (!el) return;
  el.textContent = msg;
  el.style.color = esError ? "#b91c1c" : "#374151";
}

// Si ya entró con el login local, va directo al panel
if (usuarioLocalActual()) {
  window.location.replace("admin.html");
}

// Login local: correo y contraseña, sin internet
$("form-login-local")?.addEventListener("submit", (e) => {
  e.preventDefault();
  try {
    loginLocal($("email").value, $("password").value);
    window.location.replace("admin.html");
  } catch (err) {
    setEstado(err.message, true);
    logError("login local", err);
  }
});

// Firebase solo se carga si hay internet y las credenciales son reales
if (navigator.onLine && configPareceReal()) {
  import("./firebase-drive.js")
    .then(({ observarUsuario }) => {
      observarUsuario((user) => {
        if (user) {
          setEstado(`Sesión activa: ${user.email || user.displayName}. Redirigiendo...`);
          window.location.replace("admin.html");
        }
      });
    })
    .catch((err) => logError("firebase", err));
}

// Botón de Google
$("btn-login-google")?.addEventListener("click", async () => {
  if (!navigator.onLine) {
    setEstado("Sin internet: usá el ingreso con correo y contraseña.", true);
    return;
  }

  if (!configPareceReal()) {
    setEstado("Falta configurar FIREBASE_CONFIG en js/config.js.", true);
    return;
  }

  const btn = $("btn-login-google");
  btn.disabled = true;
  setEstado("Abriendo ventana de Google...");

  try {
    const { loginGoogleConDrive } = await import("./firebase-drive.js");
    await loginGoogleConDrive(false);
    window.location.replace("admin.html");
  } catch (err) {
    setEstado(err?.message || "No se pudo iniciar sesión con Google.", true);
    logError("login Google", err);
    btn.disabled = false;
  }
});