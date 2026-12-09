// ==========================================================================
// js/viaje.js
// Todos los datos del viaje en un solo lugar (salen del Plan Maestro).
// Si algo cambia (un monto, una fecha, un nombre), se cambia aquí.
//
// "export" hace que otros archivos puedan usar estas constantes con:
//   import { NOMBRES } from './viaje.js';
// ==========================================================================


// --------------------------------------------------------------------------
// 1. DATOS GENERALES
// --------------------------------------------------------------------------

export const VIAJE_ID = 'aniversario-2027';            // nombre del viaje dentro de Firestore
export const TITULO = 'Aniversario en Real del Monte';

// Cambia "Piloto" por tu nombre: aparece en las notitas ("Con cariño, ...") y en las listas.
export const NOMBRES = { piloto: 'Piloto', copiloto: 'Mar' };

// La Ciudad de México ya no cambia de horario (desde 2022): siempre es UTC-6.
export const ZONA = 'America/Mexico_City';
export const DESFASE = '-06:00';

// Días del viaje (año-mes-día). El editor de paradas solo ofrece estos.
export const DIAS_DEL_VIAJE = ['2027-01-15', '2027-01-16', '2027-01-17'];

// Desde cuándo corre la cuenta regresiva (el carrito sale de aquí en la carretera).
export const INICIO_CUENTA = '2026-12-08';

export const CLIMA = 'Allá en enero hace de 3 °C a 15 °C, con viento y neblina. Todo en capas.';

// Junta un día ("2027-01-15") y una hora ("08:00") en un Date de la Ciudad de México.
export function fechaDesde(dia, hora = '00:00') {
  return new Date(`${dia}T${hora}:00${DESFASE}`);
}


// --------------------------------------------------------------------------
// 2. PRESUPUESTO ($12,000 MXN) Y SOBRES DE EFECTIVO
// Todo en CENTAVOS (enteros) para evitar errores de decimales: $450 = 45,000 centavos.
// --------------------------------------------------------------------------

// Los 4 sobres del plan. "color" es el pastel con el que se pinta en la app.
export const SOBRES = [
  { id: 'ruta', nombre: 'Ruta y casetas', color: 'cielo',
    consejo: 'Lleva $450 en billetes de $50 y $100 y monedas a la mano en el auto. La gasolina puede ir con tarjeta.' },
  { id: 'paseos', nombre: 'Día a día y paseos', color: 'menta',
    consejo: 'Billetes de $100 y $200. Comidas, truchas en El Cedral, entradas, lancha, cafés y la caja de pastes.' },
  { id: 'aniversario', nombre: 'Aniversario', color: 'rosa',
    consejo: 'Spa y cena. Puede ir con tarjeta (el hotel y los restaurantes del centro aceptan) o en billetes de $500.' },
  { id: 'emergencia', nombre: 'Fondo de emergencia', color: 'durazno',
    consejo: 'Guardado aparte en la mochila o la guantera. Si no pasa nada, regresa intacto a CDMX.' },
];

// Los rubros del presupuesto. Cada uno pertenece a un sobre (el hotel ya está pagado: no lleva sobre).
export const RUBROS = [
  { id: 'hospedaje',   nombre: 'Hospedaje',            corto: 'Hotel',      planeado: 421_900, sobre: null },
  { id: 'casetas',     nombre: 'Casetas',              corto: 'Casetas',    planeado:  45_000, sobre: 'ruta' },
  { id: 'gasolina',    nombre: 'Gasolina',             corto: 'Gasolina',   planeado:  85_000, sobre: 'ruta' },
  { id: 'comidas',     nombre: 'Comidas',              corto: 'Comidas',    planeado: 190_000, sobre: 'paseos' },
  { id: 'actividades', nombre: 'Actividades y gustos', corto: 'Paseos',     planeado: 100_000, sobre: 'paseos' },
  { id: 'aniversario', nombre: 'Spa y cena',           corto: 'Spa y cena', planeado: 250_000, sobre: 'aniversario' },
  { id: 'emergencia',  nombre: 'Imprevistos',          corto: 'Imprevisto', planeado: 108_100, sobre: 'emergencia' },
];

// El total sale de sumar los rubros: si cambias un monto arriba, el total se ajusta solo.
export const PRESUPUESTO_CENTAVOS = RUBROS.reduce((suma, rubro) => suma + rubro.planeado, 0);   // 1,200,000


