// Operación Quesito PWA - pantallas iguales a la app móvil (renderizado en el cliente, CSR)
const app = document.getElementById('app');

const esc = t => String(t).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const personajes = [
  { nombre: 'Chetes', img: 'chetes', descripcion: 'Nuestro pequeño y valiente ratón protagonista. Su misión es recolectar todos los quesitos que pueda, superar obstáculos y llegar al puesto de quesadillas de la señora Lulú.' },
  { nombre: 'Polvorón', img: 'polvoron', descripcion: 'Un gato travieso que intentará impedir que Chetes complete su aventura. ¡Ten cuidado cuando aparezca en el camino!' },
  { nombre: 'Señora Lulú', img: 'lulu', descripcion: 'La encargada del famoso puesto de quesadillas. Es el destino final de Chetes y lo espera al terminar su aventura.' }
];

const volver = ''; // la barra superior ya navega entre pantallas

// Nodo "puntuaciones" de la Realtime Database (la MISMA donde guarda Unity y de donde lee la app móvil)
const RANKING_API = 'https://operacion-quesito-default-rtdb.firebaseio.com/puntuaciones.json';
// Las reglas de la base exigen sesión (auth != null), igual que Unity: entramos como usuario anónimo
const AUTH_API = 'https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=AIzaSyAj3PMd0DnYd_AJleCs24EcJiw5yKHS0MY';

const pantallas = {
  home: () => `
    <section class="hero">
    <img class="logo" src="images/logo.webp" alt="Operación Quesito">
    <div class="hero-txt">
    <h1>OPERACIÓN QUESITO</h1>
    <p class="sub">¡Una aventura llena de queso!</p>
    <p class="texto">Acompaña a Chetes en una divertida aventura. Recolecta quesitos, esquiva a Polvorón y llega al puesto de quesadillas de la señora Lulú.</p>
    <a class="btn" href="#personajes">🐭 Conoce a los personajes</a>
    <a class="btn verde" href="#historia">📖 Historia del videojuego</a>
    <a class="btn cafe" href="#ranking">🏆 Ranking de jugadores</a>
    </div></section>`,

  personajes: () => `
    <h2>🐭 Nuestros personajes</h2>
    <p class="texto">¡Conoce a los protagonistas de esta aventura!</p>
    <div class="grid">${personajes.map(p => `
      <article class="card personaje">
        <img src="images/${p.img}.webp" alt="${esc(p.nombre)}">
        <h3>${esc(p.nombre)}</h3>
        <p>${esc(p.descripcion)}</p>
      </article>`).join('')}</div>${volver}`,

  historia: () => `
    <div class="angosto"><h2>📖 Nuestra historia</h2>
    <article class="card">
      <h3>🐭 Operación Quesito</h3>
      <p>Chetes es un pequeño ratón que emprende una aventura para recolectar deliciosos quesitos y llegar al puesto de quesadillas de la señora Lulú.

Pero su camino no será sencillo: Polvorón, un travieso gato, intentará detenerlo.

Para cumplir su misión, Chetes deberá saltar obstáculos, evitar enemigos y reunir tantos quesitos como pueda.</p>
    </article>
    <h2>🎮 ¿Cómo se juega?</h2>
    <article class="card">
      <p>🧀 Recolecta quesitos para sumar puntos.

🐱 Evita a Polvorón y los obstáculos.

🐭 Supera los desafíos del escenario.

🏁 Llega a tu destino y consigue la mejor puntuación.</p>
    </article>
    <img class="escenario" src="images/escenario.webp" alt="Escenario de la aventura"></div>${volver}`,

  ranking: () => `
    <h2>🏆 Ranking de jugadores</h2>
    <p class="texto">¡Los mejores recolectores de quesitos!</p>
    <p id="estado-ranking" class="meta"></p>
    <form id="form-partida" class="card form" autocomplete="off">
      <h3>➕ Registrar partida</h3>
      <label>Jugador<input id="f-jugador" required maxlength="15"></label>
      <label>Puntuación<input id="f-puntos" type="number" min="0" max="999999" required></label>
      <label>Progreso (%)<input id="f-progreso" type="number" min="0" max="100" required></label>
      <label>Tiempo (segundos)<input id="f-tiempo" type="number" min="0" max="86400" required></label>
      <button class="btn" type="submit">Guardar partida</button>
      <p id="estado-red" class="meta"></p>
    </form>
    <div id="lista-ranking" class="grid grid-r"></div>`
};

