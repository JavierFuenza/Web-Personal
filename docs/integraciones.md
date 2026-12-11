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
| `GET /api/posts?limit` | portada, escritos, escrito | `slug`, `title`; opcionales `published_at`, `excerpt`, `tags`, `reading_time` |

## Rutas que el sitio ya llama pero faltan en el Worker

Mientras no existan, cada página muestra un aviso amable o cae a lo anterior.

- `GET /api/posts/:slug` → el escrito con su cuerpo en `html`/`content_html`
  (se limpia con lista blanca) o `markdown`/`content`/`body`. Si falla, el
  escrito enlaza a `blog.javierfuenzam.com/<slug>`.
- **Libro de visitas** (`src/js/visitas.js`):
  - `GET /api/guestbook?page=N` → `{ entries: [{ name, website, message, created_at, reply }], page, pages }`, solo firmas aprobadas, de la más nueva a la más antigua.
  - `POST /api/guestbook` ← `{ name, website, message, captcha, url_extra }`. `captcha` debe ser `7`; `url_extra` es un campo trampa y debe venir vacío. Responde 201 y la firma queda pendiente de moderación; 429 si hay demasiadas seguidas.
  - Si el GET falla, la página enlaza al libro antiguo de atabook.
- **Newsletter** (`src/js/comun.js`): cualquier `<form data-newsletter>` hace
  `POST /api/newsletter/subscribe` ← `{ email, origen }`. Mensajes: 2xx "revisa
  tu correo para confirmar", 404 "todavía no están abiertas", otro error genérico.
- `GET /api/notes?limit` → `[{ text, created_at }]`: notas cortas de la bitácora
  de la portada (pestaña "— Notas"), pensadas para publicarse desde la app.
- `feed.xml` (RSS): los enlaces "RSS" apuntan a `/feed.xml`, que aún no existe.

## Anuncio diario (Google Ad Manager)

`src/js/anuncio.js` se carga al final de todas las páginas y hoy está vacío.
Ahí va el modal; debe montarse como hijo de `<body>` y usar las clases de
`src/css/brutal.css`.

## App para publicar (PWA)

Cada página tiene en `<head>` un comentario donde va
`<link rel="manifest" href="/manifest.webmanifest">`. El service worker se
registra desde `comun.js` o desde un script propio de la app.

## Página /ahora

`src/ahora.html` es contenido estático: se edita a mano. La fecha de
"actualizado" está oculta (`hidden`) hasta que se ponga una real.
