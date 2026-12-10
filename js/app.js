// ==========================================================================
// js/app.js — la interfaz
//
// La app no guarda nada por sí misma: le pide todo a "datos" (modo local o Firebase)
// y vuelve a dibujar cuando "datos" avisa que algo cambió.
//
//    1. Importar y preparar          10. Itinerario y próxima parada
//    2. Utilidades                   11. Notitas
//    3. Arranque (local o Firebase)  12. Tanque, gastos y sobres
//    4. Roles y cuenta               13. Listas de preparativos
//    5. Navegación y diálogos        14. Álbum
//    6. Fase del viaje y reloj       15. Playlist
//    7. Cuenta regresiva             16. Plan: paradas y horarios
//    8. Pistas                       17. Plan: pistas
//    9. Carretera y carrito          18. Aviso, corazones y repintado
// ==========================================================================


// ==========================================================================
// 1. IMPORTAR Y PREPARAR
// ==========================================================================

import {
  TITULO, NOMBRES, ZONA, DIAS_DEL_VIAJE, INICIO_CUENTA, CLIMA, fechaDesde,
  SOBRES, RUBROS, PRESUPUESTO_CENTAVOS, GRUPOS,
} from './viaje.js';
import { firebaseConfig, CUENTAS, DOMINIO_USUARIOS } from '../firebase-config.js';
import { reducirFoto, fotosLocales } from './fotos.js';

let datos = null;          // el almacén (local o Firebase): datos.estado tiene todo
let rol = 'piloto';        // 'piloto' (tú) o 'copiloto' (Mar)
let vistaActual = 'viaje';
let sesionFirebase = null;

const E = () => datos.estado;   // atajo: E().itinerario, E().gastos, ...

// Para probar cómo se ve el viaje en otra fecha: agrega ?ahora=2027-01-16T12:30 a la dirección.
const AHORA_DE_PRUEBA = new URLSearchParams(location.search).get('ahora');
function ahora() {
  return AHORA_DE_PRUEBA ? new Date(`${AHORA_DE_PRUEBA}-06:00`) : new Date();
}


// ==========================================================================
// 2. UTILIDADES
// ==========================================================================

const $ = (selector, raiz = document) => raiz.querySelector(selector);
const $$ = (selector, raiz = document) => [...raiz.querySelectorAll(selector)];   // como $, pero todos

function clonar(idPlantilla) {
  return document.getElementById(idPlantilla).content.firstElementChild.cloneNode(true);
}

const fmtEnteros = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });
const fmtCentavos = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 2 });
const fmtHora = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit', timeZone: ZONA });
const fmtDia = new Intl.DateTimeFormat('es-MX', { weekday: 'long', timeZone: ZONA });
const fmtFecha = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', timeZone: ZONA });
const fmtFechaLarga = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA });
const fmtDiaHora = new Intl.DateTimeFormat('es-MX', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: ZONA });
const fmtDiaMes = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'long', timeZone: ZONA });   // "15 de enero"
const fmtSoloDia = new Intl.DateTimeFormat('es-MX', { day: 'numeric', timeZone: ZONA });
const fmtClaveDia = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA });
const fmtHora24 = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: ZONA });

function pesos(centavos) {
  return (centavos % 100 === 0 ? fmtEnteros : fmtCentavos).format(centavos / 100);
}
const capitalizar = (texto) => texto.charAt(0).toUpperCase() + texto.slice(1);
const claveDia = (fecha) => fmtClaveDia.format(fecha);
const indiceDia = (fecha) => DIAS_DEL_VIAJE.indexOf(claveDia(fecha));
const nombreDia = (fecha) => `${capitalizar(fmtDia.format(fecha))} ${fmtFecha.format(fecha)}`;
const enlaceMapa = (lugar) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(lugar)}`;
const reducirMovimiento = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const nuevoId = (prefijo) => `${prefijo}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function duracion(ms) {
  const totalMin = Math.max(Math.round(ms / 60_000), 0);
  const dias = Math.floor(totalMin / 1440);
  const horas = Math.floor((totalMin % 1440) / 60);
  const minutos = totalMin % 60;
  if (dias > 0) return `${dias} ${dias === 1 ? 'día' : 'días'}${horas ? ` ${horas} h` : ''}`;
  if (horas > 0) return `${horas} h${minutos ? ` ${minutos} min` : ''}`;
  return `${minutos} min`;
}

// "en 6 días", "mañana", "hoy"
function cuandoSeAbre(fecha) {
  const dias = Math.round((fechaDesde(claveDia(fecha)) - fechaDesde(claveDia(ahora()))) / 86_400_000);
  if (dias <= 0) return 'hoy';
  if (dias === 1) return 'mañana';
  return `en ${dias} días`;
}

// --- Reglas de las paradas ---
const yaEmpezo = (parada) => parada.inicio <= ahora();
const sorpresaPendiente = (parada) => parada.sorpresa && !yaEmpezo(parada);
// Si es sorpresa y aún no llega su hora (o su nombre real todavía no termina de llegar del servidor): "Sorpresa".
const textoParada = (parada) => (rol === 'copiloto' && sorpresaPendiente(parada) ? 'Sorpresa' : parada.actividad || 'Sorpresa');
const notaLeida = (parada) => Boolean(E().lecturas[parada.id]);


// ==========================================================================
// 3. ARRANQUE: modo local o Firebase
// ==========================================================================

async function iniciar() {
  registrarServiceWorker();
  pedirAlmacenamientoPersistente();

  if (!firebaseConfig) {
    // --- Modo local ---
    const { crearDatosLocal } = await import('./datos-local.js');
    datos = await crearDatosLocal();
    arrancarInterfaz(rolLocal(), { modo: 'local' });
    return;
  }

  // --- Modo Firebase ---
  try {
    const { crearSesionFirebase, crearDatosFirebase } = await import('./datos-firebase.js');
    sesionFirebase = await crearSesionFirebase(firebaseConfig);

    // Se llama al abrir la app y cada vez que alguien entra o sale.
    sesionFirebase.alCambiarUsuario(async (usuario) => {
      if (!usuario) {
        mostrarPantalla('login');
        return;
      }
      const rolUsuario = rolDeCuenta(usuario.uid);
      if (!rolUsuario) {
        mostrarErrorLogin('Esta cuenta no está invitada a este viaje.');
        sesionFirebase.salir();
        return;
      }
      mostrarPantalla('arranque');
      datos?.cerrar();
      datos = await crearDatosFirebase(sesionFirebase, rolUsuario, {
        alError: () => avisar('No se pudo leer algo. Revisa las reglas de Firestore.'),
      });
      arrancarInterfaz(rolUsuario, { modo: 'firebase', correo: usuario.email });
      subirLoDelTelefono(usuario.uid);
    });
  } catch (error) {
    console.error(error);
    $('#arranque p').textContent = 'No se pudo conectar con Firebase. Revisa firebase-config.js.';
  }
}

