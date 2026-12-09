/*
 * Candidature Express — chargement à la demande des grosses bibliothèques (PDF, Word, reconnaissance
 * de texte, IA Claude). Elles ne sont plus chargées au démarrage : l'application s'ouvre plus vite.
 * Scripts classiques ajoutés à la page : marche aussi en ouvrant index.html en local et dans le logiciel.
 */
(function (root) {
  'use strict';
  var LIBS = {
    pdf: { fichiers: ['app/vendor/pdf.min.js', 'app/vendor/pdf.worker.min.js'], pret: function () { return !!root.pdfjsLib; } },
    word: { fichiers: ['app/vendor/mammoth.browser.min.js'], pret: function () { return !!root.mammoth; } },
    docx: { fichiers: ['app/vendor/docx.min.js'], pret: function () { return !!root.docx; } },
    ocr: { fichiers: ['app/vendor/ocr/tesseract.min.js'], pret: function () { return !!root.Tesseract; } },
    claude: { fichiers: ['app/vendor/anthropic-sdk.min.js'], pret: function () { return !!root.Anthropic; } },
    'langue-en': { fichiers: ['app/i18n-en.js'], pret: function () { return !!root.CE_I18N_EN; } },
    'langue-es': { fichiers: ['app/i18n-es.js'], pret: function () { return !!root.CE_I18N_ES; } }
  };
  var enCours = {};
  // Dossier de l'application (même logique que les autres scripts : à côté de index.html).
  function base() {
    var s = document.querySelector('script[src$="app/libs.js"]');
    return s ? s.src.replace(/app\/libs\.js.*$/, '') : '';
  }
  function script(src) {
    return new Promise(function (ok, ko) {
      var el = document.createElement('script');
      el.src = base() + src;
      el.onload = function () { ok(); };
      el.onerror = function () { ko(new Error('Module introuvable : ' + src + ' (dossier app/vendor).')); };
      document.head.appendChild(el);
    });
  }
  function charger(nom) {
    var lib = LIBS[nom];
    if (!lib) return Promise.reject(new Error('Module inconnu : ' + nom));
    if (lib.pret()) return Promise.resolve();
    if (!enCours[nom]) {
      // Les fichiers d'un module se chargent dans l'ordre (ex. pdf.js puis son « worker »).
      enCours[nom] = lib.fichiers.reduce(function (p, f) { return p.then(function () { return script(f); }); }, Promise.resolve())
        .catch(function (e) { delete enCours[nom]; throw e; });
    }
    return enCours[nom];
  }
  // Préchargement discret quand l'ordinateur est libre (après l'affichage), pour que la première
  // utilisation soit instantanée.
  function precharger() {
    var file = ['docx', 'claude', 'pdf', 'word'];
    var suivant = function () { var n = file.shift(); if (!n) return; charger(n).catch(function () {}).then(function () { setTimeout(suivant, 200); }); };
    setTimeout(suivant, 2500);
  }
  root.CELibs = { charger: charger, precharger: precharger };
})(typeof window !== 'undefined' ? window : globalThis);
