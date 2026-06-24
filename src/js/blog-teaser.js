// Teaser de las ultimas entradas del blog en la portada. Cada titulo lleva al
// post en blog.javierfuenzam.com. Falla en silencio (no rompe la pagina).

const BLOG_URL = "https://blog.javierfuenzam.com";

function escBlog(s) {
  return String(s ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

fetch(`${API_BASE}/api/posts?limit=4`)
  .then(res => res.json())
  .then(posts => {
    const cont = document.getElementById("blog-teaser");
    if (!cont) return;
    const items = posts.map(p => `
      <li><a href="${BLOG_URL}/${encodeURIComponent(p.slug)}">${escBlog(p.title)}</a></li>
    `).join("");
    cont.innerHTML = `<ul>${items}</ul>
      <a href="${BLOG_URL}"><strong>VER BLOG</strong></a>`;
  })
  .catch(() => {
    const cont = document.getElementById("blog-teaser");
    if (cont) cont.innerHTML = `<a href="${BLOG_URL}"><strong>VER BLOG</strong></a>`;
  });
