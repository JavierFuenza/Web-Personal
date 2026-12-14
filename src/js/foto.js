// Detalle de una foto: foto.html?slug=<slug>[&album=<id>]
// Con anterior/siguiente dentro del album (teclas ← →, esc vuelve al album)
// y una tira "mas de este rollo".

(function () {
  'use strict';
  const { RUTAS, api, lista, esc, urlSegura, fechaMedia, formato, sinFormato } = window.JFM;
  const $ = id => document.getElementById(id);

  const params = new URLSearchParams(location.search);
  const slug = params.get('slug');
  let album = params.get('album');
  let urlAlbum = 'fotos.html';
  let anterior = null, siguiente = null;

  const linkFoto = f => `foto.html?slug=${encodeURIComponent(f.slug)}&album=${encodeURIComponent(album)}`;

  function fila(k, v) {
    if (v === null || v === undefined || v === '') return '';
    return `<tr><th scope="row">${esc(k)}</th><td>${v}</td></tr>`;
  }

  function render(f) {
    const titulo = f.title || 'Sin título';
    document.title = `${titulo} — Fotos de Javier`;
    $('titulo').innerHTML = `${esc(titulo)}<span class="cursor">_</span>`;
    $('miga-foto').textContent = titulo.toLowerCase();

    const img = $('foto');
    img.src = urlSegura(f.url);
    img.alt = f.alt || (f.description ? sinFormato(f.description) : '') || titulo;
    if (f.width && f.height) img.style.aspectRatio = `${f.width} / ${f.height}`;
    img.hidden = false;

    if (f.description) { $('descripcion').innerHTML = formato(f.description); $('descripcion').hidden = false; }

    if (album == null) album = f.album_id != null ? String(f.album_id) : 'all';
    urlAlbum = `album.html?album=${encodeURIComponent(album)}`;
    const nombreAlbum = album === 'all' ? 'todas' : (f.album_name || 'álbum');
    $('miga-album').href = urlAlbum;
    $('miga-album').textContent = nombreAlbum.toLowerCase();

    const albumLink = f.album_name
      ? `<a href="album.html?album=${encodeURIComponent(f.album_id ?? 'all')}">${esc(f.album_name)}</a>` : '';
    $('datos').innerHTML = [
      fila('tomada', esc(fechaMedia(f.taken_at))),
      fila('cámara', esc(f.camera_model)),
      fila('película', esc(f.film_stock)),
      fila('tipo', f.is_analog == null ? '' : (f.is_analog ? 'analógica' : 'digital')),
      fila('tamaño', (f.width && f.height) ? `${esc(f.width)} × ${esc(f.height)} px` : ''),
      fila('álbum', albumLink),
    ].join('');

    if (f.tags && f.tags.length) {
      $('etiquetas').innerHTML = '<strong>etiquetas:</strong> ' + f.tags.map(t => {
        const n = typeof t === 'string' ? t : t.name;
        return `<a href="album.html?album=all&tag=${encodeURIComponent(n)}">${esc(n)}</a>`;
      }).join(', ');
      $('etiquetas').hidden = false;
    }

    $('original').href = urlSegura(f.original_url || f.url) || '#';
  }

  // Vecinos dentro del album para anterior/siguiente y la tira.
  async function vecinos() {
    let fotos = [];
    try { fotos = lista(await api(`${RUTAS.fotos}?album=${encodeURIComponent(album)}&limit=200&offset=0`)); }
    catch { return; }
    const i = fotos.findIndex(x => x.slug === slug);
    if (i < 0) return;

    anterior = fotos[i - 1] || null;
    siguiente = fotos[i + 1] || null;
    if (anterior) { $('anterior').href = linkFoto(anterior); $('anterior').textContent = `← ${anterior.title || 'anterior'}`; $('anterior').hidden = false; }
    if (siguiente) { $('siguiente').href = linkFoto(siguiente); $('siguiente').textContent = `${siguiente.title || 'siguiente'} →`; $('siguiente').hidden = false; }
    $('posicion').textContent = `foto ${i + 1} de ${fotos.length}${fotos.length === 200 ? '+' : ''} · `;

    const desde = Math.max(0, Math.min(i - 3, fotos.length - 8));
    $('rollo').innerHTML = fotos.slice(desde, desde + 8).map(x => {
      const actual = x.slug === slug;
      return `<a href="${linkFoto(x)}"${actual ? ' aria-current="true"' : ''}><img src="${esc(urlSegura(x.url))}" alt="${esc(x.title)}${actual ? ' (esta foto)' : ''}" loading="lazy"></a>`;
    }).join('');
    $('rollo-todas').href = urlAlbum;
    $('rollo-todas').textContent = `ver las ${fotos.length} →`;
    $('rollo-sec').hidden = false;
  }

  // Teclado: ← → y esc (si no se esta escribiendo en un campo).
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    if (e.key === 'ArrowLeft' && anterior) location.href = linkFoto(anterior);
    else if (e.key === 'ArrowRight' && siguiente) location.href = linkFoto(siguiente);
    else if (e.key === 'Escape') location.href = urlAlbum;
  });

  // Compartir: en el telefono usa la hoja nativa; si no, copia el enlace.
  const botonCompartir = $('compartir');
  if (navigator.share && matchMedia('(pointer: coarse)').matches) botonCompartir.textContent = 'compartir esta foto';
  botonCompartir.addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}?slug=${encodeURIComponent(slug)}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: document.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        window.JFM.mensaje($('compartir-msg'), 'Enlace copiado.', 'ok');
      }
    } catch { /* el usuario cancelo */ }
  });

  function error(msg) {
    $('titulo').textContent = msg;
    $('miga-foto').textContent = '—';
    document.querySelector('.foto-acciones').hidden = true;
  }

  if (!slug) { error('Falta el identificador de la foto.'); return; }

  api(RUTAS.fotoPorSlug(slug))
    .then(f => { render(f); vecinos(); })
    .catch(err => error(err.status === 404 ? 'Esta foto no existe o no está publicada.' : 'No se pudo cargar la foto.'));
})();
