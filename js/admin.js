import { Storage } from "./storage.js";
import { CONFIG, FIREBASE_CONFIG, guardarAjustes } from "./config.js";
import { activarLoggerGlobal, logError } from "./logger.js";
import { usuarioLocalActual, logoutLocal } from "./auth-local.js";
import { crearGestorFotos } from "./fotos-producto.js?v=3";

activarLoggerGlobal();

const sesionLocal = usuarioLocalActual();
if (!sesionLocal) {
  window.location.replace("login.html");
}

let fb = null;
async function cargarFirebase() {
  if (!navigator.onLine) {
    throw new Error("Sin internet: los cambios quedan en borrador local.");
  }
  if (!fb) fb = await import("./firebase-drive.js");
  return fb;
}

let fotoNegocioActual = CONFIG.fotoNegocio;
let fotoNegocioDriveId = CONFIG.fotoNegocioDriveId || "";
let bannerActual = CONFIG.banner;
let bannerDriveId = CONFIG.bannerDriveId || "";

let hayCambiosPendientes = false;
let codigosPendientesSync = new Set();
let codigosBorradosPendientes = new Set();
let ajustesPendientesSync = false;
let accionPendienteSalida = null;
let usuarioActual = null;

const AVISO_UNICO_KEY = "catalog_aviso_salida_visto";
const $ = id => document.getElementById(id);

const gestorFotos = crearGestorFotos({
  alUsarFotoNegocio(resultado) {
    fotoNegocioActual = resultado;
    fotoNegocioDriveId = "";
    $("ajuste-foto-previa").src = resultado;
    $("ajuste-foto-previa").hidden = false;
  },
  alCancelarNegocio() {
    $("ajuste-foto").value = "";
  }
});

document.documentElement.style.setProperty("--principal", CONFIG.color);

function actualizarEtiquetasSesion() {
  const textoSesion = usuarioActual
    ? (usuarioActual.displayName || usuarioActual.email || "Conectado")
    : (sesionLocal?.email || "Modo prueba");
  if ($("usuario-actual")) $("usuario-actual").textContent = textoSesion;
  if ($("nombre-usuario")) $("nombre-usuario").textContent = textoSesion;
}

function actualizarLinksCompartir() {
  const linkBase = new URL("index.html", location.href);
  if (usuarioActual?.uid) {
    linkBase.searchParams.set("tienda", usuarioActual.uid);
  }
  const linkCatalogo = linkBase.href;
  if ($("link-catalogo")) $("link-catalogo").value = linkCatalogo;

  const textoCompartir = `🛍️ Mirá el catálogo de ${CONFIG.negocio} y hacé tu pedido acá: ${linkCatalogo}`;
  if ($("btn-compartir-whatsapp")) {
    $("btn-compartir-whatsapp").href =
      `https://wa.me/?text=${encodeURIComponent(textoCompartir)}`;
  }
  return { linkCatalogo, textoCompartir };
}

function marcarSucio(codigoProducto = null, esAjuste = false) {
  hayCambiosPendientes = true;
  if (codigoProducto) {
    codigosPendientesSync.add(codigoProducto);
    codigosBorradosPendientes.delete(codigoProducto);
  }
  if (esAjuste) ajustesPendientesSync = true;
  actualizarIndicadorSync();
}

function limpiarSucio() {
  hayCambiosPendientes = false;
  codigosPendientesSync.clear();
  codigosBorradosPendientes.clear();
  ajustesPendientesSync = false;
  actualizarIndicadorSync();
}

function actualizarIndicadorSync() {
  actualizarEtiquetasSesion();
  const el = $("estado-sync");
  if (!el) return;
  if (!usuarioActual) {
    el.textContent = navigator.onLine
      ? "Modo borrador local · Iniciá sesión con Google para sincronizar"
      : "Sin internet · Trabajando en borrador local";
    return;
  }
  if (hayCambiosPendientes) {
    const total =
      codigosPendientesSync.size +
      codigosBorradosPendientes.size +
      (ajustesPendientesSync ? 1 : 0);
    el.textContent = `Borrador local con ${total} cambio(s) sin publicar`;
  } else {
    el.textContent = "Sincronizado con Drive y Firestore";
  }
}

function normalizarCategoria(texto) {
  return String(texto || "").trim().toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/(^|\s)\S/g, letra => letra.toUpperCase());
}

