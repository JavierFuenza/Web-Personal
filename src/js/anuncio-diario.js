// Modal diario que ofrece ver un anuncio recompensado (Google Ad Manager,
// GPT rewarded para web). Se pregunta una sola vez al dia, se responda lo que
// se responda. El script de Google (gpt.js) solo se carga si la persona dice
// que si: quien dice que no, o cierra el modal, no recibe nada de Google.
//
// Estados (igual que el diseño): pregunta -> anuncio -> gracias
//                                                    -> sinanuncio
// Requiere config.js (REWARDED_AD_UNIT) cargado antes.

(function () {
  const CLAVE = "anuncio-diario:ultimo";
  const BLOQUE_PRUEBA = "/22639388115/rewarded_web_example"; // ejemplo de Google
  const ESPERA_MAX_MS = 10000; // si el anuncio no llega en este tiempo, no hay
  const RETRASO_MS = 1500; // deja ver la pagina antes de preguntar

  const prueba = new URLSearchParams(location.search).get("anuncio") === "prueba";
  const bloque = prueba ? BLOQUE_PRUEBA : (typeof REWARDED_AD_UNIT === "string" ? REWARDED_AD_UNIT : "");

  if (!bloque) return;
  if (typeof HTMLDialogElement !== "function") return; // navegador muy viejo

  // Fecha local (no UTC) para que "una vez al dia" siga el dia de quien visita.
  function hoy() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function yaPreguntado() {
    try { return localStorage.getItem(CLAVE) === hoy(); } catch { return true; }
  }

  function marcarPreguntado() {
    try { localStorage.setItem(CLAVE, hoy()); } catch { /* modo privado */ }
  }

  if (!prueba && yaPreguntado()) return;

  const PANTALLAS = {
    pregunta: `
      <div class="ad-cabecera">
        <h2 id="anuncio-titulo">¿Me ayudas a mantener la página<span>?</span></h2>
        <button type="button" class="ad-cerrar" data-accion="cerrar" aria-label="cerrar">×</button>
      </div>
      <p>Esta página no tiene publicidad. Si quieres, puedes ver un anuncio corto: lo que paga ayuda a cubrir el dominio y el servidor.</p>
      <p class="ad-nota">Te lo pregunto una sola vez al día, digas lo que digas.</p>
      <div class="ad-acciones">
        <button type="button" class="ad-si" data-accion="si">sí, ver un anuncio</button>
        <button type="button" data-accion="cerrar">no, gracias</button>
      </div>`,
    gracias: `
      <div class="ad-cabecera">
        <h2 id="anuncio-titulo">Gracias por ayudar<span>_</span></h2>
        <button type="button" class="ad-cerrar" data-accion="cerrar" aria-label="cerrar">×</button>
      </div>
      <p>De verdad. No te vuelvo a preguntar hasta mañana.</p>
      <div class="ad-acciones">
        <button type="button" data-accion="cerrar">volver a la página</button>
      </div>`,
    sinanuncio: `
      <div class="ad-cabecera">
        <h2 id="anuncio-titulo">Ahora no hay anuncios disponibles</h2>
        <button type="button" class="ad-cerrar" data-accion="cerrar" aria-label="cerrar">×</button>
      </div>
      <p>Pasa a veces. Gracias igual por querer ayudar. No te vuelvo a preguntar hasta mañana.</p>
      <div class="ad-acciones">
        <button type="button" data-accion="cerrar">volver a la página</button>
      </div>`,
  };

  const dialogo = document.createElement("dialog");
  dialogo.id = "anuncio-diario";
  dialogo.setAttribute("aria-labelledby", "anuncio-titulo");
  document.body.appendChild(dialogo);

  let estado = null;
  let abortar = null; // cancela un pedido de anuncio en curso

  function mostrar(nombre) {
    estado = nombre;
    dialogo.innerHTML = PANTALLAS[nombre];
    if (!dialogo.open) dialogo.showModal();
    // Foco en la accion principal, no en la X.
    const principal = dialogo.querySelector(".ad-acciones button");
    if (principal) principal.focus();
  }

  function cerrar() {
    estado = null;
    if (dialogo.open) dialogo.close();
  }

  dialogo.addEventListener("click", (e) => {
    const accion = e.target.closest("[data-accion]")?.dataset.accion;
    if (accion === "cerrar") { abortar?.(); cerrar(); }
    if (accion === "si" && estado === "pregunta") pedirAnuncio();
  });

  // Esc cierra el dialogo; si habia un anuncio cargando, ya no se muestra.
  dialogo.addEventListener("cancel", () => { abortar?.(); estado = null; });

  // --- Google Publisher Tag -------------------------------------------------

  function cargarGPT() {
    return new Promise((resolve, reject) => {
      window.googletag = window.googletag || { cmd: [] };
      if (document.querySelector("script[data-gpt]")) return resolve();
      const s = document.createElement("script");
      s.src = "https://securepubads.g.doubleclick.net/tag/js/gpt.js";
      s.async = true;
      s.crossOrigin = "anonymous";
      s.dataset.gpt = "";
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("gpt.js no cargo (bloqueador?)"));
      document.head.appendChild(s);
    });
  }

  function pedirAnuncio() {
    const si = dialogo.querySelector('[data-accion="si"]');
    if (si) { si.disabled = true; si.textContent = "cargando anuncio…"; }

    let terminado = false;
    let slot = null;

    function sinAnuncio() {
      if (terminado) return;
      terminado = true;
      abortar = null;
      clearTimeout(reloj);
      if (slot) googletag.destroySlots([slot]);
      mostrar("sinanuncio");
    }

    const reloj = setTimeout(sinAnuncio, ESPERA_MAX_MS);

    abortar = () => {
      abortar = null;
      if (terminado) return;
      terminado = true;
      clearTimeout(reloj);
      if (slot) googletag.destroySlots([slot]);
    };

    cargarGPT().catch(sinAnuncio);

    googletag.cmd.push(() => {
      if (terminado) return; // cerraron el modal antes de que cargara gpt.js
      // Devuelve null si la pagina o el dispositivo no admiten anuncios
      // recompensados (Google los limita a paginas optimizadas para movil
      // sin zoom).
      slot = googletag.defineOutOfPageSlot(bloque, googletag.enums.OutOfPageFormat.REWARDED);
      if (!slot) return sinAnuncio();
      slot.addService(googletag.pubads());

      const pubads = googletag.pubads();

      pubads.addEventListener("rewardedSlotReady", (e) => {
        if (e.slot !== slot || terminado) return;
        clearTimeout(reloj);
        abortar = null;
        // La persona ya acepto en nuestro modal: lo cerramos y Google muestra
        // el anuncio a pantalla completa.
        cerrar();
        e.makeRewardedVisible();
      });

      pubads.addEventListener("slotRenderEnded", (e) => {
        if (e.slot === slot && e.isEmpty) sinAnuncio();
      });

      pubads.addEventListener("rewardedSlotGranted", (e) => {
        if (e.slot !== slot) return;
        // Aqui no se entrega nada: la "recompensa" es el agradecimiento.
        // Si algun dia se quiere contar cuantas veces ayudaron, este es el
        // lugar para avisar a la API.
      });

      pubads.addEventListener("rewardedSlotClosed", (e) => {
        if (e.slot !== slot) return;
        terminado = true;
        googletag.destroySlots([slot]);
        mostrar("gracias");
      });

      googletag.enableServices();
      googletag.display(slot);
    });
  }

  // --- Arranque -------------------------------------------------------------

  setTimeout(() => {
    marcarPreguntado(); // una vez al dia, responda lo que responda
    mostrar("pregunta");
  }, RETRASO_MS);
})();
