// Punto de enganche del anuncio diario (modal que ofrece ver un anuncio con
// recompensa de Google Ad Manager). Lo implementa su propio hilo de trabajo;
// este archivo se carga en todas las paginas y hoy no hace nada.
//
// Contrato sugerido:
//   - Montar el modal como hijo de <body> (no hay contenedor previo).
//   - Mostrarlo como maximo una vez al dia (localStorage 'jfm:anuncio:ultimo').
//   - No mostrarlo en escrito.html mientras se lee, ni si prefers-reduced-motion
//     o navigator.doNotTrack === '1' piden lo contrario (decision del hilo).
//   - Usar las clases de css/brutal.css (.caja, .btn, .btn-borde, .btn-acento).
//
// window.JFM.anuncio = { mostrar() { ... } }
