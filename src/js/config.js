// Base de la API publica (Cloudflare Worker). Unica fuente de verdad para
// todas las paginas que consumen datos. Cargar antes que los demas scripts.
const API_BASE = "https://api.javierfuenzam.com";

// Newsletter: en false, los formularios de suscripcion se reemplazan por un
// aviso de "abren pronto". Pasar a true cuando exista
// POST /api/newsletter/subscribe en el Worker.
const NEWSLETTER_ABIERTO = false;
