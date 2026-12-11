// Fotos: albumes reales como bloques grandes, los virtuales ("Todas" y
// "Sin album") como accesos, ultimas subidas y nube de etiquetas.

(function () {
  'use strict';
  const { RUTAS, api, lista, esc, urlSegura, fechaMedia } = window.JFM;
  const $ = id => document.getElementById(id);

  const VIRTUALES = { all: 'todo lo que he subido, en orden', none: 'fotos sueltas, digitales o de paso' };
  const plural = (n, s, p) => `${n} ${n === 1 ? s : p}`;

  function bloqueAlbum(a, fotos) {
    const href = `album.html?album=${encodeURIComponent(a.id)}`;
    const imgs = fotos.length ? fotos : (a.cover_url ? [{ url: a.cover_url, title: a.name }] : []);
    const tira = imgs.slice(0, 6).map(f => `<img src="${esc(urlSegura(f.url))}" alt="" loading="lazy">`).join('');
    const datos = [plural(a.count ?? 0, 'foto', 'fotos')];
    if (a.camera_model) datos.push(a.camera_model);
    if (a.film_stock) datos.push(`película: ${a.film_stock}`);
    if (a.taken_at || a.date) datos.push(`tomadas el ${fechaMedia(a.taken_at || a.date)}`);
    if (a.created_at) datos.push(`subidas el ${fechaMedia(a.created_at)}`);
    return `
      <a class="album-destacado" href="${href}">
        ${tira ? `<div class="tira">${tira}</div>` : ''}
        <div class="album-destacado__pie">
          <div>
            <div class="album-destacado__titulo">${esc(a.name)}</div>
            <div class="album-destacado__datos">${esc(datos.join(' · '))}</div>
          </div>
          <span style="font-weight: 700">abrir álbum →</span>
        </div>
      </a>`;
  }

  function accesoVirtual(a) {
    return `
      <a href="album.html?album=${encodeURIComponent(a.id)}">
        <span><strong>${esc(a.name)}</strong><br><small>${esc(VIRTUALES[a.id] || '')}</small></span>
        <span>${esc(plural(a.count ?? 0, 'foto', 'fotos'))} →</span>
      </a>`;
  }

  const primerasFotos = id => api(`${RUTAS.fotos}?album=${encodeURIComponent(id)}&limit=6&offset=0`)
    .then(d => lista(d)).catch(() => []);

  api(RUTAS.albumes).then(async d => {
    const albumes = lista(d);
    const reales = albumes.filter(a => !(String(a.id) in VIRTUALES));
    const virtuales = albumes.filter(a => String(a.id) in VIRTUALES && (a.count ?? 0) > 0);

    const tiras = await Promise.all(reales.map(a => primerasFotos(a.id)));
    $('albumes').innerHTML = reales.map((a, i) => bloqueAlbum(a, tiras[i])).join('');
    if (virtuales.length) {
      $('albumes-virtuales').innerHTML = virtuales.map(accesoVirtual).join('');
      $('albumes-virtuales').hidden = false;
      if (!reales.length) $('albumes-virtuales').style.borderTop = '2px solid #000';
    }
    $('albumes-estado').textContent = albumes.length ? '' : 'Todavía no hay álbumes.';

    const todas = albumes.find(a => String(a.id) === 'all');
    if (todas) {
      $('total-texto').textContent = plural(todas.count ?? 0, 'foto', 'fotos') + ', ordenadas';
      $('ver-todas').textContent = `ver todas (${todas.count ?? 0})`;
    }
  }).catch(() => {
    $('albumes-estado').textContent = 'No se pudieron cargar los álbumes.';
  });

  api(`${RUTAS.fotos}?album=all&limit=8&offset=0`).then(d => {
    $('ultimas').innerHTML = lista(d).map(f => `
      <figure>
        <a href="foto.html?slug=${encodeURIComponent(f.slug)}"><img src="${esc(urlSegura(f.url))}" alt="${esc(f.title)}" loading="lazy"></a>
        <figcaption>${esc(f.title)}</figcaption>
      </figure>`).join('');
  }).catch(() => {});

  // "una al azar": pide una foto al azar y lleva a su detalle.
  $('al-azar').addEventListener('click', e => {
    e.preventDefault();
    api(RUTAS.fotosAlAzar).then(d => {
      const f = lista(d)[0] || d;
      location.href = f && f.slug ? `foto.html?slug=${encodeURIComponent(f.slug)}` : 'album.html?album=all';
    }).catch(() => { location.href = 'album.html?album=all'; });
  });

  api(`${RUTAS.filtrosFotos}?album=all`).then(f => {
    const tags = (f.tags || []).slice().sort((a, b) => b.count - a.count);
    const top = tags.slice(0, 9), resto = tags.slice(9);
    const link = t => `album.html?album=all&tag=${encodeURIComponent(t.name)}`;
    $('etiquetas').innerHTML = top.map(t =>
      `<li><a href="${link(t)}">${esc(t.name)}</a><span>${esc(t.count)}</span></li>`).join('') +
      (resto.length ? `<li class="extra">y además: ${resto.map(t => `<a href="${link(t)}">${esc(t.name)}</a>`).join(', ')}</li>` : '');
  }).catch(() => { $('etiquetas').innerHTML = '<li>no se pudieron cargar</li>'; });
})();
