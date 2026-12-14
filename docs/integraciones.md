# Puntos de conexión del sitio (v3 brutalista)

El sitio es HTML/CSS/JS estático en `src/`, sin build. Todo habla con el Worker
en `API_BASE` (`src/js/config.js`) y todas las rutas están en
`window.JFM.RUTAS` (`src/js/comun.js`). Si una ruta cambia, se cambia solo ahí.

## Rutas que ya usa el sitio (existen hoy)

| Ruta | Página | Campos que se leen |
|---|---|---|
| `GET /api/albums` | fotos, álbum | `id`, `name`, `count`, `cover_url`; opcionales `camera_model`, `film_stock`, `taken_at`, `created_at` |
| `GET /api/photos?album&tags&camera_model&film_stock&is_analog&date_from&date_to&limit&offset` | portada, fotos, álbum, foto | `slug`, `url`, `title`; opcionales `album_id`, `album_name`, `created_at` (agrupa la bitácora por día) |
| `GET /api/photos/random` | fotos ("una al azar") | `slug` |
| `GET /api/photos/filters?album` | fotos, álbum | `tags[{name,count}]`, `camera_models`, `film_stocks`, `is_analog`, `dates{min,max}` |
| `GET /api/entries/by-slug/:slug` | foto | `title`, `url`, `description`, `taken_at`, `camera_model`, `film_stock`, `is_analog`, `width`, `height`, `album_id`, `album_name`, `tags`; opcional `original_url` |
| `GET /api/entries/by-slug/:slug` (escrito) | escrito | `title`, `body` (markdown), `published_at`, `description`, `tags` |
| `GET /api/posts?limit` | portada, escritos, escrito | `slug`, `title`; opcionales `published_at`, `excerpt`, `tags`, `reading_time` |

## Rutas que el sitio ya llama pero faltan en el Worker

Mientras no existan, cada página muestra un aviso amable o cae a lo anterior.

- **Libro de visitas** (`src/js/visitas.js`):
  - `GET /api/guestbook?page=N&limit=20` → `{ items: [{ id, name, website, website_label, message, reply, created_at }], page, pages, total }`, solo firmas aprobadas, de la más nueva a la más antigua. Cada firma tiene ancla `#firma-{id}`.
  - `POST /api/guestbook` ← `{ name, website, message, human, company }`. `human` es la respuesta a "tres más cuatro"; `company` es la trampa y va vacía. Responde `{ ok, message }`; con error 400/429 `{ ok: false, error: 'name'|'website'|'message'|'human'|'rate_limit', message }` y el sitio muestra `message` y enfoca el campo.
  - Si el GET responde 404 (la ruta aún no existe), la página esconde el formulario e incrusta el libro de atabook; con otros errores, lo enlaza.
- **Newsletter** (`src/js/comun.js`): abierto con `NEWSLETTER_ABIERTO = true` en `src/js/config.js` (en `false` los formularios muestran "abren pronto"); cualquier `<form data-newsletter>` hace
  `POST /api/newsletter/subscribe` ← `{ email, company }` (trampa vacía) → `{ ok, message }`;
  el sitio muestra `message`.
- La lista AHORA de la portada sale de la página `/ahora` (`GET /api/site`, bloque `ahora`): la primera
  línea de cada sección, sin sello, y «· y N más» si la sección tiene varias. `GET /api/ahora` ya no se usa.
- `GET /api/site` → `{ perfil, fijado, me_gusta, sitios, otras_paginas, ahora }`, cada bloque con su
  `updated_at`: los textos fijos que se editan en la pestaña «página» de la app del CMS. Los marcan
  atributos `data-sitio` en `index.html` y `ahora.html`; los aplican `js/portada.js` y `js/ahora.js`.
  Un bloque que no viene (nunca guardado, o API caída) deja el texto del HTML.

## Formato de los textos

`JFM.formato` (`src/js/comun.js`) es el formato en línea de todo el sitio: escritos, notas, descripciones
de fotos y los textos de la pestaña «página». Escapa todo antes y aparta código y enlaces mientras aplica
el énfasis, así que un `_` o `*` dentro de una URL no la rompe.

| Escribes | Sale |
| --- | --- |
| `**negrita**` | **negrita** |
| `*cursiva*` o `_cursiva_` | *cursiva* |
| `~~tachado~~` | ~~tachado~~ |
| `==resaltado==` | resaltado (`<mark>`) |
| `` `código` `` | `código` |
| `[texto](https://…)` | enlace (solo http/https) |
| `![alt](https://…)` | imagen, solo en escritos |

Los escritos además aceptan bloques de Markdown (`##` subtítulos, listas, citas, código, `---`) en
`src/js/escrito.js`. El conversor va línea por línea, como mistune en el blog antiguo: un subtítulo o una lista
se reconocen aunque no haya una línea en blanco antes, y cada línea de texto es un párrafo. La lista corta de «ahora», títulos y el libro de visitas son texto plano.
- `GET /api/notes?limit&offset` → `[{ id, body, url, width, height, published_at }]`: notas cortas de la bitácora
  de la portada (pestaña "— Notas"), pensadas para publicarse desde la app. Cada nota tiene ancla
  `#nota-{id}` en la portada.
- `feed.xml` (RSS): no existe todavía. Los enlaces "RSS" se quitaron hasta que exista; al crearlo, volver a enlazarlo en la portada, escritos.html y escrito.html.

## Anuncio diario (Google Ad Manager)

`src/js/anuncio.js` se carga al final de todas las páginas y hoy está vacío.
Ahí va el modal; debe montarse como hijo de `<body>` y usar las clases de
`src/css/brutal.css`.

## App para publicar (PWA)

No vive en este sitio: está en el host del CMS, en `/app/`, con su propio
manifest y detrás de Access. Este sitio no enlaza ningún manifest.

## Página /ahora

Se edita en el CMS (app › «página» › PÁGINA /AHORA): bajada y secciones
`{titulo, texto}`. Una línea es un párrafo y varias son una lista; `[en curso] …`
o `[idea] …` al inicio de una línea pone un sello. `js/ahora.js` reemplaza el
contenido de `[data-sitio="ahora-secciones"]` y muestra la fecha de
"actualizado". Lo escrito en `src/ahora.html` queda de respaldo.

## Enlaces que usa el correo del newsletter

Escritos: `/escrito.html?slug={slug}` · fotos: `/foto.html?slug=` · álbumes:
`/album.html?album=` · libro de visitas: `/visitas.html` · notas: `/#nota-{id}`.

## Caché de JS y CSS

Desde el 14-12-2026 la zona usa «Browser Cache TTL: Respect Existing Headers», así que Pages manda JS, CSS y
HTML con `max-age=0, must-revalidate`: el navegador pregunta cada vez si hay versión nueva y los cambios se
ven al recargar. Los HTML piden los archivos con `?v=20261214b`; ese valor ya no hace falta subirlo al
cambiar un JS o CSS.

Si alguna vez la zona vuelve a un TTL fijo (antes era de 4 horas), los navegadores se quedarían con la
versión vieja hasta que venza. En ese caso hay que subir el `?v=` en todos los `src/*.html`:

    sed -i 's/?v=20261214b/?v=NUEVO/g' src/*.html