function cargarCategorias(seleccionada = "") {
  const select = $("categoria-select");
  if (!select) return;

  const lista = Array.isArray(Storage.obtenerProductos()) ? Storage.obtenerProductos() : [];
  const categorias = [...new Set(
    lista
      .map(p => (p && p.categoria ? String(p.categoria).trim() : ""))
      .filter(Boolean)
  )].sort((a, b) => a.localeCompare(b));

  select.innerHTML =
    (categorias.length
      ? categorias.map(c => `<option value="${c}">${c}</option>`).join("")
      : `<option value="" disabled selected>Elegí una categoría</option>`) +
    `<option value="__nueva__">+ Nueva categoría...</option>`;

  if (seleccionada && categorias.includes(seleccionada)) {
    select.value = seleccionada;
  }
  actualizarCampoNueva();
}

function actualizarCampoNueva() {
  const select = $("categoria-select");
  const nueva = $("categoria-nueva");
  if (!select || !nueva) return;
  const esNueva = select.value === "__nueva__";
  nueva.hidden = !esNueva;
  nueva.required = esNueva;
  if (esNueva) nueva.focus();
}

function obtenerCategoria() {
  const select = $("categoria-select");
  if (!select) return "";
  if (select.value === "__nueva__") {
    return normalizarCategoria($("categoria-nueva")?.value || "");
  }
  return select.value;
}

if ($("categoria-select")) {
  $("categoria-select").addEventListener("change", actualizarCampoNueva);
}

function renderizar() {
  const listaEl = $("lista-admin");
  if (!listaEl) return;
  const productos = Storage.obtenerProductos();
  listaEl.innerHTML = productos.map(p => `
    <div class="item-admin ${p.estado === "oculto" ? "oculto" : ""}">
      <span class="mini">${p.foto ? `<img src="${p.foto}" alt="">` : p.emoji || "📦"}</span>
      <div class="datos">
        <strong>${p.nombre}</strong>
        <small>${p.codigo} · ${p.categoria} · ${CONFIG.moneda}${Number(p.precio || 0).toLocaleString("es-AR")}${p.precioAnterior ? ` (antes ${CONFIG.moneda}${Number(p.precioAnterior).toLocaleString("es-AR")})` : ""} · Stock: ${p.stock ?? "sin control"} · ${p.estado}</small>
      </div>
      <button type="button" data-editar="${p.codigo}">Editar</button>
      <button type="button" data-ocultar="${p.codigo}">${p.estado === "oculto" ? "Mostrar" : "Ocultar"}</button>
      <button type="button" data-borrar="${p.codigo}" class="peligro">Borrar</button>
    </div>`).join("");
}
// ---------- Ajustes ----------
function cargarAjustesEnFormulario() {
  fotoNegocioActual = CONFIG.fotoNegocio;
  fotoNegocioDriveId = CONFIG.fotoNegocioDriveId || "";
  bannerActual = CONFIG.banner;
  bannerDriveId = CONFIG.bannerDriveId || "";

  if ($("ajuste-negocio")) $("ajuste-negocio").value = CONFIG.negocio || "";
  if ($("ajuste-slogan")) $("ajuste-slogan").value = CONFIG.slogan || "";
  if ($("ajuste-info")) $("ajuste-info").value = CONFIG.infoNegocio || "";
  if ($("ajuste-color")) $("ajuste-color").value = CONFIG.color || "#16a34a";
  if ($("ajuste-whatsapp")) $("ajuste-whatsapp").value = CONFIG.whatsapp || "";
  if ($("ajuste-apertura")) $("ajuste-apertura").value = CONFIG.horarioApertura || "09:00";
  if ($("ajuste-cierre")) $("ajuste-cierre").value = CONFIG.horarioCierre || "21:00";
  if ($("ajuste-banner-texto")) $("ajuste-banner-texto").value = CONFIG.bannerTexto || "";

  if ($("ajuste-mostrar-foto")) $("ajuste-mostrar-foto").checked = !!CONFIG.mostrarFoto;
  if ($("ajuste-mostrar-slogan")) $("ajuste-mostrar-slogan").checked = !!CONFIG.mostrarSlogan;
  if ($("ajuste-mostrar-info")) $("ajuste-mostrar-info").checked = !!CONFIG.mostrarInfo;
  if ($("ajuste-mostrar-horario")) $("ajuste-mostrar-horario").checked = !!CONFIG.mostrarHorario;
  if ($("ajuste-mostrar-banner")) $("ajuste-mostrar-banner").checked = !!CONFIG.mostrarBanner;

  if ($("ajuste-foto-previa")) {
    $("ajuste-foto-previa").src = fotoNegocioActual || "";
    $("ajuste-foto-previa").hidden = !fotoNegocioActual;
  }
  if ($("ajuste-banner-previa")) {
    $("ajuste-banner-previa").src = bannerActual || "";
    $("ajuste-banner-previa").hidden = !bannerActual;
  }
  actualizarEtiquetasSesion();
  actualizarLinksCompartir();
}

