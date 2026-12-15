// Pruebas de seguridad del sitio estatico (javierfuenzam.com), en Chromium real.
//
// Cada pagina de src/ se abre con Playwright; las peticiones a la API se
// responden con datos maliciosos (XSS en firmas del libro de visitas, escritos,
// fotos, notas y textos del CMS) y se revisa que:
//   - no se ejecute nada (alert/confirm/prompt y window.__xss quedan en cero),
//   - el DOM no tenga atributos on*=, URLs javascript:/data:/vbscript:, ni
//     <script>/<iframe>/<object>/<embed>/<base>/<form> nuevos,
//   - la pagina pinte el contenido malicioso como texto (la prueba no es vacia).
//
// Los identificadores (WEB-01, ...) son los de docs/seguridad.md. Las pruebas con
// `pendiente(...)` describen lo que TODAVIA NO existe: hoy fallan y quedan como
// TODO; cuando se arregla el hallazgo pasan y la prueba falla pidiendo cambiar
// `pendiente(...)` por `test(...)`. La meta es cero TODO.
//
//   cd tests && npm install && npx playwright install chromium && npm test
//   (en un entorno con Playwright global basta: node --test tests/)

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(RAIZ, 'src');
const SITIO = 'https://javierfuenzam.test';
const API = 'https://api.javierfuenzam.com';
const MEDIA = 'https://media.javierfuenzam.com';

function pendiente(ident, nombre, fn) {
  test(`${nombre} [${ident} pendiente]`, async t => {
    try {
      await fn(t);
    } catch (e) {
      t.todo(`${ident} (docs/seguridad.md) sigue abierto: ${e.message.split('\n')[0]}`);
      return;
    }
    throw new Error(`${ident} parece arreglado: cambia pendiente('${ident}', ...) por test(...)`);
  });
}

// --- datos maliciosos ------------------------------------------------------------

const X = '"><img src=x onerror=alert(1)><script>alert(1)</script>\'><svg onload=alert(1)>';
const JS = 'javascript:alert(1)';
const MD = [
  `## ${X}`,
  `Texto con [enlace](${JS}) y [otro](JaVaScRiPt:alert(1)) y ![img](${JS}) y [d](data:text/html,<script>alert(1)</script>)`,
  `- lista ${X}`,
  `> cita ${X}`,
  '```', `</code></pre>${X}`, '```',
  `**neg${X}** _cur_ \`${X}\` ==res${X}== [**${X}**](https://ok.example/"onmouseover="alert(1))`,
].join('\n');
const PAYLOADS_HTML = [
  '<h1>titulo</h1><p>parrafo</p>',
  '<img src=x onerror=alert(1)>',
  '<svg><style><img src=x onerror=alert(1)></style></svg>',
  '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>',
  '<a href="javascript:alert(1)">a</a><a href=" &#14;javascript:alert(1)">b</a><a href="&#106;avascript:alert(1)">c</a>',
  '<form><button formaction=javascript:alert(1)>x</button></form>',
  '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
  '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></p></noscript>',
  '<noscript><a title="</noscript><img src=x onerror=alert(1)>">n</a></noscript>',
  '<xmp><img src=x onerror=alert(1)></xmp><template><img src=x onerror=alert(1)></template>',
  '<object data="javascript:alert(1)"></object><embed src="javascript:alert(1)">',
  '<details open ontoggle=alert(1)>d</details><p style="background:url(javascript:alert(1))">s</p>',
  '<a href="data:text/html,<script>alert(1)</script>">d</a><base href="javascript:alert(1)//">',
  '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">',
  '<img src="https://ok.example/a.jpg" srcset="javascript:alert(1)">',
  '<!--<img src=x onerror=alert(1)>--><svg><a href="javascript:alert(1)"><text>s</text></a></svg>',
  '<svg><script>alert(1)</script></svg><style>@import "javascript:alert(1)"</style>',
  '<svg><style>&lt;img src=x onerror=alert(1)&gt;</style></svg><title><img src=x onerror=alert(1)></title>',
  '<a href="https://ok.example" onclick="alert(1)" style="x" id="cuerpo" name="JFM">ok</a>',
];
const HTML_SUCIO = PAYLOADS_HTML.join('\n');
const HTML_LIMPIO = '<h1>titulo</h1><p>parrafo <a href="https://ok.example/" onclick="alert(1)">enlace</a></p>' +
  '<img src="https://ok.example/a.jpg" onerror="alert(1)" alt="a"><ul><li>uno</li></ul>';

