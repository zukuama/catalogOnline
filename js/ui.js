import { CONFIG } from "./config.js";
import { Carrito } from "./carrito.js";

export const UI = {
  actualizarContador(){
    document.getElementById("contador-carrito").textContent = Carrito.cantidadTotal();
  },
  renderizarCarrito(productos){
    const lista = document.getElementById("lista-carrito");
    const items = Carrito.obtener();
    if(items.length === 0){
      lista.innerHTML = `<p class="vacio">Tu carrito está vacío.</p>`;
    } else {
      lista.innerHTML = items.map(i=>`
        <div class="item-carrito">
          <div><strong>${i.nombre}</strong><br><small>${i.codigo}</small></div>
          <div class="cantidad">
            <button data-restar="${i.codigo}">−</button>
            <span>${i.cantidad}</span>
            <button data-sumar="${i.codigo}">+</button>
          </div>
          <strong>${CONFIG.moneda}${(i.precio*i.cantidad).toLocaleString("es-AR")}</strong>
        </div>`).join("");
    }
    document.getElementById("total-carrito").textContent =
      CONFIG.moneda + Carrito.total().toLocaleString("es-AR");
    this.actualizarContador();
  },
  abrirCarrito(){ document.getElementById("panel-carrito").classList.add("abierto"); },
  cerrarCarrito(){ document.getElementById("panel-carrito").classList.remove("abierto"); },
  toast(texto){
    const t = document.getElementById("toast");
    t.textContent = texto; t.classList.add("visible");
    setTimeout(()=> t.classList.remove("visible"), 1800);
  }
};