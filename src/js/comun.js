// Utilidades compartidas por todas las paginas. Cargar despues de config.js.
// Expone window.JFM para que los demas scripts (y las integraciones futuras:
// newsletter, libro de visitas, app de publicar, anuncio diario) usen lo mismo.

(function () {
  'use strict';

  // Todas las rutas de la API en un solo lugar. Si el Worker cambia una ruta,
  // se cambia aqui y nada mas. Ver docs/integraciones.md.
  const RUTAS = {
    albumes: '/api/albums',
    fotos: '/api/photos',
    fotosAlAzar: '/api/photos/random',
    filtrosFotos: '/api/photos/filters',
    fotoPorSlug: slug => `/api/entries/by-slug/${encodeURIComponent(slug)}`,
    escritos: '/api/posts',
    escritoPorSlug: slug => `/api/entries/by-slug/${encodeURIComponent(slug)}`,
    notas: '/api/notes',
    ahora: '/api/ahora',
    textosSitio: '/api/site',
    libroVisitas: '/api/guestbook',
    suscribir: '/api/newsletter/subscribe',
  };

  const BLOG_ANTIGUO = 'https://blog.javierfuenzam.com';

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  // Solo deja pasar enlaces http(s); cualquier otra cosa se descarta.
  function urlSegura(u) {
    // Vacío no es una URL: new URL('', location.href) daría la página misma, y una
    // nota sin foto terminaba con una <img> rota (Safari la muestra con un «?»).
    if (u == null || String(u).trim() === '') return '';
    try {
      const url = new URL(String(u || ''), location.href);
      return (url.protocol === 'http:' || url.protocol === 'https:') ? url.href : '';
    } catch { return ''; }
  }

  function aFecha(v) {
    if (!v) return null;
    const d = new Date(String(v).length === 10 ? v + 'T12:00:00' : v);
    return isNaN(d) ? null : d;
  }

  // "03 jul"
  function fechaCorta(v) {
    const d = aFecha(v);
    if (!d) return '';
    return d.toLocaleDateString('es-CL', { day: '2-digit', month: 'short' }).replace('.', '');
  }

  // "19 may 2023"
  function fechaMedia(v) {
    const d = aFecha(v);
    if (!d) return '';
    return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '');
  }

  // "3 de julio de 2026"
  function fechaLarga(v) {
    const d = aFecha(v);
    if (!d) return '';
    return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric' });
  }

  // "JULIO 2026"
  function mesAnio(v) {
    const d = aFecha(v);
    if (!d) return '';
    return d.toLocaleDateString('es-CL', { month: 'long', year: 'numeric' }).replace(' de ', ' ').toUpperCase();
  }

  // fetch a la API con tiempo maximo; devuelve JSON o lanza Error con .status.
  async function api(ruta, opciones = {}) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), opciones.timeout || 10000);
    try {
      const res = await fetch(API_BASE + ruta, { ...opciones, signal: ctrl.signal });
      const tipo = res.headers.get('content-type') || '';
      const datos = tipo.includes('application/json') ? await res.json() : null;
      if (!res.ok) {
        const err = new Error((datos && (datos.error || datos.message)) || `HTTP ${res.status}`);
        err.status = res.status;
        err.datos = datos;
        throw err;
      }
      return datos;
    } finally {
      clearTimeout(t);
    }
  }

  function postJSON(ruta, cuerpo) {
    return api(ruta, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
  }

  // La API a veces devuelve un arreglo y a veces {items: [...]}; aceptamos ambos.
  function lista(datos, ...claves) {
    if (Array.isArray(datos)) return datos;
    for (const k of ['items', 'results', 'data', ...claves]) {
      if (datos && Array.isArray(datos[k])) return datos[k];
    }
    return [];
  }

  function mensaje(el, texto, tipo) {
    if (!el) return;
    el.textContent = texto || '';
    if (tipo) el.dataset.tipo = tipo; else delete el.dataset.tipo;
  }

  // --- newsletter ---------------------------------------------------------
  // Cualquier <form data-newsletter> con un input[type=email] se conecta solo.
  // El hilo del newsletter (Cloudflare Email Service) implementa el endpoint
  // POST /api/newsletter/subscribe { email, company } -> { ok, message }.
  // company es un campo trampa para bots y va vacio.

  function conectarNewsletter(form) {
    const input = form.querySelector('input[type="email"]');
    const boton = form.querySelector('button[type="submit"]');
    const salida = form.parentElement.querySelector('[data-newsletter-mensaje]');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const email = (input.value || '').trim();
      if (!input.checkValidity() || !email) {
        mensaje(salida, 'Revisa el correo, parece que falta algo.', 'error');
        input.focus();
        return;
      }
      if (boton) boton.disabled = true;
      mensaje(salida, 'Enviando…');
      try {
        const r = await postJSON(RUTAS.suscribir, { email, company: '' });
        form.reset();
        mensaje(salida, (r && r.message) || 'Listo. Revisa tu correo para confirmar la suscripción.', 'ok');
      } catch (err) {
        if (err.datos && err.datos.message) return mensaje(salida, err.datos.message, 'error');
        mensaje(salida, err.status === 404
          ? 'Las suscripciones todavía no están abiertas. Vuelve pronto.'
          : 'No se pudo suscribir ahora. Intenta de nuevo en un rato.', 'error');
      } finally {
        if (boton) boton.disabled = false;
      }
    });
  }

  function newsletterCerrado(form) {
    form.hidden = true;
    const caja = form.parentElement;
    caja.querySelectorAll('.ayuda').forEach(el => { el.hidden = true; });
    mensaje(caja.querySelector('[data-newsletter-mensaje]'), 'Las suscripciones por correo abren pronto.');
  }

  const abierto = typeof NEWSLETTER_ABIERTO === 'undefined' || NEWSLETTER_ABIERTO;
  document.querySelectorAll('form[data-newsletter]').forEach(abierto ? conectarNewsletter : newsletterCerrado);

  // Modo claro/oscuro. Sin elección guardada sigue al sistema; el botón de la
  // barra elige el contrario del que se ve. Si lo elegido coincide con el
  // sistema, se borra la elección y la página vuelve a seguir al sistema.
  const oscuroSistema = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : { matches: false };
  const raiz = document.documentElement;
  document.querySelectorAll('.nav__tema').forEach(b => b.addEventListener('click', () => {
    const actual = raiz.dataset.tema || (oscuroSistema.matches ? 'oscuro' : 'claro');
    const nuevo = actual === 'oscuro' ? 'claro' : 'oscuro';
    const sistema = oscuroSistema.matches ? 'oscuro' : 'claro';
    try {
      if (nuevo === sistema) localStorage.removeItem('jfm:tema');
      else localStorage.setItem('jfm:tema', nuevo);
    } catch {}
    if (nuevo === sistema) delete raiz.dataset.tema;
    else raiz.dataset.tema = nuevo;
  }));

  // Ano del pie.
  document.querySelectorAll('[data-anio]').forEach(el => { el.textContent = new Date().getFullYear(); });

  // --- formato en linea ---------------------------------------------------------
  // El mismo en todo el sitio: escritos, notas, descripciones de fotos y los
  // textos de la pestaña «página» de la app del CMS.
  //   **negrita**   *cursiva* o _cursiva_   ~~tachado~~   ==resaltado==
  //   `codigo`      [texto](https://...)    ![alt](https://...) solo con imagenes: true
  // Todo se escapa antes. Codigo, enlaces e imagenes se apartan mientras se
  // aplica el enfasis, para que un _ o un * dentro de una URL no la rompa.
  function enfasis(s) {
    return s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>')
      .replace(/==(.+?)==/g, '<mark>$1</mark>')
      .replace(/(^|[^*\w])\*([^*\s](?:[^*]*?[^*\s])?)\*(?![*\w])/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_([^_\s](?:[^_]*?[^_\s])?)_(?!\w)/g, '$1<em>$2</em>');
  }

  function formato(texto, { imagenes = false } = {}) {
    const apartados = [];
    const apartar = html => `\u0000${apartados.push(html) - 1}\u0000`;
    const url = u => urlSegura(u.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"'));
    const s = esc(String(texto ?? '').replace(/\u0000/g, ''))
      .replace(/`([^`]+)`/g, (m, c) => apartar(`<code>${c}</code>`))
      .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, u) => {
        const v = url(u);
        return imagenes && v ? apartar(`<img src="${esc(v)}" alt="${alt}" loading="lazy">`) : alt;
      })
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
        const v = url(u);
        return v ? apartar(`<a href="${esc(v)}" rel="noopener">${enfasis(t)}</a>`) : t;
      });
    return enfasis(s).replace(/\u0000(\d+)\u0000/g, (m, i) => apartados[i]);
  }

  // El mismo texto sin marcas, para atributos (alt, title).
  function sinFormato(texto) {
    const d = document.createElement('div');
    d.innerHTML = formato(texto);
    return d.textContent;
  }

  // Parrafos separados por una linea en blanco.
  function parrafos(texto) {
    return String(texto || '').split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
      .map(p => `<p>${formato(p).replace(/\n/g, '<br>')}</p>`).join('');
  }

  // GET /api/site una sola vez por pagina. Un bloque que falta (o la API caida)
  // deja el texto escrito en el HTML.
  let textos = null;
  function textosSitio() {
    if (!textos) textos = api(RUTAS.textosSitio, { timeout: 6000 }).then(d => d || {}).catch(() => ({}));
    return textos;
  }

  window.JFM = {
    RUTAS, BLOG_ANTIGUO,
    esc, urlSegura, fechaCorta, fechaMedia, fechaLarga, mesAnio,
    api, postJSON, lista, mensaje,
    formato, sinFormato, parrafos, textosSitio,
  };
})();
