import { Storage } from "./storage.js";
import { CONFIG, FIREBASE_CONFIG, guardarAjustes } from "./config.js";
import { activarLoggerGlobal, logError } from "./logger.js";
import { usuarioLocalActual, logoutLocal } from "./auth-local.js";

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

let fotoActual = "";
let fotoActualDriveId = "";
let fotoNegocioActual = CONFIG.fotoNegocio;
let fotoNegocioDriveId = CONFIG.fotoNegocioDriveId || "";
let destinoRecorte = "producto";
let bannerActual = CONFIG.banner;
let bannerDriveId = CONFIG.bannerDriveId || "";

const MAX_FOTOS = 4;
let fotosActuales = [];
let colaRecortes = [];

let hayCambiosPendientes = false;
let codigosPendientesSync = new Set();
let codigosBorradosPendientes = new Set();
let ajustesPendientesSync = false;
let accionPendienteSalida = null;
let usuarioActual = null;

const AVISO_UNICO_KEY = "catalog_aviso_salida_visto";
const $ = id => document.getElementById(id);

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

// ---------- Recortador de foto tipo WhatsApp ----------
const escena = $("recorte-escena");
const imgRecorte = $("recorte-img");
const marco = $("recorte-marco");
let escalaBase = 1, zoom = 1, posX = 0, posY = 0;
let arrastrando = false, inicioX = 0, inicioY = 0;

function medidasMarco() {
  return { x: marco.offsetLeft, y: marco.offsetTop, lado: marco.offsetWidth };
}

function aplicarPosicion() {
  const m = medidasMarco();
  const ancho = imgRecorte.naturalWidth * escalaBase * zoom;
  const alto = imgRecorte.naturalHeight * escalaBase * zoom;
  posX = Math.min(m.x, Math.max(m.x + m.lado - ancho, posX));
  posY = Math.min(m.y, Math.max(m.y + m.lado - alto, posY));
  imgRecorte.style.width = ancho + "px";
  imgRecorte.style.height = alto + "px";
  imgRecorte.style.left = posX + "px";
  imgRecorte.style.top = posY + "px";
}

function abrirRecortador(dataUrl, destino) {
  destinoRecorte = destino;
  imgRecorte.onload = () => {
    $("recortador").hidden = false;
    const m = medidasMarco();
    escalaBase = Math.max(
      m.lado / imgRecorte.naturalWidth,
      m.lado / imgRecorte.naturalHeight
    );
    zoom = 1;
    $("recorte-zoom").value = 1;
    posX = m.x + (m.lado - imgRecorte.naturalWidth * escalaBase) / 2;
    posY = m.y + (m.lado - imgRecorte.naturalHeight * escalaBase) / 2;
    aplicarPosicion();
  };
  imgRecorte.src = dataUrl;
}

if (escena) {
  escena.addEventListener("pointerdown", e => {
    arrastrando = true;
    inicioX = e.clientX - posX;
    inicioY = e.clientY - posY;
    escena.setPointerCapture(e.pointerId);
  });
  escena.addEventListener("pointermove", e => {
    if (!arrastrando) return;
    posX = e.clientX - inicioX;
    posY = e.clientY - inicioY;
    aplicarPosicion();
  });
  escena.addEventListener("pointerup", () => { arrastrando = false; });
  escena.addEventListener("pointercancel", () => { arrastrando = false; });
}

if ($("recorte-zoom")) {
  $("recorte-zoom").addEventListener("input", e => {
    const m = medidasMarco();
    const centroX = (m.x + m.lado / 2 - posX) / zoom;
    const centroY = (m.y + m.lado / 2 - posY) / zoom;
    zoom = Number(e.target.value);
    posX = m.x + m.lado / 2 - centroX * zoom;
    posY = m.y + m.lado / 2 - centroY * zoom;
    aplicarPosicion();
  });
}

if ($("recorte-cancelar")) {
  $("recorte-cancelar").onclick = () => {
    if (destinoRecorte === "negocio") {
      $("recortador").hidden = true;
      $("ajuste-foto").value = "";
    } else {
      siguienteRecorte(); // saltea esta foto y sigue con la próxima
    }
  };
}