const POST = { id: 1, slug: X, title: X, excerpt: X, tags: [X], published_at: X, reading_time: X };
const FOTO = { id: 1, slug: X, url: JS, title: X, description: `${X} [x](${JS})`, album_id: X, album_name: X,
  created_at: '2026-01-01', taken_at: X, camera_model: X, film_stock: X, is_analog: X, width: X, height: X,
  tags: [X], original_url: JS };

function datosMaliciosos(pathname) {
  if (pathname === '/api/guestbook') return { items: [
    { id: X, name: X, website: JS, website_label: X, message: X, reply: X, created_at: X },
    { id: 2, name: 'b', website: 'https://ok.example/"onmouseover="alert(1)', website_label: X, message: 'm',
      reply: null, created_at: '2026-01-01' },
  ], page: 1, pages: 2, total: 2 };
  if (pathname === '/api/posts') return [POST, { ...POST, slug: 'otro', title: 'otro' }];
  if (pathname.startsWith('/api/entries/by-slug/')) {
    const slug = decodeURIComponent(pathname.split('/').pop());
    if (slug === 'html') return { title: X, body: HTML_SUCIO, published_at: X, tags: [X], description: X };
    if (slug === 'html-limpio') return { title: 'limpio', body: HTML_LIMPIO };
    if (/^html-\d+$/.test(slug)) return { title: X, body: PAYLOADS_HTML[Number(slug.slice(5))] };
    if (slug === 'md') return { title: X, body: MD, published_at: X, tags: [X], description: X };
    return FOTO;
  }
  if (pathname === '/api/photos') return [FOTO, { ...FOTO, slug: 'b', url: `${MEDIA}/b.jpg` }];
  if (pathname === '/api/photos/random') return [{ slug: X }];
  if (pathname === '/api/photos/filters') return { tags: [{ name: X, count: X }, { name: 'b', count: 1 }],
    camera_models: [X, 'b'], film_stocks: [X, 'c'], is_analog: [0, 1], dates: { min: '2020-01-01', max: '2026-01-01' } };
  if (pathname === '/api/albums') return [{ id: X, name: X, count: X, cover_url: JS, camera_model: X, film_stock: X,
    taken_at: X, created_at: X }, { id: 'all', name: 'Todas', count: 2, cover_url: JS }];
  if (pathname === '/api/notes') return [{ id: X, body: `${X} [x](${JS}) ![i](${JS})`, url: JS, width: X, height: X,
    published_at: '2026-01-02' }];
  if (pathname === '/api/site') return {
    perfil: { nombre: X, alias: X, descripcion: `${X} [x](${JS})`, updated_at: X },
    fijado: { visible: true, titulo: X, texto: `${X}\n\n[x](${JS})`, updated_at: X },
    me_gusta: { texto: X, updated_at: X },
    sitios: { items: [{ texto: X, url: JS }, { texto: X, url: 'https://ok.example/"onmouseover="alert(1)' }] },
    otras_paginas: { items: [{ texto: X, url: ` ${JS}` }] },
    ahora: { bajada: `${X} [x](${JS})`, secciones: [{ titulo: X, texto: `[${X.slice(0, 20)}] ${X}\n[idea] ${X}` }],
      updated_at: X },
  };
  if (pathname === '/api/ahora') return { lines: [X], updated_at: X };
  return null;
}

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');

