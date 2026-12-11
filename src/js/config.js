// Base de la API publica (Cloudflare Worker). Unica fuente de verdad para
// todas las paginas que consumen datos. Cargar antes que los demas scripts.
const API_BASE = "https://api.javierfuenzam.com";

// Anuncio recompensado diario (Google Ad Manager, GPT rewarded para web).
// Ruta del bloque de anuncios: "/<codigo de red>/<bloque>". Vacio = el modal
// no aparece. Para probar sin bloque propio, abre la pagina con ?anuncio=prueba
// (usa el bloque de ejemplo de Google y muestra el modal aunque ya se haya
// preguntado hoy).
const REWARDED_AD_UNIT = "";
