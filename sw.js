/* Candidature Express — fonctionnement hors ligne de l'interface (les appels à l'IA restent en ligne). */
const CACHE = 'candidature-express-1.6.0';
const FICHIERS = [
  './', './index.html', './manifest.webmanifest',
  './app/style.css', './app/libs.js', './app/i18n.js', './app/aide.js', './app/i18n-en.js', './app/i18n-es.js', './app/core.js', './app/documents.js', './app/ai.js', './app/ui.js', './app/veille.js', './app/sources.js', './app/geo.js', './app/vendor/communes.js',
  './app/vendor/pdf.min.js', './app/vendor/pdf.worker.min.js', './app/vendor/mammoth.browser.min.js',
  './app/vendor/docx.min.js', './app/vendor/anthropic-sdk.min.js',
  './app/icones/icone-192.png', './app/vendor/polices/inter-latin-wght-normal.woff2', './app/vendor/polices/inter-latin-ext-wght-normal.woff2', './app/vendor/polices/signature/great-vibes.woff2', './app/vendor/polices/signature/dancing-script.woff2', './app/vendor/polices/signature/allura.woff2', './app/vendor/polices/signature/sacramento.woff2', './app/vendor/polices/cv/lora-400-normal.woff2', './app/vendor/polices/cv/lora-700-normal.woff2', './app/vendor/polices/cv/lora-400-italic.woff2', './app/vendor/polices/cv/montserrat-400-normal.woff2', './app/vendor/polices/cv/montserrat-700-normal.woff2', './app/vendor/polices/cv/montserrat-400-italic.woff2', './app/icones/icone-512.png'
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHIERS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((cles) => Promise.all(cles.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Réseau d'abord (pour avoir la dernière version), cache si hors ligne.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(req).then((rep) => {
      if (rep.ok) { const copie = rep.clone(); caches.open(CACHE).then((c) => c.put(req, copie)); }
      return rep;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
