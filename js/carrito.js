let items = JSON.parse(localStorage.getItem("carrito")) || [];

function guardar(){ localStorage.setItem("carrito", JSON.stringify(items)); }

export const Carrito = {
  agregar(producto){
    const item = items.find(i => i.codigo === producto.codigo);
    if(item){
      if(producto.stock !== null && item.cantidad >= producto.stock) return false;
      item.cantidad++;
    } else {
      items.push({ codigo:producto.codigo, nombre:producto.nombre, precio:producto.precio, cantidad:1 });
    }
    guardar(); return true;
  },
  cambiar(codigo, delta, stockMax){
    const item = items.find(i => i.codigo === codigo);
    if(!item) return;
    item.cantidad += delta;
    if(stockMax !== null && item.cantidad > stockMax) item.cantidad = stockMax;
    if(item.cantidad <= 0) items = items.filter(i => i.codigo !== codigo);
    guardar();
  },
  obtener(){ return items; },
  total(){ return items.reduce((s,i)=> s + i.precio*i.cantidad, 0); },
  cantidadTotal(){ return items.reduce((s,i)=> s + i.cantidad, 0); },
  vaciar(){ items = []; guardar(); }
};