// Fotos de un album + filtros (todas las facetas de la API) + scroll infinito.
// album.html?album=<id>  (id puede ser entero, "all" o "none").

const PARAMS = new URLSearchParams(location.search);
const ALBUM = PARAMS.get('album') || 'all';
const LIMIT = 24;

const galeria = document.getElementById('galeria');
const form = document.getElementById('filtros-form');
const sentinel = document.getElementById('sentinel');
const estado = document.getElementById('estado');
const titulo = document.getElementById('album-titulo');

let offset = 0;
let hasMore = true;
let loading = false;

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// --- titulo del album (busca el nombre en /api/albums) ----------------------

fetch(`${API_BASE}/api/albums`)
  .then(r => r.json())
  .then(albumes => {
    const a = albumes.find(x => String(x.id) === String(ALBUM));
    if (a) titulo.textContent = a.name.toUpperCase();
  })
  .catch(() => {});

// --- construccion de los filtros a partir de las facetas --------------------

function opcionesSelect(nombre, etiqueta, valores) {
  if (!valores || valores.length === 0) return '';
  const opts = valores.map(v =>
    `<option value="${esc(v)}">${esc(v)}</option>`).join('');
  return `
    <label class="filtro">
      <span>${esc(etiqueta)}</span>
      <select name="${nombre}" class="filtros">
        <option value="">Todos</option>
        ${opts}
      </select>
    </label>`;
}

function buildFiltros(facets) {
  const partes = [];

  // Tags: checkboxes (multi-seleccion).
  if (facets.tags && facets.tags.length) {
    const checks = facets.tags.map(t => `
      <label class="tag-check">
        <input type="checkbox" name="tag" value="${esc(t.name)}">
        ${esc(t.name)} <span class="album-count">(${esc(t.count)})</span>
      </label>`).join('');
    partes.push(`<fieldset class="filtro filtro--tags">
      <legend>Tags</legend>${checks}</fieldset>`);
  }

  partes.push(opcionesSelect('camera_model', 'Camara', facets.camera_models));
  partes.push(opcionesSelect('film_stock', 'Pelicula', facets.film_stocks));

  // Analogica / digital (solo si la faceta tiene ambos valores).
  if (facets.is_analog && facets.is_analog.length > 1) {
    partes.push(`
      <label class="filtro">
        <span>Tipo</span>
        <select name="is_analog" class="filtros">
          <option value="">Todas</option>
          <option value="1">Analogica</option>
          <option value="0">Digital</option>
        </select>
      </label>`);
  }

  // Rango de fechas, acotado por el min/max disponible.
  const dmin = facets.dates && facets.dates.min ? facets.dates.min.slice(0, 10) : '';
  const dmax = facets.dates && facets.dates.max ? facets.dates.max.slice(0, 10) : '';
  if (dmin || dmax) {
    partes.push(`
      <label class="filtro">
        <span>Desde</span>
        <input type="date" name="date_from" class="filtros" min="${dmin}" max="${dmax}">
      </label>
      <label class="filtro">
        <span>Hasta</span>
        <input type="date" name="date_to" class="filtros" min="${dmin}" max="${dmax}">
      </label>`);
  }

  form.innerHTML = partes.join('');
  // Cualquier cambio re-filtra desde cero.
  form.addEventListener('change', resetAndLoad);
}

// --- lectura de los filtros activos -> query --------------------------------

function buildQuery() {
  const q = new URLSearchParams();
  q.set('album', ALBUM);

  const data = new FormData(form);
  const tags = data.getAll('tag').filter(Boolean);
  if (tags.length) q.set('tags', tags.join(','));

  for (const k of ['camera_model', 'film_stock', 'is_analog', 'date_from', 'date_to']) {
    const v = (data.get(k) || '').trim();
    if (v) q.set(k, v);
  }

  q.set('limit', LIMIT);
  q.set('offset', offset);
  return q.toString();
}

// --- render -----------------------------------------------------------------

function celda(f) {
  const href = `foto.html?slug=${encodeURIComponent(f.slug)}`;
  return `
    <a href="${href}" class="foto-link">
      <img src="${esc(f.url)}" alt="${esc(f.title)}" class="foto-galeria">
    </a>`;
}

async function loadPage() {
  if (loading || !hasMore) return;
  loading = true;
  estado.textContent = 'Cargando...';
  try {
    const res = await fetch(`${API_BASE}/api/photos?${buildQuery()}`);
    const fotos = await res.json();
    galeria.insertAdjacentHTML('beforeend', fotos.map(celda).join(''));
    offset += fotos.length;
    hasMore = fotos.length === LIMIT;
    estado.textContent = hasMore ? '' : (offset === 0 ? 'No hay fotos.' : '');
  } catch {
    estado.textContent = 'Error al cargar las fotos.';
    hasMore = false;
  } finally {
    loading = false;
  }
}

function resetAndLoad() {
  offset = 0;
  hasMore = true;
  galeria.innerHTML = '';
  loadPage();
}

// --- scroll infinito --------------------------------------------------------

new IntersectionObserver(entries => {
  if (entries.some(e => e.isIntersecting)) loadPage();
}).observe(sentinel);

// --- arranque ---------------------------------------------------------------

fetch(`${API_BASE}/api/photos/filters?album=${encodeURIComponent(ALBUM)}`)
  .then(r => r.json())
  .then(facets => {
    buildFiltros(facets);
    resetAndLoad();
  })
  .catch(() => {
    estado.textContent = 'No se pudieron cargar los filtros.';
    resetAndLoad();
  });
