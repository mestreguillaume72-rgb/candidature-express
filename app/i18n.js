/*
 * Candidature Express — traduction de l'interface (anglais, espagnol).
 * L'interface est écrite en français ; dans une autre langue, chaque texte affiché
 * (texte, placeholder, title, aria-label) est remplacé à l'affichage grâce aux dictionnaires
 * app/i18n-en.js et app/i18n-es.js. Les zones marquées « ne-pas-traduire » (postes, entreprises, titres
 * d'offres, messages…), les champs de saisie et l'aperçu des documents
 * (CV, lettre) ne sont jamais traduits ici. Changer de langue ne touche à aucune donnée.
 */
(function (root) {
  'use strict';
  var LANGUES = [['fr', 'Français'], ['en', 'English'], ['es', 'Español']];
  var langue = 'fr';
  var dico = null;
  var manquants = new Set();
  var deja = new Set();
  var dejaPar = {}; // textes déjà traduits (valeurs du dictionnaire et phrases remplies)
  var observateur = null;
  var EXCLUS = '.page, .ne-pas-traduire, [data-brut], textarea, script, style, [contenteditable="true"]';
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var RE_NOMBRE = /\d+(?:[.,   ]\d+)*/g;
  var RE_CITATION = /«\s?([^«»]*?)\s?»/g;

  function dictionnaire(l) {
    if (l === 'en') return root.CE_I18N_EN || {};
    if (l === 'es') return root.CE_I18N_ES || {};
    return null;
  }
  // Remplace nombres et citations « … » par des repères, pour retrouver la phrase type.
  function modele(s) {
    var valeurs = { n: [], q: [] };
    var m = s.replace(RE_CITATION, function (x, q) { valeurs.q.push(q); return '« {q} »'; })
      .replace(RE_NOMBRE, function (x) { valeurs.n.push(x); return '{n}'; });
    return { cle: m, valeurs: valeurs };
  }
  function remplir(trad, valeurs) {
    var i = 0, j = 0;
    return trad.replace(/\{n\}/g, function () { return valeurs.n[i++] || ''; })
      .replace(/\{q\}/g, function () { var q = valeurs.q[j++]; return q == null ? '' : q; });
  }
  function chercher(s) {
    if (Object.prototype.hasOwnProperty.call(dico, s)) return dico[s];
    var m = modele(s);
    if (m.cle !== s && Object.prototype.hasOwnProperty.call(dico, m.cle)) return remplir(dico[m.cle], m.valeurs);
    return null;
  }
  // Traduit un texte : phrase entière, sinon morceau par morceau (séparés par · — : | /).
  function t(texte) {
    if (!dico || texte == null) return texte;
    var s = String(texte);
    var coeur = s.trim();
    if (!coeur || !/[A-Za-zÀ-ÿ]/.test(coeur) || deja.has(coeur)) return s;
    var debut = s.slice(0, s.indexOf(coeur)), fin = s.slice(s.indexOf(coeur) + coeur.length);
    var r = chercher(coeur);
    if (r == null) {
      var morceaux = coeur.split(/(\s[·—–|:/→]\s|\s?:\s|\s·\s|\n)/);
      if (morceaux.length > 1) {
        var change = false, absents = [];
        r = morceaux.map(function (p, i) {
          if (i % 2 === 1) return p;
          var c = p.trim();
          if (!c) return p;
          var x = chercher(c);
          if (x == null) { absents.push(c); return p; }
          change = true;
          return p.replace(c, x);
        }).join('');
        if (change) absents.forEach(noterManquant); else { r = null; noterManquant(coeur); }
      } else noterManquant(coeur);
    }
    if (r == null) return s;
    if (deja.size < 20000) deja.add(r.trim());
    return debut + r + fin;
  }
  // Textes affichés sans traduction (sert aux tests ; limité pour ne pas grossir sans fin).
  function noterManquant(c) { if (manquants.size < 5000 && /[A-Za-zÀ-ÿ]{2}/.test(c)) manquants.add(c); }
  function exclu(el) { return el && el.closest && el.closest(EXCLUS); }
  function traduireNoeud(n) {
    if (!dico || !n) return;
    if (n.nodeType === 3) {
      var p = n.parentElement;
      if (!p || exclu(p)) return;
      var v = t(n.nodeValue);
      if (v !== n.nodeValue) n.nodeValue = v;
      return;
    }
    if (n.nodeType !== 1 || exclu(n)) return;
    traduireAttributs(n);
    var w = document.createTreeWalker(n, 5 /* éléments + textes */, null);
    var x;
    while ((x = w.nextNode())) {
      if (x.nodeType === 1) { if (!exclu(x)) traduireAttributs(x); }
      else if (x.parentElement && !exclu(x.parentElement)) { var tv = t(x.nodeValue); if (tv !== x.nodeValue) x.nodeValue = tv; }
    }
  }
  function traduireAttributs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = el.getAttribute(ATTRS[i]);
      if (a) { var v = t(a); if (v !== a) el.setAttribute(ATTRS[i], v); }
    }
    if (el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit') && el.value) el.value = t(el.value);
  }
  function surveiller() {
    if (observateur) observateur.disconnect();
    observateur = null;
    if (!dico || typeof MutationObserver === 'undefined') return;
    observateur = new MutationObserver(function (liste) {
      for (var i = 0; i < liste.length; i++) {
        var m = liste[i];
        if (m.type === 'characterData') traduireNoeud(m.target);
        else if (m.type === 'attributes') { if (!exclu(m.target)) traduireAttributs(m.target); }
        else for (var j = 0; j < m.addedNodes.length; j++) traduireNoeud(m.addedNodes[j]);
      }
    });
    observateur.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function choisir(l) {
    langue = (LANGUES.some(function (x) { return x[0] === l; }) ? l : 'fr');
    dico = dictionnaire(langue);
    manquants.clear();
    if (!dejaPar[langue]) dejaPar[langue] = new Set(dico ? Object.keys(dico).map(function (k) { return dico[k]; }) : []);
    deja = dejaPar[langue];
    if (typeof document !== 'undefined') {
      document.documentElement.lang = langue;
      if (document.body) { surveiller(); if (dico) traduireNoeud(document.body); }
      document.title = 'Candidature Express';
    }
    return langue;
  }
  // Langue proposée au premier lancement : celle du navigateur si elle est disponible.
  function langueNavigateur() {
    var l = (typeof navigator !== 'undefined' && (navigator.language || '')).slice(0, 2).toLowerCase();
    return LANGUES.some(function (x) { return x[0] === l; }) ? l : 'fr';
  }
  root.CEI18n = {
    LANGUES: LANGUES, t: t, choisir: choisir, langueNavigateur: langueNavigateur,
    langue: function () { return langue; }, locale: function () { return { fr: 'fr-FR', en: 'en-GB', es: 'es-ES' }[langue] || 'fr-FR'; }, manquants: manquants, traduireNoeud: traduireNoeud, modele: modele
  };
})(typeof window !== 'undefined' ? window : globalThis);