function datosBenignos(pathname) {
  const foto = { id: 1, slug: 'playa', url: `${MEDIA}/playa.jpg`, title: 'Playa', description: 'Una **playa**.',
    album_id: 1, album_name: 'Verano', created_at: '2026-01-01', taken_at: '2026-01-01', camera_model: 'Leica',
    film_stock: 'HP5', is_analog: 1, width: 1, height: 1, tags: ['mar'] };
  if (pathname === '/api/guestbook') return { items: [{ id: 1, name: 'Ana', website: 'https://ana.cl', website_label: 'ana.cl',
    message: 'Hola', reply: 'Gracias', created_at: '2026-01-01' }], page: 1, pages: 1, total: 1 };
  if (pathname === '/api/posts') return [{ id: 1, slug: 'hola', title: 'Hola', excerpt: 'x', tags: ['t'], published_at: '2026-01-01' }];
  if (pathname.startsWith('/api/entries/by-slug/')) return pathname.endsWith('/hola')
    ? { title: 'Hola', body: `## Uno\ntexto [enlace](https://ok.example) ![f](${MEDIA}/playa.jpg)\n## Dos\nfin`, published_at: '2026-01-01', tags: ['t'] }
    : foto;
  if (pathname === '/api/photos') return [foto];
  if (pathname === '/api/photos/random') return [{ slug: 'playa' }];
  if (pathname === '/api/photos/filters') return { tags: [{ name: 'mar', count: 1 }], camera_models: ['Leica'],
    film_stocks: ['HP5'], is_analog: [1], dates: { min: '2026-01-01', max: '2026-01-01' } };
  if (pathname === '/api/albums') return [{ id: 1, name: 'Verano', count: 1, cover_url: `${MEDIA}/playa.jpg` }];
  if (pathname === '/api/notes') return [{ id: 1, body: 'nota', url: `${MEDIA}/playa.jpg`, width: 1, height: 1, published_at: '2026-01-02' }];
  if (pathname === '/api/site') return { perfil: { nombre: 'Javier', descripcion: 'hola [web](https://ok.example)' },
    sitios: { items: [{ texto: 'ok', url: 'https://ok.example' }] }, ahora: { bajada: 'b', secciones: [{ titulo: 't', texto: '[idea] x' }] } };
  return null;
}

// --- servidor falso -------------------------------------------------------------------

const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg', '.JPG': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

// Reglas de src/_headers (formato de Cloudflare Pages), si el archivo existe.
function reglasHeaders() {
  const archivo = path.join(SRC, '_headers');
  if (!existsSync(archivo)) return null;
  const reglas = [];
  let actual = null;
  for (const linea of readFileSync(archivo, 'utf8').split('\n')) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue;
    if (!/^\s/.test(linea)) { actual = { patron: linea.trim(), cabeceras: {} }; reglas.push(actual); continue; }
    const i = linea.indexOf(':');
    if (actual && i > 0) actual.cabeceras[linea.slice(0, i).trim().toLowerCase()] = linea.slice(i + 1).trim();
  }
  return reglas;
}