// El rol sale del identificador único (UID) de la cuenta, no del correo:
// así ningún correo queda publicado en GitHub y nadie puede "hacerse pasar" cambiando su correo.
// Lo que se guardó en ESTE teléfono cuando la app estaba en modo local (antes de Firebase)
// se sube a la nube una sola vez por cuenta. Así no se pierde nada de lo que ya tenían.
async function subirLoDelTelefono(uid) {
  const marca = `nuestro-finde:subido:${uid}`;
  try {
    if (localStorage.getItem(marca)) return;
  } catch {
    return;   // sin localStorage tampoco hay nada guardado que subir
  }
  const { leerGuardado } = await import('./datos-local.js');
  const local = leerGuardado();
  let fotos = [];
  try { fotos = await fotosLocales.leerTodas(); } catch { /* sin fotos guardadas */ }
  if (!local && !fotos.length) {
    localStorage.setItem(marca, new Date().toISOString());
    return;
  }

  avisar('Subiendo lo que tenías en este teléfono…');
  try {
    if (local) await datos.importarLocal(local);
    const yaEnLaNube = new Set(E().fotos.map((f) => f.id));
    for (const foto of fotos) {
      if (yaEnLaNube.has(foto.id)) continue;
      await datos.agregarFoto({ ...foto, subidaPor: rol === 'piloto' ? foto.subidaPor : 'copiloto' });
    }
    localStorage.setItem(marca, new Date().toISOString());
    avisar('Listo: ya está todo lo que tenías guardado');
  } catch (error) {
    console.error(error);
    avisar('No se pudo subir lo de este teléfono. Lo intento al volver a abrir.');
  }
}

function rolDeCuenta(uid) {
  if (uid && uid === CUENTAS.piloto) return 'piloto';
  if (uid && uid === CUENTAS.copiloto) return 'copiloto';
  return null;
}

// "mar" → "mar@example.com". Se escribe solo el usuario; el dominio se agrega aquí.
function correoDeUsuario(texto) {
  const limpio = texto.trim().toLowerCase();
  return limpio.includes('@') ? limpio : `${limpio}@${DOMINIO_USUARIOS}`;
}

// En modo local, el teléfono de Mar se marca abriendo el enlace con ?yo=mar (se recuerda después).
const CLAVE_ROL = 'nuestro-finde:rol';
function rolLocal() {
  const parametros = new URLSearchParams(location.search);
  const yo = parametros.get('yo');
  try {
    if (yo === 'mar') localStorage.setItem(CLAVE_ROL, 'copiloto');
    if (yo === 'piloto') localStorage.setItem(CLAVE_ROL, 'piloto');
    if (yo) {
      parametros.delete('yo');   // limpia la dirección para que no se quede ?yo=mar
      history.replaceState(null, '', `${location.pathname}${parametros.size ? `?${parametros}` : ''}`);
    }
    return localStorage.getItem(CLAVE_ROL) ?? 'piloto';
  } catch {
    return 'piloto';
  }
}

function mostrarPantalla(cual) {
  $('#arranque').hidden = cual !== 'arranque';
  $('#login').hidden = cual !== 'login';
  $('#app').hidden = cual !== 'app';
  $('#nav').hidden = cual !== 'app';
}

function mostrarErrorLogin(texto) {
  const error = $('#login-error');
  error.textContent = texto;
  error.hidden = !texto;
}

$('#form-login').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const form = evento.currentTarget;
  const boton = $('button[type="submit"]', form);
  boton.disabled = true;
  mostrarErrorLogin('');
  try {
    await sesionFirebase.entrar(correoDeUsuario(form.correo.value), form.clave.value);
    form.reset();
  } catch {
    mostrarErrorLogin('El usuario o la contraseña no coinciden.');
  } finally {
    boton.disabled = false;
  }
});

let interfazLista = false;

function arrancarInterfaz(nuevoRol, { modo, correo = '' }) {
  document.body.dataset.modo = modo;
  $('#titulo-viaje').textContent = TITULO;
  $('#cuenta-local').hidden = modo !== 'local';
  $('#cuenta-firebase').hidden = modo !== 'firebase';
  $('#cuenta-correo').textContent = correo.split('@')[0];   // solo el usuario: "piloto" o "mar"
  // El interruptor "Ver como" solo aparece en modo local y en tu teléfono.
  $('#demo').hidden = !(modo === 'local' && nuevoRol === 'piloto');

  datos.alCambiar(alCambiarDatos);

  if (!interfazLista) {
    llenarRubros();
    llenarDias();
    colocarCarro(0);
    interfazLista = true;
  }

  aplicarRol(nuevoRol);
  mostrarPantalla('app');

  // Un instante después: el carrito avanza y la aguja del tanque sube (se ve la animación).
  setTimeout(() => {
    manejarHasta(progresoDelCarro());
    medidorListo = true;
    pintarTanque();
  }, 350);
}


// ==========================================================================
// 4. ROLES Y CUENTA
// ==========================================================================

function aplicarRol(nuevoRol) {
  rol = nuevoRol;
  document.body.dataset.rol = rol;
  $('#saludo').textContent = `Hola, ${NOMBRES[rol]}`;
  $('#boton-cuenta').textContent = NOMBRES[rol].charAt(0);
  $$('.demo__boton').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.rol === rol)));
  if (rol === 'copiloto' && ['gastos', 'plan'].includes(vistaActual)) irA('viaje');
  repintarTodo();
}

$('#demo').addEventListener('click', (evento) => {
  const boton = evento.target.closest('.demo__boton');
  if (boton) aplicarRol(boton.dataset.rol);
});

$('#boton-cuenta').addEventListener('click', () => {
  $('#enlace-mar').textContent = `${location.origin}${location.pathname}?yo=mar`;
  $('#dialogo-cuenta').showModal();
});

$('#boton-copiar-enlace').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('#enlace-mar').textContent);
    avisar('Enlace copiado');
  } catch {
    avisar('Mantén presionado el enlace para copiarlo');
  }
});

$('#boton-reiniciar').addEventListener('click', async (evento) => {
  const boton = evento.currentTarget;
  if (boton.dataset.confirmar !== 'si') {
    boton.dataset.confirmar = 'si';
    boton.textContent = 'Toca otra vez para borrar todo';
    return;
  }
  await datos.reiniciar();
  location.reload();
});

// Cerrar sesión pide dos toques, para que no pase por accidente.
$('#boton-salir').addEventListener('click', (evento) => {
  const boton = evento.currentTarget;
  if (boton.dataset.confirmar !== 'si') {
    boton.dataset.confirmar = 'si';
    boton.textContent = 'Toca otra vez para cerrar sesión';
    setTimeout(() => {
      delete boton.dataset.confirmar;
      boton.textContent = 'Cerrar sesión';
    }, 4000);
    return;
  }
  $('#dialogo-cuenta').close();
  datos?.cerrar();
  sesionFirebase?.salir();
});


// ==========================================================================
// 5. NAVEGACIÓN Y DIÁLOGOS
// ==========================================================================

function irA(destino) {
  vistaActual = destino;
  $$('.vista').forEach((vista) => { vista.hidden = vista.dataset.vista !== destino; });
  $$('.nav__boton').forEach((boton) => {
    if (boton.dataset.ir === destino) boton.setAttribute('aria-current', 'page');
    else boton.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0 });
  if (destino === 'viaje') marcarPistaVista();
}

document.addEventListener('click', (evento) => {
  const ir = evento.target.closest('[data-ir]');
  if (ir) irA(ir.dataset.ir);
  const cerrar = evento.target.closest('[data-cerrar]');
  if (cerrar) cerrar.closest('dialog').close();
});

// Tocar afuera de la hoja la cierra (el <dialog> no tiene padding, ver style.css).
$$('dialog').forEach((dialogo) => {
  dialogo.addEventListener('click', (evento) => { if (evento.target === dialogo) dialogo.close(); });
});


// ==========================================================================
// 6. FASE DEL VIAJE Y RELOJ
// ==========================================================================

// "antes" (cuenta regresiva), "durante" o "despues".
function fase() {
  const lista = E().itinerario;
  if (!lista.length) return 'antes';
  const t = ahora();
  if (t < lista[0].inicio) return 'antes';
  if (t <= lista.at(-1).inicio) return 'durante';
  return 'despues';
}

