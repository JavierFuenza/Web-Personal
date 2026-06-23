// Tira de fotos al azar en la portada. Cada una lleva a su detalle por slug.

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

fetch(`${API_BASE}/api/photos/random`)
  .then(res => res.json())
  .then(data => {
    const galeria = document.getElementById('galeria-index');
    galeria.innerHTML = data.map(f => `
      <a href="foto.html?slug=${encodeURIComponent(f.slug)}">
        <img src="${esc(f.url)}" alt="${esc(f.title)}" class="foto-galeria">
      </a>
    `).join('');
  })
  .catch(() => {
    // si la API falla, no rompemos el resto de la página
    const galeria = document.getElementById('galeria-index');
    if (galeria) galeria.innerHTML = '';
  });