function normalizarWhatsapp(texto) {
  let numero = String(texto || "").replace(/\D/g, "");
  if (numero.startsWith("00")) numero = numero.slice(2);
  if (numero.startsWith("549")) return numero;
  if (numero.startsWith("54")) return "549" + numero.slice(2);
  if (numero.startsWith("0")) numero = numero.slice(1);
  if (numero.length === 10) return "549" + numero;
  return numero;
}

if ($("btn-ajustes")) {
  $("btn-ajustes").onclick = () => {
    cargarAjustesEnFormulario();
    $("modal-ajustes").hidden = false;
  };
}

if ($("cerrar-ajustes")) {
  $("cerrar-ajustes").onclick = () => {
    $("modal-ajustes").hidden = true;
  };
}

if ($("modal-ajustes")) {
  $("modal-ajustes").addEventListener("click", e => {
    if (e.target.id === "modal-ajustes") $("modal-ajustes").hidden = true;
  });
}

if ($("guardar-ajustes")) {
  $("guardar-ajustes").onclick = () => {
    guardarAjustes({
      negocio: $("ajuste-negocio").value.trim() || "Mi Negocio",
      slogan: $("ajuste-slogan").value.trim(),
      infoNegocio: $("ajuste-info").value.trim(),
      color: $("ajuste-color").value,
      whatsapp: normalizarWhatsapp($("ajuste-whatsapp").value),
      horarioApertura: $("ajuste-apertura").value || "09:00",
      horarioCierre: $("ajuste-cierre").value || "21:00",
      bannerTexto: $("ajuste-banner-texto").value.trim(),
      mostrarFoto: $("ajuste-mostrar-foto").checked,
      mostrarSlogan: $("ajuste-mostrar-slogan").checked,
      mostrarInfo: $("ajuste-mostrar-info").checked,
      mostrarHorario: $("ajuste-mostrar-horario").checked,
      mostrarBanner: $("ajuste-mostrar-banner").checked,
      fotoNegocio: fotoNegocioActual,
      fotoNegocioDriveId,
      banner: bannerActual,
      bannerDriveId
    });
    document.documentElement.style.setProperty("--principal", CONFIG.color);
    actualizarLinksCompartir();
    marcarSucio(null, true);
    $("modal-ajustes").hidden = true;
    alert("Ajustes guardados en el borrador. Tocá Guardar y publicar todo para subirlos.");
  };
}

if ($("ajuste-foto")) {
  $("ajuste-foto").addEventListener("change", e => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => gestorFotos.abrirRecorteNegocio(lector.result);
    lector.readAsDataURL(archivo);
  });
}

if ($("ajuste-banner")) {
  $("ajuste-banner").addEventListener("change", e => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => {
      const img = new Image();
      img.onload = () => {
        const escala = Math.min(1, 1200 / img.naturalWidth);
        const lienzo = document.createElement("canvas");
        lienzo.width = img.naturalWidth * escala;
        lienzo.height = img.naturalHeight * escala;
        lienzo.getContext("2d").drawImage(img, 0, 0, lienzo.width, lienzo.height);
        bannerActual = lienzo.toDataURL("image/jpeg", 0.82);
        bannerDriveId = "";
        $("ajuste-banner-previa").src = bannerActual;
        $("ajuste-banner-previa").hidden = false;
      };
      img.src = lector.result;
    };
    lector.readAsDataURL(archivo);
  });
}

