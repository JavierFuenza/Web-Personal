// Libro de visitas propio (reemplaza el iframe de atabook).
// Contrato con el Worker (lo implementa el hilo del backend del libro):
//   GET  /api/guestbook?page=N&limit=20 -> { items: [{ id, name, website,
//          website_label, message, reply, created_at }], page, pages, total }
//   POST /api/guestbook <- { name, website, message, human, company }
//          -> { ok: true, message } | 400/429 { ok: false, error, message }
//   human = respuesta a "tres mas cuatro"; company = trampa, va vacia.
// Ver docs/integraciones.md.

(function () {
  'use strict';
  const { RUTAS, api, postJSON, lista, esc, urlSegura, fechaMedia, mensaje } = window.JFM;
  const $ = id => document.getElementById(id);

  const ATABOOK = 'https://javierfuenzam.atabook.org/';
  let pagina = Number(new URLSearchParams(location.search).get('pagina')) || 1;

  // --- lista -----------------------------------------------------------------

  function dominio(u) {
    try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
  }

  function firma(e) {
    const web = urlSegura(e.website);
    const sitio = web ? ` · <a href="${esc(web)}" rel="nofollow ugc noopener">${esc(e.website_label || dominio(web))}</a>` : '';
    return `
      <article class="firma" id="firma-${esc(e.id)}">
        <div class="firma__cab"><span><strong>${esc(e.name)}</strong>${sitio}</span><time datetime="${esc(e.created_at)}">${esc(fechaMedia(e.created_at))}</time></div>
        <p class="firma__msg">${esc(e.message)}</p>
        ${e.reply ? `<div class="firma__resp"><strong>Javier responde:</strong> ${esc(e.reply)}</div>` : ''}
      </article>`;
  }

  function cargar() {
    api(`${RUTAS.libroVisitas}?page=${pagina}&limit=20`).then(d => {
      const firmas = lista(d, 'entries');
      const paginas = (d && d.pages) || 1;
      $('lista-firmas').innerHTML = firmas.map(firma).join('');
      $('firmas-estado').textContent = firmas.length ? '' : 'Todavía nadie firma. ¡Sé la primera persona!';

      $('paginas').hidden = paginas <= 1;
      $('pag-num').textContent = `página ${pagina} de ${paginas}`;
      $('pag-ant').hidden = pagina >= paginas;
      $('pag-sig').hidden = pagina <= 1;
      $('pag-ant').href = `?pagina=${pagina + 1}`;
      $('pag-sig').href = `?pagina=${pagina - 1}`;
    }).catch(err => {
      // Mientras la API no tenga /api/guestbook, se sigue usando el libro de
      // atabook: se esconde el formulario propio y se incrusta el anterior.
      if (err.status === 404) return usarAtabook();
      $('firmas-estado').innerHTML = `Las firmas no cargaron. Las antiguas siguen en <a href="${ATABOOK}" rel="noopener">el libro anterior</a>.`;
    });
  }

  function usarAtabook() {
    $('firmar').hidden = true;
    $('firmas-estado').textContent = '';
    $('lista-firmas').innerHTML =
      `<iframe src="${ATABOOK}" title="Libro de visitas" class="libro-atabook" loading="lazy"></iframe>`;
    document.querySelector('.firmas__cab span').textContent = '';
  }

  // --- firmar ------------------------------------------------------------------

  const form = $('firmar');
  const salida = $('firmar-msg');
  const texto = $('mensaje');
  texto.addEventListener('input', () => { $('contador').textContent = texto.value.length; });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const datos = Object.fromEntries(new FormData(form));
    datos.name = (datos.name || '').trim();
    datos.message = (datos.message || '').trim();
    datos.website = (datos.website || '').trim();

    if (!datos.name) { mensaje(salida, 'Falta tu nombre.', 'error'); return $('nombre').focus(); }
    if (!datos.message) { mensaje(salida, 'Falta el mensaje.', 'error'); return texto.focus(); }
    if (datos.website && !urlSegura(datos.website)) { mensaje(salida, 'La página web tiene que empezar con https://', 'error'); return $('sitio').focus(); }
    if (String(datos.human).trim() !== '7') { mensaje(salida, 'Revisa la suma: tres más cuatro.', 'error'); return $('humano').focus(); }

    const boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    mensaje(salida, 'Enviando…');
    try {
      const r = await postJSON(RUTAS.libroVisitas, datos);
      form.reset();
      $('contador').textContent = '0';
      mensaje(salida, (r && r.message) || '¡Gracias por firmar! Tu mensaje aparece apenas lo lea.', 'ok');
    } catch (err) {
      const campo = { name: 'nombre', website: 'sitio', message: 'mensaje', human: 'humano' }[err.datos && err.datos.error];
      if (campo) $(campo).focus();
      if (err.datos && err.datos.message) return mensaje(salida, err.datos.message, 'error');
      mensaje(salida, err.status === 429
        ? 'Demasiadas firmas seguidas. Intenta en un rato.'
        : (err.status === 404 ? 'El libro nuevo todavía no está abierto. Vuelve pronto.' : 'No se pudo enviar. Intenta de nuevo en un rato.'), 'error');
    } finally {
      boton.disabled = false;
    }
  });

  cargar();
})();
