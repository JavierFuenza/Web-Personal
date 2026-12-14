// Lectura de un escrito: escrito.html?slug=<slug>
// El cuerpo puede venir como HTML (html / content_html) o como Markdown
// (markdown / content / body). El HTML se limpia con una lista blanca; el
// Markdown se convierte con un conversor minimo (titulos, enfasis, enlaces,
// imagenes, listas, citas y codigo).

(function () {
  'use strict';
  const { RUTAS, BLOG_ANTIGUO, api, lista, esc, urlSegura, fechaLarga, formato } = window.JFM;

  const slug = new URLSearchParams(location.search).get('slug');
  const $ = id => document.getElementById(id);

  // --- HTML seguro ----------------------------------------------------------

  const ETIQUETAS = new Set(['P', 'BR', 'H2', 'H3', 'H4', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'DEL', 'MARK', 'A', 'UL',
    'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'IMG', 'FIGURE', 'FIGCAPTION', 'HR', 'SPAN', 'SUP', 'SUB']);
  const ATRIBUTOS = { A: ['href', 'title'], IMG: ['src', 'alt', 'width', 'height', 'title'] };

  function limpiarHTML(html) {
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const raiz = doc.body.firstChild;
    (function limpiar(nodo) {
      for (const hijo of [...nodo.childNodes]) {
        if (hijo.nodeType === 3) continue;
        if (hijo.nodeType !== 1) { hijo.remove(); continue; }
        let el = hijo;
        if (el.tagName === 'H1') { // un solo h1 por pagina: el titulo
          const h2 = doc.createElement('h2');
          h2.append(...el.childNodes); el.replaceWith(h2); el = h2;
        }
        if (!ETIQUETAS.has(el.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM'].includes(el.tagName)) el.remove();
          else { limpiar(el); el.replaceWith(...el.childNodes); }
          continue;
        }
        const permitidos = ATRIBUTOS[el.tagName] || [];
        for (const at of [...el.attributes]) {
          if (!permitidos.includes(at.name)) el.removeAttribute(at.name);
        }
        for (const at of ['href', 'src']) {
          if (el.hasAttribute(at)) {
            const u = urlSegura(el.getAttribute(at));
            if (u) el.setAttribute(at, u); else el.removeAttribute(at);
          }
        }
        if (el.tagName === 'IMG') el.setAttribute('loading', 'lazy');
        limpiar(el);
      }
    })(raiz);
    return raiz.innerHTML;
  }

  // --- Markdown minimo ------------------------------------------------------

  // Formato en linea comun a todo el sitio (comun.js), con imagenes.
  const enLinea = t => formato(t, { imagenes: true });

  // Conversor de Markdown linea por linea (como lo hacia mistune en el blog
  // antiguo): un subtitulo, una lista, una cita o un separador se reconocen
  // aunque no tengan una linea en blanco antes. Cada linea de texto es su
  // propio parrafo, porque asi se escribe desde el telefono.
  const RE = {
    cerco: /^```/,
    titulo: /^(#{1,6})\s+(.+?)\s*#*$/,
    raya: /^(?:-{3,}|\*{3,}|_{3,})$/,
    vineta: /^[-*+]\s+/,
    numero: /^(\d+)[.)]\s+/,
    cita: /^>\s?/,
  };

  function markdown(md) {
    const lineas = String(md).replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    // Junta las lineas seguidas que cumplen `re` (sin cortar en lineas vacias).
    const juntar = re => {
      const grupo = [];
      while (i < lineas.length && re.test(lineas[i].trim())) grupo.push(lineas[i++].trim());
      return grupo;
    };
    while (i < lineas.length) {
      const t = lineas[i].trim();
      if (!t) { i++; continue; }
      if (RE.cerco.test(t)) {
        const codigo = [];
        i++;
        while (i < lineas.length && !RE.cerco.test(lineas[i].trim())) codigo.push(lineas[i++]);
        i++; // cierre
        out.push(`<pre><code>${esc(codigo.join('\n'))}</code></pre>`);
        continue;
      }
      const h = t.match(RE.titulo);
      if (h) {
        const n = Math.min(4, Math.max(2, h[1].length));
        out.push(`<h${n}>${enLinea(h[2])}</h${n}>`);
        i++;
        continue;
      }
      if (RE.raya.test(t)) { out.push('<hr>'); i++; continue; }
      if (RE.vineta.test(t)) {
        out.push(`<ul>${juntar(RE.vineta).map(l => `<li>${enLinea(l.replace(RE.vineta, ''))}</li>`).join('')}</ul>`);
        continue;
      }
      const num = t.match(RE.numero);
      if (num) {
        const desde = Number(num[1]);
        out.push(`<ol${desde !== 1 ? ` start="${desde}"` : ''}>${juntar(RE.numero).map(l => `<li>${enLinea(l.replace(RE.numero, ''))}</li>`).join('')}</ol>`);
        continue;
      }
      if (RE.cita.test(t)) {
        out.push(`<blockquote>${juntar(RE.cita).map(l => `<p>${enLinea(l.replace(RE.cita, ''))}</p>`).join('')}</blockquote>`);
        continue;
      }
      out.push(`<p>${enLinea(t)}</p>`);
      i++;
    }
    return out.join('\n');
  }

  function cuerpoHTML(p) {
    if (p.html || p.content_html) return limpiarHTML(p.html || p.content_html);
    const texto = p.markdown || p.content || p.body || '';
    return /^\s*</.test(texto) ? limpiarHTML(texto) : markdown(texto);
  }

  // --- render ---------------------------------------------------------------

  const fechaDe = p => p.published_at || p.date || p.created_at || '';
  const temasDe = p => (p.tags || []).map(t => typeof t === 'string' ? t : t.name).filter(Boolean);

  function render(p) {
    document.title = `${p.title} — Javier Fuenzalida`;
    $('titulo').innerHTML = `${esc(p.title)}<span class="cursor">_</span>`;
    $('miga-titulo').textContent = String(p.title).toLowerCase();
    $('cuerpo').innerHTML = cuerpoHTML(p);

    const palabras = $('cuerpo').textContent.trim().split(/\s+/).filter(Boolean).length;
    const meta = [];
    if (fechaDe(p)) meta.push(`<time datetime="${esc(fechaDe(p))}">${esc(fechaLarga(fechaDe(p)))}</time>`);
    if (palabras > 30) meta.push(`${palabras} palabras`, `unos ${Math.max(1, Math.round(palabras / 200))} min de lectura`);
    meta.push('por Javier');
    $('meta').innerHTML = meta.join(' · ');

    // Indice desde los h2 del cuerpo.
    const h2s = [...$('cuerpo').querySelectorAll('h2')];
    if (h2s.length > 1) {
      h2s.forEach((h, i) => { h.id = h.id || `seccion-${i + 1}`; });
      $('indice').querySelector('ol').innerHTML = h2s.map(h =>
        `<li><a href="#${h.id}">${esc(h.textContent)}</a></li>`).join('');
      $('indice').hidden = false;
    }

    const temas = temasDe(p);
    if (temas.length) {
      $('temas-escrito').querySelector('div').innerHTML = temas.map(t =>
        `#<a href="escritos.html?tema=${encodeURIComponent(t)}">${esc(t)}</a>`).join(' ');
      $('temas-escrito').hidden = false;
    }

    $('responder-correo').href = `mailto:javierfuenzam@gmail.com?subject=${encodeURIComponent('Sobre: ' + p.title)}`;
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  }

  // Anterior / siguiente segun la lista completa.
  function vecinos() {
    api(`${RUTAS.escritos}?limit=200`).then(d => {
      const todos = lista(d).sort((a, b) => String(fechaDe(a)).localeCompare(String(fechaDe(b))));
      const i = todos.findIndex(x => x.slug === slug);
      if (i < 0) return;
      const ant = todos[i - 1], sig = todos[i + 1];
      const link = (p, flecha) => `<a href="escrito.html?slug=${encodeURIComponent(p.slug)}">${flecha === '←' ? '← ' : ''}${esc(p.title)}${flecha === '→' ? ' →' : ''}</a>`;
      $('anterior').innerHTML = ant ? link(ant, '←') : '← este es el primero';
      $('siguiente').innerHTML = sig ? link(sig, '→') : 'el próximo está en proceso →';
    }).catch(() => {});
  }

  function error(msg) {
    $('titulo').innerHTML = `${esc(msg)}<span class="cursor">_</span>`;
    $('miga-titulo').textContent = '—';
    $('cuerpo').innerHTML = slug
      ? `<p>Puedes intentar leerlo en <a href="${BLOG_ANTIGUO}/${encodeURIComponent(slug)}">el blog</a> o volver a <a href="escritos.html">todos los escritos</a>.</p>`
      : `<p>Vuelve a <a href="escritos.html">todos los escritos</a>.</p>`;
  }

  if (!slug) { error('Falta el escrito'); return; }

  api(RUTAS.escritoPorSlug(slug))
    .then(p => { render(p.post || p); vecinos(); })
    .catch(err => error(err.status === 404 ? 'Este escrito no existe' : 'No se pudo cargar el escrito'));
})();
