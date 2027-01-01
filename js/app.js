import { CONFIG, guardarAjustes } from "./config.js";
import { Storage } from "./storage.js";
import { Carrito } from "./carrito.js";
import { renderizarProductos, renderizarCategorias, renderizarNovedades, precioHTML } from "./catalogo.js";
import { enviarPedido } from "./whatsapp.js";
import { UI } from "./ui.js";
import { activarLoggerGlobal, logError } from "./logger.js";

activarLoggerGlobal();

let categoriaActual = "Todos";
let busqueda = "";
let productoDetalle = null;
let cantidadDetalle = 1;
let fotosDetalle = [];
let indiceFotoDetalle = 0;

let PRODUCTOS = Storage.obtenerProductos();
const contenedor = document.getElementById("productos");
const $ = id => document.getElementById(id);

function aplicarEstilosYCabecera() {
  document.documentElement.style.setProperty("--principal", CONFIG.color);
  if ($("nombre-negocio")) $("nombre-negocio").textContent = CONFIG.negocio;
  if ($("slogan")) {
    $("slogan").textContent = CONFIG.slogan;
    $("slogan").hidden = !CONFIG.mostrarSlogan || !CONFIG.slogan;
  }

  if ($("logo-negocio")) {
    if (CONFIG.mostrarFoto && CONFIG.fotoNegocio) {
      $("logo-negocio").src = CONFIG.fotoNegocio;
      $("logo-negocio").hidden = false;
    } else {
      $("logo-negocio").hidden = true;
    }
  }

  if ($("info-negocio")) {
    if (CONFIG.mostrarInfo && CONFIG.infoNegocio && CONFIG.infoNegocio.trim()) {
      $("info-negocio").textContent = CONFIG.infoNegocio;
      $("info-negocio").hidden = false;
    } else {
      $("info-negocio").hidden = true;
    }
  }

  if ($("banner-promo")) {
    if (CONFIG.mostrarBanner && CONFIG.banner) {
      $("banner-img").src = CONFIG.banner;
      $("banner-texto").textContent = CONFIG.bannerTexto || "";
      $("banner-texto").hidden = !CONFIG.bannerTexto;
      $("banner-promo").hidden = false;
    } else {
      $("banner-promo").hidden = true;
    }
  }
}

function mostrarEstadoNegocio() {
  if (!CONFIG.mostrarHorario) return;
  const estado = $("estado-negocio");
  if (!estado) return;

  const aMinutos = hora => {
    const [h, m] = hora.split(":").map(Number);
    return h * 60 + m;
  };
  const ahora = new Date();
  const actual = ahora.getHours() * 60 + ahora.getMinutes();
  const apertura = aMinutos(CONFIG.horarioApertura);
  const cierre = aMinutos(CONFIG.horarioCierre);

  let abierto;
  if (cierre > apertura) {
    abierto = actual >= apertura && actual < cierre;
  } else {
    abierto = actual >= apertura || actual < cierre;
  }

  estado.hidden = false;
  estado.className = abierto ? "abierto" : "cerrado";
  estado.textContent = abierto
    ? `🟢 Abierto ahora · Cierra ${CONFIG.horarioCierre}`
    : `🔴 Cerrado · Abre ${CONFIG.horarioApertura}`;
}

function aplicarFiltros() {
  const filtrados = PRODUCTOS.filter(p =>
    (categoriaActual === "Todos" || p.categoria === categoriaActual) &&
    (p.nombre + " " + p.categoria + " " + p.codigo).toLowerCase().includes(busqueda)
  );
  renderizarProductos(filtrados, contenedor);

  const vistaPrincipal = categoriaActual === "Todos" && busqueda === "";
  if (vistaPrincipal) {
    renderizarNovedades(PRODUCTOS, $("novedades"), $("seccion-novedades"));

    const enOferta = PRODUCTOS.filter(p =>
      p.precioAnterior && p.precioAnterior > p.precio
    );
    $("seccion-ofertas").hidden = enOferta.length === 0;
    renderizarProductos(enOferta, $("ofertas"));
  } else {
    $("seccion-novedades").hidden = true;
    $("seccion-ofertas").hidden = true;
  }
}

function refrescarVistaCatalogo() {
  aplicarEstilosYCabecera();
  mostrarEstadoNegocio();
  renderizarCategorias(PRODUCTOS, $("categorias"));
  aplicarFiltros();
  UI.renderizarCarrito(PRODUCTOS);
}

