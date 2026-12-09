# Nuestro finde 🚗

App web (PWA) para nuestro viaje de aniversario a Real del Monte, del 15 al 17 de enero de 2027.
HTML, CSS y JavaScript sin librerías. Firebase es opcional y sirve para sincronizar los dos teléfonos.

**App:** https://razek123.github.io/nuestro-finde/

## Instalarla en el celular

- **iPhone (Safari):** abre la app → botón Compartir → *Agregar a pantalla de inicio*.
- **Android (Chrome):** abre la app → menú ⋮ → *Instalar app* (o *Agregar a pantalla principal*).

Ya instalada, abre como app (sin barra del navegador) y funciona aunque no haya señal.

## Dos modos

| | Modo local (como viene) | Modo Firebase |
|---|---|---|
| Dónde se guarda | Solo en el teléfono donde la abres | En la nube, se sincroniza en los dos teléfonos |
| Quién eres | Tu teléfono es "piloto". El de Mar se marca abriendo el enlace con `?yo=mar` | Cada quien entra con su correo y contraseña |
| Para qué sirve | Probar todo ya mismo | Usarla de verdad con Mar |

En modo local, el botón con tu inicial (arriba a la derecha) tiene el enlace para el teléfono de Mar
y el botón "Ver como: Yo / Mar" te deja ver cómo la ve ella.

**Probar otra fecha:** agrega `?ahora=2027-01-16T17:00` a la dirección para ver la app como si fuera ese momento.

## Conectar Firebase (unos 10 minutos, gratis)

1. Entra a https://console.firebase.google.com → **Crear un proyecto** (sin Google Analytics).
2. En la página del proyecto, toca el ícono **Web `</>`** → ponle un nombre → **Registrar app**.
   Copia el objeto `firebaseConfig` que aparece.
3. Abre `firebase-config.js`, reemplaza `null` por ese objeto y pon los dos correos en `CORREOS`.
4. **Authentication** → Comenzar → **Correo electrónico/contraseña** → Habilitar.
   En la pestaña **Usuarios** → **Agregar usuario**: crea el tuyo y el de Mar (con contraseña).
5. **Authentication** → Configuración → **Dominios autorizados** → agrega `razek123.github.io`.
6. **Firestore Database** → Crear base de datos → modo producción → ubicación cercana (por ejemplo `nam5`).
7. **Firestore Database** → **Reglas** → pega el contenido de `firestore.rules`,
   cambia los dos correos de ejemplo por los reales → **Publicar**.
8. Sube los cambios a GitHub. Entra primero tú: la app carga sola el Plan Maestro en Firestore.
   Después entra Mar con su cuenta.

Las fotos se guardan dentro de Firestore (achicadas a ~200 KB), así que no hace falta Firebase Storage
ni el plan de pago.

## Archivos

| Archivo | Qué hace |
|---|---|
| `index.html` | Estructura de todas las pantallas y plantillas |
| `style.css` | Diseño pastel, animaciones y adaptación a celular |
| `js/viaje.js` | **Datos del viaje:** fechas, nombres, presupuesto, sobres, itinerario, pistas y preparativos |
| `js/app.js` | La interfaz: dibuja todo y responde a lo que tocas |
| `js/datos-local.js` | Guarda en el teléfono (modo local) |
| `js/datos-firebase.js` | Guarda en Firestore (modo Firebase) |
| `js/fotos.js` | Achica fotos y las guarda en el teléfono |
| `firebase-config.js` | Tu configuración de Firebase (vacía = modo local) |
| `firestore.rules` | Quién puede leer y escribir qué en Firestore |
| `sw.js` | Service worker: deja la app disponible sin señal |
| `manifest.webmanifest` | Nombre, ícono y colores al instalarla |

**Cambiar algo del viaje:** casi todo se edita desde la pestaña **Plan** de la app.
Los montos del presupuesto y tu nombre se cambian en `js/viaje.js`.
