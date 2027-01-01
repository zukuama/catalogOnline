// ---------- Idiomas del catálogo ----------
const TEXTOS = {
  buscar: ["Buscar productos...", "Search products..."],
  todos: ["Todos", "All"],
  agregar: ["Agregar", "Add"],
  agotado: ["Agotado", "Sold out"],
  nuevo: ["Nuevo", "New"],
  oferta: ["Oferta", "Sale"],
  abierto: ["Abierto ahora", "Open now"],
  cerrado: ["Cerrado", "Closed"],
  abreA: ["Abre a las {hora}", "Opens at {hora}"],
  cierraA: ["Cierra a las {hora}", "Closes at {hora}"],
  horario: ["Horario", "Hours"],
  carrito: ["Carrito", "Cart"],
  tuPedido: ["Tu pedido", "Your order"],
  carritoVacio: ["Tu carrito está vacío", "Your cart is empty"],
  total: ["Total", "Total"],
  vaciar: ["Vaciar", "Clear"],
  pedirWhatsapp: ["Pedir por WhatsApp", "Order on WhatsApp"],
  seguirComprando: ["Seguir comprando", "Keep shopping"],
  tuNombre: ["Tu nombre", "Your name"],
  direccion: ["Dirección", "Address"],
  entrega: ["Entrega", "Delivery"],
  retiro: ["Retiro en el local", "Pick up at the store"],
  envioDomicilio: ["Envío a domicilio", "Home delivery"],
  notas: ["Notas para el pedido", "Order notes"],
  sinResultados: ["No se encontraron productos", "No products found"],
  ultimasUnidades: ["¡Últimas unidades!", "Last units!"],
  quedaUna: ["Queda 1", "Only 1 left"],
  quedan: ["Quedan {cantidad}", "Only {cantidad} left"],
  compartir: ["Compartir", "Share"],
  copiarLink: ["Copiar link", "Copy link"],
  linkCopiado: ["Link copiado", "Link copied"],
  idioma: ["Idioma", "Language"],
  publicidad: ["Publicidad", "Advertisement"],
  pasatePremium: [
    "⭐ Pasate a Premium y sacá la publicidad",
    "⭐ Go Premium and remove ads"
  ],
  creaTuCatalogo: [
    "🛍️ Creá tu propio catálogo gratis",
    "🛍️ Create your own free catalog"
  ],
  tuPublicidadAca: ["📣 Tu publicidad acá", "📣 Your ad here"],
  holaPedido: [
    "Hola {negocio}, quiero hacer un pedido:",
    "Hi {negocio}, I would like to place an order:"
  ],
  pedidoTotal: ["Total: {total}", "Total: {total}"],
  pedidoNombre: ["Nombre: {nombre}", "Name: {nombre}"],
  pedidoEntrega: ["Entrega: {entrega}", "Delivery: {entrega}"],
  pedidoDireccion: ["Dirección: {direccion}", "Address: {direccion}"],
  pedidoNotas: ["Notas: {notas}", "Notes: {notas}"]
};

const IDIOMAS = ["es", "en"];

function detectarIdioma(){
  const guardado = localStorage.getItem("idiomaCatalogo");
  if(IDIOMAS.includes(guardado)) return guardado;
  const delTelefono = (navigator.language || "es").slice(0, 2);
  return IDIOMAS.includes(delTelefono) ? delTelefono : "es";
}

let idiomaActual = detectarIdioma();

function t(clave, datos = {}){
  const frase = TEXTOS[clave];
  if(!frase) return clave;
  let texto = idiomaActual === "en" ? frase[1] : frase[0];
  for(const nombre in datos){
    texto = texto.replaceAll("{" + nombre + "}", datos[nombre]);
  }
  return texto;
}

function aplicarTraducciones(){
  document.documentElement.lang = idiomaActual;
  document.querySelectorAll("[data-i18n]").forEach(el=>{
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el=>{
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-i18n-title]").forEach(el=>{
    el.title = t(el.dataset.i18nTitle);
  });
}

function cambiarIdioma(nuevo){
  if(!IDIOMAS.includes(nuevo)) return;
  idiomaActual = nuevo;
  localStorage.setItem("idiomaCatalogo", nuevo);
  aplicarTraducciones();
  document.dispatchEvent(new CustomEvent("idiomaCambiado", {
    detail: { idioma: nuevo }
  }));
}