// ---- Ranking conectado a IndexedDB (CRUD offline) ----
async function cargarRanking() {
  const cont = document.getElementById('lista-ranking');
  if (!cont) return;
  const lista = (await obtenerPartidas()).sort((a, b) => (b.puntuacion - a.puntuacion) || (a.tiempo - b.tiempo)); // Read: más puntos primero; si empatan, menos tiempo
  if (!lista.length) { cont.innerHTML = '<p class="texto">Aún no hay partidas guardadas.</p>'; return; }
  const medallas = ['🥇', '🥈', '🥉'];
  cont.innerHTML = lista.map((j, i) => `
    <article class="card">
      <div class="fila">
        <span class="medalla">${medallas[i] || (i + 1) + '.'}</span>
        <span class="jugador">${esc(j.jugador)}</span>
        <span class="pts">${Number(j.puntuacion)} pts</span>
        ${String(j.id).startsWith('fb_') ? '<span class="nube" title="Guardado en Firebase" aria-label="Guardado en Firebase">☁️</span>' : `<span class="nube" title="Pendiente de enviar a Firebase" aria-label="Pendiente de enviar">⏳</span><button class="borrar" data-id="${esc(j.id)}" aria-label="Borrar partida de ${esc(j.jugador)}">🗑️</button>`}
      </div>
      <div class="meta">Progreso: ${Number(j.progreso)}% · Tiempo: ${mmss(Number(j.tiempo))}</div>
      <div class="barra"><span style="width:${Number(j.progreso)}%"></span></div>
    </article>`).join('');
}

function actualizarRed() {
  const el = document.getElementById('estado-red');
  if (el) el.textContent = navigator.onLine ? '🟢 Con conexión' : '🔴 Sin conexión: las partidas se guardan en este dispositivo y se envían al volver el internet';
}

// Mensaje debajo del formulario
function mostrarMensajeForm(texto) {
  const el = document.getElementById('estado-red');
  if (el) el.textContent = texto;
}

// Inicia una sesión anónima en Firebase Authentication y devuelve el token y el id del usuario
async function obtenerSesionAnonima() {
  const res = await fetch(AUTH_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ returnSecureToken: true })
  });
  if (!res.ok) throw new Error('Sesión anónima falló, HTTP ' + res.status);
  const d = await res.json();
  return { idToken: d.idToken, uid: d.localId };
}

// Convierte la partida de la PWA al formato que exigen las reglas (el mismo de Unity)
function aFormatoUnity(p, uid) {
  return {
    nombre: p.jugador.slice(0, 15), // las reglas permiten máximo 15 letras
    totalCoin: p.puntuacion,
    progreso: p.progreso,
    tiempo: p.tiempo,
    fechaUtc: Date.now(),
    jugadorId: uid
  };
}

// Envía UNA partida a la Realtime Database por su API REST (igual que lee la app móvil). Lanza error si falla.
async function enviarAlServidor(partida) {
  const sesion = await obtenerSesionAnonima();
  const res = await fetch(RANKING_API + '?auth=' + sesion.idToken, {
    method: 'POST', // POST crea un registro nuevo con clave automática
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(aFormatoUnity(partida, sesion.uid))
  });
  if (!res.ok) throw new Error('Firebase respondió HTTP ' + res.status);
  console.log('[API] Partida enviada a Firebase:', partida.jugador, partida.puntuacion);
}

