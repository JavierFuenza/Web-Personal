// Pagina /ahora: si la seccion se edito en el CMS (pestaña «página»), sus
// datos reemplazan al texto escrito en ahora.html, que queda de respaldo.
//
// Cada seccion es {titulo, texto}. Una sola linea se muestra como parrafo y
// varias como lista. Una linea que empieza con [algo] lleva un sello
// ("[en curso] Esta página."); [idea] usa el sello punteado.

(function () {
  'use strict';
  const { esc, formato, fechaLarga, textosSitio } = window.JFM;

  const SELLO = /^\[([^\]]{1,30})\]\s*(.*)$/;

  function seccion({ titulo, texto }) {
    const lineas = String(texto || '').split('\n').map(l => l.trim()).filter(Boolean);
    const conSello = lineas.some(l => SELLO.test(l));
    let cuerpo;
    if (conSello) {
      cuerpo = '<ul class="proyectos">' + lineas.map(l => {
        const m = l.match(SELLO);
        if (!m) return `<li>${formato(l)}</li>`;
        const idea = m[1].trim().toLowerCase() === 'idea' ? ' sello--idea' : '';
        return `<li><span class="sello${idea}">${esc(m[1].trim())}</span>${formato(m[2])}</li>`;
      }).join('') + '</ul>';
    } else if (lineas.length > 1) {
      cuerpo = '<ul>' + lineas.map(l => `<li>${formato(l)}</li>`).join('') + '</ul>';
    } else {
      cuerpo = `<p>${formato(lineas[0] || '')}</p>`;
    }
    return `<section class="fila-ahora"><h2>${esc(titulo)}</h2>${cuerpo}</section>`;
  }

  textosSitio().then(t => {
    const a = t.ahora;
    if (!a) return;
    const $ = sel => document.querySelector(`[data-sitio="${sel}"]`);
    if (a.bajada) $('ahora-bajada').innerHTML = formato(a.bajada);
    if (a.secciones && a.secciones.length) $('ahora-secciones').innerHTML = a.secciones.map(seccion).join('');
    if (a.updated_at) {
      const caja = $('ahora-fecha');
      const time = caja.querySelector('time');
      time.dateTime = a.updated_at.slice(0, 10);
      time.textContent = fechaLarga(a.updated_at.slice(0, 10));
      caja.hidden = false;
    }
  });
})();