refrescarVistaCatalogo();

// Hidratación remota si la URL viene con ?tienda=UID
(async () => {
  const tienda = new URLSearchParams(location.search).get("tienda");
  if (!tienda || !navigator.onLine) return;

  try {
    const { cargarTiendaPublica } = await import("./publico.js");
    const remota = await cargarTiendaPublica();
    if (remota.modo !== "remota") return;

    if (remota.config) {
      guardarAjustes(remota.config);
    }
    if (Array.isArray(remota.productos)) {
      PRODUCTOS = remota.productos;
      Storage.reemplazarProductos(PRODUCTOS);
    }
    refrescarVistaCatalogo();
  } catch (err) {
    logError("tienda pública", err);
  }
})();

$("buscador").addEventListener("input", e => {
  busqueda = e.target.value.toLowerCase();
  aplicarFiltros();
});

$("categorias").addEventListener("click", e => {
  if (!e.target.dataset.categoria) return;
  document.querySelectorAll(".chip").forEach(c => c.classList.remove("activo"));
  e.target.classList.add("activo");
  categoriaActual = e.target.dataset.categoria;
  aplicarFiltros();
});

function renderizarFotoDetalle() {
  const p = productoDetalle;
  if (!fotosDetalle.length) {
    $("detalle-foto").innerHTML = `<span>${p.emoji}</span>`;
    return;
  }

  const miniaturas = fotosDetalle.length > 1
    ? `<div style="display:flex;gap:8px;justify-content:center;padding:10px 0 2px">
        ${fotosDetalle.map((src, i) => `
          <img src="${src}" alt="" data-foto-detalle="${i}"
            style="width:56px;height:56px;object-fit:cover;border-radius:10px;cursor:pointer;
                   border:3px solid ${i === indiceFotoDetalle ? "var(--principal, #16a34a)" : "transparent"};
                   opacity:${i === indiceFotoDetalle ? "1" : "0.55"}">`).join("")}
      </div>
      <div style="display:flex;gap:6px;justify-content:center;padding:6px 0 2px">
        ${fotosDetalle.map((_, i) => `
          <span style="width:8px;height:8px;border-radius:50%;
                       background:${i === indiceFotoDetalle ? "var(--principal, #16a34a)" : "#d1d5db"}"></span>`).join("")}
      </div>`
    : "";

  $("detalle-foto").innerHTML = `
    <img src="${fotosDetalle[indiceFotoDetalle]}" alt="${p.nombre}"
         style="touch-action:pan-y;user-select:none;-webkit-user-drag:none">
    ${miniaturas}`;
}

function abrirDetalle(codigo) {
  productoDetalle = PRODUCTOS.find(p => p.codigo === codigo);
  if (!productoDetalle) return;
  cantidadDetalle = 1;

  const p = productoDetalle;
  const sinStock = p.stock === 0;
  const noDisponible = p.estado === "no-disponible" || sinStock;

  fotosDetalle = Array.isArray(p.fotos) && p.fotos.length
    ? p.fotos
    : (p.foto ? [p.foto] : []);
  indiceFotoDetalle = 0;
  renderizarFotoDetalle();

  $("detalle-codigo").textContent = p.codigo + " · " + p.categoria;
  $("detalle-nombre").textContent = p.nombre;
  $("detalle-descripcion").textContent = p.descripcion || "";
  $("detalle-stock").textContent = sinStock
    ? "Sin stock"
    : p.stock !== null ? `Quedan ${p.stock} disponibles` : "Disponible";
  $("detalle-precio").innerHTML = precioHTML(p);
  $("detalle-cantidad").textContent = cantidadDetalle;
  $("detalle-agregar").disabled = noDisponible;
  $("detalle-agregar").textContent = noDisponible ? "No disponible" : "Agregar al carrito";
  $("modal-detalle").hidden = false;
}

function cerrarDetalle() {
  $("modal-detalle").hidden = true;
  productoDetalle = null;
  fotosDetalle = [];
  indiceFotoDetalle = 0;
}

$("detalle-foto").addEventListener("click", e => {
  const indice = e.target.dataset?.fotoDetalle;
  if (indice === undefined) return;
  indiceFotoDetalle = Number(indice);
  renderizarFotoDetalle();
});

let toqueInicioX = null;
$("detalle-foto").addEventListener("touchstart", e => {
  toqueInicioX = e.changedTouches[0].clientX;
}, { passive: true });

$("detalle-foto").addEventListener("touchend", e => {
  if (toqueInicioX === null || fotosDetalle.length < 2) return;
  const diferencia = e.changedTouches[0].clientX - toqueInicioX;
  toqueInicioX = null;
  if (Math.abs(diferencia) < 40) return;
  indiceFotoDetalle = diferencia < 0
    ? Math.min(indiceFotoDetalle + 1, fotosDetalle.length - 1)
    : Math.max(indiceFotoDetalle - 1, 0);
  renderizarFotoDetalle();
}, { passive: true });

$("cerrar-detalle").onclick = cerrarDetalle;
$("modal-detalle").addEventListener("click", e => {
  if (e.target.id === "modal-detalle") cerrarDetalle();
});

$("detalle-sumar").onclick = () => {
  if (productoDetalle.stock !== null && cantidadDetalle >= productoDetalle.stock) {
    return UI.toast("No hay más stock");
  }
  cantidadDetalle++;
  $("detalle-cantidad").textContent = cantidadDetalle;
};

$("detalle-restar").onclick = () => {
  if (cantidadDetalle > 1) cantidadDetalle--;
  $("detalle-cantidad").textContent = cantidadDetalle;
};

$("detalle-agregar").onclick = () => {
  let agregados = 0;
  for (let i = 0; i < cantidadDetalle; i++) {
    if (Carrito.agregar(productoDetalle)) agregados++;
  }
  UI.renderizarCarrito(PRODUCTOS);
  cerrarDetalle();
  UI.toast(agregados > 0
    ? `${productoDetalle.nombre} x${agregados} agregado`
    : "No hay más stock");
};

function manejarClickTarjeta(e) {
  const codigoBoton = e.target.dataset.codigo;
  if (codigoBoton) {
    const producto = PRODUCTOS.find(p => p.codigo === codigoBoton);
    if (Carrito.agregar(producto)) {
      UI.renderizarCarrito(PRODUCTOS);
      UI.toast(`${producto.nombre} agregado`);
    } else UI.toast("No hay más stock");
    return;
  }
  const tarjeta = e.target.closest("[data-detalle]");
  if (tarjeta) abrirDetalle(tarjeta.dataset.detalle);
}

contenedor.addEventListener("click", manejarClickTarjeta);
$("novedades").addEventListener("click", manejarClickTarjeta);
if ($("ofertas")) $("ofertas").addEventListener("click", manejarClickTarjeta);

$("btn-carrito").onclick = UI.abrirCarrito;
$("cerrar-carrito").onclick = UI.cerrarCarrito;

$("lista-carrito").addEventListener("click", e => {
  const sumar = e.target.dataset.sumar;
  const restar = e.target.dataset.restar;
  if (sumar) {
    const p = PRODUCTOS.find(x => x.codigo === sumar);
    Carrito.cambiar(sumar, 1, p?.stock ?? null);
  }
  if (restar) Carrito.cambiar(restar, -1, null);
  UI.renderizarCarrito(PRODUCTOS);
});

document.querySelectorAll('input[name="entrega"]').forEach(radio => {
  radio.addEventListener("change", () => {
    const esEnvio = document.querySelector('input[name="entrega"]:checked').value === "Envío a domicilio";
    $("direccion-cliente").hidden = !esEnvio;
    if (esEnvio) $("direccion-cliente").focus();
  });
});

$("btn-pedir").onclick = () => {
  if (Carrito.obtener().length === 0) return UI.toast("El carrito está vacío");

  const nombre = $("nombre-cliente").value.trim();
  if (!nombre) {
    UI.toast("Poné tu nombre");
    return $("nombre-cliente").focus();
  }

  const entrega = document.querySelector('input[name="entrega"]:checked').value;
  const direccion = $("direccion-cliente").value.trim();
  if (entrega === "Envío a domicilio" && !direccion) {
    UI.toast("Poné la dirección de entrega");
    return $("direccion-cliente").focus();
  }

  enviarPedido({
    nombre,
    entrega,
    direccion: entrega === "Envío a domicilio" ? direccion : "",
    pago: $("pago-cliente").value,
    nota: $("nota-cliente").value.trim()
  });
};