function pintarFase() {
  const f = fase();
  document.body.dataset.fase = f;   // el CSS esconde lo que no toca (data-cuando="antes" / "viaje")
  const pastilla = $('#cuenta-regresiva');
  const lista = E().itinerario;

  if (f === 'antes') {
    // La cuenta exacta ya está en las fichas; aquí van las fechas del viaje (o "mañana" / "hoy").
    const dias = lista.length
      ? Math.round((fechaDesde(claveDia(lista[0].inicio)) - fechaDesde(claveDia(ahora()))) / 86_400_000)
      : null;
    const primero = fechaDesde(DIAS_DEL_VIAJE[0], '12:00');
    const ultimo = fechaDesde(DIAS_DEL_VIAJE.at(-1), '12:00');
    pastilla.textContent = dias === null ? 'Aún no hay paradas'
      : dias <= 0 ? '¡Hoy salimos!'
      : dias === 1 ? '¡Mañana salimos!'
      : `Del ${fmtSoloDia.format(primero)} al ${fmtDiaMes.format(ultimo)}`;   // "Del 15 al 17 de enero"
  } else if (f === 'durante') {
    const numero = DIAS_DEL_VIAJE.indexOf(claveDia(ahora())) + 1;
    pastilla.textContent = numero > 0 ? `Día ${numero} de ${DIAS_DEL_VIAJE.length}` : 'En camino';
  } else {
    pastilla.textContent = '¡Feliz aniversario!';
  }
}

// Cada segundo: la cuenta regresiva. Cada minuto: todo lo que depende de la hora.
setInterval(() => {
  if (datos && !document.hidden && fase() === 'antes') pintarCuentaRegresiva();
}, 1000);
setInterval(() => { if (datos) repintarViaje(); }, 60_000);

// Al volver a la app (desde otra app o con el teléfono bloqueado), refresca de inmediato.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && datos) repintarViaje();
});


// ==========================================================================
// 7. CUENTA REGRESIVA
// ==========================================================================

function pintarCuentaRegresiva() {
  const salida = E().itinerario[0]?.inicio;
  if (!salida) return;
  $('#titulo-cuenta').textContent = `Nos vamos el ${fmtFechaLarga.format(salida)} a las ${fmtHora.format(salida)}`;
  $('#clima').textContent = CLIMA;

  const restante = Math.max(salida - ahora(), 0);
  const partes = {
    dias: Math.floor(restante / 86_400_000),
    horas: Math.floor(restante / 3_600_000) % 24,
    minutos: Math.floor(restante / 60_000) % 60,
    segundos: Math.floor(restante / 1000) % 60,
  };

  // Solo actualiza (y anima) las fichas cuyo número cambió.
  Object.entries(partes).forEach(([unidad, valor]) => {
    const ficha = $(`.ficha__numero[data-unidad="${unidad}"]`);
    const texto = unidad === 'dias' ? String(valor) : String(valor).padStart(2, '0');
    if (ficha.textContent === texto) return;
    ficha.textContent = texto;
    ficha.classList.remove('ficha__numero--cambio');
    void ficha.offsetWidth;   // truco: obliga al navegador a "olvidar" la animación para poder repetirla
    ficha.classList.add('ficha__numero--cambio');
  });
  $('#fichas').setAttribute('aria-label', `Faltan ${partes.dias} días y ${partes.horas} horas`);
}


// ==========================================================================
// 8. PISTAS
// ==========================================================================

const pistaAbierta = (pista) => pista.abre <= ahora();
const CLAVE_PISTA_VISTA = 'nuestro-finde:pista-vista';

function pintarPistas() {
  const pistas = E().pistas;
  const abiertas = pistas.filter(pistaAbierta);
  const ultima = abiertas.at(-1);
  const siguiente = pistas.find((p) => !pistaAbierta(p));

  $('#pista').hidden = pistas.length === 0;
  $('#pista-texto').textContent = ultima?.texto || 'La primera pista está por llegar.';
  $('#pista-fecha').textContent = ultima ? `Se abrió el ${fmtFecha.format(ultima.abre)}` : '';
  $('#pista-siguiente').textContent = siguiente
    ? `La siguiente se abre ${cuandoSeAbre(siguiente.abre)}.`
    : abiertas.length ? 'Ya se abrieron todas.' : '';

  // "Nueva": para Mar, si esta pista no la había visto (se recuerda en el teléfono).
  let vista = null;
  try { vista = localStorage.getItem(CLAVE_PISTA_VISTA); } catch { /* sin localStorage */ }
  $('#pista-nueva').hidden = !(rol === 'copiloto' && ultima && ultima.id !== vista);

  // Lista completa: abiertas con texto; cerradas con candado (tú sí ves el texto).
  const lista = $('#lista-pistas');
  lista.replaceChildren();
  pistas.forEach((pista) => {
    const item = clonar('tpl-pista');
    const abierta = pistaAbierta(pista);
    item.dataset.abierta = String(abierta);
    $('.pista-item__fecha', item).textContent = fmtFecha.format(pista.abre);
    $('.pista-item__texto', item).textContent = abierta || rol === 'piloto'
      ? pista.texto
      : `Se abre ${cuandoSeAbre(pista.abre)}`;
    lista.append(item);
  });
}

function marcarPistaVista() {
  const ultima = E().pistas.filter(pistaAbierta).at(-1);
  if (rol !== 'copiloto' || !ultima) return;
  // Se marca como vista un momento después, para que alcance a ver la etiqueta "Nueva".
  setTimeout(() => {
    try { localStorage.setItem(CLAVE_PISTA_VISTA, ultima.id); } catch { /* nada */ }
  }, 4000);
}


// ==========================================================================
// 9. CARRETERA Y CARRITO
// Antes del viaje: el camino va del 8 de diciembre a la salida; los corazones son las pistas.
// Durante: el camino es el itinerario; las banderitas son los días.
// ==========================================================================

const ruta = $('#ruta');
const carro = $('#carro');
const largoRuta = ruta.getTotalLength();

function puntoEn(fraccion) {
  const f = Math.min(Math.max(fraccion, 0), 1);
  const distancia = f * largoRuta;
  const punto = ruta.getPointAtLength(distancia);
  const antes = ruta.getPointAtLength(Math.max(distancia - 1, 0));
  const despues = ruta.getPointAtLength(Math.min(distancia + 1, largoRuta));
  return { x: punto.x, y: punto.y, angulo: Math.atan2(despues.y - antes.y, despues.x - antes.x) * (180 / Math.PI) };
}

// Fracción del tiempo entre dos fechas (0 a 1).
const fraccionEntre = (t, desde, hasta) => Math.min(Math.max((t - desde) / (hasta - desde), 0), 1);

const inicioCuenta = () => fechaDesde(INICIO_CUENTA);
const fraccionDeParada = (i) => (E().itinerario.length > 1 ? i / (E().itinerario.length - 1) : 0);

function progresoDelCarro() {
  const lista = E().itinerario;
  const t = ahora();
  if (!lista.length) return 0;
  if (fase() === 'antes') return fraccionEntre(t, inicioCuenta(), lista[0].inicio);
  const ultima = lista.length - 1;
  if (ultima < 1 || t >= lista[ultima].inicio) return 1;
  const i = lista.findLastIndex((p) => p.inicio <= t);
  return (i + fraccionEntre(t, lista[i].inicio, lista[i + 1].inicio)) / ultima;
}

