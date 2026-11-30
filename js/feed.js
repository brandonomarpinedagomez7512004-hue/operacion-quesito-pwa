// js/feed.js - Entregable 11: feed de publicaciones en tiempo real (Firestore onSnapshot + IndexedDB)
// Flujo: Firestore --onSnapshot--> IndexedDB (copia local) --> renderFeed() dibuja las tarjetas en #feed

// ---- IndexedDB propia para los posts (base aparte para no cambiar la versión de 'quesito-db', que usa el sw.js) ----
const POSTS_DB = 'quesito-posts-db';
const POSTS_STORE = 'posts';

const postsDbPromise = idb.openDB(POSTS_DB, 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains(POSTS_STORE)) {
      db.createObjectStore(POSTS_STORE, { keyPath: 'id' });
      console.log('[IndexedDB] Almacén "posts" creado.');
    }
  }
});

async function guardarPostLocal(post) {
  const db = await postsDbPromise;
  await db.put(POSTS_STORE, post);
}

async function eliminarPostLocal(id) {
  const db = await postsDbPromise;
  await db.delete(POSTS_STORE, id);
}

async function obtenerPostsLocales() {
  const db = await postsDbPromise;
  return await db.getAll(POSTS_STORE);
}

// ---- Dibujar el feed desde los datos locales ----
async function renderFeed() {
  const feed = document.getElementById('feed');
  if (!feed) return;
  const posts = (await obtenerPostsLocales()).sort((a, b) => b.creado - a.creado); // más nuevos primero
  if (!posts.length) {
    feed.innerHTML = '<p class="texto">Aún no hay publicaciones. ¡Sé el primero en publicar!</p>';
    return;
  }
  feed.innerHTML = posts.map(p => `
    <article class="card post">
      <h3>🐭 ${esc(p.autor)}</h3>
      <p>${esc(p.mensaje)}</p>
      <div class="meta">${new Date(p.creado).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</div>
    </article>`).join('');
}

function mostrarEstadoFeed(texto) {
  const el = document.getElementById('estado-feed');
  if (el) el.textContent = texto;
}

// ---- Escucha en tiempo real con onSnapshot ----
function iniciarListenerPosts() {
  if (typeof dbFirestore === 'undefined') {
    mostrarEstadoFeed('🔴 Firebase no está disponible. Mostrando publicaciones guardadas en este dispositivo.');
    return;
  }
  dbFirestore.collection('posts').orderBy('creado', 'desc').onSnapshot(async snapshot => {
    // docChanges() trae solo lo que cambió: se refleja en IndexedDB y luego se redibuja
    for (const cambio of snapshot.docChanges()) {
      if (cambio.type === 'removed') {
        await eliminarPostLocal(cambio.doc.id);
      } else { // 'added' o 'modified'
        const d = cambio.doc.data({ serverTimestamps: 'estimate' }); // estima la hora mientras el servidor confirma
        await guardarPostLocal({
          id: cambio.doc.id,
          autor: d.autor,
          mensaje: d.mensaje,
          creado: d.creado ? d.creado.toMillis() : Date.now()
        });
      }
    }
    await renderFeed();
    mostrarEstadoFeed(snapshot.metadata.fromCache
      ? '📴 Mostrando datos guardados en este dispositivo'
      : '🟢 Feed en tiempo real');
  }, error => {
    console.error('[Firestore] Error en onSnapshot:', error);
    mostrarEstadoFeed('🔴 No se pudo conectar con Firestore. Mostrando datos guardados.');
    renderFeed();
  });
}

// ---- Modal para publicar directo en Firestore ----
function iniciarModalPost() {
  const modal = document.getElementById('modal-post');
  const form = document.getElementById('form-post');
  const errorEl = document.getElementById('error-post');

  document.getElementById('btn-nueva-publicacion').addEventListener('click', () => {
    errorEl.textContent = '';
    modal.showModal();
    document.getElementById('post-autor').focus();
  });
  document.getElementById('btn-cancelar-post').addEventListener('click', () => modal.close());
  modal.addEventListener('click', e => { if (e.target === modal) modal.close(); }); // clic en el fondo oscuro

  form.addEventListener('submit', e => {
    e.preventDefault(); // evita recargar la página
    const autor = document.getElementById('post-autor').value.trim();
    const mensaje = document.getElementById('post-mensaje').value.trim();
    if (!autor || !mensaje) return;
    if (typeof dbFirestore === 'undefined') { errorEl.textContent = 'Firebase no está disponible.'; return; }

    dbFirestore.collection('posts').add({
      autor,
      mensaje,
      creado: firebase.firestore.FieldValue.serverTimestamp() // hora del servidor
    }).then(ref => console.log('[Firestore] Publicación creada:', ref.id))
      .catch(err => { console.error('[Firestore] Error al publicar:', err); alert('No se pudo publicar: ' + err.message); });

    // La tarjeta aparece sola gracias a onSnapshot, así que cerramos el modal sin esperar
    form.reset();
    modal.close();
  });
}

iniciarModalPost();
iniciarListenerPosts();