// ---------- Formulario (borrador local) ----------
if ($("formulario")) {
  $("formulario").addEventListener("submit", e => {
    e.preventDefault();
    const categoria = obtenerCategoria();
    if (!categoria) return alert("Elegí o escribí una categoría");

    const stockTexto = $("stock").value;
    const anteriorTexto = $("precio-anterior") ? $("precio-anterior").value : "";
    const codigo = $("codigo").value || Storage.generarCodigo();
    const existente = Storage.obtenerProductos().find(p => p.codigo === codigo);
    const fotosActuales = gestorFotos.obtener();

    try {
      Storage.guardarProducto({
        codigo,
        nombre: $("nombre").value.trim(),
        descripcion: $("descripcion").value.trim(),
        precio: Number($("precio").value),
        precioAnterior: anteriorTexto === "" ? null : Number(anteriorTexto),
        stock: stockTexto === "" ? null : Number(stockTexto),
        categoria,
        emoji: $("emoji").value || "📦",
        foto: fotosActuales[0]?.src || "",
        fotos: fotosActuales.map(f => f.src),
        fotosDriveIds: fotosActuales.map(f => f.driveId || ""),
        fotoDriveId: fotosActuales[0]?.driveId || "",
        estado: $("estado").value,
        nuevo: $("nuevo").checked,
        creadoEn: existente ? existente.creadoEn : Date.now()
      });
    } catch (err) {
      alert(err.message);
      return;
    }

    marcarSucio(codigo, false);
    limpiar();
    cargarCategorias(categoria);
    renderizar();
  });
}

if ($("lista-admin")) {
  $("lista-admin").addEventListener("click", e => {
    const { editar, ocultar, borrar } = e.target.dataset;
    const productos = Storage.obtenerProductos();

    if (editar) {
      const p = productos.find(x => x.codigo === editar);
      if (!p) return;
      $("codigo").value = p.codigo;
      $("nombre").value = p.nombre;
      $("descripcion").value = p.descripcion;
      $("precio").value = p.precio;
      if ($("precio-anterior")) $("precio-anterior").value = p.precioAnterior ?? "";
      $("stock").value = p.stock ?? "";
      $("emoji").value = p.emoji || "";
      $("estado").value = p.estado;
      $("nuevo").checked = p.nuevo;
      const fotosGuardadas = p.fotos?.length ? p.fotos : [p.foto].filter(Boolean);
      gestorFotos.establecer(fotosGuardadas.map((src, i) => ({
        src,
        driveId: p.fotosDriveIds?.[i] || (i === 0 ? p.fotoDriveId || "" : "")
      })));
      cargarCategorias(p.categoria);
      $("titulo-form").textContent = "Editar " + p.codigo;
      $("btn-cancelar").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    if (ocultar) {
      const p = productos.find(x => x.codigo === ocultar);
      if (!p) return;
      p.estado = p.estado === "oculto" ? "disponible" : "oculto";
      Storage.guardarProducto(p);
      marcarSucio(p.codigo, false);
      renderizar();
    }
    if (borrar && confirm("¿Borrar este producto del borrador?")) {
      Storage.eliminarProducto(borrar);
      codigosBorradosPendientes.add(borrar);
      codigosPendientesSync.delete(borrar);
      hayCambiosPendientes = true;
      actualizarIndicadorSync();
      cargarCategorias();
      renderizar();
    }
  });
}

function limpiar() {
  $("formulario").reset();
  $("codigo").value = "";
  gestorFotos.limpiar();
  $("categoria-nueva").value = "";
  $("titulo-form").textContent = "Nuevo producto";
  $("btn-cancelar").hidden = true;
  cargarCategorias();
}

if ($("btn-cancelar")) $("btn-cancelar").onclick = limpiar;
if ($("btn-restablecer")) {
  $("btn-restablecer").onclick = () => {
    if (confirm("Vuelven los productos de ejemplo. ¿Seguir?")) {
      Storage.restablecer();
      marcarSucio(null, true);
      limpiar();
      renderizar();
    }
  };
}
// ---------- Sincronización en lote ----------
async function sincronizarTodoEnLote() {
  const {
    loginGoogleConDrive,
    subirImagenADrive,
    sincronizarCatalogoFirestore,
    obtenerTokenDrive
  } = await cargarFirebase();

  if (!usuarioActual) {
    const res = await loginGoogleConDrive(false);
    usuarioActual = res.user;
    actualizarIndicadorSync();
    actualizarLinksCompartir();
  }

  if (!obtenerTokenDrive()) {
    await loginGoogleConDrive(true);
  }

  const btn = $("btn-sincronizar");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Subiendo a Drive...";
  }

  try {
    const configActual = { ...CONFIG };

    if (ajustesPendientesSync) {
      if (configActual.fotoNegocio && configActual.fotoNegocio.startsWith("data:")) {
        const up = await subirImagenADrive(
          configActual.fotoNegocio,
          `negocio_${usuarioActual.uid}.jpg`,
          configActual.fotoNegocioDriveId || ""
        );
        configActual.fotoNegocio = up.url;
        configActual.fotoNegocioDriveId = up.fileId;
      }
      if (configActual.banner && configActual.banner.startsWith("data:")) {
        const upBanner = await subirImagenADrive(
          configActual.banner,
          `banner_${usuarioActual.uid}.jpg`,
          configActual.bannerDriveId || ""
        );
        configActual.banner = upBanner.url;
        configActual.bannerDriveId = upBanner.fileId;
      }
      guardarAjustes(configActual);
      fotoNegocioActual = CONFIG.fotoNegocio;
      fotoNegocioDriveId = CONFIG.fotoNegocioDriveId || "";
      bannerActual = CONFIG.banner;
      bannerDriveId = CONFIG.bannerDriveId || "";
    }

    const todos = Storage.obtenerProductos();
    const paraSubir = codigosPendientesSync.size > 0
      ? todos.filter(p => codigosPendientesSync.has(p.codigo))
      : todos;

    for (const p of paraSubir) {
      if (!Array.isArray(p.fotos) || !p.fotos.length) {
        p.fotos = p.foto ? [p.foto] : [];
        p.fotosDriveIds = p.fotoDriveId ? [p.fotoDriveId] : [];
      }
      for (let i = 0; i < p.fotos.length; i++) {
        if (p.fotos[i] && p.fotos[i].startsWith("data:")) {
          const up = await subirImagenADrive(
            p.fotos[i],
            `prod_${p.codigo}_${i + 1}.jpg`,
            p.fotosDriveIds?.[i] || ""
          );
          p.fotos[i] = up.url;
          p.fotosDriveIds[i] = up.fileId;
        }
      }
      p.foto = p.fotos[0] || "";
      p.fotoDriveId = p.fotosDriveIds?.[0] || "";
      Storage.guardarProducto(p);
    }

    await sincronizarCatalogoFirestore(
      usuarioActual.uid,
      configActual,
      paraSubir,
      [...codigosBorradosPendientes]
    );

    limpiarSucio();
    renderizar();
    alert("Catálogo sincronizado con Google Drive y Firestore.");
  } catch (err) {
    logError("sincronizar", err);
    alert(err.message === "DRIVE_TOKEN_EXPIRED"
      ? "El permiso de Google Drive venció. Volvé a tocar Sincronizar para reautorizar."
      : `Error al sincronizar: ${err.message}`);
    throw err;
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Guardar y publicar todo";
    }
  }
}