if ($("recorte-usar")) {
  $("recorte-usar").onclick = () => {
    const m = medidasMarco();
    const escala = escalaBase * zoom;
    const origenX = (m.x - posX) / escala;
    const origenY = (m.y - posY) / escala;
    const origenLado = m.lado / escala;

    const lienzo = document.createElement("canvas");
    lienzo.width = 800;
    lienzo.height = 800;
    lienzo.getContext("2d").drawImage(
      imgRecorte,
      origenX, origenY, origenLado, origenLado,
      0, 0, 800, 800
    );
    const resultado = lienzo.toDataURL("image/jpeg", 0.82);

        if (destinoRecorte === "negocio") {
      fotoNegocioActual = resultado;
      fotoNegocioDriveId = "";
      $("ajuste-foto-previa").src = resultado;
      $("ajuste-foto-previa").hidden = false;
      $("recortador").hidden = true;
    } else {
      fotosActuales.push({ src: resultado, driveId: "" });
      siguienteRecorte();
    }
  };
}

if ($("foto")) {
  $("foto").addEventListener("change", async e => {
    const archivos = [...e.target.files];
    if (!archivos.length) return;

    const lugares = MAX_FOTOS - fotosActuales.length - colaRecortes.length;
    if (lugares <= 0) {
      alert(`Ya tenés ${MAX_FOTOS} fotos, que es el máximo por artículo.`);
      e.target.value = "";
      return;
    }
    if (archivos.length > lugares) {
      alert(`Solo entran ${lugares} foto(s) más. Se toman las primeras.`);
    }

    for (const archivo of archivos.slice(0, lugares)) {
      const dataUrl = await new Promise((resolve, reject) => {
        const lector = new FileReader();
        lector.onload = () => resolve(lector.result);
        lector.onerror = reject;
        lector.readAsDataURL(archivo);
      });
      colaRecortes.push(dataUrl);
    }

    if ($("recortador").hidden) siguienteRecorte();
  });
}

