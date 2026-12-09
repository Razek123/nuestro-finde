// ==========================================================================
// firebase-config.js
//
// Mientras firebaseConfig sea null, la app funciona en "modo local":
// todo se guarda solo en el teléfono donde la abres.
//
// Para que tú y Mar vean lo mismo en tiempo real, sigue el README (paso "Conectar Firebase")
// y pega aquí la configuración de tu proyecto. Estos datos NO son secretos: Firebase está hecho
// para que vayan en el código. Lo que protege la información son las reglas (firestore.rules).
// ==========================================================================

export const firebaseConfig = null;

/* Así se ve cuando lo llenes (cópialo de la consola de Firebase):

export const firebaseConfig = {
  apiKey: 'AIza...',
  authDomain: 'nuestro-finde.firebaseapp.com',
  projectId: 'nuestro-finde',
  storageBucket: 'nuestro-finde.firebasestorage.app',
  messagingSenderId: '1234567890',
  appId: '1:1234567890:web:abc123',
};
*/

// Los correos con los que van a entrar. Deben ser los mismos que pongas en firestore.rules.
export const CORREOS = {
  piloto: '',     // el tuyo
  copiloto: '',   // el de Mar
};