if ($("btn-sincronizar")) {
  $("btn-sincronizar").onclick = () => sincronizarTodoEnLote().catch(() => {});
}

// ---------- Guard de salida ----------
function ejecutarSalida(callback) {
  if (callback) callback();
}

function mostrarModalSalida(callback) {
  accionPendienteSalida = callback;
  const modal = $("modal-salida");
  if (!modal) {
    if (confirm("Tenés cambios sin publicar. ¿Guardar antes de salir?")) {
      sincronizarTodoEnLote().then(() => ejecutarSalida(callback)).catch(() => {});
    } else {
      ejecutarSalida(callback);
    }
    return;
  }
  modal.hidden = false;
}

if ($("modal-salida-guardar")) {
  $("modal-salida-guardar").onclick = async () => {
    $("modal-salida").hidden = true;
    try {
      await sincronizarTodoEnLote();
      const cb = accionPendienteSalida;
      accionPendienteSalida = null;
      ejecutarSalida(cb);
    } catch {}
  };
}

if ($("modal-salida-descartar")) {
  $("modal-salida-descartar").onclick = () => {
    $("modal-salida").hidden = true;
    const cb = accionPendienteSalida;
    accionPendienteSalida = null;
    limpiarSucio();

    if (!localStorage.getItem(AVISO_UNICO_KEY) && $("modal-aviso-unico")) {
      localStorage.setItem(AVISO_UNICO_KEY, "1");
      $("modal-aviso-unico").__cb = cb;
      $("modal-aviso-unico").hidden = false;
      return;
    }
    ejecutarSalida(cb);
  };
}