// Solo para navegadores SIN Background Sync (ej. Safari): al volver el internet vaciamos la cola desde la página
async function sincronizarPendientes() {
  if ('SyncManager' in window || !navigator.onLine) return;
  for (const p of await obtenerPartidasSincronizacion()) {
    try {
      await enviarAlServidor(p);
      await borrarPartidaSincronizacion(p.id);
      await eliminarPartida(p.id);
    } catch (e) {
      console.warn('[App] No se pudo sincronizar, se reintentará:', e);
      return;
    }
  }
  await cargarRanking();
}
window.addEventListener('online', sincronizarPendientes);

function iniciarRanking() {
  cargarRanking();
  actualizarRed();
  sincronizarPendientes();

  document.getElementById('form-partida').addEventListener('submit', async e => {
    e.preventDefault(); // evita recargar la página
    const form = e.target;
    const partida = {
      id: Date.now().toString(), // clave local única (solo se usa si no hay internet)
      jugador: document.getElementById('f-jugador').value.trim(),
      puntuacion: Number(document.getElementById('f-puntos').value),
      progreso: Number(document.getElementById('f-progreso').value),
      tiempo: Number(document.getElementById('f-tiempo').value),
      fecha: new Date().toISOString()
    };
    if (!partida.jugador) return;

    let motivoFallo = '';

    // 1. CON internet: va directo a Firebase; el listener de ranking-firebase.js la dibuja sola (y la app móvil la ve en ≤15 s)
    if (navigator.onLine) {
      try {
        await enviarAlServidor(partida);
        form.reset();
        mostrarMensajeForm('✅ Partida guardada en Firebase');
        return;
      } catch (error) {
        motivoFallo = error.message;
        console.warn('[App] Falló el envío, se guardará para reintentar:', error);
      }
    }

    // 2. SIN internet (o si falló): guardamos local + cola y dejamos que Background Sync la envíe después
    await guardarPartida(partida);
    await guardarPartidaSincronizacion(partida);
    form.reset();
    await cargarRanking();
    mostrarMensajeForm(motivoFallo
      ? '⚠️ No se pudo enviar a Firebase (' + motivoFallo + '). Quedó pendiente y se reintentará.'
      : '⏳ Sin conexión: la partida se enviará automáticamente al volver el internet');

    if ('serviceWorker' in navigator && 'SyncManager' in window) {
      try {
        const registration = await navigator.serviceWorker.ready;
        await registration.sync.register('sync-nuevas-partidas');
        console.log('[App] Tarea de Background Sync registrada con éxito.');
      } catch (error) {
        console.warn('[App] No se pudo registrar Background Sync:', error);
      }
    }
  });

  document.getElementById('lista-ranking').addEventListener('click', async e => {
    const boton = e.target.closest('.borrar');
    if (!boton) return;
    await eliminarPartida(boton.dataset.id);              // Delete (solo partidas pendientes locales)
    await borrarPartidaSincronizacion(boton.dataset.id);  // y las quitamos de la cola para que no se envíen
    await cargarRanking();
  });
}

function mostrar() {
  const ruta = location.hash.slice(1);
  const seccionFeed = document.getElementById('seccion-feed');
  const esComunidad = ruta === 'comunidad';

  // Comunidad usa la sección #seccion-feed de index.html; las demás pantallas usan #app
  app.hidden = esComunidad;
  seccionFeed.hidden = !esComunidad;
  if (esComunidad) app.innerHTML = '';
  else app.innerHTML = (pantallas[ruta] || pantallas.home)();

  const activa = esComunidad ? 'comunidad' : (pantallas[ruta] ? ruta : 'home');
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + activa));
  window.scrollTo(0, 0);
  if (ruta === 'ranking') iniciarRanking();
  if (esComunidad) renderFeed();
}
window.addEventListener('hashchange', mostrar);
mostrar();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then(reg => console.log('SW registrado:', reg.scope))
      .catch(err => console.error('SW falló:', err));
  });
}