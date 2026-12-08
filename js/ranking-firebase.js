// js/ranking-firebase.js - Ranking en tiempo real desde la Realtime Database de Firebase
// (la misma base de datos donde Unity guarda las partidas, nodo "puntuaciones").
// Flujo: Realtime Database --on('value')--> IndexedDB (copia local) --> cargarRanking() dibuja las tarjetas

// Se usa una app de Firebase con nombre propio para no mezclarse con la de Firestore (feed de Comunidad)
const rankingConfig = {
  apiKey: "AIzaSyAj3PMd0DnYd_AJleCs24EcJiw5yKHS0MY",
  authDomain: "operacion-quesito.firebaseapp.com",
  databaseURL: "https://operacion-quesito-default-rtdb.firebaseio.com",
  projectId: "operacion-quesito",
  storageBucket: "operacion-quesito.firebasestorage.app",
  messagingSenderId: "212911170297",
  appId: "1:212911170297:web:c5aee7f82bbf002ccaf828"
};

function mostrarEstadoRanking(texto) {
  const el = document.getElementById('estado-ranking');
  if (el) el.textContent = texto;
}

function iniciarRankingFirebase() {
  if (typeof firebase === 'undefined' || !firebase.database) {
    console.warn('[Ranking] El SDK de Realtime Database no está disponible.');
    return;
  }

  let appRanking;
  try {
    appRanking = firebase.app('unity-ranking'); // ya existía
  } catch (e) {
    appRanking = firebase.initializeApp(rankingConfig, 'unity-ranking');
  }

  // Escucha en tiempo real: se ejecuta al abrir y cada vez que Unity guarda una partida nueva
  appRanking.database().ref('puntuaciones').on('value', async snapshot => {
    const nube = [];
    snapshot.forEach(hijo => {
      const d = hijo.val() || {};
      nube.push({
        id: 'fb_' + hijo.key,                         // el prefijo fb_ distingue lo que viene de la nube
        jugador: String(d.nombre || 'Jugador'),
        puntuacion: Number(d.totalCoin) || 0,
        progreso: Math.min(100, Math.max(0, Number(d.progreso) || 0)),
        tiempo: Math.round(Number(d.tiempo) || 0),     // segundos
        fecha: d.fechaUtc ? new Date(Number(d.fechaUtc)).toISOString() : ''
      });
    });

    // Copia local en IndexedDB: quita lo que ya no existe en la nube y guarda lo nuevo
    const idsNube = new Set(nube.map(p => p.id));
    for (const local of await obtenerPartidas()) {
      if (String(local.id).startsWith('fb_') && !idsNube.has(local.id)) await eliminarPartida(local.id);
    }
    for (const p of nube) await guardarPartida(p);

    await cargarRanking();
    mostrarEstadoRanking('🟢 Ranking en tiempo real (Firebase)');
  }, error => {
    console.error('[Ranking] Error al leer Firebase:', error);
    mostrarEstadoRanking('🔴 No se pudo conectar con Firebase. Mostrando datos guardados.');
    cargarRanking();
  });
}

iniciarRankingFirebase();