if ($("modal-salida-cancelar")) {
  $("modal-salida-cancelar").onclick = () => {
    $("modal-salida").hidden = true;
    accionPendienteSalida = null;
  };
}

if ($("modal-aviso-aceptar")) {
  $("modal-aviso-aceptar").onclick = () => {
    const modal = $("modal-aviso-unico");
    const cb = modal.__cb;
    modal.__cb = null;
    modal.hidden = true;
    ejecutarSalida(cb);
  };
}

document.addEventListener("click", e => {
  const link = e.target.closest("a[href]");
  if (!link || !hayCambiosPendientes) return;
  const href = link.getAttribute("href");
  if (!href || href.startsWith("#")) return;
  e.preventDefault();
  mostrarModalSalida(() => {
    window.location.href = href;
  });
}, true);

window.addEventListener("beforeunload", e => {
  if (!hayCambiosPendientes) return;
  e.preventDefault();
  e.returnValue = "";
});
// ---------- Compartir catálogo ----------
actualizarLinksCompartir();

if ($("btn-copiar-link")) {
  $("btn-copiar-link").onclick = async () => {
    const { linkCatalogo } = actualizarLinksCompartir();
    try {
      await navigator.clipboard.writeText(linkCatalogo);
      alert("Link copiado");
    } catch {
      $("link-catalogo").select();
      document.execCommand("copy");
      alert("Link copiado");
    }
  };
}

if ($("btn-compartir")) {
  $("btn-compartir").onclick = async () => {
    const { linkCatalogo, textoCompartir } = actualizarLinksCompartir();
    if (navigator.share) {
      try {
        await navigator.share({
          title: CONFIG.negocio,
          text: textoCompartir,
          url: linkCatalogo
        });
      } catch { /* el usuario canceló */ }
    } else {
      $("btn-copiar-link").click();
    }
  };
}

if ($("btn-terminos")) {
  $("btn-terminos").onclick = () => {
    $("texto-terminos").hidden = !$("texto-terminos").hidden;
  };
}

if ($("btn-cerrar-sesion")) {
  $("btn-cerrar-sesion").onclick = () => {
    const salir = async () => {
      logoutLocal();
      if (navigator.onLine) {
        try {
          const { cerrarSesionGoogle } = await cargarFirebase();
          await cerrarSesionGoogle();
        } catch (err) {
          logError("cerrar sesión Google", err);
        }
      }
      window.location.replace("login.html");
    };
    if (hayCambiosPendientes) {
      mostrarModalSalida(salir);
    } else {
      salir();
    }
  };
}

// ---------- Auth Google + Drive, solo si hay internet ----------
async function iniciarSesionGoogle() {
  if (!navigator.onLine) return;
  if (!FIREBASE_CONFIG?.apiKey || FIREBASE_CONFIG.apiKey.startsWith("TU_")) return;

  try {
    const { observarUsuario, cargarCatalogoRemoto } = await cargarFirebase();

    observarUsuario(async user => {
      usuarioActual = user;
      actualizarIndicadorSync();
      actualizarLinksCompartir();
      if (!usuarioActual) return;

      try {
        const remoto = await cargarCatalogoRemoto(usuarioActual.uid);
        if (remoto?.config) {
          guardarAjustes(remoto.config);
          fotoNegocioActual = CONFIG.fotoNegocio;
          fotoNegocioDriveId = CONFIG.fotoNegocioDriveId || "";
          bannerActual = CONFIG.banner;
          bannerDriveId = CONFIG.bannerDriveId || "";
          document.documentElement.style.setProperty("--principal", CONFIG.color);
          actualizarLinksCompartir();
        }
        if (Array.isArray(remoto?.productos) && remoto.productos.length > 0 && !hayCambiosPendientes) {
          localStorage.setItem("productosCatalogo", JSON.stringify(remoto.productos));
          renderizar();
        }
      } catch (err) {
        logError("cargar catálogo remoto", err);
      }
    });
  } catch (err) {
    logError("auth Google", err);
  }
}

iniciarSesionGoogle();
actualizarIndicadorSync();
cargarCategorias();
renderizar();