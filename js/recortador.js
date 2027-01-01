// Recortador de una imagen. No sabe nada de productos ni de Drive.
const $ = id => document.getElementById(id);

export function crearRecortador({ alUsar, alCancelar }) {
  const escena = $("recorte-escena");
  const img = $("recorte-img");
  const marco = $("recorte-marco");
  const zoomInput = $("recorte-zoom");

  let escalaBase = 1, zoom = 1, posX = 0, posY = 0;
  let arrastrando = false, inicioX = 0, inicioY = 0;
  let destino = "producto";

  function medidas() {
    return { x: marco.offsetLeft, y: marco.offsetTop, lado: marco.offsetWidth };
  }

  function aplicarPosicion() {
    const m = medidas();
    const ancho = img.naturalWidth * escalaBase * zoom;
    const alto = img.naturalHeight * escalaBase * zoom;
    posX = Math.min(m.x, Math.max(m.x + m.lado - ancho, posX));
    posY = Math.min(m.y, Math.max(m.y + m.lado - alto, posY));
    img.style.width = ancho + "px";
    img.style.height = alto + "px";
    img.style.left = posX + "px";
    img.style.top = posY + "px";
  }

  function abrir(dataUrl, destinoNuevo = "producto") {
    destino = destinoNuevo;
    $("recortador").hidden = false;
    img.onload = () => {
      const m = medidas();
      escalaBase = Math.max(
        m.lado / img.naturalWidth,
        m.lado / img.naturalHeight
      );
      zoom = 1;
      zoomInput.value = 1;
      posX = m.x + (m.lado - img.naturalWidth * escalaBase) / 2;
      posY = m.y + (m.lado - img.naturalHeight * escalaBase) / 2;
      aplicarPosicion();
    };
    img.onerror = () => {
      alert("Esa imagen no se pudo abrir. Probá con una foto JPG o PNG.");
      alCancelar(destino);
    };
    img.src = dataUrl;
  }

  function cerrar() {
    $("recortador").hidden = true;
  }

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

  zoomInput.addEventListener("input", e => {
    const m = medidas();
    const centroX = (m.x + m.lado / 2 - posX) / zoom;
    const centroY = (m.y + m.lado / 2 - posY) / zoom;
    zoom = Number(e.target.value);
    posX = m.x + m.lado / 2 - centroX * zoom;
    posY = m.y + m.lado / 2 - centroY * zoom;
    aplicarPosicion();
  });

  $("recorte-cancelar").onclick = () => alCancelar(destino);

  $("recorte-usar").onclick = () => {
    const m = medidas();
    const escala = escalaBase * zoom;
    const lienzo = document.createElement("canvas");
    lienzo.width = 800;
    lienzo.height = 800;
    lienzo.getContext("2d").drawImage(
      img,
      (m.x - posX) / escala,
      (m.y - posY) / escala,
      m.lado / escala,
      m.lado / escala,
      0, 0, 800, 800
    );
    alUsar(lienzo.toDataURL("image/jpeg", 0.82), destino);
  };

  return { abrir, cerrar };
}