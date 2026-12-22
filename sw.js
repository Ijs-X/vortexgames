// Vortex Games: funciona offline depois da primeira visita.
// Páginas: busca a versão nova primeiro (cai no cache sem internet). Resto: cache primeiro, atualizando por trás.
const V = 'vortex-v4';
const CORE = [
  './', 'index.html', 'conta.js', 'manifest.webmanifest', '404.html',
  'img/favicon.ico', 'img/favicon-32.png', 'img/icon-192.png', 'img/icon-512.png', 'img/apple-touch-icon.png',
  'img/abyssal.webp', 'img/spellbound.webp', 'img/iron-frontier.webp', 'img/lumi.webp', 'img/ember.webp', 'img/vs-levi.webp',
  'games/abyssal.html', 'games/drizzle.html', 'img/drizzle.webp', 'games/ember.html', 'games/rumble.html', 'img/rumble.webp', 'games/spellbound/index.html',
  'games/lumi/index.html', 'games/lumi/js/audio.js', 'games/lumi/js/engine.js', 'games/lumi/js/game.js', 'games/lumi/js/levels.js',
  'games/lumi/fonts/title.woff2', 'games/lumi/fonts/ui.woff2', 'games/lumi/fonts/ui-bold.woff2'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url);
  const fonts = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !fonts) return;
  if (/\.(mp3|mp4|zip)$/i.test(u.pathname)) return; // músicas e vídeos vão direto pela rede
  const page = r.mode === 'navigate' || u.pathname.endsWith('.html') || u.pathname.endsWith('/');
  if (page) {
    e.respondWith(fetch(r).then(res => {
      if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); }
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('index.html'))));
    return;
  }
  e.respondWith(caches.match(r).then(m => {
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => m);
    return m || net;
  }));
});