// --------------------------------------------------------------------------
// 3. GRUPOS DE PREPARATIVOS
// titulo puede ser un texto, o uno distinto según quién lo mira (piloto / copiloto).
// para: quién ve las tareas nuevas que se agreguen a ese grupo ("ambos" o solo "piloto").
// --------------------------------------------------------------------------

export const GRUPOS = [
  { id: 'reservas', titulo: 'Reservaciones y cómplices', cuando: 'Esta semana', para: 'piloto' },
  { id: 'compras', titulo: 'Compras para el frío', cuando: 'Antes del 9 de enero', para: 'ambos' },
  { id: 'auto', titulo: 'Revisión del auto', cuando: 'Del 2 al 9 de enero', para: 'piloto' },
  { id: 'maleta-mar', titulo: { piloto: `Maleta de ${NOMBRES.copiloto}`, copiloto: 'Tu maleta' }, cuando: 'Lista el jueves 14', para: 'ambos' },
  { id: 'maleta-piloto', titulo: { piloto: 'Tu maleta', copiloto: `Maleta de ${NOMBRES.piloto}` }, cuando: 'Lista el jueves 14', para: 'ambos' },
  { id: 'jueves', titulo: 'Listos para salir', cuando: 'Jueves 14 de enero', para: 'ambos' },
  { id: 'en-camino', titulo: 'Durante el viaje', cuando: 'Del 15 al 17 de enero', para: 'piloto' },
];


// --------------------------------------------------------------------------
// 4. SEMILLA: los datos con los que arranca la app la primera vez
// Después, todo se edita desde la app (pestaña Plan) y esto ya no se vuelve a usar.
// --------------------------------------------------------------------------

const HOTEL = 'Spa Holístico Real Hotel, Barrio Escobar, Mineral del Monte, Hidalgo';

