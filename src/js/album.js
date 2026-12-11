// Fotos de un album, con filtro por etiqueta (chips) y filtros extra (camara,
// pelicula, tipo, fechas) a partir de las facetas de la API. Paginado con un
// boton "cargar 24 mas", sin scroll infinito.
// album.html?album=<id>&tag=<etiqueta>   (id: entero, "all" o "none")

(function () {
  'use strict';
  const { RUTAS, api, lista, esc, urlSegura, fechaMedia } = window.JFM;
  const $ = id => document.getElementById(id);

  const PARAMS = new URLSearchParams(location.search);
  const ALBUM = PARAMS.get('album') || 'all';
  const LIMIT = 24;

  const galeria = $('galeria');
  const form = $('filtros-form');
  const botonMas = $('cargar-mas');
  const estado = $('estado');

  let etiqueta = PARAMS.get('tag') || '';
  let offset = 0;
  let total = null;
  let cargando = false;

  // --- cabecera -------------------------------------------------------------

  function ponerTitulo(nombre) {
    $('album-titulo').innerHTML = `${esc(nombre)}<span class="cursor">_</span>`;
    $('miga-album').textContent = nombre.toLowerCase();
    document.title = `${nombre} — Fotos de Javier`;
  }

  function datosAlbum(album, facetas) {
    const filas = [];
    if (album && album.count != null) filas.push(['fotos', album.count]);
    const unico = v => (v && v.length === 1 ? v[0] : null);
    if (unico(facetas.camera_models)) filas.push(['cámara', unico(facetas.camera_models)]);
    if (unico(facetas.film_stocks)) filas.push(['película', unico(facetas.film_stocks)]);
    const d = facetas.dates || {};
    if (d.min && d.max) {
      const a = fechaMedia(d.min), b = fechaMedia(d.max);
      filas.push(['tomadas', a === b ? a : `${a} – ${b}`]);
    }
    const tipos = (facetas.is_analog || []).map(v => (v === 1 || v === true || v === '1') ? 'analógica' : 'digital');
    if (tipos.length) filas.push(['tipo', [...new Set(tipos)].join(' y ')]);
    $('datos-album').innerHTML = filas.map(([k, v]) =>
      `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
  }

  // --- filtros ----------------------------------------------------------------

  function chips(facetas) {
    const tags = (facetas.tags || []).slice().sort((a, b) => b.count - a.count);
    if (!tags.length) { $('chips').hidden = true; return; }
    const chip = (valor, texto) =>
      `<button type="button" class="chip" data-tag="${esc(valor)}" aria-pressed="${etiqueta === valor}">${texto}</button>`;
    $('chips').innerHTML = '<span>filtrar:</span>' + chip('', 'todas') +
      tags.map(t => chip(t.name, `${esc(t.name)} (${esc(t.count)})`)).join('');
    $('chips').addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (!b) return;
      etiqueta = b.dataset.tag;
      $('chips').querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', String(c === b)));
      const url = new URL(location.href);
      if (etiqueta) url.searchParams.set('tag', etiqueta); else url.searchParams.delete('tag');
      history.replaceState(null, '', url);
      reiniciar();
    });
  }

  function selector(nombre, etiquetaTxt, valores) {
    if (!valores || valores.length < 2) return '';
    return `
      <div class="campo" style="flex: 0 1 220px"><label for="f-${nombre}">${esc(etiquetaTxt)}</label>
        <select id="f-${nombre}" name="${nombre}" class="input">
          <option value="">todos</option>
          ${valores.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join('')}
        </select></div>`;
  }

  function masFiltros(facetas) {
    const partes = [
      selector('camera_model', 'cámara', facetas.camera_models),
      selector('film_stock', 'película', facetas.film_stocks),
    ];
    if (facetas.is_analog && facetas.is_analog.length > 1) {
      partes.push(`
        <div class="campo" style="flex: 0 1 220px"><label for="f-tipo">tipo</label>
          <select id="f-tipo" name="is_analog" class="input">
            <option value="">todas</option><option value="1">analógica</option><option value="0">digital</option>
          </select></div>`);
    }
    const d = facetas.dates || {};
    const dmin = d.min ? d.min.slice(0, 10) : '', dmax = d.max ? d.max.slice(0, 10) : '';
    if (dmin && dmax && dmin !== dmax) {
      partes.push(`
        <div class="campo" style="flex: 0 1 200px"><label for="f-desde">desde</label>
          <input id="f-desde" type="date" name="date_from" class="input" min="${dmin}" max="${dmax}"></div>
        <div class="campo" style="flex: 0 1 200px"><label for="f-hasta">hasta</label>
          <input id="f-hasta" type="date" name="date_to" class="input" min="${dmin}" max="${dmax}"></div>`);
    }
    const html = partes.join('').trim();
    if (!html) return;
    form.innerHTML = html;
    $('mas-filtros').hidden = false;
    form.addEventListener('change', reiniciar);
  }

  function consulta() {
    const q = new URLSearchParams();
    q.set('album', ALBUM);
    if (etiqueta) q.set('tags', etiqueta);
    const datos = new FormData(form);
    for (const k of ['camera_model', 'film_stock', 'is_analog', 'date_from', 'date_to']) {
      const v = (datos.get(k) || '').trim();
      if (v) q.set(k, v);
    }
    q.set('limit', LIMIT);
    q.set('offset', offset);
    return q;
  }

  // --- fotos ------------------------------------------------------------------

  function celda(f) {
    const href = `foto.html?slug=${encodeURIComponent(f.slug)}&album=${encodeURIComponent(ALBUM)}`;
    return `
      <figure>
        <a href="${href}"><img src="${esc(urlSegura(f.url))}" alt="${esc(f.title)}" loading="lazy"></a>
        <figcaption><a href="${href}">${esc(f.title || 'sin título')}</a></figcaption>
      </figure>`;
  }

  async function cargar() {
    if (cargando) return;
    cargando = true;
    botonMas.disabled = true;
    estado.textContent = 'Cargando…';
    try {
      const fotos = lista(await api(`${RUTAS.fotos}?${consulta()}`));
      galeria.insertAdjacentHTML('beforeend', fotos.map(celda).join(''));
      offset += fotos.length;
      const hayMas = fotos.length === LIMIT;
      botonMas.hidden = !hayMas;
      $('mostrando').textContent = offset;
      const filtrado = etiqueta || [...new FormData(form).values()].some(Boolean);
      $('total').textContent = (!filtrado && total != null) ? total : (hayMas ? 'muchas' : offset);
      estado.textContent = offset === 0 ? 'No hay fotos con ese filtro.' : '';
    } catch {
      estado.textContent = 'Error al cargar las fotos.';
    } finally {
      cargando = false;
      botonMas.disabled = false;
    }
  }

  function reiniciar() {
    offset = 0;
    galeria.innerHTML = '';
    cargar();
  }

  botonMas.addEventListener('click', cargar);

  // --- arranque ---------------------------------------------------------------

  Promise.all([
    api(RUTAS.albumes).then(lista).catch(() => []),
    api(`${RUTAS.filtrosFotos}?album=${encodeURIComponent(ALBUM)}`).catch(() => ({})),
  ]).then(([albumes, facetas]) => {
    const album = albumes.find(x => String(x.id) === String(ALBUM));
    ponerTitulo(album ? album.name : (ALBUM === 'all' ? 'Todas' : 'Álbum'));
    if (album && album.count != null) total = album.count;
    datosAlbum(album, facetas || {});
    chips(facetas || {});
    masFiltros(facetas || {});
    reiniciar();
  });
})();
