// Indice de escritos: lista por ano, busqueda local, temas y archivo.
// escritos.html?tema=<tag>  filtra por tema.  escritos.html?q=<texto> busca.

(function () {
  'use strict';
  const { RUTAS, api, lista, esc, fechaCorta } = window.JFM;

  const cont = document.getElementById('lista-escritos');
  const estado = document.getElementById('escritos-estado');
  const filtroActivo = document.getElementById('filtro-activo');
  const form = document.getElementById('buscador');
  const input = document.getElementById('buscar');
  const temasUl = document.getElementById('temas');
  const archivoUl = document.getElementById('archivo');

  const params = new URLSearchParams(location.search);
  let tema = params.get('tema') || '';
  input.value = params.get('q') || '';

  const fechaDe = p => p.published_at || p.date || p.created_at || '';
  const anioDe = p => String(fechaDe(p)).slice(0, 4) || 'sin fecha';
  const temasDe = p => (p.tags || []).map(t => typeof t === 'string' ? t : t.name).filter(Boolean);
  const extracto = p => p.excerpt || p.summary || p.description || '';
  const minutos = p => p.reading_time || (p.word_count ? Math.max(1, Math.round(p.word_count / 200)) : null);

  let todos = [];

  function sinTildes(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  }

  function entrada(p) {
    const href = `escrito.html?slug=${encodeURIComponent(p.slug)}`;
    const min = minutos(p);
    const temas = temasDe(p);
    return `
      <article class="entrada entrada--grande">
        <div class="entrada__meta"><time datetime="${esc(fechaDe(p))}">${esc(fechaCorta(fechaDe(p)))}</time>${min ? `<br>${esc(min)} min` : ''}</div>
        <div class="entrada__cuerpo">
          <h3><a href="${href}">${esc(p.title)}</a></h3>
          ${extracto(p) ? `<p>${esc(extracto(p))}</p>` : ''}
          ${temas.length ? `<div class="temas">${temas.map(t => `#<a href="?tema=${encodeURIComponent(t)}">${esc(t)}</a>`).join(' ')}</div>` : ''}
        </div>
      </article>`;
  }

  function pintar() {
    const q = sinTildes(input.value.trim());
    const visibles = todos.filter(p =>
      (!tema || temasDe(p).includes(tema)) &&
      (!q || sinTildes(p.title + ' ' + extracto(p) + ' ' + temasDe(p).join(' ')).includes(q)));

    const avisos = [];
    if (tema) avisos.push(`tema <strong>#${esc(tema)}</strong>`);
    if (q) avisos.push(`búsqueda <strong>“${esc(input.value.trim())}”</strong>`);
    filtroActivo.hidden = !avisos.length;
    filtroActivo.innerHTML = avisos.length
      ? `Mostrando ${visibles.length} por ${avisos.join(' y ')}. <a href="escritos.html">ver todos</a>` : '';

    let anio = null;
    const partes = [];
    for (const p of visibles) {
      const a = anioDe(p);
      if (a !== anio) { anio = a; partes.push(`<h2 class="h-mes" id="anio-${esc(a)}">${esc(a)}</h2>`); }
      partes.push(entrada(p));
    }
    cont.innerHTML = partes.join('');
    estado.textContent = visibles.length ? '' : (todos.length ? 'Nada por aquí con ese filtro.' : '');
  }

  function lateral() {
    const conteo = new Map();
    todos.forEach(p => temasDe(p).forEach(t => conteo.set(t, (conteo.get(t) || 0) + 1)));
    temasUl.innerHTML = [...conteo].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([t, n]) => `<li><a href="?tema=${encodeURIComponent(t)}">${esc(t)}</a><span>${n}</span></li>`).join('')
      || '<li>todavía sin temas</li>';

    const anios = new Map();
    todos.forEach(p => anios.set(anioDe(p), (anios.get(anioDe(p)) || 0) + 1));
    archivoUl.innerHTML = [...anios].map(([a, n]) =>
      `<li><a href="escritos.html#anio-${esc(a)}">${esc(a)}</a> (${n})</li>`).join('');
  }

  form.addEventListener('submit', e => {
    e.preventDefault();
    const url = new URL(location.href);
    if (input.value.trim()) url.searchParams.set('q', input.value.trim()); else url.searchParams.delete('q');
    history.replaceState(null, '', url);
    pintar();
  });
  input.addEventListener('input', pintar);

  api(`${RUTAS.escritos}?limit=200`)
    .then(d => {
      todos = lista(d).sort((a, b) => String(fechaDe(b)).localeCompare(String(fechaDe(a))));
      if (!todos.length) { estado.textContent = 'Todavía no hay escritos publicados.'; return; }
      lateral();
      pintar();
      if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
    })
    .catch(() => {
      estado.innerHTML = `No se pudieron cargar los escritos. Mientras tanto, están en <a href="${window.JFM.BLOG_ANTIGUO}">el blog</a>.`;
    });
})();
