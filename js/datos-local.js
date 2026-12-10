// ==========================================================================
// js/datos-local.js
// "Modo local": todo se guarda en ESTE teléfono (localStorage + IndexedDB para fotos).
// Sirve para probar la app sin Firebase. No sincroniza entre teléfonos.
//
// Expone exactamente las mismas funciones que datos-firebase.js. Así app.js no sabe
// (ni le importa) dónde viven los datos: solo llama datos.guardarGasto(...), etc.
// ==========================================================================

import { crearSemilla } from './viaje.js';
import { fotosLocales } from './fotos.js';

const CLAVE = 'nuestro-finde:aniversario-2027';

// JSON no sabe guardar fechas: las convierte en texto. Al leer, las regresamos a Date.
function revivirFechas(estado) {
  estado.itinerario.forEach((p) => { p.inicio = new Date(p.inicio); });
  estado.pistas.forEach((p) => { p.abre = new Date(p.abre); });
  estado.gastos.forEach((g) => { g.creadoEn = new Date(g.creadoEn); });
  return estado;
}

// También la usa el modo Firebase para subir a la nube lo que se guardó antes en el teléfono.
export function leerGuardado() {
  try {
    const texto = localStorage.getItem(CLAVE);
    return texto ? revivirFechas(JSON.parse(texto)) : null;
  } catch {
    return null;   // localStorage puede fallar (modo privado, permisos): arrancamos con la semilla
  }
}

export async function crearDatosLocal() {
  // Lo guardado en el teléfono, o la semilla del Plan Maestro si es la primera vez.
  const guardado = leerGuardado();
  const base = guardado ?? { ...crearSemilla(), lecturas: {} };

  // Las fotos viven aparte, en IndexedDB. Para mostrarlas creamos una URL temporal por foto.
  let fotosCrudas = [];
  try { fotosCrudas = await fotosLocales.leerTodas(); } catch { /* sin IndexedDB: sin fotos */ }

  const estado = {
    ...base,
    fotos: fotosCrudas.map((f) => ({ ...f, url: URL.createObjectURL(f.blob) })),
  };

  const oyentes = new Set();

  // Guarda todo (menos las fotos) en localStorage y avisa a la interfaz qué cambió.
  function cambio(...claves) {
    const { fotos, ...sinFotos } = estado;   // "desestructurar": separa fotos del resto
    try {
      localStorage.setItem(CLAVE, JSON.stringify(sinFotos));
    } catch (error) {
      console.error('No se pudo guardar en el teléfono', error);
    }
    oyentes.forEach((fn) => fn(new Set(claves)));
  }

  // Reemplaza (o agrega) un objeto dentro de una lista, buscando por id.
  function poner(lista, objeto) {
    const i = lista.findIndex((x) => x.id === objeto.id);
    if (i === -1) lista.push(objeto);
    else lista[i] = objeto;
  }

  function quitar(lista, id) {
    const i = lista.findIndex((x) => x.id === id);
    if (i !== -1) lista.splice(i, 1);   // splice(i, 1) quita 1 elemento en la posición i
  }

  if (!guardado) cambio();   // primera vez: guarda la semilla

  return {
    modo: 'local',
    estado,

    alCambiar(fn) { oyentes.add(fn); },

    async guardarParadas(lista) {
      lista.forEach((parada) => {
        const anterior = estado.itinerario.find((p) => p.id === parada.id);
        // Si cambiaste el texto de la notita, para Mar vuelve a ser "nueva".
        if (anterior?.nota?.texto !== parada.nota?.texto) delete estado.lecturas[parada.id];
        poner(estado.itinerario, parada);
      });
      cambio('itinerario', 'lecturas');
    },

    async borrarParada(id) {
      quitar(estado.itinerario, id);
      delete estado.lecturas[id];
      const suyas = estado.fotos.filter((f) => f.paradaId === id);
      for (const foto of suyas) await this.borrarFoto(foto.id, { silencioso: true });
      cambio('itinerario', 'lecturas', 'fotos');
    },

    async guardarPista(pista) { poner(estado.pistas, pista); cambio('pistas'); },
    async borrarPista(id) { quitar(estado.pistas, id); cambio('pistas'); },

    async guardarPreparativo(tarea) { poner(estado.preparativos, tarea); cambio('preparativos'); },
    async borrarPreparativo(id) { quitar(estado.preparativos, id); cambio('preparativos'); },

    async guardarGasto(gasto) { poner(estado.gastos, gasto); cambio('gastos'); },
    async borrarGasto(id) { quitar(estado.gastos, id); cambio('gastos'); },

    async marcarLeida(idParada) { estado.lecturas[idParada] = true; cambio('lecturas'); },

    async guardarPlaylist(playlist) { estado.playlist = playlist; cambio('playlist'); },

    async agregarFoto({ id, paradaId, blob, subidaPor, creadoEn }) {
      await fotosLocales.guardar({ id, paradaId, blob, subidaPor, creadoEn });
      estado.fotos.push({ id, paradaId, blob, subidaPor, creadoEn, url: URL.createObjectURL(blob) });
      cambio('fotos');
    },

    async borrarFoto(id, { silencioso = false } = {}) {
      const foto = estado.fotos.find((f) => f.id === id);
      if (foto) URL.revokeObjectURL(foto.url);
      await fotosLocales.borrar(id).catch(() => {});
      quitar(estado.fotos, id);
      if (!silencioso) cambio('fotos');
    },

    // Borra todo lo de este teléfono y vuelve a la semilla del Plan Maestro.
    async reiniciar() {
      localStorage.removeItem(CLAVE);
      await fotosLocales.borrarTodas().catch(() => {});
    },

    cerrar() { oyentes.clear(); },
  };
}
