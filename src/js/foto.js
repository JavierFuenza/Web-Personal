// Detalle de una foto. El slug viaja en el query string (foto.html?slug=<slug>);
// el mismo archivo sirve cualquier foto pidiendo su JSON a la API.

const detalle = document.getElementById('detalle');
const slug = new URLSearchParams(location.search).get('slug');

// "Volver atras" usa el historial si lo hay; si no, a la galeria.
document.getElementById('volver').addEventListener('click', e => {
  e.preventDefault();
  if (history.length > 1) history.back();
  else location.href = 'galeria.html';
});

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// Una fila de metadato, solo si hay valor.
function meta(etiqueta, valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  return `<div class="meta-row"><span class="meta-k">${esc(etiqueta)}</span>
    <span class="meta-v">${esc(valor)}</span></div>`;
}

function render(f) {
  const dims = (f.width && f.height) ? `${f.width} x ${f.height}` : '';
  const tags = (f.tags && f.tags.length)
    ? f.tags.map(t => `<span class="tag">${esc(t)}</span>`).join(' ') : '';

  detalle.innerHTML = `
    <div class="foto-detalle-img">
      <img src="${esc(f.url)}" alt="${esc(f.title)}">
    </div>
    <div class="foto-detalle-info">
      <h1>${esc(f.title || 'Sin titulo')}</h1>
      ${f.description ? `<p class="desc">${esc(f.description)}</p>` : ''}
      ${meta('Fecha', f.taken_at)}
      ${meta('Tipo', f.is_analog ? 'Analogica' : 'Digital')}
      ${meta('Camara', f.camera_model)}
      ${meta('Pelicula', f.film_stock)}
      ${meta('Dimensiones', dims)}
      ${meta('Album', f.album_name)}
      ${tags ? `<div class="meta-row"><span class="meta-k">Tags</span>
        <span class="meta-v tags">${tags}</span></div>` : ''}
    </div>`;
}

if (!slug) {
  detalle.innerHTML = '<p>Falta el identificador de la foto.</p>';
} else {
  fetch(`${API_BASE}/api/entries/by-slug/${encodeURIComponent(slug)}`)
    .then(res => {
      if (res.status === 404) throw new Error('notfound');
      if (!res.ok) throw new Error('error');
      return res.json();
    })
    .then(render)
    .catch(err => {
      detalle.innerHTML = err.message === 'notfound'
        ? '<p>Esta foto no existe o no esta publicada.</p>'
        : '<p>No se pudo cargar la foto.</p>';
    });
}