if ($("ajuste-foto")) {
  $("ajuste-foto").addEventListener("change", e => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    const lector = new FileReader();
    lector.onload = () => abrirRecortador(lector.result, "negocio");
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
      fotosActuales = fotosGuardadas.map((src, i) => ({
        src,
        driveId: p.fotosDriveIds?.[i] || (i === 0 ? p.fotoDriveId || "" : "")
      }));
      colaRecortes = [];
      renderizarMiniaturas();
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
   fotosActuales = [];
  colaRecortes = [];
  $("foto").value = "";
  renderizarMiniaturas();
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
    }
    
        const todos = Storage.obtenerProductos();
    const paraSubir = codigosPendientesSync.size > 0
      ? todos.filter(p => codigosPendientesSync.has(p.codigo))
      : todos;

    for (const p of paraSubir) {
      if (p.foto && p.foto.startsWith("data:")) {
        const up = await subirImagenADrive(
          p.foto,
          `prod_${p.codigo}.jpg`,
          p.fotoDriveId || ""
        );
        p.foto = up.url;
        p.fotoDriveId = up.fileId;
        Storage.guardarProducto(p);
      }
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

// ---------- Ajustes ----------
function normalizarWhatsapp(texto) {
  let numero = texto.replace(/\D/g, "");
  if (numero.startsWith("0")) numero = numero.slice(1);
  if (numero.length === 10) numero = "549" + numero;
  else if (numero.startsWith("54") && !numero.startsWith("549")) {
    numero = "549" + numero.slice(2);
  }
  return numero;
}

if ($("btn-ajustes")) {
  $("btn-ajustes").onclick = () => {
    $("modal-ajustes").hidden = false;
    $("ajuste-negocio").value = CONFIG.negocio;
    $("ajuste-slogan").value = CONFIG.slogan;
    $("ajuste-color").value = CONFIG.color;
    $("ajuste-whatsapp").value = CONFIG.whatsapp;
    $("ajuste-info").value = CONFIG.infoNegocio;
    $("ajuste-mostrar-foto").checked = CONFIG.mostrarFoto;
    $("ajuste-mostrar-slogan").checked = CONFIG.mostrarSlogan;
    $("ajuste-mostrar-info").checked = CONFIG.mostrarInfo;
    $("ajuste-apertura").value = CONFIG.horarioApertura;
    $("ajuste-cierre").value = CONFIG.horarioCierre;
    $("ajuste-mostrar-horario").checked = CONFIG.mostrarHorario;
    if ($("ajuste-banner-texto")) {
      $("ajuste-banner-texto").value = CONFIG.bannerTexto || "";
    }
    if ($("ajuste-mostrar-banner")) {
      $("ajuste-mostrar-banner").checked = CONFIG.mostrarBanner;
    }
    if (fotoNegocioActual) {
      $("ajuste-foto-previa").src = fotoNegocioActual;
      $("ajuste-foto-previa").hidden = false;
    }
    if (bannerActual && $("ajuste-banner-previa")) {
      $("ajuste-banner-previa").src = bannerActual;
      $("ajuste-banner-previa").hidden = false;
    }
  };
}

if ($("cerrar-ajustes")) {
  $("cerrar-ajustes").onclick = () => { $("modal-ajustes").hidden = true; };
}
if ($("modal-ajustes")) {
  $("modal-ajustes").addEventListener("click", e => {
    if (e.target.id === "modal-ajustes") $("modal-ajustes").hidden = true;
  });
}

if ($("guardar-ajustes")) {
  $("guardar-ajustes").onclick = () => {
    const whatsapp = normalizarWhatsapp($("ajuste-whatsapp").value);
    if (whatsapp.length < 12) return alert("Revisá el número de WhatsApp");

    guardarAjustes({
      negocio: $("ajuste-negocio").value.trim() || "Mi Negocio",
      slogan: $("ajuste-slogan").value.trim(),
      color: $("ajuste-color").value,
      whatsapp,
      fotoNegocio: fotoNegocioActual,
      fotoNegocioDriveId,
      banner: bannerActual,
      bannerDriveId,
      bannerTexto: $("ajuste-banner-texto") ? $("ajuste-banner-texto").value.trim() : "",
      mostrarBanner: $("ajuste-mostrar-banner")
        ? $("ajuste-mostrar-banner").checked : true,
      infoNegocio: $("ajuste-info").value.trim(),
      mostrarFoto: $("ajuste-mostrar-foto").checked,
      mostrarSlogan: $("ajuste-mostrar-slogan").checked,
      mostrarInfo: $("ajuste-mostrar-info").checked,
      horarioApertura: $("ajuste-apertura").value || "09:00",
      horarioCierre: $("ajuste-cierre").value || "21:00",
      mostrarHorario: $("ajuste-mostrar-horario").checked
    });
    document.documentElement.style.setProperty("--principal", CONFIG.color);
    actualizarLinksCompartir();
    marcarSucio(null, true);
    $("modal-ajustes").hidden = true;
    alert("Ajustes guardados en borrador. Usá 'Guardar y publicar todo' para subir a Drive.");
  };
}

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
          const MAX_FOTOS = 4;
let fotosActuales = [];   // [{ src, driveId }]
let colaRecortes = [];    // fotos esperando recorteren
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

function renderizarMiniaturas() {
  const cont = $("miniaturas");
  if (!cont) return;
  cont.innerHTML = fotosActuales.map((f, i) => `
    <div class="miniatura">
      <img src="${f.src}" alt="">
      ${i === 0 ? `<span class="principal">Principal</span>` : ""}
      <button type="button" data-quitar-foto="${i}" title="Quitar">✕</button>
    </div>`).join("");
  fotoActual = fotosActuales[0]?.src || "";
  fotoActualDriveId = fotosActuales[0]?.driveId || "";
}

function siguienteRecorte() {
  const proxima = colaRecortes.shift();
  if (proxima) {
    abrirRecortador(proxima, "producto");
  } else {
    $("recortador").hidden = true;
    $("foto").value = "";
    renderizarMiniaturas();
  }
}

document.addEventListener("click", e => {
  const quitar = e.target.dataset?.quitarFoto;
  if (quitar === undefined) return;
  fotosActuales.splice(Number(quitar), 1);
  renderizarMiniaturas();
});