// Cada parada:
//   actividad  título corto (los dos lo ven, salvo que sea sorpresa)
//   detalle    una línea más (los dos)
//   lugar      lo que se busca en Google Maps con el botón "Mapa"
//   logistica  notas SOLO para ti (teléfonos, montos, recordatorios)
//   sorpresa   Mar ve "Sorpresa" hasta que llega la hora
const paradas = [
  // Viernes 15
  ['2027-01-15', '08:00', { actividad: 'Salimos de CDMX', detalle: 'Por la autopista México–Pachuca. Llegamos como a las 10:15.',
    logistica: 'Compartir ubicación en tiempo real con tus suegros. Casetas: unos $225 por trayecto.' }],
  ['2027-01-15', '10:15', { actividad: 'Llegamos a Real del Monte', detalle: 'Estacionamos en el centro.',
    lugar: 'Centro, Mineral del Monte, Hidalgo', logistica: 'Avisar a tus suegros que ya llegaron.' }],
  ['2027-01-15', '10:30', { actividad: 'Desayuno con café y pastes', detalle: 'Café caliente y pastes recién horneados para quitar el frío.',
    lugar: 'Pastes, Centro, Mineral del Monte, Hidalgo' }],
  ['2027-01-15', '12:00', { actividad: 'Panteón Inglés o Museo del Paste', detalle: 'Recorrido por el Panteón Inglés o taller en el Museo del Paste.',
    lugar: 'Panteón Inglés, Mineral del Monte, Hidalgo', logistica: 'Sirve para hacer tiempo antes del check-in sin cargar maletas.' }],
  ['2027-01-15', '14:00', { actividad: 'Check-in en Spa Holístico Real Hotel', detalle: 'Nos instalamos y descansamos un rato.',
    lugar: HOTEL, sorpresa: true,
    logistica: 'Tel. 771 797 1632. Check-in desde las 2:00 PM. Revisar pendientes de trabajo con el Wi-Fi.' }],
  ['2027-01-15', '19:30', { actividad: 'Cena tranquila en el centro', detalle: 'En el Restaurante Real del Monte y de regreso a descansar.',
    lugar: 'Restaurante Real del Monte, Av. Hidalgo, Mineral del Monte', logistica: 'Abre de 8:30 AM a 11:00 PM viernes y sábado.' }],
  // Sábado 16
  ['2027-01-16', '08:30', { actividad: 'Desayuno buffet en el hotel', detalle: 'Sin prisas.' }],
  ['2027-01-16', '09:30', { actividad: 'Salimos a Mineral del Chico', detalle: 'De 25 a 30 minutos en auto.',
    lugar: 'Mineral del Chico, Hidalgo' }],
  ['2027-01-16', '10:00', { actividad: 'Mirador Peña del Cuervo', detalle: 'Y caminata ligera por el Parque Nacional El Chico, antes de que baje la neblina.',
    lugar: 'Mirador Peña del Cuervo, Mineral del Chico, Hidalgo' }],
  ['2027-01-16', '12:30', { actividad: 'Presa El Cedral: lancha y trucha', detalle: 'Paseo en lancha de remos, fotos entre pinos y trucha fresca.',
    lugar: 'Presa El Cedral, Mineral del Chico, Hidalgo',
    logistica: 'Trucha de $180 a $250 por plato, casi todo en efectivo. Plan B: Restaurante La Montaña, sobre la carretera de regreso.' }],
  ['2027-01-16', '15:30', { actividad: 'Regreso a Real del Monte', detalle: 'Con luz de día, sin curvas de montaña de noche.' }],
  ['2027-01-16', '16:30', { actividad: 'Masaje en pareja en el spa', detalle: 'Y luego tiempo para bañarnos y arreglarnos.',
    lugar: HOTEL, sorpresa: true,
    logistica: 'Agendar antes con el hotel: 771 797 1632. Unos $1,200 a $1,500.' }],
  ['2027-01-16', '20:00', { actividad: 'Cena de aniversario', detalle: 'Y caminata nocturna por el centro iluminado.',
    lugar: '4 Estaciones, Av. Hidalgo, Mineral del Monte',
    logistica: 'Apartar mesa en 4 Estaciones el viernes al mediodía (abre sáb y dom de 9:00 AM a 9:30 PM). Plan B: Restaurante Real del Monte. Unos $1,000 a $1,200.' }],
  // Domingo 17
  ['2027-01-17', '09:30', { actividad: 'Desayuno y empacar con calma' }],
  ['2027-01-17', '10:45', { actividad: 'Mina de Acosta', detalle: 'Túnel minero de 400 m con casco y lámpara. O una última vuelta por el centro.',
    lugar: 'Museo de Sitio Mina de Acosta, Mineral del Monte, Hidalgo' }],
  ['2027-01-17', '12:30', { actividad: 'Check-out', detalle: 'El límite es a la 1:00 p.m.' }],
  ['2027-01-17', '13:00', { actividad: 'Recuerdos y pastes para la familia', detalle: 'Una caja de pastes recién horneados para regalar.',
    lugar: 'Pastes, Centro, Mineral del Monte, Hidalgo', logistica: 'Los pastes son para tus suegros.' }],
  ['2027-01-17', '14:00', { actividad: 'Regreso a CDMX', detalle: 'Llegamos por la tarde, antes de que oscurezca.' }],
  ['2027-01-17', '16:30', { actividad: 'Llegamos a casa', detalle: 'Fin del viaje.' }],
];

// Pistas: se abren solas en su fecha para crear emoción en la cuenta de Mar.
const pistas = [
  ['2026-12-08', 'Empieza la cuenta regresiva. Cada semana se abre aquí una pista nueva.'],
  ['2026-12-15', 'Hay algo del viaje que todavía no te he contado. Ni intentes adivinarlo.'],
  ['2026-12-22', 'Pista: tiene que ver con dónde vamos a dormir.'],
  ['2026-12-29', 'Para la noche del sábado, empaca tu outfit más bonito (y abrigador).'],
  ['2027-01-05', 'En el itinerario hay dos sorpresas. La primera se abre el viernes a las 2:00 p.m.'],
  ['2027-01-10', 'Empaca algo súper cómodo para descansar la tarde del sábado. Confía en mí.'],
  ['2027-01-14', 'Mañana salimos a las 8:00 a.m. Pon tu alarma y duerme temprano.'],
];