function cabecerasPara(ruta, reglas) {
  const out = {};
  for (const { patron, cabeceras } of reglas || []) {
    const re = new RegExp('^' + patron.replace(/^https?:\/\/[^/]+/, '').replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$');
    if (re.test(ruta)) Object.assign(out, cabeceras);
  }
  return out;
}

let navegador;
before(async () => { navegador = await chromium.launch(); });
after(async () => { await navegador?.close(); });

async function abrir(pagina, { datos = datosMaliciosos } = {}) {
  const contexto = await navegador.newContext();
  const page = await contexto.newPage();
  const externas = [];
  const dialogos = [];
  const reglas = reglasHeaders();
  page.on('dialog', d => { dialogos.push(d.message()); d.dismiss().catch(() => {}); });
  await page.addInitScript(() => {
    window.__xss = 0;
    window.__csp = [];
    for (const f of ['alert', 'confirm', 'prompt']) window[f] = () => { window.__xss++; };
    document.addEventListener('securitypolicyviolation', e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  await contexto.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin === SITIO) {
      let ruta = decodeURIComponent(url.pathname);
      if (ruta.endsWith('/')) ruta += 'index.html';
      const archivo = path.join(SRC, path.normalize(ruta));
      if (!archivo.startsWith(SRC) || !existsSync(archivo)) return route.fulfill({ status: 404, body: 'no' });
      return route.fulfill({ status: 200, body: await readFile(archivo),
        headers: { 'content-type': TIPOS[path.extname(archivo)] || 'application/octet-stream', ...cabecerasPara(ruta, reglas) } });
    }
    if (url.origin === API) {
      const cuerpo = datos(url.pathname);
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: {
        'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'GET, POST' } });
      return route.fulfill({ status: cuerpo === null ? 404 : 200, contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(cuerpo === null ? { detail: 'Not found' } : cuerpo) });
    }
    if (url.origin === MEDIA || url.origin === 'https://ok.example') return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    externas.push(url.href);
    return route.abort();
  });
  await page.goto(`${SITIO}/${pagina}`);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(300);
  return { page, contexto, externas, dialogos };
}

// Revisa el DOM ya pintado. Devuelve la lista de problemas encontrados.
async function problemasEnElDom(page, scriptsEsperados) {
  return page.evaluate(esperados => {
    const malos = [];
    const peligrosa = v => /^(javascript|data|vbscript):/i.test(String(v || '').replace(/[\u0000- ]/g, ''));
    for (const el of document.querySelectorAll('*')) {
      for (const a of el.attributes) {
        if (a.name.startsWith('on')) malos.push(`${el.tagName}[${a.name}]`);
        if (['href', 'src', 'action', 'formaction', 'srcset', 'data', 'xlink:href', 'poster'].includes(a.name) && peligrosa(a.value)) {
          malos.push(`${el.tagName}[${a.name}=${a.value.slice(0, 40)}]`);
        }
      }
    }
    for (const sel of ['iframe', 'object', 'embed', 'base', 'form button[formaction]', 'meta[http-equiv]', 'svg script', 'math']) {
      document.querySelectorAll(sel).forEach(el => {
        if (sel === 'iframe' && el.src.startsWith('https://javierfuenzam.atabook.org/')) return;
        if (sel === 'meta[http-equiv]' && el.closest('head') && !el.getAttribute('content')?.includes('javascript')) return;
        malos.push(`<${el.tagName.toLowerCase()}>`);
      });
    }
    const scripts = document.querySelectorAll('script').length;
    if (scripts !== esperados) malos.push(`scripts: ${scripts} (esperados ${esperados})`);
    if (window.__xss) malos.push(`__xss=${window.__xss}`);
    return malos;
  }, scriptsEsperados);
}

function scriptsEnHtml(pagina) {
  const html = readFileSync(path.join(SRC, pagina.split('?')[0].split('#')[0]), 'utf8');
  return (html.match(/<script\b/g) || []).length;
}

// --- XSS por pagina --------------------------------------------------------------------

const PAGINAS = [
  ['index.html', 'portada: escritos, fotos, notas y textos del CMS'],
  ['index.html#<img src=x onerror=alert(1)>', 'portada con hash malicioso'],
  ['escritos.html', 'lista de escritos'],
  [`escritos.html?tema=${encodeURIComponent(X)}`, 'escritos con tema malicioso en la URL'],
  ['escrito.html?slug=md', 'escrito en Markdown'],
  ['escrito.html?slug=html', 'escrito en HTML (sanitizador limpiarHTML)'],
  [`escrito.html?slug=md#${encodeURIComponent(X)}`, 'escrito con hash malicioso'],
  ['fotos.html', 'fotos y albumes'],
  [`album.html?album=${encodeURIComponent(X)}&tag=${encodeURIComponent(X)}`, 'album con parametros maliciosos'],
  [`foto.html?slug=${encodeURIComponent(X)}`, 'foto'],
  ['visitas.html', 'libro de visitas (lo escribe cualquiera)'],
  [`visitas.html?pagina=${encodeURIComponent(X)}`, 'libro de visitas con pagina maliciosa'],
  ['ahora.html', 'pagina /ahora'],
];

for (const [pagina, nombre] of PAGINAS) {
  test(`sin XSS: ${nombre}`, async () => {
    const { page, contexto, dialogos } = await abrir(pagina);
    try {
      const problemas = await problemasEnElDom(page, scriptsEnHtml(pagina));
      assert.deepEqual(problemas, [], `${pagina}: ${problemas.join(', ')}`);
      assert.deepEqual(dialogos, []);
      const texto = await page.evaluate(() => document.body.textContent);
      if (!pagina.includes('#')) assert.ok(texto.includes('onerror=alert(1)'), `${pagina} no pinto los datos: la prueba no ejercito nada`);
    } finally {
      await contexto.close();
    }
  });
}

test('sin XSS: cada payload HTML por separado en un escrito', async () => {
  const { page, contexto } = await abrir('escrito.html?slug=html-0');
  try {
    for (let i = 0; i < PAYLOADS_HTML.length; i++) {
      await page.goto(`${SITIO}/escrito.html?slug=html-${i}`);
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(150);
      const problemas = await problemasEnElDom(page, scriptsEnHtml('escrito.html'));
      assert.deepEqual(problemas, [], `${PAYLOADS_HTML[i]} -> ${problemas.join(', ')}`);
    }
  } finally {
    await contexto.close();
  }
});

test('el sanitizador de escritos en HTML conserva el contenido legitimo', async () => {
  const { page, contexto } = await abrir('escrito.html?slug=html-limpio');
  try {
    const cuerpo = await page.evaluate(() => document.getElementById('cuerpo').innerHTML);
    assert.match(cuerpo, /<h2>titulo<\/h2>/);
    assert.match(cuerpo, /<p>parrafo <a href="https:\/\/ok\.example\/">enlace<\/a><\/p>/);
    assert.match(cuerpo, /<img src="https:\/\/ok\.example\/a\.jpg" alt="a"/);
    assert.match(cuerpo, /<ul><li>uno<\/li><\/ul>/);
  } finally {
    await contexto.close();
  }
});

test('los enlaces del libro de visitas no heredan window.opener ni dan SEO', async () => {
  const { page, contexto } = await abrir('visitas.html');
  try {
    const rels = await page.$$eval('#lista-firmas a', as => as.map(a => a.rel));
    assert.ok(rels.length > 0);
    for (const rel of rels) {
      assert.match(rel, /noopener/);
      assert.match(rel, /nofollow/);
      assert.match(rel, /ugc/);
    }
  } finally {
    await contexto.close();
  }
});

// --- archivos del sitio ---------------------------------------------------------------

async function htmls() {
  return (await readdir(SRC)).filter(f => f.endsWith('.html'));
}

test('solo scripts propios (sin terceros que puedan leer la pagina)', async () => {
  for (const f of await htmls()) {
    const html = await readFile(path.join(SRC, f), 'utf8');
    for (const [, src] of html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) {
      assert.ok(!/^(https?:)?\/\//.test(src), `${f} carga ${src}: revisar CSP y SRI antes de agregar terceros`);
    }
  }
});

test('enlaces target=_blank con rel=noopener', async () => {
  for (const f of await htmls()) {
    const html = await readFile(path.join(SRC, f), 'utf8');
    for (const [a] of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) assert.match(a, /rel="[^"]*noopener/, `${f}: ${a}`);
  }
});

test('la API se llama por https', async () => {
  const config = await readFile(path.join(SRC, 'js', 'config.js'), 'utf8');
  assert.match(config, /const API_BASE = "https:\/\//);
});

test('las paginas no piden recursos a dominios inesperados', async () => {
  const { contexto, externas } = await abrir('index.html', { datos: datosBenignos });
  await contexto.close();
  assert.deepEqual(externas, []);
});

// --- WEB-01: cabeceras de seguridad (src/_headers de Cloudflare Pages) -----------------------

function cspDe(reglas, ruta) {
  return cabecerasPara(ruta, reglas)['content-security-policy'] || '';
}

const directiva = (csp, nombre) => (csp.split(';').map(s => s.trim()).find(s => s.startsWith(nombre + ' ')) || '');

pendiente('WEB-01', 'src/_headers define CSP, nosniff, frame-ancestors, Referrer-Policy y HSTS', async () => {
  const reglas = reglasHeaders();
  assert.ok(reglas, 'falta src/_headers');
  for (const f of await htmls()) {
    const h = cabecerasPara(`/${f}`, reglas);
    const csp = h['content-security-policy'] || '';
    assert.ok(csp, `${f} sin CSP`);
    assert.match(directiva(csp, 'default-src'), /'none'|'self'/);
    assert.match(directiva(csp, 'frame-ancestors'), /'none'/);
    assert.match(directiva(csp, 'object-src') || directiva(csp, 'default-src'), /'none'/);
    assert.match(directiva(csp, 'base-uri'), /'none'|'self'/);
    assert.ok(!directiva(csp, 'script-src').includes("'unsafe-inline'"), `${f}: script-src con 'unsafe-inline'`);
    assert.ok(!directiva(csp, 'script-src').includes("'unsafe-eval'"), `${f}: script-src con 'unsafe-eval'`);
    assert.match(directiva(csp, 'connect-src'), /https:\/\/api\.javierfuenzam\.com/);
    assert.equal(h['x-content-type-options'], 'nosniff');
    assert.ok(h['referrer-policy'], `${f} sin Referrer-Policy`);
    assert.match(h['strict-transport-security'] || '', /max-age=\d{7,}/);
    assert.ok(h['permissions-policy'], `${f} sin Permissions-Policy`);
  }
});

pendiente('WEB-01', 'la CSP permite el script en linea del tema por su hash', async () => {
  const reglas = reglasHeaders();
  assert.ok(reglas, 'falta src/_headers');
  for (const f of await htmls()) {
    const html = await readFile(path.join(SRC, f), 'utf8');
    for (const [, codigo] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
      const hash = createHash('sha256').update(codigo).digest('base64');
      assert.ok(directiva(cspDe(reglas, `/${f}`), 'script-src').includes(`'sha256-${hash}'`), `${f}: falta 'sha256-${hash}'`);
    }
  }
});

pendiente('WEB-01', 'con la CSP puesta, el sitio funciona sin violaciones', async () => {
  assert.ok(reglasHeaders(), 'falta src/_headers');
  for (const pagina of ['index.html', 'escritos.html', 'escrito.html?slug=hola', 'fotos.html', 'album.html?album=1',
    'foto.html?slug=playa', 'visitas.html', 'ahora.html']) {
    const { page, contexto } = await abrir(pagina, { datos: datosBenignos });
    try {
      const csp = await page.evaluate(() => window.__csp);
      assert.deepEqual(csp, [], `${pagina}: ${csp.join(', ')}`);
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains('js')), true, `${pagina}: no corrio el script del tema`);
    } finally {
      await contexto.close();
    }
  }
});

pendiente('WEB-01', 'con la CSP puesta, un script inyectado no corre aunque escape del sanitizador', async () => {
  assert.ok(reglasHeaders(), 'falta src/_headers');
  const { page, contexto } = await abrir('index.html', { datos: datosBenignos });
  try {
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.innerHTML = '<img src="x" onerror="window.__xss++">';
      document.body.append(d);
    });
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__xss), 0);
  } finally {
    await contexto.close();
  }
});
