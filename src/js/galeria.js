// Galeria = grilla de albumes. Trae los albumes de la API (incluye los
// virtuales "Todas" y "Sin album") y cada tile lleva a album.html?album=<id>.

const albumesDiv = document.getElementById('albumes');

// Escapa texto para insertarlo seguro en HTML.
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

function tileAlbum(a) {
  const href = `album.html?album=${encodeURIComponent(a.id)}`;
  const cover = a.cover_url
    ? `<img src="${esc(a.cover_url)}" alt="${esc(a.name)}" class="album-cover">`
    : `<div class="album-cover album-cover--vacio"></div>`;
  return `
    <a class="album-tile" href="${href}">
      ${cover}
      <div class="album-caption">
        <strong>${esc(a.name)}</strong>
        <span class="album-count">${esc(a.count)} fotos</span>
      </div>
    </a>`;
}

fetch(`${API_BASE}/api/albums`)
  .then(res => res.json())
  .then(albumes => {
    albumesDiv.innerHTML = albumes.map(tileAlbum).join('');
  })
  .catch(() => {
    albumesDiv.innerHTML = '<p>No se pudieron cargar los albumes.</p>';
  });
