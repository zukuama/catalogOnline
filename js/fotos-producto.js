// Fotos del producto: cola de recorte, miniaturas y máximo 4.
import { crearRecortador } from "./recortador.js?v=2";

const $ = id => document.getElementById(id);
const MAX_FOTOS = 4;

export function crearGestorFotos({ alUsarFotoNegocio, alCancelarNegocio }) {
  let fotos = [];        // [{ src, driveId }]
  let cola = [];         // dataUrls esperando recorte

  const recortador = crearRecortador({
    alUsar(resultado, destino) {
      if (destino === "negocio") {
        recortador.cerrar();
        alUsarFotoNegocio(resultado);
      } else {
        fotos.push({ src: resultado, driveId: "" });
        siguiente();
      }
    },
    alCancelar(destino) {
      if (destino === "negocio") {
        recortador.cerrar();
        alCancelarNegocio();
      } else {
        siguiente(); // saltea esta foto
      }
    }
  });

  function limpiarInputs() {
    if ($("foto")) $("foto").value = "";
    if ($("foto-camara")) $("foto-camara").value = "";
  }

  function siguiente() {
    const proxima = cola.shift();
    if (proxima) {
      recortador.abrir(proxima, "producto");
    } else {
      recortador.cerrar();
      limpiarInputs();
      renderizarMiniaturas();
    }
  }

  function renderizarMiniaturas() {
    const cont = $("miniaturas");
    if (!cont) return;
    cont.innerHTML = fotos.map((f, i) => `
      <div class="miniatura">
        <img src="${f.src}" alt="">
        ${i === 0 ? `<span class="principal">Principal</span>` : ""}
        <button type="button" data-quitar-foto="${i}" title="Quitar">✕</button>
      </div>`).join("");
  }

  async function leerArchivo(archivo) {
    return new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(lector.result);
      lector.onerror = reject;
      lector.readAsDataURL(archivo);
    });
  }

  async function procesarArchivos(e) {
    const archivos = [...e.target.files];
    if (!archivos.length) return;

    const lugares = MAX_FOTOS - fotos.length - cola.length;
    if (lugares <= 0) {
      alert(`Ya tenés ${MAX_FOTOS} fotos, que es el máximo por artículo.`);
      limpiarInputs();
      return;
    }
    if (archivos.length > lugares) {
      alert(`Solo entran ${lugares} foto(s) más. Se toman las primeras.`);
    }

    try {
      for (const archivo of archivos.slice(0, lugares)) {
        cola.push(await leerArchivo(archivo));
      }
    } catch (err) {
      alert("No se pudo leer la foto: " + err.message);
      limpiarInputs();
      return;
    }

    if ($("recortador").hidden) siguiente();
  }

  if ($("foto")) $("foto").addEventListener("change", procesarArchivos);
  if ($("foto-camara")) $("foto-camara").addEventListener("change", procesarArchivos);

  document.addEventListener("click", e => {
    const quitar = e.target.dataset?.quitarFoto;
    if (quitar === undefined) return;
    fotos.splice(Number(quitar), 1);
    renderizarMiniaturas();
  });

  return {
    obtener: () => fotos,
    establecer(nuevas) {
      fotos = nuevas;
      cola = [];
      renderizarMiniaturas();
    },
    limpiar() {
      fotos = [];
      cola = [];
      limpiarInputs();
      renderizarMiniaturas();
    },
    abrirRecorteNegocio: dataUrl => recortador.abrir(dataUrl, "negocio")
  };
}