function colocarCarro(fraccion) {
  const { x, y, angulo } = puntoEn(fraccion);
  carro.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angulo.toFixed(1)})`);
}

let progresoMostrado = 0;
let animacionCarro = null;

function manejarHasta(destino, duracionMs = 1800) {
  cancelAnimationFrame(animacionCarro);
  const origen = progresoMostrado;
  if (reducirMovimiento() || Math.abs(destino - origen) < 0.001) {
    progresoMostrado = destino;
    colocarCarro(destino);
    carro.classList.remove('carro--en-marcha');
    return;
  }
  const inicio = performance.now();
  carro.classList.add('carro--en-marcha');
  function cuadro(tiempo) {
    const lineal = Math.min((tiempo - inicio) / duracionMs, 1);
    const suave = lineal < 0.5 ? 4 * lineal ** 3 : 1 - (-2 * lineal + 2) ** 3 / 2;
    progresoMostrado = origen + (destino - origen) * suave;
    colocarCarro(progresoMostrado);
    if (lineal < 1) animacionCarro = requestAnimationFrame(cuadro);
    else carro.classList.remove('carro--en-marcha');
  }
  animacionCarro = requestAnimationFrame(cuadro);
}

// Crea una banderita en una fracción del camino. tipo: "dia", "pista" o "extremo".
function banderita(fraccion, { tipo, texto = '', datos: extra = {} }) {
  const g = document.getElementById('tpl-banderita').content.querySelector('.banderita').cloneNode(true);
  const { x, y } = puntoEn(fraccion);
  g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
  g.classList.add(`banderita--${tipo}`);
  Object.assign(g.dataset, extra);
  $('text', g).textContent = texto;
  return g;
}

function pintarBanderitas() {
  const capa = $('#banderitas');
  capa.replaceChildren();
  const lista = E().itinerario;
  if (!lista.length) return;

  if (fase() === 'antes') {
    const desde = inicioCuenta();
    const hasta = lista[0].inicio;
    capa.append(banderita(0, { tipo: 'extremo', texto: fmtFecha.format(desde), datos: { extremo: 'inicio' } }));
    E().pistas.forEach((pista) => {
      capa.append(banderita(fraccionEntre(pista.abre, desde, hasta), { tipo: 'pista', datos: { abierta: String(pistaAbierta(pista)) } }));
    });
    capa.append(banderita(1, { tipo: 'extremo', texto: fmtFecha.format(hasta), datos: { extremo: 'fin' } }));
    return;
  }

  let claveAnterior = null;
  lista.forEach((parada, i) => {
    const clave = claveDia(parada.inicio);
    if (clave === claveAnterior) return;
    claveAnterior = clave;
    capa.append(banderita(fraccionDeParada(i), {
      tipo: 'dia',
      texto: capitalizar(fmtDia.format(parada.inicio)).slice(0, 3),
      datos: { dia: String(indiceDia(parada.inicio)) },
    }));
  });
}


// ==========================================================================
// 10. ITINERARIO Y PRÓXIMA PARADA
// ==========================================================================

function estadoDeParada(i, iSiguiente) {
  if (iSiguiente === -1) return 'pasado';
  if (i === iSiguiente) return fase() === 'antes' ? 'futuro' : 'siguiente';
  if (i === iSiguiente - 1) return 'ahora';
  if (i < iSiguiente - 1) return 'pasado';
  return 'futuro';
}

function pintarItinerario() {
  const contenedor = $('#itinerario');
  contenedor.replaceChildren();
  const lista = E().itinerario;
  const iSiguiente = lista.findIndex((p) => p.inicio > ahora());
  let seccionDia = null;
  let claveAnterior = null;

  lista.forEach((parada, i) => {
    const clave = claveDia(parada.inicio);
    if (clave !== claveAnterior) {
      claveAnterior = clave;
      seccionDia = clonar('tpl-dia');
      seccionDia.dataset.dia = indiceDia(parada.inicio);
      $('.dia__nombre', seccionDia).textContent = capitalizar(fmtDia.format(parada.inicio));
      $('.dia__fecha', seccionDia).textContent = fmtFecha.format(parada.inicio);
      contenedor.append(seccionDia);
    }

    const li = clonar('tpl-evento');
    const oculta = rol === 'copiloto' && sorpresaPendiente(parada);
    const hora = $('.evento__hora', li);
    hora.dateTime = parada.inicio.toISOString();
    hora.textContent = fmtHora.format(parada.inicio);
    $('.evento__actividad', li).textContent = textoParada(parada);
    $('.evento__detalle', li).textContent = oculta ? '' : parada.detalle;
    $('.evento__logistica', li).textContent = rol === 'piloto' ? parada.logistica : '';

    const estado = estadoDeParada(i, iSiguiente);
    li.dataset.estado = estado;
    $('.evento__etiqueta', li).textContent = { ahora: 'Ahora', siguiente: 'Sigue' }[estado] ?? '';
    if (sorpresaPendiente(parada)) li.dataset.sorpresa = oculta ? 'oculta' : 'secreta';

    const mapa = $('.evento__mapa', li);
    if (parada.lugar && !oculta) {
      mapa.hidden = false;
      mapa.href = enlaceMapa(parada.lugar);
      mapa.setAttribute('aria-label', `Ver en el mapa: ${parada.actividad}`);
    }

    pintarBotonNota($('.evento__nota', li), parada);
    $('.linea', seccionDia).append(li);
  });
}

function pintarBotonNota(boton, parada) {
  if (!parada.nota) return;
  boton.hidden = false;
  boton.dataset.parada = parada.id;
  const texto = $('.evento__nota-texto', boton);
  if (!yaEmpezo(parada)) {
    boton.disabled = true;
    boton.dataset.estado = 'cerrada';
    texto.textContent = rol === 'copiloto' ? `Notita a las ${fmtHora.format(parada.inicio)}` : 'Notita programada';
    return;
  }
  const leida = notaLeida(parada);
  boton.dataset.estado = leida ? 'leida' : 'nueva';
  texto.textContent = rol === 'piloto'
    ? (leida ? `${NOMBRES.copiloto} ya la leyó` : `${NOMBRES.copiloto} aún no la abre`)
    : (leida ? 'Volver a leer' : 'Leer notita');
}

$('#itinerario').addEventListener('click', (evento) => {
  const boton = evento.target.closest('.evento__nota');
  if (boton && !boton.disabled) abrirNotita(boton.dataset.parada);
});

function pintarProximaParada() {
  const t = ahora();
  const lista = E().itinerario;
  const siguiente = lista.find((p) => p.inicio > t);
  const tarjeta = $('#proxima');
  const mapa = $('#proxima-mapa');
  mapa.hidden = true;

  if (siguiente) {
    const oculta = rol === 'copiloto' && sorpresaPendiente(siguiente);
    $('#proxima-actividad').textContent = textoParada(siguiente);
    $('#proxima-hora').textContent = `${fmtHora.format(siguiente.inicio)}, en ${duracion(siguiente.inicio - t)}`;
    tarjeta.dataset.sorpresa = oculta ? 'oculta' : 'no';
    if (siguiente.lugar && !oculta) {
      mapa.hidden = false;
      mapa.href = enlaceMapa(siguiente.lugar);
    }
  } else {
    $('#proxima-actividad').textContent = lista.length ? 'Ya estamos en casa' : 'Sin paradas todavía';
    $('#proxima-hora').textContent = lista.length ? 'Fin del viaje' : '';
    tarjeta.dataset.sorpresa = 'no';
  }

  const descripcion = fase() === 'antes'
    ? 'El carrito se acerca al día del viaje.'
    : siguiente ? `El carrito va en camino a: ${textoParada(siguiente)}.` : 'El carrito ya llegó.';
  $('#escena').setAttribute('aria-label', descripcion);
}


// ==========================================================================
// 11. NOTITAS
// ==========================================================================

function pintarNotitaNueva() {
  const tarjeta = $('#notita-nueva');
  const pendiente = E().itinerario.find((p) => p.nota && yaEmpezo(p) && !notaLeida(p));
  tarjeta.hidden = !pendiente;
  if (pendiente) {
    tarjeta.dataset.parada = pendiente.id;
    $('#notita-nueva-detalle').textContent = `Te la dejé para: ${textoParada(pendiente)}`;
  }
}

$('#boton-abrir-notita').addEventListener('click', () => abrirNotita($('#notita-nueva').dataset.parada));

function abrirNotita(idParada) {
  const parada = E().itinerario.find((p) => p.id === idParada);
  if (!parada?.nota) return;
  $('#notita-para').textContent = `Para ${NOMBRES.copiloto}`;
  $('#notita-texto').textContent = parada.nota.texto || 'Se está abriendo… vuelve a intentarlo en un minuto.';
  $('#notita-firma').textContent = `Con cariño, ${NOMBRES.piloto}`;
  $('#notita-parada').textContent = `Para leer en: ${parada.actividad}`;
  if (rol === 'copiloto' && !notaLeida(parada) && parada.nota.texto) {
    datos.marcarLeida(idParada).catch(errorAlGuardar);
  }
  $('#dialogo-notita').showModal();
}


// ==========================================================================
// 12. TANQUE, GASTOS Y SOBRES (solo piloto)
// ==========================================================================

const rubroPorId = (id) => RUBROS.find((r) => r.id === id);
const gastadoEn = (idsRubros) => E().gastos
  .filter((g) => idsRubros.includes(g.rubro))
  .reduce((suma, g) => suma + g.montoCentavos, 0);

function pintarTanque() {
  if (!datos) return;
  const gastado = E().gastos.reduce((suma, g) => suma + g.montoCentavos, 0);
  const restante = PRESUPUESTO_CENTAVOS - gastado;
  const fraccion = Math.min(Math.max(restante / PRESUPUESTO_CENTAVOS, 0), 1);
  const tanque = $('#tanque');
  tanque.dataset.estado = restante < 0 ? 'excedido' : fraccion < 0.2 ? 'bajo' : 'normal';
  $('#tanque-etiqueta').textContent = { normal: 'Nos quedan', bajo: 'Nos queda poquito', excedido: 'Nos pasamos por' }[tanque.dataset.estado];
  $('#saldo-restante').textContent = pesos(Math.abs(restante));
  $('#total-gastado').textContent = pesos(gastado);
  $('#presupuesto-total').textContent = pesos(PRESUPUESTO_CENTAVOS);
  // La aguja se mueve hasta que la pantalla ya está visible; así se ve cómo "se llena" el tanque.
  if (!medidorListo) return;
  $('#medidor-relleno').style.strokeDasharray = `${(fraccion * 100).toFixed(1)} 100`;
  $('#medidor-aguja').style.setProperty('--angulo', `${(-90 + 180 * fraccion).toFixed(1)}deg`);
}
let medidorListo = false;

// Botones de rubro: radios con pinta de pastilla. El hotel va al final porque ya está pagado.
function llenarRubros() {
  const contenedor = $('#atajos-rubros');
  [...RUBROS.filter((r) => r.sobre), ...RUBROS.filter((r) => !r.sobre)].forEach((rubro) => {
    const etiqueta = document.createElement('label');
    etiqueta.className = 'atajo';
    etiqueta.dataset.color = SOBRES.find((s) => s.id === rubro.sobre)?.color ?? 'lila';
    etiqueta.innerHTML = '<input class="sr-only" type="radio" name="rubro" required><span></span>';
    // innerHTML aquí es seguro: el texto es fijo. El nombre del rubro sí va con textContent.
    $('input', etiqueta).value = rubro.id;
    $('span', etiqueta).textContent = rubro.corto;
    contenedor.append(etiqueta);
  });
}

// Los sobres: cada uno con sus rubros, lo planeado, lo gastado y lo que queda.
function pintarSobres() {
  const contenedor = $('#sobres');
  contenedor.replaceChildren();
  const pagadoYa = { id: 'hotel', nombre: 'Hospedaje (ya pagado)', color: 'lila', consejo: 'Spa Holístico Real Hotel, 2 noches.' };

  [...SOBRES, pagadoYa].forEach((sobre) => {
    const rubros = RUBROS.filter((r) => (sobre.id === 'hotel' ? !r.sobre : r.sobre === sobre.id));
    const planeado = rubros.reduce((suma, r) => suma + r.planeado, 0);
    const gastado = gastadoEn(rubros.map((r) => r.id));
    const queda = planeado - gastado;

    const tarjeta = clonar('tpl-sobre');
    tarjeta.dataset.color = sobre.color;
    tarjeta.dataset.excedido = String(queda < 0);
    $('.sobre__nombre', tarjeta).textContent = sobre.nombre;
    const pagado = sobre.id === 'hotel';
    $('.sobre__queda', tarjeta).textContent = pagado ? 'Pagado' : queda < 0 ? `−${pesos(-queda)}` : `Quedan ${pesos(queda)}`;
    $('.sobre__planeado', tarjeta).textContent = pagado ? pesos(planeado) : `${pesos(planeado)} en el sobre`;
    // La barra muestra lo que queda en el sobre; la del hotel va llena porque ya está liquidado.
    $('.barra__relleno', tarjeta).style.setProperty('--avance', pagado ? 1 : planeado ? Math.max(queda, 0) / planeado : 0);
    $('.sobre__consejo', tarjeta).textContent = sobre.consejo;

    const lista = $('.sobre__rubros', tarjeta);
    rubros.forEach((rubro) => {
      const li = document.createElement('li');
      li.className = 'rubro-fila';
      const nombre = document.createElement('span');
      nombre.textContent = rubro.nombre;
      const cifra = document.createElement('span');
      cifra.className = 'rubro-fila__cifra';
      cifra.textContent = `${pesos(gastadoEn([rubro.id]))} de ${pesos(rubro.planeado)}`;
      li.append(nombre, cifra);
      lista.append(li);
    });
    contenedor.append(tarjeta);
  });
}

let idGastoNuevo = null;

function pintarGastos() {
  const lista = $('#lista-gastos');
  lista.replaceChildren();
  [...E().gastos].sort((a, b) => b.creadoEn - a.creadoEn).forEach((gasto) => {
    const li = clonar('tpl-gasto');
    const rubro = rubroPorId(gasto.rubro);
    li.dataset.id = gasto.id;
    li.dataset.color = SOBRES.find((s) => s.id === rubro?.sobre)?.color ?? 'lila';
    if (gasto.id === idGastoNuevo) li.classList.add('gasto--nuevo');
    $('.gasto__inicial', li).textContent = gasto.concepto.charAt(0).toUpperCase();
    $('.gasto__concepto', li).textContent = gasto.concepto;
    $('.gasto__hora', li).textContent = `${rubro?.nombre ?? 'Otro'}, ${fmtDiaHora.format(gasto.creadoEn)}`;
    $('.gasto__monto', li).textContent = pesos(gasto.montoCentavos);
    $('.gasto__borrar', li).setAttribute('aria-label', `Borrar gasto: ${gasto.concepto}`);
    lista.append(li);
  });
  lista.hidden = E().gastos.length === 0;
  $('#gastos-vacio').hidden = E().gastos.length > 0;
  idGastoNuevo = null;
}

function repintarDinero() {
  if (rol !== 'piloto') return;
  pintarTanque();
  pintarSobres();
  pintarGastos();
}

$('#form-gasto').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const form = evento.currentTarget;
  const rubro = rubroPorId(form.rubro.value);
  const montoCentavos = Math.round(Number(form.monto.value) * 100);
  if (!rubro || !(montoCentavos > 0)) return;
  const gasto = {
    id: nuevoId('g'),
    concepto: form.concepto.value.trim() || rubro.nombre,
    rubro: rubro.id,
    montoCentavos,
    creadoEn: ahora(),
  };
  idGastoNuevo = gasto.id;
  datos.guardarGasto(gasto).catch(errorAlGuardar);
  form.reset();
  document.activeElement.blur();
  avisar(`Gasto guardado: ${pesos(montoCentavos)}`);
});

$('#lista-gastos').addEventListener('click', (evento) => {
  const boton = evento.target.closest('.gasto__borrar');
  if (!boton) return;
  // Dos toques para borrar: el primero pinta el botón; el segundo borra.
  if (boton.dataset.confirmar !== 'si') {
    boton.dataset.confirmar = 'si';
    setTimeout(() => { delete boton.dataset.confirmar; }, 3000);
    return;
  }
  datos.borrarGasto(boton.closest('.gasto').dataset.id).catch(errorAlGuardar);
  avisar('Gasto borrado');
});


// ==========================================================================
// 13. LISTAS DE PREPARATIVOS
// ==========================================================================

const tituloGrupo = (grupo) => (typeof grupo.titulo === 'string' ? grupo.titulo : grupo.titulo[rol]);
// Mar solo ve lo marcado "ambos"; tú ves todo.
const tareasVisibles = () => E().preparativos.filter((t) => rol === 'piloto' || t.para === 'ambos');

let idTareaRecien = null;

function pintarListas() {
  const contenedor = $('#grupos');
  contenedor.replaceChildren();
  const visibles = tareasVisibles();

  GRUPOS.forEach((grupo) => {
    const tareas = visibles.filter((t) => t.grupo === grupo.id).sort((a, b) => a.orden - b.orden);
    const puedeAgregar = rol === 'piloto' || grupo.para === 'ambos';
    if (!tareas.length && !puedeAgregar) return;   // a Mar no le mostramos grupos que no son suyos

    const tarjeta = clonar('tpl-grupo');
    tarjeta.dataset.grupo = grupo.id;
    const listas = tareas.filter((t) => t.hecho).length;
    tarjeta.dataset.completo = String(tareas.length > 0 && listas === tareas.length);
    $('.grupo__titulo', tarjeta).textContent = tituloGrupo(grupo);
    $('.grupo__cuando', tarjeta).textContent = grupo.cuando;
    $('.grupo__cuenta', tarjeta).textContent = `${listas}/${tareas.length}`;
    $('.form-tarea', tarjeta).hidden = !puedeAgregar;
    $('input', $('.form-tarea', tarjeta)).setAttribute('aria-label', `Agregar a ${tituloGrupo(grupo)}`);

    const ul = $('.lista-tareas', tarjeta);
    tareas.forEach((tarea) => {
      const li = clonar('tpl-tarea');
      li.dataset.id = tarea.id;
      const fila = $('.tarea', li);
      $('.tarea__check', li).checked = tarea.hecho;
      $('.tarea__texto', li).textContent = tarea.texto;
      $('.tarea__candado', li).hidden = !(rol === 'piloto' && tarea.para === 'piloto');
      if (tarea.hecho && tarea.hechoPor) {
        fila.dataset.quien = tarea.hechoPor;
        $('.tarea__quien', li).textContent = tarea.hechoPor === rol ? 'Tú' : NOMBRES[tarea.hechoPor];
      }
      if (tarea.id === idTareaRecien) fila.classList.add('tarea--recien');
      $('.tarea__borrar', li).setAttribute('aria-label', `Quitar: ${tarea.texto}`);
      ul.append(li);
    });
    contenedor.append(tarjeta);
  });

  const total = visibles.length;
  const hechas = visibles.filter((t) => t.hecho).length;
  $('#listas-texto').textContent = `${hechas} de ${total} listos`;
  const barra = $('#listas-barra');
  barra.setAttribute('aria-valuenow', hechas);
  barra.setAttribute('aria-valuemax', total);
  barra.style.setProperty('--avance', total ? hechas / total : 0);

  // Resumen en la pantalla de Viaje (antes del viaje).
  $('#resumen-texto').textContent = `${hechas} de ${total} listos`;
  $('#resumen-barra').style.setProperty('--avance', total ? hechas / total : 0);
  const pendiente = GRUPOS.find((g) => visibles.some((t) => t.grupo === g.id && !t.hecho));
  $('#resumen-sigue').textContent = pendiente
    ? `Sigue: ${tituloGrupo(pendiente)} (${pendiente.cuando.charAt(0).toLowerCase()}${pendiente.cuando.slice(1)})`
    : '¡Todo listo para salir!';

  idTareaRecien = null;
}

// Marcar / desmarcar
$('#grupos').addEventListener('change', (evento) => {
  const casilla = evento.target.closest('.tarea__check');
  if (!casilla) return;
  const tarea = E().preparativos.find((t) => t.id === casilla.closest('.tarea-fila').dataset.id);
  if (!tarea) return;
  if (casilla.checked) {
    lanzarCorazones(casilla);
    idTareaRecien = tarea.id;
  }
  datos.guardarPreparativo({ ...tarea, hecho: casilla.checked, hechoPor: casilla.checked ? rol : null }).catch(errorAlGuardar);
});

// Quitar (dos toques)
$('#grupos').addEventListener('click', (evento) => {
  const boton = evento.target.closest('.tarea__borrar');
  if (!boton) return;
  if (boton.dataset.confirmar !== 'si') {
    boton.dataset.confirmar = 'si';
    setTimeout(() => { delete boton.dataset.confirmar; }, 3000);
    return;
  }
  datos.borrarPreparativo(boton.closest('.tarea-fila').dataset.id).catch(errorAlGuardar);
});

// Agregar a un grupo. Lo que agrega Mar siempre es compartido; lo tuyo sigue la regla del grupo.
$('#grupos').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const form = evento.target;
  const grupo = GRUPOS.find((g) => g.id === form.closest('.grupo').dataset.grupo);
  const texto = form.texto.value.trim();
  if (!grupo || !texto) return;
  const orden = Math.max(0, ...E().preparativos.map((t) => t.orden)) + 1;
  datos.guardarPreparativo({
    id: nuevoId('t'), grupo: grupo.id, texto, orden,
    para: rol === 'piloto' ? grupo.para : 'ambos',
    hecho: false, hechoPor: null,
  }).catch(errorAlGuardar);
  form.reset();
});


// ==========================================================================
// 14. ÁLBUM
// ==========================================================================

let paradaParaFoto = null;
let fotoAbierta = null;
const fotosYaPintadas = new Set();   // para animar solo las nuevas

function pintarAlbum() {
  const contenedor = $('#album');
  contenedor.replaceChildren();
  const visitadas = E().itinerario.filter(yaEmpezo).reverse();   // la más reciente arriba
  $('#album-vacio').hidden = visitadas.length > 0;

  visitadas.forEach((parada) => {
    const seccion = clonar('tpl-album-parada');
    $('.album__titulo', seccion).textContent = parada.actividad || 'Sorpresa';
    $('.album__cuando', seccion).textContent = `${capitalizar(fmtDia.format(parada.inicio))}, ${fmtHora.format(parada.inicio)}`;
    const cuadricula = $('.album__fotos', seccion);
    const agregar = $('.album__agregar', seccion);
    agregar.dataset.parada = parada.id;
    agregar.setAttribute('aria-label', `Agregar foto a ${parada.actividad}`);

    E().fotos.filter((f) => f.paradaId === parada.id).forEach((foto) => {
      const boton = clonar('tpl-foto');
      boton.dataset.id = foto.id;
      boton.dataset.quien = foto.subidaPor;
      if (interfazLista && !fotosYaPintadas.has(foto.id)) boton.classList.add('foto--nueva');
      fotosYaPintadas.add(foto.id);
      const img = $('img', boton);
      img.src = foto.url;
      img.alt = `Foto de ${parada.actividad}`;
      cuadricula.insertBefore(boton, agregar);
    });
    contenedor.append(seccion);
  });
}

$('#album').addEventListener('click', (evento) => {
  const agregar = evento.target.closest('.album__agregar');
  if (agregar) {
    paradaParaFoto = agregar.dataset.parada;
    $('#input-fotos').click();
    return;
  }
  const foto = evento.target.closest('.foto');
  if (foto) abrirVisor(foto.dataset.id);
});

$('#input-fotos').addEventListener('change', async (evento) => {
  const archivos = [...evento.target.files];
  evento.target.value = '';
  if (!archivos.length || !paradaParaFoto) return;
  avisar(archivos.length === 1 ? 'Subiendo foto…' : `Subiendo ${archivos.length} fotos…`);
  let listas = 0;
  for (const archivo of archivos) {
    try {
      const blob = await reducirFoto(archivo);
      await datos.agregarFoto({ id: nuevoId('f'), paradaId: paradaParaFoto, blob, subidaPor: rol, creadoEn: ahora() });
      listas++;
    } catch (error) {
      console.error(error);
    }
  }
  avisar(listas === archivos.length
    ? (listas === 1 ? 'Foto agregada' : `${listas} fotos agregadas`)
    : `Se agregaron ${listas} de ${archivos.length} fotos`);
});

function abrirVisor(idFoto) {
  const foto = E().fotos.find((f) => f.id === idFoto);
  const parada = E().itinerario.find((p) => p.id === foto?.paradaId);
  if (!foto || !parada) return;
  fotoAbierta = idFoto;
  $('#visor-img').src = foto.url;
  $('#visor-img').alt = `Foto de ${parada.actividad}`;
  const quien = foto.subidaPor === rol ? 'La subiste tú' : `La subió ${NOMBRES[foto.subidaPor]}`;
  $('#visor-pie').textContent = `${quien} en ${parada.actividad}`;
  // Mar solo puede quitar las fotos que ella subió (igual que en las reglas de Firestore).
  $('#boton-quitar-foto').hidden = !(rol === 'piloto' || foto.subidaPor === rol);
  $('#dialogo-foto').showModal();
}

$('#boton-quitar-foto').addEventListener('click', () => {
  datos.borrarFoto(fotoAbierta).catch(errorAlGuardar);
  $('#dialogo-foto').close();
  avisar('Foto quitada');
});


// ==========================================================================
// 15. PLAYLIST
// ==========================================================================

function pintarPlaylist() {
  const { nombre, url } = E().playlist;
  const hay = Boolean(url);
  $('#playlist').dataset.vacia = String(!hay);
  $('#playlist-nombre').textContent = hay ? nombre || 'Nuestra playlist' : 'Pega el enlace en la pestaña Plan';
  $('#playlist-enlace').hidden = !hay;
  if (hay) $('#playlist-enlace').href = url;
  const form = $('#form-playlist');
  if (document.activeElement?.form !== form) {   // no le cambies el texto mientras escribes
    form.nombre.value = nombre ?? '';
    form.url.value = url ?? '';
  }
}

$('#form-playlist').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const form = evento.currentTarget;
  datos.guardarPlaylist({ nombre: form.nombre.value.trim(), url: form.url.value.trim() }).catch(errorAlGuardar);
  document.activeElement.blur();
  avisar('Playlist guardada');
});


// ==========================================================================
// 16. PLAN: PARADAS Y HORARIOS (solo piloto)
// ==========================================================================

let idsMovidas = [];

function pintarPlanParadas() {
  const contenedor = $('#plan-paradas');
  contenedor.replaceChildren();
  const lista = E().itinerario;
  $('#plan-vacio').hidden = lista.length > 0;
  let seccion = null;
  let claveAnterior = null;

  lista.forEach((parada) => {
    const clave = claveDia(parada.inicio);
    if (clave !== claveAnterior) {
      claveAnterior = clave;
      seccion = clonar('tpl-plan-dia');
      seccion.dataset.dia = indiceDia(parada.inicio);
      $('.plan-dia__nombre', seccion).textContent = nombreDia(parada.inicio);
      contenedor.append(seccion);
    }
    const li = clonar('tpl-plan-fila');
    const boton = $('.plan-parada', li);
    boton.dataset.parada = parada.id;
    boton.dataset.pasada = String(yaEmpezo(parada));
    if (idsMovidas.includes(parada.id)) boton.classList.add('plan-parada--movida');
    $('.plan-parada__hora', li).textContent = fmtHora.format(parada.inicio);
    $('.plan-parada__actividad', li).textContent = parada.actividad;
    $('.icono-regalo', li).hidden = !parada.sorpresa;
    $('.icono-sobre', li).hidden = !parada.nota;
    $('.plan-lista', seccion).append(li);
  });
  idsMovidas = [];
}

$('#recorrer').addEventListener('click', (evento) => {
  const boton = evento.target.closest('[data-minutos]');
  if (!boton) return;
  const minutos = Number(boton.dataset.minutos);
  const movidas = E().itinerario
    .filter((p) => !yaEmpezo(p))
    .map((p) => ({ ...p, inicio: new Date(p.inicio.getTime() + minutos * 60_000) }));
  if (!movidas.length) {
    avisar('Ya no hay paradas pendientes');
    return;
  }
  idsMovidas = movidas.map((p) => p.id);
  datos.guardarParadas(movidas).catch(errorAlGuardar);
  const cuanto = Math.abs(minutos) >= 60 ? `${Math.abs(minutos) / 60} h` : `${Math.abs(minutos)} min`;
  avisar(`${movidas.length} paradas, ${cuanto} más ${minutos > 0 ? 'tarde' : 'temprano'}`);
});

let paradaEditando = null;

function llenarDias() {
  const select = $('#parada-dia');
  DIAS_DEL_VIAJE.forEach((dia) => select.append(new Option(nombreDia(fechaDesde(dia, '12:00')), dia)));
}

function abrirEditorParada(idParada = null) {
  const form = $('#form-parada');
  const parada = E().itinerario.find((p) => p.id === idParada);
  form.reset();
  paradaEditando = parada?.id ?? null;
  $('#editor-titulo').textContent = parada ? 'Editar parada' : 'Nueva parada';
  if (parada) {
    form.dia.value = claveDia(parada.inicio);
    form.hora.value = fmtHora24.format(parada.inicio);
    form.actividad.value = parada.actividad;
    form.detalle.value = parada.detalle ?? '';
    form.lugar.value = parada.lugar ?? '';
    form.logistica.value = parada.logistica ?? '';
    form.sorpresa.checked = parada.sorpresa;
    form.nota.value = parada.nota?.texto ?? '';
  } else {
    const ultima = E().itinerario.at(-1);
    form.dia.value = ultima ? claveDia(ultima.inicio) : DIAS_DEL_VIAJE[0];
    form.hora.value = '12:00';
  }
  const borrar = $('#boton-borrar-parada');
  borrar.hidden = !parada;
  delete borrar.dataset.confirmar;
  borrar.textContent = 'Borrar parada';
  $('#dialogo-parada').showModal();
}

$('#boton-nueva-parada').addEventListener('click', () => abrirEditorParada());
$('#plan-paradas').addEventListener('click', (evento) => {
  const boton = evento.target.closest('.plan-parada');
  if (boton) abrirEditorParada(boton.dataset.parada);
});

$('#form-parada').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const form = evento.currentTarget;
  const textoNota = form.nota.value.trim();
  const parada = {
    id: paradaEditando ?? nuevoId('p'),
    inicio: fechaDesde(form.dia.value, form.hora.value),
    actividad: form.actividad.value.trim(),
    detalle: form.detalle.value.trim(),
    lugar: form.lugar.value.trim(),
    logistica: form.logistica.value.trim(),
    sorpresa: form.sorpresa.checked,
    nota: textoNota ? { texto: textoNota } : null,
  };
  if (!parada.actividad) return;
  idsMovidas = [parada.id];
  datos.guardarParadas([parada]).catch(errorAlGuardar);
  $('#dialogo-parada').close();
  avisar(paradaEditando ? 'Parada actualizada' : 'Parada agregada');
});

$('#boton-borrar-parada').addEventListener('click', (evento) => {
  const boton = evento.currentTarget;
  if (boton.dataset.confirmar !== 'si') {
    boton.dataset.confirmar = 'si';
    boton.textContent = 'Toca otra vez para borrar';
    return;
  }
  datos.borrarParada(paradaEditando).catch(errorAlGuardar);
  $('#dialogo-parada').close();
  avisar('Parada borrada');
});


// ==========================================================================
// 17. PLAN: PISTAS (solo piloto)
// ==========================================================================

let pistaEditando = null;

function pintarPlanPistas() {
  const lista = $('#plan-pistas');
  lista.replaceChildren();
  E().pistas.forEach((pista) => {
    const li = clonar('tpl-plan-fila');
    const boton = $('.plan-parada', li);
    boton.dataset.pista = pista.id;
    boton.dataset.pasada = String(pistaAbierta(pista));
    $('.plan-parada__hora', li).textContent = fmtFecha.format(pista.abre);
    $('.plan-parada__actividad', li).textContent = pista.texto;
    lista.append(li);
  });
}

function abrirEditorPista(idPista = null) {
  const form = $('#form-pista');
  const pista = E().pistas.find((p) => p.id === idPista);
  form.reset();
  pistaEditando = pista?.id ?? null;
  $('#pista-editor-titulo').textContent = pista ? 'Editar pista' : 'Nueva pista';
  form.abre.min = INICIO_CUENTA;
  form.abre.max = DIAS_DEL_VIAJE[0];
  form.abre.value = pista ? claveDia(pista.abre) : claveDia(ahora());
  form.texto.value = pista?.texto ?? '';
  const borrar = $('#boton-borrar-pista');
  borrar.hidden = !pista;
  delete borrar.dataset.confirmar;
  borrar.textContent = 'Borrar pista';
  $('#dialogo-pista').showModal();
}

$('#boton-nueva-pista').addEventListener('click', () => abrirEditorPista());
$('#plan-pistas').addEventListener('click', (evento) => {
  const boton = evento.target.closest('.plan-parada');
  if (boton) abrirEditorPista(boton.dataset.pista);
});

$('#form-pista').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const form = evento.currentTarget;
  const pista = { id: pistaEditando ?? nuevoId('k'), abre: fechaDesde(form.abre.value), texto: form.texto.value.trim() };
  if (!pista.texto) return;
  datos.guardarPista(pista).catch(errorAlGuardar);
  $('#dialogo-pista').close();
  avisar('Pista guardada');
});

$('#boton-borrar-pista').addEventListener('click', (evento) => {
  const boton = evento.currentTarget;
  if (boton.dataset.confirmar !== 'si') {
    boton.dataset.confirmar = 'si';
    boton.textContent = 'Toca otra vez para borrar';
    return;
  }
  datos.borrarPista(pistaEditando).catch(errorAlGuardar);
  $('#dialogo-pista').close();
  avisar('Pista borrada');
});


// ==========================================================================
// 18. AVISO, CORAZONES Y REPINTADO
// ==========================================================================

let temporizadorAviso;
function avisar(texto) {
  const aviso = $('#aviso');
  aviso.textContent = texto;
  aviso.dataset.visible = 'true';
  clearTimeout(temporizadorAviso);
  temporizadorAviso = setTimeout(() => { aviso.dataset.visible = 'false'; }, 2400);
}

function errorAlGuardar(error) {
  console.error(error);
  avisar('No se pudo guardar. Revisa tu conexión.');
}

function lanzarCorazones(origen) {
  if (reducirMovimiento()) return;
  const caja = origen.getBoundingClientRect();
  const capa = $('#corazones');
  for (let i = 0; i < 5; i++) {
    const corazon = document.createElement('span');
    corazon.className = 'corazon';
    corazon.dataset.quien = rol;
    corazon.style.left = `${caja.left + caja.width / 2}px`;
    corazon.style.top = `${caja.top + caja.height / 2}px`;
    corazon.style.setProperty('--dx', `${(Math.random() - 0.5) * 80}px`);
    corazon.style.setProperty('--dy', `${-40 - Math.random() * 50}px`);
    corazon.style.setProperty('--giro', `${(Math.random() - 0.5) * 60}deg`);
    corazon.style.animationDelay = `${i * 45}ms`;
    corazon.addEventListener('animationend', () => corazon.remove());
    capa.append(corazon);
  }
}

// Todo lo que depende del itinerario, las pistas o la hora.
function repintarViaje() {
  pintarFase();
  pintarCuentaRegresiva();
  pintarPistas();
  pintarBanderitas();
  pintarItinerario();
  pintarProximaParada();
  pintarNotitaNueva();
  pintarAlbum();
  if (rol === 'piloto') {
    pintarPlanParadas();
    pintarPlanPistas();
  }
  if (interfazLista) manejarHasta(progresoDelCarro());
}

function repintarTodo() {
  repintarViaje();
  repintarDinero();
  pintarListas();
  pintarPlaylist();
}

// "datos" avisa qué cambió; redibujamos solo esa parte.
function alCambiarDatos(claves) {
  if (claves.has('itinerario') || claves.has('pistas') || claves.has('lecturas')) repintarViaje();
  if (claves.has('gastos')) repintarDinero();
  if (claves.has('preparativos')) pintarListas();
  if (claves.has('fotos')) pintarAlbum();
  if (claves.has('playlist')) pintarPlaylist();
}

// Le pide al navegador que no borre los datos de la app (sesión y copia sin conexión)
// aunque el teléfono se quede sin espacio. Si no lo concede, no pasa nada: la sesión sigue guardada igual.
function pedirAlmacenamientoPersistente() {
  navigator.storage?.persist?.().catch(() => {});
}

// Service worker: guarda la app en el teléfono para que abra sin señal (solo en https).
function registrarServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;
  try {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* en algunas vistas previas no se permite: no pasa nada */ });
  } catch { /* igual */ }
}

iniciar();
