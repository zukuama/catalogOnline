import { logError } from "./logger.js";

const CLAVE_PRODUCTOS = "productosCatalogo";

const EJEMPLOS = [
  {
    codigo: "P001",
    nombre: "Remera básica algodón",
    descripcion: "Corte clásico, varios talles",
    precio: 15000,
    precioAnterior: 18000,
    stock: 10,
    categoria: "Remeras",
    emoji: "👕",
    foto: "",
    fotoDriveId: "",
    estado: "disponible",
    nuevo: true,
    creadoEn: Date.now()
  }
];

function leerTodos() {
  try {
    const raw = localStorage.getItem(CLAVE_PRODUCTOS);
    if (!raw) {
      escribirTodos(EJEMPLOS);
      return EJEMPLOS.map(p => ({ ...p }));
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : EJEMPLOS.map(p => ({ ...p }));
  } catch (err) {
    logError("leer productos", err);
    return EJEMPLOS.map(p => ({ ...p }));
  }
}

function escribirTodos(lista) {
  try {
    localStorage.setItem(CLAVE_PRODUCTOS, JSON.stringify(lista));
  } catch (err) {
    logError("guardar productos", err);
    if (err.name === "QuotaExceededError" || err.code === 22) {
      throw new Error(
        "No hay espacio en el almacenamiento local. " +
        "Probablemente las fotos ocupan demasiado: borrá algún producto con foto o usá fotos más livianas."
      );
    }
    throw new Error("No se pudo guardar en el almacenamiento local.");
  }
}

export const Storage = {
  obtenerProductos() {
    return leerTodos();
  },

  obtenerProductoPorCodigo(codigo) {
    return leerTodos().find(p => p.codigo === codigo) || null;
  },

  guardarProducto(producto) {
    const lista = leerTodos();
    const idx = lista.findIndex(p => p.codigo === producto.codigo);
    const anterior = idx >= 0 ? lista[idx] : null;
    const normalizado = {
      ...anterior,
      ...producto,
      fotoDriveId:
        producto.fotoDriveId !== undefined
          ? producto.fotoDriveId
          : (anterior && anterior.foto === producto.foto ? anterior.fotoDriveId || "" : "")
    };
    if (idx >= 0) {
      lista[idx] = normalizado;
    } else {
      lista.unshift(normalizado);
    }
    escribirTodos(lista);
    return normalizado;
  },

  reemplazarProductos(productos) {
    const lista = Array.isArray(productos) ? productos : [];
    escribirTodos(lista);
    return lista;
  },

  eliminarProducto(codigo) {
    const lista = leerTodos().filter(p => p.codigo !== codigo);
    escribirTodos(lista);
    return lista;
  },

  generarCodigo() {
    const lista = leerTodos();
    let maxNum = 0;
    for (const p of lista) {
      const m = String(p.codigo || "").match(/(\d+)$/);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    return "P" + String(maxNum + 1).padStart(3, "0");
  },

  restablecer() {
    const copia = EJEMPLOS.map(p => ({ ...p, creadoEn: Date.now() }));
    escribirTodos(copia);
    return copia;
  },

  limpiarProductos() {
    localStorage.removeItem(CLAVE_PRODUCTOS);
  },

  // Cuánto ocupa todo el localStorage, en KB
  espacioUsadoKB() {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const clave = localStorage.key(i);
      total += clave.length + (localStorage.getItem(clave) || "").length;
    }
    return Math.round(total / 1024);
  }
};