export function logError(contexto, error) {
  console.error(`[ERROR] ${contexto}:`, error?.message || error);
}

export function activarLoggerGlobal() {
  window.addEventListener("error", (e) => {
    console.error("[ERROR]", e.message, `${e.filename}:${e.lineno}`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    console.error("[ERROR] Promesa:", e.reason?.message || e.reason);
  });
}