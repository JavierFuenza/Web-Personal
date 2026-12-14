// Portada: la bitacora. Mezcla escritos, fotos y notas cortas por fecha,
// agrupados por mes, con pestanas para filtrar. Sin scroll infinito: muestra
// lo reciente y el resto vive en /escritos y /fotos.

(function () {
  'use strict';
  const { RUTAS, api, lista, esc, urlSegura, fechaCorta, fechaMedia, mesAnio, formato, parrafos, textosSitio } = window.JFM;

  const cont = document.getElementById('bitacora');
  const estado = document.getElementById('bitacora-estado');
  const saltar = document.getElementById('saltar-a');
  const pestanas = document.querySelectorAll('.pestana');

  const fechaDe = o => o.published_at || o.date || o.created_at || o.uploaded_at || o.taken_at || null;
  const extracto = p => p.excerpt || p.summary || p.description || '';

  // --- construir items ------------------------------------------------------

  function itemsEscritos(posts) {
    return posts.map(p => ({ tipo: 'escrito', fecha: fechaDe(p), datos: p }));
  }

  // Las fotos se agrupan por dia de subida: "N fotos nuevas en <album>".
  function itemsFotos(fotos) {
    const grupos = new Map();
    for (const f of fotos) {
      const fecha = fechaDe(f);
      const clave = (fecha ? String(fecha).slice(0, 10) : 'sin-fecha') + '|' + (f.album_name || '');
      if (!grupos.has(clave)) grupos.set(clave, { tipo: 'fotos', fecha, datos: [] });
      grupos.get(clave).datos.push(f);
    }
    return [...grupos.values()];
  }

  function itemsNotas(notas) {
    return notas.map(n => ({ tipo: 'nota', fecha: fechaDe(n), datos: n }));
  }

  // --- render ---------------------------------------------------------------

  function htmlEscrito(p) {
    const href = `escrito.html?slug=${encodeURIComponent(p.slug)}`;
    return `
      <article class="entrada" data-tipo="escrito">
        <div class="entrada__meta"><time>${esc(fechaCorta(fechaDe(p)))}</time><br>§ escrito</div>
        <div class="entrada__cuerpo">
          <h4><a href="${href}">${esc(p.title)}</a></h4>
          ${extracto(p) ? `<p>${esc(extracto(p))}</p>` : ''}
        </div>
      </article>`;
  }

  function htmlFotos(grupo) {
    const fotos = grupo.datos;
    const fecha = esc(fechaCorta(grupo.fecha));
    const link = f => `foto.html?slug=${encodeURIComponent(f.slug)}`;
    if (fotos.length === 1) {
      const f = fotos[0];
      return `
        <article class="entrada" data-tipo="fotos">
          <div class="entrada__meta"><time>${fecha}</time><br>▣ foto</div>
          <figure class="entrada__cuerpo">
            <a href="${link(f)}"><img src="${esc(urlSegura(f.url))}" alt="${esc(f.title)}" loading="lazy"></a>
            <figcaption>${esc(f.title)}.</figcaption>
          </figure>
        </article>`;
    }
    const album = fotos[0].album_name;
    const albumId = fotos[0].album_id;
    const hrefAlbum = `album.html?album=${encodeURIComponent(albumId ?? 'all')}`;
    const donde = album ? ` en <a href="${hrefAlbum}">${esc(album)}</a>` : '';
    return `
      <article class="entrada" data-tipo="fotos">
        <div class="entrada__meta"><time>${fecha}</time><br>▣ fotos</div>
        <div class="entrada__cuerpo">
          <p style="margin: 0 0 12px">${fotos.length} fotos nuevas${donde}. <a href="${hrefAlbum}">ver todas →</a></p>
          <div class="grilla grilla-4">
            ${fotos.slice(0, 4).map(f => `<a href="${link(f)}"><img src="${esc(urlSegura(f.url))}" alt="${esc(f.title)}" loading="lazy"></a>`).join('')}
          </div>
        </div>
      </article>`;
  }

  function htmlNota(n) {
    return `
      <article class="entrada" data-tipo="nota"${n.id != null ? ` id="nota-${esc(n.id)}"` : ''}>
        <div class="entrada__meta"><time>${esc(fechaCorta(fechaDe(n)))}</time><br>— nota</div>
        <div class="entrada__cuerpo">
          <p class="entrada__nota" style="white-space: pre-line">${formato(n.body || n.text || n.content)}</p>
          ${urlSegura(n.url) ? `<img src="${esc(urlSegura(n.url))}" alt="" loading="lazy" style="display: block; width: 100%; max-width: 620px; height: auto; margin-top: 12px; border: 2px solid #000"${n.width && n.height ? ` width="${esc(n.width)}" height="${esc(n.height)}"` : ''}>` : ''}
        </div>
      </article>`;
  }

  const RENDER = { escrito: htmlEscrito, nota: htmlNota };

  function render(items) {
    items.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
    let mesActual = null;
    const meses = [];
    const partes = [];
    for (const it of items) {
      const mes = mesAnio(it.fecha) || 'SIN FECHA';
      if (mes !== mesActual) {
        mesActual = mes;
        const id = 'mes-' + mes.toLowerCase().replace(/\s+/g, '-');
        meses.push({ id, mes });
        partes.push(`<h3 class="h-mes" id="${id}">${esc(mes)}</h3>`);
      }
      partes.push(it.tipo === 'fotos' ? htmlFotos(it) : RENDER[it.tipo](it.datos));
    }
    cont.innerHTML = partes.join('');

    saltar.innerHTML = meses.slice(0, 6).map(m =>
      `<li><a href="#${m.id}">${esc(m.mes.toLowerCase())}</a></li>`).join('') +
      '<li><a href="escritos.html">archivo completo</a></li>';
  }

  // Oculta las entradas que no son del filtro, y los meses que quedan vacios.
  function filtrar(tipo) {
    pestanas.forEach(b => b.setAttribute('aria-selected', String(b.dataset.filtro === tipo)));
    let mes = null, visibles = 0;
    const cerrarMes = () => { if (mes) mes.hidden = visibles === 0; };
    for (const el of cont.children) {
      if (el.classList.contains('h-mes')) { cerrarMes(); mes = el; visibles = 0; continue; }
      const ver = tipo === 'todo' || el.dataset.tipo === tipo;
      el.hidden = !ver;
      if (ver) visibles++;
    }
    cerrarMes();
  }

  pestanas.forEach(b => b.addEventListener('click', () => filtrar(b.dataset.filtro)));

  // AHORA corto: la primera linea de cada seccion de la pagina /ahora, tal como
  // se edita en la app del CMS (pestaña «página»). Sin datos, queda el HTML.
  const SELLO = /^\[[^\]]{1,30}\]\s*/;
  textosSitio().then(t => {
    const a = t.ahora;
    const items = ((a && a.secciones) || []).map(sec => {
      const lineas = String(sec.texto || '').split('\n').map(l => l.trim().replace(SELLO, '')).filter(Boolean);
      if (!lineas.length) return '';
      const mas = lineas.length > 1 ? ` <span class="ahora-corto__mas">· y ${lineas.length - 1} más</span>` : '';
      return `<li><strong>${esc(String(sec.titulo || '').toLowerCase())}</strong> — ${formato(lineas[0])}${mas}</li>`;
    }).filter(Boolean);
    if (!items.length) return;
    document.querySelector('.ahora-corto ul').innerHTML = items.join('');
    if (a.updated_at) document.querySelector('[data-ahora-fecha]').textContent = `actualizado ${fechaMedia(a.updated_at)}`;
  });

  // Textos fijos editados en el CMS (pestaña «página»). Lo que no venga se
  // queda como esta escrito en index.html.
  const enlaces = items => (items || [])
    .map(i => ({ texto: i.texto, url: urlSegura(i.url) })).filter(i => i.url)
    .map(i => `<li><a href="${esc(i.url)}" rel="noopener">${esc(i.texto || i.url)}</a></li>`).join('');

  textosSitio().then(t => {
    const $ = sel => document.querySelector(`[data-sitio="${sel}"]`);
    const p = t.perfil || {};
    if (p.nombre) $('nombre').textContent = p.nombre;
    if (p.alias) $('alias').textContent = p.alias;
    if (p.descripcion) $('descripcion').innerHTML = formato(p.descripcion);

    const f = t.fijado;
    if (f) {
      $('fijado').hidden = !f.visible || !f.titulo;
      if (f.titulo) $('fijado-titulo').innerHTML = formato(f.titulo);
      if (f.texto) $('fijado-texto').innerHTML = parrafos(f.texto);
    }

    if (t.me_gusta && t.me_gusta.texto) $('me-gusta').innerHTML = formato(t.me_gusta.texto);

    if (t.sitios) {
      const html = enlaces(t.sitios.items);
      $('sitios').querySelector('ul').innerHTML = html;
      $('sitios').hidden = !html;
    }
    if (t.otras_paginas) {
      const html = enlaces(t.otras_paginas.items);
      $('otras-paginas').innerHTML = html;
      $('otras-paginas').closest('section').hidden = !html;
    }
  });

  // --- datos ----------------------------------------------------------------

  const pedir = ruta => api(ruta).then(d => lista(d)).catch(() => null);

  Promise.all([
    pedir(`${RUTAS.escritos}?limit=10`),
    pedir(`${RUTAS.fotos}?album=all&limit=24&offset=0`),
    pedir(`${RUTAS.notas}?limit=10&offset=0`), // las publica la app (vacio hasta el deploy)
  ]).then(([posts, fotos, notas]) => {
    const items = [
      ...itemsEscritos(posts || []),
      ...itemsFotos(fotos || []),
      ...itemsNotas(notas || []),
    ];
    if (!items.length) {
      estado.textContent = 'No se pudo cargar la bitácora. Intenta recargar en un rato.';
      return;
    }
    estado.textContent = '';
    render(items);
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();

    if (posts && posts.length) {
      document.getElementById('leer-ultimo').href = `escrito.html?slug=${encodeURIComponent(posts[0].slug)}`;
    }
  });
})();
