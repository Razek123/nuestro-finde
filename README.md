# Nuestro finde 🚗

App web (PWA) para nuestro viaje de aniversario a Real del Monte, del 15 al 17 de enero de 2027.
HTML, CSS y JavaScript sin librerías. Firebase es opcional y sirve para sincronizar los dos teléfonos.

**App:** https://razek123.github.io/nuestro-finde/

## Instalarla en el celular

- **iPhone (Safari):** abre la app → botón Compartir → *Agregar a pantalla de inicio*.
- **Android (Chrome):** abre la app → menú ⋮ → *Instalar app* (o *Agregar a pantalla principal*).

Ya instalada, abre como app (sin barra del navegador) y funciona aunque no haya señal.

## Entrar

Tú entras con tu correo y Mar con su usuario (**mar**); cada quien con su contraseña. La sesión se queda guardada en cada teléfono
y es independiente: lo que ve cada cuenta lo deciden las reglas de Firestore, no la app.
Todo se actualiza en vivo en los dos teléfonos. Para salir: botón con tu inicial → Cerrar sesión.

**Probar otra fecha:** agrega `?ahora=2027-01-16T17:00` a la dirección para ver la app como si fuera ese momento.

## Firebase (ya conectado)

- Proyecto: **nuestro-finde** (plan gratuito Spark), con Firestore y Authentication.
- Dos cuentas separadas: la tuya (con tu correo) y la de Mar (usuario **mar**), cada una con su contraseña.
  Nadie más puede registrarse (el registro está desactivado en Authentication).
- Cada cuenta se reconoce por su UID; las reglas de `firestore.rules` usan esos UID.
  Así Mar nunca puede leer gastos, logística ni sorpresas antes de tiempo, ni desde la consola.
- Las fotos se guardan dentro de Firestore (achicadas a ~200 KB), sin Firebase Storage ni plan de pago.

**Cambiar una contraseña:** consola de Firebase → Authentication → Usuarios → menú ⋮ de la cuenta → Restablecer contraseña.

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
| `firebase-config.js` | Conexión con Firebase y los UID de cada cuenta |
| `firestore.rules` | Quién puede leer y escribir qué en Firestore |
| `sw.js` | Service worker: deja la app disponible sin señal |
| `manifest.webmanifest` | Nombre, ícono y colores al instalarla |

**Cambiar algo del viaje:** casi todo se edita desde la pestaña **Plan** de la app.
Los montos del presupuesto y tu nombre se cambian en `js/viaje.js`.
