// ==========================================================================
// js/datos-firebase.js
// "Modo Firebase": los datos viven en Firestore y se sincronizan en los dos teléfonos.
// Se activa solo cuando llenas firebase-config.js.
//
// Expone las MISMAS funciones que datos-local.js (guardarGasto, borrarFoto, etc.).
//
// Cómo se protegen las sorpresas (las reglas están en firestore.rules):
//   itinerario/{id}  lo ven los dos. Si la parada es sorpresa, aquí NO va el nombre real.
//   secretos/{id}    nombre real de sorpresas, notitas y pistas. Mar solo puede leer cada
//                    documento cuando la hora del servidor ya pasó su campo "revelar".
//   privado/{id}     tu logística. Solo tú.
//   gastos/{id}      solo tú.
// ==========================================================================

import { VIAJE_ID, crearSemilla } from './viaje.js';

// Versión del SDK de Firebase (cárgala del CDN oficial de Google).
const SDK = 'https://www.gstatic.com/firebasejs/13.4.0';


// --------------------------------------------------------------------------
// 1. SESIÓN: conectar Firebase, entrar y salir
// --------------------------------------------------------------------------

export async function crearSesionFirebase(config) {
  // import() dinámico: el SDK solo se descarga si de verdad usamos Firebase.
  const [{ initializeApp }, A, F] = await Promise.all([
    import(`${SDK}/firebase-app.js`),
    import(`${SDK}/firebase-auth.js`),
    import(`${SDK}/firebase-firestore.js`),
  ]);

  const app = initializeApp(config);

  // Sesión permanente: se guarda en el teléfono (IndexedDB, y si no se puede, localStorage)
  // y sobrevive a cerrar la app, apagar el teléfono o quedarse sin señal.
  // Solo se borra con "Cerrar sesión". Firebase renueva el permiso de acceso solo, sin pedir la contraseña.
  const auth = A.initializeAuth(app, {
    persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence],
  });

  // Caché persistente: Firestore guarda una copia en el teléfono. Sin señal, la app sigue
  // funcionando y los cambios se suben solos cuando vuelve la conexión.
  const db = F.initializeFirestore(app, {
    localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }),
  });

  return {
    F, db,
    entrar: (correo, clave) => A.signInWithEmailAndPassword(auth, correo, clave),
    salir: () => A.signOut(auth),
    alCambiarUsuario: (fn) => A.onAuthStateChanged(auth, fn),
  };
}


// --------------------------------------------------------------------------
// 2. DATOS
// --------------------------------------------------------------------------

