/*
 * Candidature Express — veille des nouvelles offres (logique pure, testée dans Node).
 * Une « recherche » = mots-clés + lieu + filtres + sites (et/ou adresses de recherche collées).
 */
(function (root) {
  'use strict';
  var Core = root.CECore || (typeof require !== 'undefined' ? require('./core.js') : null);

  function str(v) { return typeof v === 'string' ? v.trim() : (typeof v === 'number' ? String(v) : ''); }
  function enc(v) { return encodeURIComponent(str(v)); }

  var CONTRATS = [
    { id: 'cdi', nom: 'CDI' }, { id: 'cdd', nom: 'CDD' }, { id: 'interim', nom: 'Intérim' },
    { id: 'alternance', nom: 'Alternance' }, { id: 'stage', nom: 'Stage' }, { id: 'freelance', nom: 'Indépendant' }
  ];
  var PERIODES = [{ jours: 1, nom: 'Dernières 24 h' }, { jours: 3, nom: '3 derniers jours' }, { jours: 7, nom: '7 derniers jours' }];

  // Adresses de recherche générées automatiquement. « sure » = format bien établi ;
  // sinon, à confirmer (la personne peut toujours coller sa propre adresse de recherche).
  var SITES_RECHERCHE = [
    { id: 'indeed', nom: 'Indeed', sure: true, url: function (r) {
      var jt = { cdi: 'permanent', cdd: 'contract', interim: 'temporary', stage: 'internship', alternance: 'apprenticeship' };
      var u = 'https://fr.indeed.com/jobs?q=' + enc(r.motsCles) + '&l=' + enc(r.lieu) + '&radius=' + (Number(r.rayon) || 25) + '&fromage=' + (Number(r.jours) || 1) + '&sort=date';
      if (r.contrats && r.contrats.length === 1 && jt[r.contrats[0]]) u += '&jt=' + jt[r.contrats[0]];
      return u;
    } },
    { id: 'linkedin', nom: 'LinkedIn', sure: true, url: function (r) {
      var jt = { cdi: 'F', cdd: 'C', interim: 'T', stage: 'I' };
      var types = (r.contrats || []).map(function (c) { return jt[c]; }).filter(Boolean);
      return 'https://www.linkedin.com/jobs/search/?keywords=' + enc(r.motsCles) + '&location=' + enc(r.lieu || 'France') + '&f_TPR=r' + ((Number(r.jours) || 1) * 86400) + '&sortBy=DD' + (types.length ? '&f_JT=' + types.join('%2C') : '');
    } },
    { id: 'francetravail', nom: 'France Travail', sure: false, url: function (r) {
      var dep = str(r.departement).replace(/\D/g, '');
      return 'https://candidat.francetravail.fr/offres/recherche?motsCles=' + enc(r.motsCles) + (dep ? '&lieux=' + dep + 'D&rayon=' + (Number(r.rayon) || 10) : '') + '&offresPartenaires=true&tri=1';
    } },
    { id: 'hellowork', nom: 'HelloWork', sure: false, url: function (r) {
      return 'https://www.hellowork.com/fr-fr/emploi/recherche.html?k=' + enc(r.motsCles) + '&l=' + enc(r.lieu);
    } },
    { id: 'wttj', nom: 'Welcome to the Jungle', sure: false, url: function (r) {
      return 'https://www.welcometothejungle.com/fr/jobs?query=' + enc(r.motsCles) + (str(r.lieu) ? '&aroundQuery=' + enc(r.lieu) : '');
    } },
    { id: 'meteojob', nom: 'Meteojob', sure: false, url: function (r) {
      return 'https://www.meteojob.com/jobs?what=' + enc(r.motsCles) + '&where=' + enc(r.lieu);
    } },
    { id: 'apec', nom: 'Apec (cadres)', sure: false, url: function (r) {
      return 'https://www.apec.fr/candidat/recherche-emploi.html/emploi?motsCles=' + enc(r.motsCles);
    } }
  ];

  function nouvelleRecherche() {
    return { id: Core.uid('rech'), nom: '', motsCles: '', lieu: '', departement: '', rayon: 25, jours: 1, contrats: [], sites: ['indeed', 'linkedin', 'francetravail', 'hellowork'], urlsPerso: [], exclure: '', active: true };
  }

  function defautVeille() {
    return { recherches: [], offres: [], auto: true, ia: false, derniereRecherche: '', dernierBilan: '' };
  }

  function migrerVeille(v) {
    v = v && typeof v === 'object' ? v : {};
    var d = defautVeille();
    return {
      recherches: (Array.isArray(v.recherches) ? v.recherches : []).filter(Boolean).map(function (r) { return Object.assign(nouvelleRecherche(), r); }),
      offres: (Array.isArray(v.offres) ? v.offres : []).filter(function (o) { return o && o.url; }),
      auto: v.auto !== false,
      ia: !!v.ia,
      derniereRecherche: str(v.derniereRecherche) || d.derniereRecherche,
      dernierBilan: str(v.dernierBilan)
    };
  }

  // Toutes les adresses de recherche à visiter pour une recherche.
  function adressesRecherche(r) {
    var liste = [];
    if (str(r.motsCles)) {
      SITES_RECHERCHE.forEach(function (s) {
        if ((r.sites || []).indexOf(s.id) >= 0) liste.push({ site: s.id, nom: s.nom, url: s.url(r), sure: s.sure });
      });
    }
    (r.urlsPerso || []).map(str).filter(function (u) { return /^https?:\/\//i.test(u); }).forEach(function (u) {
      var info = Core.analyserUrl(u);
      liste.push({ site: info.site, nom: info.nom + ' (ta recherche)', url: u, sure: true, perso: true });
    });
    return liste;
  }

  // Le lien mène-t-il à UNE offre (et pas à une page de recherche, un profil, une entreprise) ?
  var MOTIFS_OFFRE = [
    /[?&](jk|vjk)=[a-z0-9]{8,}/i,                       // Indeed
    /linkedin\.com\/jobs\/view\//i,                       // LinkedIn
    /\/offres\/recherche\/detail\/[A-Za-z0-9]+/i,        // France Travail
    /hellowork\.com\/fr-fr\/emplois\/\d+\.html/i,        // HelloWork
    /welcometothejungle\.com\/[a-z]{2}\/companies\/[^\/]+\/jobs\/[^\/?#]+/i,
    /apec\.fr\/.*detail-offre/i,
    /meteojob\.com\/.*offre-d-emploi/i,
    /cadremploi\.fr\/emploi\/detail_offre/i,
    /choisirleservicepublic\.gouv\.fr\/offre-emploi\//i
  ];
  function estLienOffre(url) {
    url = str(url);
    if (!/^https?:\/\//i.test(url)) return false;
    for (var i = 0; i < MOTIFS_OFFRE.length; i++) if (MOTIFS_OFFRE[i].test(url)) return true;
    // Autres sites : chemin qui ressemble à une offre précise (mot « offre/job/emploi » + identifiant).
    var chemin = url.replace(/^https?:\/\/[^\/]+/, '').split('#')[0];
    return /(offre|offres|job|jobs|emploi|emplois|annonce|poste)[\/_-][^?]*\d{3,}/i.test(chemin) && !/recherche|search|liste|list\b/i.test(chemin.split('?')[0].slice(-25));
  }

  // Clé unique d'une offre, pour ne jamais la montrer deux fois.
  function cleOffre(url) {
    var u = Core.analyserUrl(url).url;
    return u.replace(/^https?:\/\/(www\.|fr\.|[a-z]{2}\.)?/i, '').replace(/[?#].*$/, function (q) {
      var jk = /[?&](jk|vjk)=([a-z0-9]+)/i.exec(q);
      return jk ? '?jk=' + jk[2] : '';
    }).replace(/\/+$/, '').toLowerCase();
  }

  function contientExclu(texte, exclure) {
    var mots = str(exclure).toLowerCase().split(/[,;\n]+/).map(function (m) { return m.trim(); }).filter(Boolean);
    var t = str(texte).toLowerCase();
    return mots.some(function (m) { return t.indexOf(m) >= 0; });
  }

  // Ajoute les offres trouvées en écartant les doublons et les mots exclus. Renvoie les nouvelles.
  function fusionnerOffres(veille, trouvees, recherche, aujourdhui) {
    aujourdhui = aujourdhui || Core.todayISO();
    var connues = {};
    veille.offres.forEach(function (o) { connues[o.cle] = true; });
    var nouvelles = [];
    (trouvees || []).forEach(function (t) {
      if (!t || !estLienOffre(t.url)) return;
      var cle = cleOffre(t.url);
      if (connues[cle]) return;
      var titre = str(t.titre).replace(/\s+/g, ' ').slice(0, 160);
      if (recherche && contientExclu(titre + ' ' + str(t.entreprise) + ' ' + str(t.extrait), recherche.exclure)) return;
      connues[cle] = true;
      var info = Core.analyserUrl(t.url);
      nouvelles.push({
        id: Core.uid('off'), cle: cle, url: info.url, titre: titre || 'Offre ' + info.nom,
        entreprise: str(t.entreprise).slice(0, 100), lieu: str(t.lieu).slice(0, 80), extrait: str(t.extrait).slice(0, 300),
        site: info.nom, source: t.source || 'site', rechercheId: recherche ? recherche.id : '', trouveeLe: aujourdhui, statut: 'nouvelle'
      });
    });
    veille.offres = nouvelles.concat(veille.offres).slice(0, 600);
    return nouvelles;
  }

  // Faut-il lancer la recherche automatique ? (une fois par jour)
  function rechercheDue(veille, aujourdhui) {
    aujourdhui = aujourdhui || Core.todayISO();
    return !!veille.auto && veille.recherches.some(function (r) { return r.active; }) && veille.derniereRecherche !== aujourdhui;
  }

  // ---------- Recherche par l'IA (clé API) ----------
  var SCHEMA_OFFRES = {
    type: 'object', additionalProperties: false, required: ['offres'],
    properties: { offres: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['titre', 'entreprise', 'lieu', 'url', 'date'], properties: { titre: { type: 'string' }, entreprise: { type: 'string' }, lieu: { type: 'string' }, url: { type: 'string' }, date: { type: 'string' } } } } }
  };

  function domainesRecherche(r) {
    var d = {};
    (r.sites || []).forEach(function (id) {
      (Core.SITES_EMPLOI.filter(function (s) { return s.id === id; })[0] || { domaines: [] }).domaines.forEach(function (x) { d[x] = true; });
    });
    return Object.keys(d);
  }

  function buildPromptRecherche(r, aujourdhui) {
    var contrats = (r.contrats || []).map(function (c) { return (CONTRATS.filter(function (x) { return x.id === c; })[0] || {}).nom; }).filter(Boolean);
    return [
      "Trouve des offres d'emploi récentes en France avec l'outil web_search, puis vérifie-les avec web_fetch si besoin.",
      'Date du jour : ' + (aujourdhui || Core.todayISO()) + '. Offres publiées depuis ' + (Number(r.jours) || 1) + ' jour(s) au plus si possible (sinon les plus récentes).',
      'Poste / mots-clés : ' + str(r.motsCles),
      str(r.lieu) ? 'Lieu : ' + str(r.lieu) + ' (rayon ' + (Number(r.rayon) || 25) + ' km)' : 'Lieu : toute la France',
      contrats.length ? 'Contrat : ' + contrats.join(' ou ') : '',
      str(r.exclure) ? 'À exclure : ' + str(r.exclure) : '',
      'RÈGLES : uniquement des offres réelles trouvées dans les résultats, avec l\'adresse EXACTE de la page de l\'offre (pas une page de recherche). N\'invente jamais une offre ni une adresse. Maximum 15 offres. date = date de publication si connue, sinon "".',
      'Réponds UNIQUEMENT avec un objet JSON : {"offres":[{"titre":"","entreprise":"","lieu":"","url":"","date":""}]}'
    ].filter(Boolean).join('\n');
  }

  var api = {
    CONTRATS: CONTRATS, PERIODES: PERIODES, SITES_RECHERCHE: SITES_RECHERCHE, SCHEMA_OFFRES: SCHEMA_OFFRES,
    nouvelleRecherche: nouvelleRecherche, defautVeille: defautVeille, migrerVeille: migrerVeille,
    adressesRecherche: adressesRecherche, estLienOffre: estLienOffre, cleOffre: cleOffre, contientExclu: contientExclu,
    fusionnerOffres: fusionnerOffres, rechercheDue: rechercheDue, domainesRecherche: domainesRecherche, buildPromptRecherche: buildPromptRecherche
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CEVeille = api;
})(this);
