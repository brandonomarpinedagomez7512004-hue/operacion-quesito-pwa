// sw.js - Service Worker: precaché del App Shell + Cache First + Background Sync
importScripts('https://cdn.jsdelivr.net/npm/idb@7/build/umd.js');

const CACHE_NAME = 'quesito-shell-v9'; // v9: envío con sesión anónima (reglas auth != null)

const IDB_CDN = 'https://cdn.jsdelivr.net/npm/idb@7/build/umd.js';
// Scripts externos que la app necesita para abrir sin internet
const CDN_ASSETS = [
  IDB_CDN,
  'https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore-compat.js',
  'https://www.gstatic.com/firebasejs/10.7.1/firebase-database-compat.js'
];

const ASSETS = [
  './', './index.html', './css/style.css', './js/app.js', './js/db.js', './js/feed.js', './js/firebase-config.js', './js/ranking-firebase.js', './manifest.json',
  './images/logo.webp', './images/escenario.webp', './images/chetes.webp',
  './images/polvoron.webp', './images/lulu.webp', './images/icon-192.png', './images/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(ASSETS).then(() => Promise.all(CDN_ASSETS.map(u => c.add(u).catch(e => console.warn('SW: no se guardó', u, e.message))))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(n => Promise.all(n.filter(x => x !== CACHE_NAME).map(x => caches.delete(x))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  event.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) {
        const copia = res.clone();
        caches.open(CACHE_NAME).then(c => c.put(req, copia));
      }
      return res;
    }).catch(() => req.mode === 'navigate' ? caches.match('./index.html') : new Response('', { status: 408 })))
  );
});

// ---- Escucha del evento sync para Background Sync API ----
self.addEventListener('sync', event => {
  console.log('[SW] Evento Sync disparado:', event.tag);

  if (event.tag === 'sync-nuevas-partidas') {
    event.waitUntil(enviarPartidasEncoladas());
  }
});

// Misma dirección que usa la app móvil y Unity (nodo "puntuaciones")
const RANKING_API = 'https://operacion-quesito-default-rtdb.firebaseio.com/puntuaciones.json';
// Las reglas exigen sesión (auth != null): entramos como usuario anónimo, igual que Unity
const AUTH_API = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=AIzaSyAj3PMd0DnYd_AJleCs24EcJiw5yKHS0MY';

async function enviarPartidasEncoladas() {
  const db = await idb.openDB('quesito-db', 2);
  const pendientes = await db.getAll('sync-partidas');
  console.log(`[SW] Procesando ${pendientes.length} partidas pendientes...`);
  if (!pendientes.length) return;

  // Una sola sesión anónima para todas las partidas de esta sincronización
  const authRes = await fetch(AUTH_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true })
  });
  if (!authRes.ok) throw new Error('Sesión anónima falló, HTTP ' + authRes.status);
  const sesion = await authRes.json(); // { idToken, localId }

  for (const partida of pendientes) {
    const res = await fetch(RANKING_API + '?auth=' + sesion.idToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nombre: String(partida.jugador).slice(0, 15),
        totalCoin: partida.puntuacion,
        progreso: partida.progreso,
        tiempo: partida.tiempo,
        fechaUtc: Date.now(),
        jugadorId: sesion.localId
      })
    });
    // Si falla lanzamos error: el navegador reintentará el sync más tarde
    if (!res.ok) throw new Error('Firebase respondió HTTP ' + res.status);

    // Confirmado: quitamos la partida de la cola y de la lista local (la versión de la nube llega sola al ranking)
    await db.delete('sync-partidas', partida.id);
    await db.delete('partidas', partida.id);
    console.log(`[SW] Partida ${partida.id} enviada a Firebase y eliminada de la cola.`);
  }
}