// Preparativos: [grupo, texto, para]. "piloto" = solo tú lo ves.
const preparativos = [
  ['reservas', 'Confirmar masaje en pareja: sábado 16, 4:30 p.m. (771 797 1632)', 'piloto'],
  ['reservas', 'Preguntar si la habitación tiene chimenea o tina', 'piloto'],
  ['reservas', 'Pasar nombre y teléfono del hotel a tus suegros (recordarles que es sorpresa)', 'piloto'],
  ['compras', 'Ropa térmica para los dos (camiseta y malla)', 'ambos'],
  ['compras', 'Calcetines térmicos o gruesos, 3 pares cada uno', 'ambos'],
  ['compras', 'Gorro, bufanda y guantes si nos faltan', 'ambos'],
  ['auto', 'Balatas y frenos (clave para las bajadas)', 'piloto'],
  ['auto', 'Presión y dibujo de llantas, también la refacción', 'piloto'],
  ['auto', 'Anticongelante', 'piloto'],
  ['auto', 'Limpiaparabrisas, luces y desempañador', 'piloto'],
  ['maleta-mar', 'Chamarra abrigadora o rompevientos impermeable', 'ambos'],
  ['maleta-mar', 'Sudaderas o suéteres de polar', 'ambos'],
  ['maleta-mar', 'Ropa térmica', 'ambos'],
  ['maleta-mar', '3 pares de calcetines gruesos', 'ambos'],
  ['maleta-mar', 'Gorro, bufanda y guantes', 'ambos'],
  ['maleta-mar', 'Tenis o botas antiderrapantes', 'ambos'],
  ['maleta-mar', 'Outfit bonito y abrigador para la cena del sábado', 'ambos'],
  ['maleta-mar', 'Ropa súper cómoda para descansar en la tarde', 'ambos'],
  ['maleta-mar', 'Bloqueador solar y bálsamo labial', 'ambos'],
  ['maleta-mar', 'Cargador del celular', 'ambos'],
  ['maleta-piloto', 'Chamarra y sudaderas', 'ambos'],
  ['maleta-piloto', 'Ropa térmica y calcetines gruesos', 'ambos'],
  ['maleta-piloto', 'Tenis o botas antiderrapantes', 'ambos'],
  ['maleta-piloto', 'Outfit para la cena del sábado', 'ambos'],
  ['maleta-piloto', 'Bloqueador y bálsamo labial', 'ambos'],
  ['maleta-piloto', 'Regalo de aniversario (que no lo vea)', 'piloto'],
  ['jueves', 'Retirar el efectivo y dividirlo en los 4 sobres', 'piloto'],
  ['jueves', 'Descargar mapas sin conexión de Hidalgo', 'ambos'],
  ['jueves', 'Power bank al 100% y cargador de auto', 'ambos'],
  ['jueves', 'Playlist del camino lista', 'ambos'],
  ['jueves', 'Maletas listas para salir a las 8:00 a.m.', 'ambos'],
  ['jueves', 'Alarma puesta y a dormir temprano', 'ambos'],
  ['en-camino', 'Compartir ubicación con tus suegros al salir', 'piloto'],
  ['en-camino', 'Viernes al mediodía: apartar mesa en 4 Estaciones para el sábado 8:00 p.m.', 'piloto'],
  ['en-camino', 'Avisar a tus suegros al llegar y al regresar', 'piloto'],
];

// Convierte las listas compactas de arriba en objetos completos, con id y valores por defecto.
// padStart(2, '0') rellena con ceros: 1 → "01", así los ids se ordenan bien.
export function crearSemilla() {
  return {
    itinerario: paradas.map(([dia, hora, datos], i) => ({
      id: `p${String(i + 1).padStart(2, '0')}`,
      inicio: fechaDesde(dia, hora),
      actividad: '', detalle: '', lugar: '', logistica: '', sorpresa: false, nota: null,
      ...datos,
    })),
    pistas: pistas.map(([dia, texto], i) => ({
      id: `k${String(i + 1).padStart(2, '0')}`,
      abre: fechaDesde(dia),
      texto,
    })),
    preparativos: preparativos.map(([grupo, texto, para], i) => ({
      id: `t${String(i + 1).padStart(2, '0')}`,
      grupo, texto, para, hecho: false, hechoPor: null, orden: i,
    })),
    // El hotel ya está apartado: entra como primer gasto.
    gastos: [
      { id: 'g-hotel', concepto: 'Hotel, 2 noches (ya apartado)', rubro: 'hospedaje', montoCentavos: 421_900, creadoEn: fechaDesde('2026-12-08', '12:00') },
    ],
    playlist: { nombre: 'Camino a Real del Monte', url: '' },
  };
}
