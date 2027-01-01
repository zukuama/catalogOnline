import { CONFIG } from "./config.js";

function fotoPrincipal(p){
  if (Array.isArray(p.fotos) && p.fotos.length) return p.fotos[0];
  return p.foto || "";
}

function fotoHTML(p){
  const principal = fotoPrincipal(p);
  const cantidad = Array.isArray(p.fotos) ? p.fotos.length : 0;
  return `
    <div class="foto">
      ${principal ? `<img src="${principal}" alt="${p.nombre}">` : p.emoji}
      ${p.nuevo ? `<span class="badge">NUEVO</span>` : ""}
      ${cantidad > 1 ? `<span class="badge-fotos">📷 ${cantidad}</span>` : ""}
    </div>`;
}

export function precioHTML(p){
  const precio = CONFIG.moneda + p.precio.toLocaleString("es-AR");
  if(p.precioAnterior && p.precioAnterior > p.precio){
    const descuento = Math.round((1 - p.precio / p.precioAnterior) * 100);
    return `<span>
      <s style="color:#9ca3af;font-size:13px">${CONFIG.moneda}${p.precioAnterior.toLocaleString("es-AR")}</s>
      <strong>${precio}</strong>
      <span style="background:#dc2626;color:#fff;font-size:11px;font-weight:700;padding:2px 7px;border-radius:999px">-${descuento}%</span>
    </span>`;
  }
  return `<strong>${precio}</strong>`;
}

export function renderizarProductos(productos, contenedor){
  const visibles = productos.filter(p => p.estado !== "oculto");

  if(visibles.length === 0){
    contenedor.innerHTML = `<p class="vacio">No se encontraron productos.</p>`;
    return;
  }

  contenedor.innerHTML = visibles.map(p=>{
    const sinStock = p.stock === 0;
    const noDisponible = p.estado === "no-disponible" || sinStock;
    return `
    <article class="tarjeta" data-detalle="${p.codigo}">
      ${fotoHTML(p)}
      <div class="info">
        <span class="codigo">${p.codigo}</span>
        <h3>${p.nombre}</h3>
        <p>${p.descripcion}</p>
        <p class="stock">${sinStock ? "Sin stock" : p.stock !== null ? `Quedan ${p.stock}` : "Disponible"}</p>
        <div class="fila">
          ${precioHTML(p)}
          <button class="btn-agregar" data-codigo="${p.codigo}" ${noDisponible ? "disabled" : ""}>
            ${noDisponible ? "No disponible" : "Agregar +"}
          </button>
        </div>
      </div>
    </article>`;
  }).join("");
}

export function renderizarNovedades(productos, contenedor, seccion){
  const novedades = productos
    .filter(p => p.nuevo && p.estado !== "oculto")
    .sort((a, b) => (b.creadoEn || 0) - (a.creadoEn || 0));
  seccion.hidden = novedades.length === 0;
  contenedor.innerHTML = novedades.map(p=>`
    <article class="tarjeta tarjeta-novedad" data-detalle="${p.codigo}">
      ${fotoHTML(p)}
      <div class="info">
        <h3>${p.nombre}</h3>
        ${precioHTML(p)}
      </div>
    </article>`).join("");
}

export function renderizarCategorias(productos, contenedor){
  const categorias = ["Todos", ...new Set(productos.filter(p=>p.estado!=="oculto").map(p=>p.categoria))];
  contenedor.innerHTML = categorias.map((c,i)=>
    `<button class="chip ${i===0?"activo":""}" data-categoria="${c}">${c}</button>`
  ).join("");
}