// ==========================================================================
// firebase-config.js
//
// Conexión con el proyecto de Firebase "nuestro-finde".
// Estos datos NO son secretos: Firebase está hecho para que vayan en el código.
// Lo que protege la información son las reglas (firestore.rules) y las contraseñas.
//
// Si pones firebaseConfig = null, la app vuelve al "modo local" (sin sincronizar).
// ==========================================================================

export const firebaseConfig = {
  apiKey: 'AIzaSyBoUY5k_1iyirb3czN6cJK3x-qZtdive7E',
  authDomain: 'nuestro-finde.firebaseapp.com',
  projectId: 'nuestro-finde',
  storageBucket: 'nuestro-finde.firebasestorage.app',
  messagingSenderId: '70789547320',
  appId: '1:70789547320:web:71264bd2fd94ab1fd5adcd',
};

// Cada cuenta se reconoce por su UID (el identificador único que le da Firebase).
// Son los mismos que están en firestore.rules. Si algún día cambias de cuenta, cámbialos en los dos lados.
export const CUENTAS = {
  piloto: 'bx9FVK8UatWjTtGKpvg03Qbu9RN2',     // tu cuenta
  copiloto: 'F64jOat6MDUPRM5WNOv4uEcrhk93',   // la de Mar
};

// Para entrar se escribe solo el usuario ("piloto" o "mar"); la app le agrega este dominio.
// example.com está reservado para ejemplos: nunca le llega un correo a nadie.
export const DOMINIO_USUARIOS = 'example.com';