export async function crearDatosFirebase(sesion, rol, { alError } = {}) {
  const { F, db } = sesion;
  const esPiloto = rol === 'piloto';

  // Atajos para las rutas: viajes/aniversario-2027/<coleccion>/<id>
  const col = (nombre) => F.collection(db, 'viajes', VIAJE_ID, nombre);
  const ref = (nombre, id) => F.doc(db, 'viajes', VIAJE_ID, nombre, id);
  const marcaDeTiempo = (fecha) => F.Timestamp.fromDate(fecha);
  // Quita el id (ya va en la ruta del documento) antes de guardar.
  // (Van aquí arriba porque las usa la semilla, que corre antes que el resto del código.)
  const sinId = ({ id, ...resto }) => resto;
  const gastoADocumento = (g) => ({ ...sinId(g), creadoEn: marcaDeTiempo(g.creadoEn) });

  // Lo que la interfaz lee (misma forma que en modo local).
  const estado = {
    itinerario: [], pistas: [], preparativos: [], gastos: [], fotos: [],
    lecturas: {}, playlist: { nombre: '', url: '' },
  };

  // Lo que llega "crudo" de Firestore, antes de juntarlo.
  const crudo = { itinerario: new Map(), pistas: new Map(), secretos: new Map(), privado: new Map() };
  const revelados = new Map();   // (solo Mar) secretos que ya pudo leer

  // --- Avisar a la interfaz ---
  // Juntamos varios avisos seguidos en uno solo (queueMicrotask espera a que termine el código actual).
  const oyentes = new Set();
  let clavesPendientes = new Set();
  function cambio(...claves) {
    const habiaPendientes = clavesPendientes.size > 0;
    claves.forEach((c) => clavesPendientes.add(c));
    if (habiaPendientes) return;
    queueMicrotask(() => {
      const claves = clavesPendientes;
      clavesPendientes = new Set();
      if (claves.has('itinerario') || claves.has('pistas')) juntarItinerarioYPistas();
      oyentes.forEach((fn) => fn(claves));
    });
  }

  // --- Juntar público + secretos + privado ---
  function juntarItinerarioYPistas() {
    estado.itinerario = [...crudo.itinerario].map(([id, d]) => {
      const secreto = esPiloto ? crudo.secretos.get(id) : revelados.get(id);
      return {
        id,
        inicio: d.inicio.toDate(),
        sorpresa: Boolean(d.sorpresa),
        actividad: secreto?.actividad ?? d.actividad ?? '',
        detalle: secreto?.detalle ?? d.detalle ?? '',
        lugar: secreto?.lugar ?? d.lugar ?? '',
        nota: d.tieneNota ? { texto: secreto?.nota ?? '' } : null,
        logistica: crudo.privado.get(id)?.logistica ?? '',
      };
    }).sort((a, b) => a.inicio - b.inicio);

    estado.pistas = [...crudo.pistas].map(([id, d]) => {
      const secreto = esPiloto ? crudo.secretos.get(`pista-${id}`) : revelados.get(`pista-${id}`);
      return { id, abre: d.abre.toDate(), texto: secreto?.texto ?? '' };
    }).sort((a, b) => a.abre - b.abre);
  }

  // --- Primera carga ---
  // Promesas que se cumplen cuando llega por primera vez cada colección (para importar sin pisar nada).
  const avisosDeCarga = {};
  const primeraCarga = Object.fromEntries(['itinerario', 'pistas', 'preparativos', 'gastos'].map((nombre) => [
    nombre, new Promise((resolver) => { avisosDeCarga[nombre] = resolver; }),
  ]));
  const yaCargo = (nombre) => avisosDeCarga[nombre]?.();

  // --- Escuchar colecciones en tiempo real ---
  const cancelaciones = [];
  function escuchar(consulta, alRecibir) {
    const cancelar = F.onSnapshot(consulta, alRecibir, (error) => {
      console.error('Firestore:', error);
      alError?.(error);
    });
    cancelaciones.push(cancelar);
  }

  // Guarda los documentos de una consulta en un Map (id → datos).
  const enMapa = (mapa, clave) => (foto) => {
    mapa.clear();
    foto.forEach((documento) => mapa.set(documento.id, documento.data()));
    if (mapa === crudo.itinerario) yaCargo('itinerario');
    if (mapa === crudo.pistas) yaCargo('pistas');
    cambio(clave);
    if (!esPiloto) revisarRevelaciones();
  };

  // Si eres el piloto y la base está vacía, la llenamos con el Plan Maestro (una sola vez).
  if (esPiloto) await sembrarSiHaceFalta();

  escuchar(col('itinerario'), enMapa(crudo.itinerario, 'itinerario'));
  escuchar(col('pistas'), enMapa(crudo.pistas, 'pistas'));

  if (esPiloto) {
    escuchar(col('secretos'), enMapa(crudo.secretos, 'itinerario'));
    escuchar(col('privado'), enMapa(crudo.privado, 'itinerario'));
    escuchar(col('gastos'), (foto) => {
      estado.gastos = foto.docs.map((d) => ({ id: d.id, ...d.data(), creadoEn: d.data().creadoEn.toDate() }));
      yaCargo('gastos');
      cambio('gastos');
    });
  }

  // Mar solo pide los preparativos compartidos: las reglas rechazarían una consulta sin este filtro.
  const consultaPreparativos = esPiloto
    ? col('preparativos')
    : F.query(col('preparativos'), F.where('para', '==', 'ambos'));
  escuchar(consultaPreparativos, (foto) => {
    estado.preparativos = foto.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.orden - b.orden);
    yaCargo('preparativos');
    cambio('preparativos');
  });

  escuchar(col('fotos'), (foto) => {
    estado.fotos = foto.docs.map((d) => {
      const datos = d.data();
      return { id: d.id, paradaId: datos.paradaId, url: datos.datos, subidaPor: datos.subidaPor, creadoEn: datos.creadoEn.toDate() };
    }).sort((a, b) => a.creadoEn - b.creadoEn);
    cambio('fotos');
  });

  escuchar(col('lecturas'), (foto) => {
    estado.lecturas = Object.fromEntries(foto.docs.map((d) => [d.id, true]));
    cambio('lecturas');
  });

  escuchar(ref('extras', 'playlist'), (documento) => {
    estado.playlist = documento.exists() ? documento.data() : { nombre: '', url: '' };
    cambio('playlist');
  });

  // --- (Solo Mar) leer los secretos cuyo momento ya llegó ---
  // Se pide documento por documento: las reglas comparan la hora del servidor con "revelar".
  // Si todavía no toca, Firestore responde "permiso denegado" y lo intentamos el siguiente minuto.
  let revisando = false;
  async function revisarRevelaciones() {
    if (esPiloto || revisando) return;
    revisando = true;
    const ahora = Date.now();
    const pendientes = [];
    crudo.itinerario.forEach((d, id) => {
      if ((d.sorpresa || d.tieneNota) && d.inicio.toMillis() <= ahora) pendientes.push([id, d.editado ?? 0]);
    });
    crudo.pistas.forEach((d, id) => {
      if (d.abre.toMillis() <= ahora) pendientes.push([`pista-${id}`, d.editado ?? 0]);
    });

    for (const [id, version] of pendientes) {
      if (revelados.get(id)?.version === version) continue;   // ya lo tenemos y no ha cambiado
      try {
        const documento = await F.getDoc(ref('secretos', id));
        if (documento.exists()) {
          revelados.set(id, { ...documento.data(), version });
          cambio('itinerario', 'pistas');
        }
      } catch { /* aún no se puede: el reloj del servidor no llega o no hay señal */ }
    }
    revisando = false;
  }
  const relojRevelaciones = setInterval(revisarRevelaciones, 60_000);


  // --------------------------------------------------------------------------
  // 3. ESCRIBIR
  // Un "lote" (writeBatch) guarda varios documentos a la vez: o se guardan todos o ninguno.
  // --------------------------------------------------------------------------

  // Escribe una parada en sus 3 documentos: público, secreto y privado.
  function escribirParada(lote, p) {
    const oculta = p.sorpresa;
    lote.set(ref('itinerario', p.id), {
      inicio: marcaDeTiempo(p.inicio),
      sorpresa: Boolean(p.sorpresa),
      tieneNota: Boolean(p.nota?.texto),
      actividad: oculta ? '' : p.actividad,
      detalle: oculta ? '' : (p.detalle ?? ''),
      lugar: oculta ? '' : (p.lugar ?? ''),
      editado: Date.now(),
    });
    if (p.sorpresa || p.nota?.texto) {
      lote.set(ref('secretos', p.id), {
        revelar: marcaDeTiempo(p.inicio),
        actividad: p.actividad, detalle: p.detalle ?? '', lugar: p.lugar ?? '', nota: p.nota?.texto ?? '',
      });
    } else {
      lote.delete(ref('secretos', p.id));
    }
    lote.set(ref('privado', p.id), { logistica: p.logistica ?? '' });
  }

  function escribirPista(lote, pista) {
    lote.set(ref('pistas', pista.id), { abre: marcaDeTiempo(pista.abre), editado: Date.now() });
    lote.set(ref('secretos', `pista-${pista.id}`), { revelar: marcaDeTiempo(pista.abre), texto: pista.texto });
  }

  async function sembrarSiHaceFalta() {
    const marca = await F.getDoc(ref('extras', 'estado'));
    if (marca.exists()) return;
    const semilla = crearSemilla();
    const lote = F.writeBatch(db);
    semilla.itinerario.forEach((p) => escribirParada(lote, p));
    semilla.pistas.forEach((p) => escribirPista(lote, p));
    semilla.preparativos.forEach((t) => lote.set(ref('preparativos', t.id), sinId(t)));
    semilla.gastos.forEach((g) => lote.set(ref('gastos', g.id), gastoADocumento(g)));
    lote.set(ref('extras', 'playlist'), semilla.playlist);
    lote.set(ref('extras', 'estado'), { sembrado: true, en: F.Timestamp.now() });
    await lote.commit();
  }

  return {
    modo: 'firebase',
    estado,

    alCambiar(fn) { oyentes.add(fn); },

    async guardarParadas(lista) {
      const lote = F.writeBatch(db);
      lista.forEach((parada) => {
        const anterior = estado.itinerario.find((p) => p.id === parada.id);
        if (anterior?.nota?.texto !== parada.nota?.texto) lote.delete(ref('lecturas', parada.id));
        escribirParada(lote, parada);
      });
      await lote.commit();
    },

    async borrarParada(id) {
      const lote = F.writeBatch(db);
      ['itinerario', 'secretos', 'privado', 'lecturas'].forEach((nombre) => lote.delete(ref(nombre, id)));
      estado.fotos.filter((f) => f.paradaId === id).forEach((f) => lote.delete(ref('fotos', f.id)));
      await lote.commit();
    },

    async guardarPista(pista) {
      const lote = F.writeBatch(db);
      escribirPista(lote, pista);
      await lote.commit();
    },

    async borrarPista(id) {
      const lote = F.writeBatch(db);
      lote.delete(ref('pistas', id));
      lote.delete(ref('secretos', `pista-${id}`));
      await lote.commit();
    },

    guardarPreparativo: (t) => F.setDoc(ref('preparativos', t.id), sinId(t)),
    borrarPreparativo: (id) => F.deleteDoc(ref('preparativos', id)),

    guardarGasto: (g) => F.setDoc(ref('gastos', g.id), gastoADocumento(g)),
    borrarGasto: (id) => F.deleteDoc(ref('gastos', id)),

    marcarLeida: (idParada) => F.setDoc(ref('lecturas', idParada), { leida: true }),

    guardarPlaylist: (playlist) => F.setDoc(ref('extras', 'playlist'), playlist),

    // La foto (ya achicada) se guarda como texto dentro del documento.
    // Así no necesitas Firebase Storage (que pide plan de pago). Límite: ~1 MB por foto.
    async agregarFoto({ id, paradaId, blob, subidaPor, creadoEn }) {
      const { blobATexto } = await import('./fotos.js');
      const datos = await blobATexto(blob);
      if (datos.length > 1_000_000) throw new Error('La foto es demasiado grande');
      await F.setDoc(ref('fotos', id), { paradaId, datos, subidaPor, creadoEn: marcaDeTiempo(creadoEn) });
    },

    borrarFoto: (id) => F.deleteDoc(ref('fotos', id)),

    // Sube a la nube lo que se guardó en este teléfono cuando la app estaba en modo local.
    // Tú (piloto): lo del teléfono manda en itinerario, pistas, gastos y playlist; en las listas
    //   se juntan las dos versiones y una casilla queda marcada si cualquiera de los dos la marcó.
    // Mar: solo sube sus casillas marcadas, lo que ella agregó y las notitas que ya leyó.
    async importarLocal(local) {
      const esperar = esPiloto ? ['itinerario', 'pistas', 'preparativos', 'gastos'] : ['preparativos'];
      await Promise.all(esperar.map((nombre) => primeraCarga[nombre]));

      const semilla = crearSemilla();
      const deSemilla = (lista) => new Set(lista.map((x) => x.id));
      const semillaParadas = deSemilla(semilla.itinerario);
      const semillaPistas = deSemilla(semilla.pistas);
      const semillaListas = deSemilla(semilla.preparativos);
      const remotas = new Map(estado.preparativos.map((t) => [t.id, t]));
      const lote = F.writeBatch(db);

      if (esPiloto) {
        const paradasLocales = deSemilla(local.itinerario);
        local.itinerario.forEach((p) => escribirParada(lote, p));
        semillaParadas.forEach((id) => {   // las que borraste en el teléfono, se borran también aquí
          if (!paradasLocales.has(id)) ['itinerario', 'secretos', 'privado', 'lecturas'].forEach((n) => lote.delete(ref(n, id)));
        });

        const pistasLocales = deSemilla(local.pistas);
        local.pistas.forEach((p) => escribirPista(lote, p));
        semillaPistas.forEach((id) => {
          if (!pistasLocales.has(id)) { lote.delete(ref('pistas', id)); lote.delete(ref('secretos', `pista-${id}`)); }
        });

        const listasLocales = deSemilla(local.preparativos);
        local.preparativos.forEach((t) => {
          const remota = remotas.get(t.id);
          const hecho = Boolean(t.hecho || remota?.hecho);
          const hechoPor = t.hecho ? t.hechoPor : (remota?.hechoPor ?? null);
          lote.set(ref('preparativos', t.id), sinId({ ...t, hecho, hechoPor }));
        });
        semillaListas.forEach((id) => { if (!listasLocales.has(id)) lote.delete(ref('preparativos', id)); });

        local.gastos.forEach((g) => lote.set(ref('gastos', g.id), gastoADocumento(g)));
        if (local.playlist?.url) lote.set(ref('extras', 'playlist'), local.playlist);
      } else {
        local.preparativos.filter((t) => t.para === 'ambos').forEach((t) => {
          const remota = remotas.get(t.id);
          if (!remota && !semillaListas.has(t.id)) lote.set(ref('preparativos', t.id), sinId(t));   // lo que ella agregó
          else if (remota && t.hecho && !remota.hecho) {
            lote.set(ref('preparativos', t.id), sinId({ ...remota, hecho: true, hechoPor: t.hechoPor ?? 'copiloto' }));
          }
        });
      }

      Object.keys(local.lecturas ?? {}).forEach((id) => lote.set(ref('lecturas', id), { leida: true }));
      await lote.commit();
    },

    cerrar() {
      cancelaciones.forEach((cancelar) => cancelar());
      clearInterval(relojRevelaciones);
      oyentes.clear();
    },
  };
}
