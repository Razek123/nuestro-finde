// ==========================================================================
// js/fotos.js
// 1. Achica las fotos antes de guardarlas (una foto de celular pesa 3–5 MB;
//    a 1280 px pesa ~200 KB y se ve igual de bien en el teléfono).
// 2. Guarda las fotos en IndexedDB cuando la app está en modo local.
//    IndexedDB es la "base de datos" del navegador: aguanta muchos MB, a diferencia
//    de localStorage (~5 MB en total).
// ==========================================================================


// --------------------------------------------------------------------------
// Achicar una foto
// --------------------------------------------------------------------------

// Carga el archivo como imagen. createImageBitmap respeta la orientación de la cámara;
// si el navegador no lo soporta, usamos un <img> normal.
async function cargarImagen(archivo) {
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    } catch { /* algunos Safari no aceptan la opción: probamos sin ella abajo */ }
  }
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();   // espera a que la imagen esté lista
    return img;
  } finally {
    URL.revokeObjectURL(url);   // finally se ejecuta pase lo que pase: liberamos la memoria
  }
}

// Dibuja la foto en un <canvas> más chico y la exporta como JPEG.
// Devuelve un Blob (un archivo en memoria).
export async function reducirFoto(archivo, ladoMaximo = 1280, calidad = 0.78) {
  const imagen = await cargarImagen(archivo);
  const ancho = imagen.width;
  const alto = imagen.height;
  const escala = Math.min(1, ladoMaximo / Math.max(ancho, alto));   // nunca agranda, solo achica

  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(ancho * escala);
  lienzo.height = Math.round(alto * escala);
  lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);

  // toBlob usa un "callback"; lo envolvemos en una Promise para poder usar await.
  return new Promise((resolver) => lienzo.toBlob(resolver, 'image/jpeg', calidad));
}

// Blob → texto "data:image/jpeg;base64,..." (así se puede guardar dentro de un documento de Firestore).
export function blobATexto(blob) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onload = () => resolver(lector.result);
    lector.onerror = () => rechazar(lector.error);
    lector.readAsDataURL(blob);
  });
}


// --------------------------------------------------------------------------
// Guardar fotos en IndexedDB (solo modo local)
// --------------------------------------------------------------------------

const BASE = 'nuestro-finde';
const ALMACEN = 'fotos';

// Abre (o crea la primera vez) la base de datos con un "almacén" llamado fotos.
function abrirBase() {
  return new Promise((resolver, rechazar) => {
    const pedido = indexedDB.open(BASE, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(ALMACEN, { keyPath: 'id' });   // solo la primera vez
    pedido.onsuccess = () => resolver(pedido.result);
    pedido.onerror = () => rechazar(pedido.error);
  });
}

// Ejecuta una operación dentro de una transacción y espera a que termine.
async function operar(modo, accion) {
  const base = await abrirBase();
  return new Promise((resolver, rechazar) => {
    const transaccion = base.transaction(ALMACEN, modo);
    const pedido = accion(transaccion.objectStore(ALMACEN));
    transaccion.oncomplete = () => resolver(pedido?.result);
    transaccion.onerror = () => rechazar(transaccion.error);
  });
}

export const fotosLocales = {
  leerTodas: () => operar('readonly', (almacen) => almacen.getAll()),
  guardar: (foto) => operar('readwrite', (almacen) => almacen.put(foto)),
  borrar: (id) => operar('readwrite', (almacen) => almacen.delete(id)),
  borrarTodas: () => operar('readwrite', (almacen) => almacen.clear()),
};
