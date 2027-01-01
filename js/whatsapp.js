import { CONFIG } from "./config.js";
import { Storage } from "./storage.js";
import { Carrito } from "./carrito.js";

export function enviarPedido(datos){
  const productos = Storage.obtenerProductos();
  const items = Carrito.obtener();
  let total = 0;

  const lineas = items.map(item=>{
    const p = productos.find(x=>x.codigo===item.codigo);
    if(!p) return "";
    const subtotal = p.precio * item.cantidad;
    total += subtotal;
    return `• ${item.cantidad} x ${p.nombre} (${p.codigo}) - ${CONFIG.moneda}${subtotal.toLocaleString("es-AR")}`;
  }).filter(Boolean);

  let mensaje =
`🛒 *Nuevo pedido - ${CONFIG.negocio}*

${lineas.join("\n")}

💰 *Total: ${CONFIG.moneda}${total.toLocaleString("es-AR")}*

👤 Nombre: ${datos.nombre}
🚚 Entrega: ${datos.entrega}`;

  if(datos.direccion) mensaje += `\n📍 Dirección: ${datos.direccion}`;
  mensaje += `\n💳 Pago: ${datos.pago}`;
  if(datos.nota) mensaje += `\n📝 Nota: ${datos.nota}`;

  const url = `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(mensaje)}`;
  window.open(url, "_blank");
}