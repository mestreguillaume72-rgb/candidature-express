/*
 * Candidature Express — veille des nouvelles offres (logique pure, testée dans Node).
 * Une « recherche » = plusieurs intitulés + filtres + sources (sites, API officielles, adresses collées).
 * Chaque offre trouvée passe par : filtres (écartée ou gardée) → doublons → note de pertinence.
 */
(function (root) {
  'use strict';
  var Core = root.CECore || (typeof require !== 'undefined' ? require('./core.js') : null);
  var Geo = root.CEGeo || (typeof require !== 'undefined' ? require('./geo.js') : null);

  function str(v) { return typeof v === 'string' ? v.trim() : (typeof v === 'number' ? String(v) : ''); }
  function enc(v) { return encodeURIComponent(str(v)); }
  function liste(v) { return (Array.isArray(v) ? v : String(v || '').split(/[,;\n]+/)).map(str).filter(Boolean); }
  function sansAccents(t) { return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  var MOTS_VIDES = { de: 1, du: 1, des: 1, la: 1, le: 1, les: 1, et: 1, en: 1, un: 1, une: 1, pour: 1, avec: 1, sur: 1, au: 1, aux: 1, a: 1, h: 1, f: 1, hf: 1, 'h/f': 1, 'f/h': 1, cdi: 1, cdd: 1, poste: 1, emploi: 1, offre: 1, ou: 1, par: 1, dans: 1, temps: 1, plein: 1 };
  function mots(t) { return sansAccents(t).split(/[^a-z0-9+#]+/).filter(function (m) { return m.length >= 2 && !MOTS_VIDES[m]; }); }
  // Rayon en km (0 = uniquement la ville choisie).
  function rayonKm(r) { var n = Number(r && r.rayon); return r && (r.rayon === 0 || r.rayon === '0') ? 0 : (n > 0 ? n : 25); }
  // Ville choisie dans la recherche, reconnue dans la base des communes (ou null).
  function centreRecherche(r) {
    if (!Geo || !str(r.lieu)) return null;
    var dep = str(r.departement).replace(/[^0-9AB]/gi, '').toUpperCase();
    var c = Geo.localiser(str(r.lieu) + (dep ? ' (' + dep + ')' : ''));
    return c && c.niveau === 'commune' ? c : null;
  }
  // Lieu d'une offre par rapport à la recherche : { statut: 'dans'|'hors'|'inconnu'|'departement', km, ville… }.
  function lieuOffre(o, r) {
    var c = centreRecherche(r);
    if (!c) return { statut: 'inconnu', sansCentre: true };
    return Geo.verifierLieu(o, c, rayonKm(r));
  }
  function contientMot(texte, mot) {
    var t = ' ' + sansAccents(texte).replace(/[^a-z0-9+#]+/g, ' ') + ' ';
    var m = ' ' + sansAccents(mot).replace(/[^a-z0-9+#]+/g, ' ').trim() + ' ';
    return m.trim() !== '' && t.indexOf(m) >= 0;
  }

  // ---------- Listes de référence ----------
  var CONTRATS = [
    { id: 'cdi', nom: 'CDI', motifs: [/\bcdi\b/i, /dur[ée]e ind[ée]termin[ée]e/i, /\bpermanent\b/i] },
    { id: 'cdd', nom: 'CDD', motifs: [/\bcdd\b/i, /dur[ée]e d[ée]termin[ée]e/i] },
    { id: 'interim', nom: 'Intérim', motifs: [/int[ée]rim/i, /\bmission\b.*\bint[ée]rim/i] },
    { id: 'alternance', nom: 'Alternance', motifs: [/alternance/i, /apprenti/i, /contrat de professionnalisation/i] },
    { id: 'stage', nom: 'Stage', motifs: [/\bstage\b/i, /\bstagiaire\b/i] },
    { id: 'saisonnier', nom: 'Saisonnier', motifs: [/saisonnier/i] },
    { id: 'freelance', nom: 'Indépendant', motifs: [/freelance/i, /ind[ée]pendant/i, /\blib[ée]ral\b/i] }
  ];
  var PERIODES = [{ jours: 1, nom: 'Dernières 24 h' }, { jours: 3, nom: '3 derniers jours' }, { jours: 7, nom: '7 derniers jours' }, { jours: 14, nom: '14 derniers jours' }];
  var HORAIRES = [
    { id: 'nuit', nom: 'Travail de nuit', motifs: [/de nuit/i, /\bnuit\b/i] },
    { id: 'weekend', nom: 'Week-end', motifs: [/week-?end/i, /samedi/i, /dimanche/i] },
    { id: '3x8', nom: '3×8 / 2×8', motifs: [/\b[23]\s*[x×*]\s*8\b/i, /travail post[ée]/i] },
    { id: 'deplacements', nom: 'Grands déplacements', motifs: [/grands? d[ée]placements?/i] }
  ];
  var RAISONS_IGNORE = [
    { id: 'metier', nom: 'Pas mon métier' }, { id: 'loin', nom: 'Trop loin' }, { id: 'salaire', nom: 'Salaire trop bas' },
    { id: 'contrat', nom: 'Mauvais contrat' }, { id: 'horaires', nom: 'Horaires' }, { id: 'entreprise', nom: 'Entreprise' }, { id: 'autre', nom: 'Autre' }
  ];
  var AGENCES_INTERIM = ['adecco', 'randstad', 'manpower', 'synergie', 'crit', 'start people', 'proman', 'temporis', 'partnaire', 'supplay', 'actual', 'leader interim', 'gojob', 'qapa', 'staffme', 'side', 'interaction interim', 'samsic emploi', 'triangle interim', 'adequat', 'iziwork', 'ergalis', 'expectra'];
  var CABINETS = ['michael page', 'page personnel', 'hays', 'robert half', 'walters people', 'robert walters', 'fed', 'spring', 'harry hope', 'externatic', 'hunteed', 'urban linker'];

  // ---------- Adresses de recherche des sites (lecture par le logiciel) ----------
  var SITES_RECHERCHE = [
    { id: 'indeed', nom: 'Indeed', sure: true, url: function (r, q) {
      var jt = { cdi: 'permanent', cdd: 'contract', interim: 'temporary', stage: 'internship', alternance: 'apprenticeship' };
      var u = 'https://fr.indeed.com/jobs?q=' + enc(q) + '&l=' + enc(r.lieu) + '&radius=' + rayonKm(r) + '&fromage=' + (Number(r.jours) || 1) + '&sort=date';
      if (r.contrats && r.contrats.length === 1 && jt[r.contrats[0]]) u += '&jt=' + jt[r.contrats[0]];
      return u;
    } },
    { id: 'linkedin', nom: 'LinkedIn', sure: true, url: function (r, q) {
      var jt = { cdi: 'F', cdd: 'C', interim: 'T', stage: 'I' };
      var types = (r.contrats || []).map(function (c) { return jt[c]; }).filter(Boolean);
      var tt = { partiel: '3', complet: '2' }[r.teletravail];
      return 'https://www.linkedin.com/jobs/search/?keywords=' + enc(q) + '&location=' + enc(r.lieu || 'France') + (str(r.lieu) ? '&distance=' + Math.max(0, Math.round(rayonKm(r) / 1.609)) : '') + '&f_TPR=r' + ((Number(r.jours) || 1) * 86400) + '&sortBy=DD' + (types.length ? '&f_JT=' + types.join('%2C') : '') + (tt ? '&f_WT=' + tt : '');
    } },
    { id: 'francetravail', nom: 'France Travail (site)', sure: false, url: function (r, q) {
      var dep = str(r.departement).replace(/[^0-9AB]/gi, '');
      var c = centreRecherche(r);
      // Ville reconnue : code INSEE de la commune + rayon (plus précis que le département).
      var lieux = c ? '&lieux=' + c.code + '&rayon=' + rayonKm(r) : dep ? '&lieux=' + dep + 'D' : '';
      return 'https://candidat.francetravail.fr/offres/recherche?motsCles=' + enc(q) + lieux + '&offresPartenaires=true&tri=1';
    } },
    { id: 'hellowork', nom: 'HelloWork', sure: false, url: function (r, q) { return 'https://www.hellowork.com/fr-fr/emploi/recherche.html?k=' + enc(q) + '&l=' + enc(r.lieu); } },
    { id: 'wttj', nom: 'Welcome to the Jungle', sure: false, url: function (r, q) { return 'https://www.welcometothejungle.com/fr/jobs?query=' + enc(q) + (str(r.lieu) ? '&aroundQuery=' + enc(r.lieu) : ''); } },
    { id: 'meteojob', nom: 'Meteojob', sure: false, url: function (r, q) { return 'https://www.meteojob.com/jobs?what=' + enc(q) + '&where=' + enc(r.lieu); } },
    { id: 'apec', nom: 'Apec (cadres)', sure: false, url: function (r, q) { return 'https://www.apec.fr/candidat/recherche-emploi.html/emploi?motsCles=' + enc(q); } }
  ];
  var SOURCES_API = [
    { id: 'api-adzuna', nom: 'Adzuna (API officielle)' },
    { id: 'api-francetravail', nom: 'France Travail (API officielle, accès sur demande)' }
  ];

  function nouvelleRecherche() {
    return {
      id: Core.uid('rech'), nom: '', active: true,
      intitules: [], motsObligatoires: '', exclure: '', niveau: 'indifferent', experienceMax: '', diplomeMax: '',
      lieu: '', departement: '', rayon: 25, lieuStrict: false, villesExclues: '', teletravail: 'indifferent', sansPermis: false,
      contrats: [], dureeMinCDD: '', tempsTravail: 'indifferent', horairesExclus: [],
      salaireMin: '', periodeSalaire: 'mois', masquerSansSalaire: false,
      exclureInterim: false, exclureCabinets: false, handicap: false, masquerSansDescription: false,
      jours: 1, sites: ['indeed', 'linkedin', 'francetravail', 'hellowork'], api: ['api-adzuna'], urlsPerso: []
    };
  }

  function defautVeille() {
    return {
      recherches: [], offres: [], auto: true, ia: false, iaNotes: false,
      seuil: 40, tri: 'note', entreprisesExclues: '', entreprisesFavorites: '', cacherDejaPostule: false,
      filtresRefuses: [], sitesPerso: [], profilsRecherche: [], memoire: {}, pagesMax: PAGES_MAX, derniereRecherche: '', dernierBilan: '', resumeDuJour: null
    };
  }

  function migrerRecherche(r) {
    var n = Object.assign(nouvelleRecherche(), r || {});
    if ((!n.intitules || !n.intitules.length) && str(n.motsCles)) n.intitules = [str(n.motsCles)];
    delete n.motsCles;
    n.intitules = liste(n.intitules).slice(0, 8);
    ['contrats', 'sites', 'api', 'urlsPerso', 'horairesExclus'].forEach(function (k) { if (!Array.isArray(n[k])) n[k] = liste(n[k]); });
    n.rayon = rayonKm(n);
    n.lieuStrict = !!n.lieuStrict;
    return n;
  }

  function migrerVeille(v) {
    v = v && typeof v === 'object' ? v : {};
    var d = defautVeille();
    var out = Object.assign(d, v);
    out.recherches = (Array.isArray(v.recherches) ? v.recherches : []).filter(Boolean).map(migrerRecherche);
    out.offres = (Array.isArray(v.offres) ? v.offres : []).filter(function (o) { return o && o.url; });
    out.auto = v.auto !== false;
    out.ia = !!v.ia; out.iaNotes = !!v.iaNotes;
    out.seuil = Math.max(0, Math.min(100, Number(v.seuil == null ? d.seuil : v.seuil) || 0));
    out.filtresRefuses = Array.isArray(v.filtresRefuses) ? v.filtresRefuses : [];
    out.memoire = v.memoire && typeof v.memoire === 'object' && !Array.isArray(v.memoire) ? v.memoire : {};
    // Offres ignorées déjà présentes : mises en mémoire (ne reviennent jamais, même après un nettoyage).
    out.offres.forEach(function (o) { if (o.statut === 'ignoree') memoriser(out, o, 'i'); });
    out.pagesMax = Math.max(1, Math.min(PAGES_MAX, Number(v.pagesMax) || PAGES_MAX));
    delete out.pagesParSite;
    out.profilsRecherche = (Array.isArray(v.profilsRecherche) ? v.profilsRecherche : []).filter(function (x) { return x && x.recherche; }).map(function (x) {
      return { id: x.id || Core.uid('prof'), nom: str(x.nom) || 'Profil de recherche', enregistreLe: str(x.enregistreLe), recherche: migrerRecherche(x.recherche) };
    });
    out.sitesPerso = (Array.isArray(v.sitesPerso) ? v.sitesPerso : []).filter(function (x) { return x && /^https?:\/\//i.test(str(x.url)); });
    return out;
  }

  // ---------- Recherche « selon mon profil » ----------
  function rechercheDepuisProfil(profil) {
    var r = nouvelleRecherche();
    var titres = [str(profil.identite && profil.identite.titre)].concat((profil.experiences || []).slice(0, 3).map(function (e) { return str(e.poste); }));
    var vus = {};
    r.intitules = titres.filter(function (t) { var k = sansAccents(t); if (!t || vus[k]) return false; vus[k] = true; return true; }).slice(0, 4);
    var ville = str(profil.identite && profil.identite.ville);
    var dep = /\((\d{2,3}|2[AB])\)/i.exec(ville);
    r.lieu = ville.replace(/\s*\(.*\)\s*$/, '');
    if (dep) r.departement = dep[1];
    var km = /(\d{1,3})\s*km/i.exec(str(profil.identite && profil.identite.mobilite));
    if (km) r.rayon = Number(km[1]);
    if (!/\b(b|permis)\b/i.test(str(profil.identite && profil.identite.permis))) r.sansPermis = true;
    r.nom = 'Selon mon profil';
    return r;
  }

  // ---------- Adresses à visiter / requêtes API ----------
  // Intitulés utilisés : ceux de la recherche ; sans intitulé, une recherche « sur les critères
  // seulement » (mot-clé vide : lieu, contrat, date… restent appliqués).
  function intitulesEffectifs(r) {
    var l = liste(r.intitules);
    if (l.length) return { liste: l.slice(0, 5), criteresSeuls: false };
    return { liste: [''], criteresSeuls: true };
  }
  function postesDuProfil(profil) { return profil ? rechercheDepuisProfil(profil).intitules.slice(0, 4) : []; }

  // Pages suivantes des résultats (paramètre propre à chaque site). Le paramètre déjà présent
  // dans l'adresse (ex. adresse collée) est remplacé.
  var PAGINATION = {
    indeed: ['start', function (n) { return (n - 1) * 10; }],
    linkedin: ['start', function (n) { return (n - 1) * 25; }],
    hellowork: ['p', function (n) { return n; }],
    meteojob: ['page', function (n) { return n; }],
    francetravail: ['range', function (n) { return ((n - 1) * 20) + '-' + (n * 20 - 1); }],
    wttj: ['page', function (n) { return n; }],
    apec: ['page', function (n) { return n - 1; }]
  };
  var PAGES_MAX = 100;
  function pageSuivante(site, u, n) {
    var pg = PAGINATION[site];
    u = str(u);
    if (n <= 1) return u;
    if (!pg) return '';
    var diese = u.indexOf('#'), fin = diese >= 0 ? u.slice(diese) : '';
    if (diese >= 0) u = u.slice(0, diese);
    u = u.replace(new RegExp('([?&])' + pg[0] + '=[^&]*(&|$)'), function (_m, a, b) { return b ? a : ''; }).replace(/[?&]$/, '');
    return u + (u.indexOf('?') >= 0 ? '&' : '?') + pg[0] + '=' + pg[1](n) + fin;
  }

  // Une adresse collée qui n'a pas de « ? » est souvent une page de formulaire, pas des résultats.
  function adresseResultatsDouteuse(u) {
    u = str(u);
    return /^https?:\/\//i.test(u) && u.indexOf('?') < 0 && !estLienOffre(u) && !/\/(emplois?|jobs?|offres?)\/[^\/]*[-_][^\/]*/i.test(u.replace(/^https?:\/\/[^\/]+/, ''));
  }

  // Première page de chaque site ; « paginable » = les pages suivantes peuvent être lues
  // (avec pageSuivante) jusqu'à ce qu'elles n'apportent plus d'offre.
  // ---------- Mémoire des offres (ignorées, supprimées) et actions groupées ----------
  var MAX_OFFRES = 1000, MAX_MEMOIRE = 20000;
  function memoriser(veille, o, type) {
    veille.memoire = veille.memoire || {};
    if (o.cle) veille.memoire[o.cle] = type;
    if (o.empreinte && type !== 'v') veille.memoire['e:' + o.empreinte] = type;
    var cles = Object.keys(veille.memoire);
    if (cles.length > MAX_MEMOIRE) cles.slice(0, cles.length - MAX_MEMOIRE).forEach(function (k) { delete veille.memoire[k]; });
  }
  function parIds(veille, ids) {
    var voulu = {};
    (ids || []).forEach(function (id) { voulu[id] = 1; });
    return veille.offres.filter(function (o) { return voulu[o.id]; });
  }
  function ignorerOffres(veille, ids, raison) {
    var l = parIds(veille, ids).filter(function (o) { return o.statut !== 'candidature'; });
    l.forEach(function (o) { o.statut = 'ignoree'; o.raisonIgnore = raison || o.raisonIgnore || 'autre'; memoriser(veille, o, 'i'); });
    return l.length;
  }
  function remettreOffre(veille, o) {
    o.statut = 'vue'; delete o.raisonIgnore;
    if (veille.memoire) { delete veille.memoire[o.cle]; if (o.empreinte) delete veille.memoire['e:' + o.empreinte]; }
  }
  function marquerVues(veille, ids) {
    var l = parIds(veille, ids).filter(function (o) { return o.statut === 'nouvelle'; });
    l.forEach(function (o) { o.statut = 'vue'; });
    return l.length;
  }
  // Supprimer : l'offre sort de la liste et ne reviendra plus.
  function supprimerOffres(veille, ids) {
    var l = parIds(veille, ids);
    l.forEach(function (o) { memoriser(veille, o, 's'); });
    var retires = {};
    l.forEach(function (o) { retires[o.id] = 1; });
    veille.offres = veille.offres.filter(function (o) { return !retires[o.id]; });
    return l.length;
  }
  // Nettoyer : retire les offres qui ne respectent plus les critères actuels de leur recherche
  // (ex. hors du rayon). Elles pourront revenir si les critères changent.
  function nettoyerOffres(veille) {
    var ctx = { entreprisesExclues: veille.entreprisesExclues, entreprisesFavorites: veille.entreprisesFavorites };
    var avant = veille.offres.length;
    veille.offres = veille.offres.filter(function (o) {
      if (o.statut === 'ignoree' || o.statut === 'candidature') return true;
      if (pageDeRecherche(o.url)) return false; // lien vers une page de recherche, pas vers l'annonce
      var r = veille.recherches.filter(function (x) { return x.id === o.rechercheId; })[0];
      if (!r) return true;
      return !raisonsExclusion(o, r, ctx).length;
    });
    return avant - veille.offres.length;
  }
  // Vider : toute la liste part et ces offres ne reviendront plus (sauf « Oublier »).
  function viderOffres(veille) {
    var n = 0;
    veille.offres.forEach(function (o) { if (o.statut !== 'candidature') { memoriser(veille, o, 's'); n++; } });
    veille.offres = veille.offres.filter(function (o) { return o.statut === 'candidature'; });
    return n;
  }
  function oublierMemoire(veille) {
    var n = Object.keys(veille.memoire || {}).filter(function (k) { return k.indexOf('e:') !== 0; }).length;
    veille.memoire = {};
    veille.offres.forEach(function (o) { if (o.statut === 'ignoree') memoriser(veille, o, 'i'); });
    return n;
  }
  function tailleMemoire(veille) { return Object.keys(veille.memoire || {}).filter(function (k) { return k.indexOf('e:') !== 0; }).length; }

  // ---------- Profils de recherche enregistrés (réutilisables) ----------
  function resumeRecherche(r) {
    var bouts = [liste(r.intitules).join(', ') || 'tous métiers'];
    if (str(r.lieu)) bouts.push(str(r.lieu) + (rayonKm(r) ? ' + ' + rayonKm(r) + ' km' : ' (ville seule)'));
    if ((r.contrats || []).length) bouts.push(r.contrats.map(function (c) { return (CONTRATS.filter(function (x) { return x.id === c; })[0] || { nom: c }).nom; }).join(', '));
    if (salaireAnnuelDemande(r)) bouts.push('≥ ' + str(r.salaireMin) + ' € / ' + (r.periodeSalaire || 'mois'));
    return bouts.join(' · ');
  }
  // Enregistre une copie de la recherche (un profil du même nom est remplacé).
  function enregistrerProfilRecherche(veille, r, nom, aujourdhui) {
    nom = str(nom) || str(r.nom) || liste(r.intitules).slice(0, 2).join(', ') || 'Profil de recherche';
    var copie = migrerRecherche(JSON.parse(JSON.stringify(r)));
    delete copie.id;
    var deja = veille.profilsRecherche.filter(function (x) { return x.nom.toLowerCase() === nom.toLowerCase(); })[0];
    if (deja) { deja.recherche = copie; deja.enregistreLe = aujourdhui || Core.todayISO(); return { profil: deja, remplace: true }; }
    var p = { id: Core.uid('prof'), nom: nom.slice(0, 80), enregistreLe: aujourdhui || Core.todayISO(), recherche: copie };
    veille.profilsRecherche.push(p);
    return { profil: p, remplace: false };
  }
  // Crée une nouvelle recherche active à partir d'un profil enregistré.
  function utiliserProfilRecherche(veille, id) {
    var p = veille.profilsRecherche.filter(function (x) { return x.id === id; })[0];
    if (!p) return null;
    var r = migrerRecherche(JSON.parse(JSON.stringify(p.recherche)));
    r.id = Core.uid('rech'); r.active = true; r.nom = p.nom;
    veille.recherches.push(r);
    return r;
  }

  function adressesRecherche(r) {
    var out = [];
    var intit = intitulesEffectifs(r), intitules = intit.liste;
    intitules.forEach(function (q) {
      SITES_RECHERCHE.forEach(function (s) {
        if ((r.sites || []).indexOf(s.id) < 0) return;
        out.push({ site: s.id, nom: s.nom + (intitules.length > 1 ? ' — ' + q : '') + (intit.criteresSeuls ? ' (critères seuls)' : ''), url: s.url(r, q), sure: s.sure, paginable: !!PAGINATION[s.id] });
      });
    });
    (r.urlsPerso || []).map(str).filter(function (u) { return /^https?:\/\//i.test(u); }).forEach(function (u) {
      var info = Core.analyserUrl(u);
      out.push({ site: info.site, nom: info.nom + ' (ta recherche)', url: u, sure: true, perso: true, paginable: !!PAGINATION[info.site] });
    });
    return out;
  }

  function requeteAdzuna(r, q, ids, page) {
    var p = ['app_id=' + enc(ids.id), 'app_key=' + enc(ids.cle), 'results_per_page=50', 'sort_by=date', 'max_days_old=' + (Number(r.jours) || 1), 'content-type=application/json'];
    if (str(q)) p.push('what=' + enc(q));
    if (str(r.lieu)) { p.push('where=' + enc(r.lieu)); p.push('distance=' + Math.max(1, rayonKm(r))); }
    var exclus = liste(r.exclure).filter(function (m) { return !/\s/.test(m); });
    if (exclus.length) p.push('what_exclude=' + enc(exclus.join(' ')));
    if (r.tempsTravail === 'plein') p.push('full_time=1');
    if (r.tempsTravail === 'partiel') p.push('part_time=1');
    if (r.contrats.length === 1 && r.contrats[0] === 'cdi') p.push('permanent=1');
    var sal = salaireAnnuelDemande(r);
    if (sal) p.push('salary_min=' + sal);
    return 'https://api.adzuna.com/v1/api/jobs/fr/search/' + Math.max(1, Number(page) || 1) + '?' + p.join('&');
  }

  var FT_JETON = 'https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire';
  var FT_SCOPE = 'api_offresdemploiv2 o2dsoffre';
  function requeteFranceTravail(r, q, debut) {
    var types = { cdi: 'CDI', cdd: 'CDD', interim: 'MIS', saisonnier: 'SAI' };
    debut = Math.max(0, Number(debut) || 0);
    var p = ['range=' + debut + '-' + (debut + 149), 'sort=1'];
    if (str(q)) p.unshift('motsCles=' + enc(q));
    var dep = str(r.departement).replace(/[^0-9AB]/gi, '');
    var c = centreRecherche(r);
    if (c) { p.push('commune=' + c.code); p.push('distance=' + rayonKm(r)); }
    else if (dep) p.push('departement=' + dep);
    var tc = r.contrats.map(function (c) { return types[c]; }).filter(Boolean);
    if (tc.length) p.push('typeContrat=' + tc.join(','));
    var jours = Number(r.jours) || 1;
    var d = new Date(Date.now() - jours * 86400000);
    p.push('minCreationDate=' + d.toISOString().replace(/\.\d{3}Z$/, 'Z'));
    p.push('maxCreationDate=' + new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'));
    if (r.tempsTravail === 'plein') p.push('tempsPlein=true');
    if (r.tempsTravail === 'partiel') p.push('tempsPlein=false');
    if (r.niveau === 'cadre') p.push('qualification=9');
    if (r.niveau === 'non-cadre') p.push('qualification=0');
    if (r.handicap) p.push('accesTravailleurHandicape=true');
    return 'https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?' + p.join('&');
  }

  // Conversion des réponses des API en offres au format commun.
  function depuisAdzuna(json) {
    return (json && Array.isArray(json.results) ? json.results : []).map(function (x) {
      var sal = x.salary_min ? Math.round(x.salary_min) + (x.salary_max && x.salary_max !== x.salary_min ? ' à ' + Math.round(x.salary_max) : '') + ' € par an' : '';
      return {
        url: str(x.redirect_url), titre: str(x.title).replace(/<[^>]+>/g, ''), entreprise: str(x.company && x.company.display_name),
        lieu: str(x.location && x.location.display_name), description: str(x.description).replace(/<[^>]+>/g, ''),
        contrat: { permanent: 'CDI', contract: 'CDD' }[x.contract_type] || '', tempsTravail: { full_time: 'Temps plein', part_time: 'Temps partiel' }[x.contract_time] || '',
        salaire: sal, salaireAnnuel: x.salary_min ? Math.round(x.salary_min) : 0, date: str(x.created).slice(0, 10), source: 'adzuna'
      };
    });
  }
  function depuisFranceTravail(json) {
    return (json && Array.isArray(json.resultats) ? json.resultats : []).map(function (x) {
      return {
        url: 'https://candidat.francetravail.fr/offres/recherche/detail/' + str(x.id), titre: str(x.intitule),
        entreprise: str(x.entreprise && x.entreprise.nom), lieu: str(x.lieuTravail && x.lieuTravail.libelle), description: str(x.description),
        contrat: str(x.typeContratLibelle || x.typeContrat), tempsTravail: str(x.dureeTravailLibelleConverti || x.dureeTravailLibelle),
        salaire: str(x.salaire && x.salaire.libelle), experience: str(x.experienceLibelle), date: str(x.dateCreation).slice(0, 10),
        permisExige: Array.isArray(x.permis) && x.permis.length > 0, source: 'francetravail'
      };
    });
  }

  // ---------- Reconnaissance des offres et doublons ----------
  var MOTIFS_OFFRE = [
    /[?&](jk|vjk)=[a-z0-9]{8,}/i, /linkedin\.com\/jobs\/view\//i, /\/offres\/recherche\/detail\/[A-Za-z0-9]+/i,
    /hellowork\.com\/fr-fr\/emplois\/\d+\.html/i, /welcometothejungle\.com\/[a-z]{2}\/companies\/[^\/]+\/jobs\/[^\/?#]+/i,
    /apec\.fr\/.*detail-offre/i, /meteojob\.com\/.*offre-d-emploi/i, /cadremploi\.fr\/emploi\/detail_offre/i,
    /choisirleservicepublic\.gouv\.fr\/offre-emploi\//i, /adzuna\.[a-z.]+\/(land\/)?(ad|details)\/\d+/i
  ];
  // Lien vers une page de recherche ou de liste (et non vers une annonce) : sur les sites connus,
  // seule l'adresse propre à une annonce est acceptée.
  var SITES_MOTIF = { indeed: 0, linkedin: 1, francetravail: 2, hellowork: 3, wttj: 4, apec: 5, meteojob: 6, cadremploi: 7, servicepublic: 8, adzuna: 9 };
  function pageDeRecherche(url) {
    url = str(url);
    if (!/^https?:\/\//i.test(url)) return true;
    var site = Core.analyserUrl(url).site;
    if (SITES_MOTIF[site] !== undefined) return !MOTIFS_OFFRE[SITES_MOTIF[site]].test(url);
    var sansQuery = url.replace(/^https?:\/\/[^\/]+/, '').split(/[?#]/)[0];
    return /(recherche|search|resultats?|results|liste|list)\/?$/i.test(sansQuery);
  }
  function estLienOffre(url) {
    url = str(url);
    if (!/^https?:\/\//i.test(url)) return false;
    for (var i = 0; i < MOTIFS_OFFRE.length; i++) if (MOTIFS_OFFRE[i].test(url)) return true;
    var chemin = url.replace(/^https?:\/\/[^\/]+/, '').split('#')[0];
    var sansQuery = chemin.split('?')[0];
    if (/recherche|search|liste|list\b|resultats|results/i.test(sansQuery.slice(-25))) return false;
    var mots = '(offre|offres|job|jobs|emploi|emplois|annonce|annonces|poste|postes|mission|missions|career|careers|carriere|carrieres|vacancy|vacancies|position|positions|recrutement)';
    if (new RegExp(mots + '[\\/_-][^?]*\\d{3,}', 'i').test(chemin)) return true;
    // Adresse « lisible » sans numéro : /offres/assistant-commercial-h-f-lyon (au moins 3 tirets).
    return new RegExp('\\/' + mots + '\\/[a-z0-9]+(-[a-z0-9]+){3,}\\/?$', 'i').test(sansQuery);
  }

  // Ajoute un site à surveiller (n'importe quel lien de page de résultats).
  function ajouterSitePerso(veille, url, nom) {
    url = str(url);
    if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) return { erreur: 'Colle une adresse complète qui commence par https://' };
    var cle = url.replace(/\/+$/, '').toLowerCase();
    if (veille.sitesPerso.some(function (x) { return x.url.replace(/\/+$/, '').toLowerCase() === cle; })) return { erreur: 'Ce lien est déjà dans ta liste.' };
    var info = Core.analyserUrl(url);
    var accueil = /^https?:\/\/[^\/]+\/?([a-z]{2}(-[a-z]{2})?\/?)?$/i.test(url) || adresseResultatsDouteuse(url);
    var site = { id: Core.uid('site'), url: url, nom: str(nom) || info.nom };
    veille.sitesPerso.push(site);
    return { site: site, avertissement: accueil ? "Cette adresse ressemble à une page d'accueil ou à un formulaire vide : fais d'abord ta recherche sur le site (poste, ville), puis copie l'adresse de la page qui affiche la liste des offres (elle contient en général un « ? »)." : '' };
  }
  function cleOffre(url) {
    var u = Core.analyserUrl(url).url;
    return u.replace(/^https?:\/\/(www\.|fr\.|[a-z]{2}\.)?/i, '').replace(/[?#].*$/, function (q) {
      var jk = /[?&](jk|vjk)=([a-z0-9]+)/i.exec(q);
      return jk ? '?jk=' + jk[2] : '';
    }).replace(/\/+$/, '').toLowerCase();
  }
  // Même offre publiée sur plusieurs sites : même intitulé + même entreprise + même ville.
  function empreinteOffre(o) {
    var ent = mots(o.entreprise).join(' ');
    if (!ent) return '';
    var titre = mots(String(o.titre || '').replace(/\((h|f)\s*\/\s*(h|f)\)|\b(h|f)\s*\/\s*(h|f)\b/gi, '')).join(' ');
    var ville = mots(String(o.lieu || '').replace(/\d+/g, ''))[0] || '';
    return titre + '|' + ent + '|' + ville;
  }

  // ---------- Salaire et expérience ----------
  function salaireAnnuelDemande(r) {
    var s = Number(String(r.salaireMin || '').replace(/\s/g, '').replace(',', '.'));
    if (!s) return 0;
    return Math.round(r.periodeSalaire === 'an' ? s : r.periodeSalaire === 'heure' ? s * 1607 : s * 12);
  }
  // Lit un salaire annuel (brut) dans un texte du type « Mensuel de 2000 Euros à 2200 Euros », « 28 k€ / an ».
  function salaireAnnuelOffre(o) {
    if (o.salaireAnnuel) return o.salaireAnnuel;
    var t = sansAccents(o.salaire || '') || '';
    if (!t) {
      var d = sansAccents((o.description || '') + ' ' + (o.extrait || ''));
      var m0 = /(\d[\d\s.,]*)\s*(k|000)?\s*(€|euros?)\s*(brut)?\s*(par|\/)?\s*(an|annuel|mois|mensuel|heure|h)\b/.exec(d);
      if (!m0) return 0;
      t = m0[0];
    }
    var m = /(\d[\d\s]*(?:[.,]\d+)?)\s*(k)?/.exec(t);
    if (!m) return 0;
    var n = Number(m[1].replace(/\s/g, '').replace(',', '.'));
    if (m[2] || /k\s*€|k€/.test(t)) n *= 1000;
    if (/horaire|heure|\/\s*h\b|\bh\b/.test(t) && n < 200) return Math.round(n * 1607);
    if (/mensuel|mois/.test(t) || (n >= 800 && n < 15000)) return Math.round(n * 12);
    return Math.round(n);
  }
  function anneesExperience(o) {
    var e = sansAccents(o.experience || '');
    var me = /(\d{1,2})\s*an/.exec(e);
    if (me) return Number(me[1]);
    if (/debutant/.test(e)) return 0;
    var t = sansAccents((o.experience || '') + ' ' + (o.description || '').slice(0, 3000));
    if (/debutant accepte/.test(t) && !/\d+\s*an/.test(sansAccents(o.experience || ''))) return 0;
    var m = /(\d{1,2})\s*(?:a\s*\d+\s*)?an(?:\(s\)|s|nee)?s?\s*(?:d'|d |minimum|mini)?\s*(?:d'?\s*)?experience|experience\s*(?:exigee|requise|souhaitee|minimum)?\s*(?:de|d'au moins)?\s*(\d{1,2})\s*an/.exec(t);
    return m ? Number(m[1] || m[2]) : null;
  }
  function moisCDD(o) {
    var m = /(\d{1,2})\s*mois/.exec(sansAccents((o.contrat || '') + ' ' + (o.extrait || '')));
    return m ? Number(m[1]) : null;
  }

  // ---------- Filtres ----------
  // Renvoie la liste des raisons d'écarter l'offre (vide = offre gardée).
  function raisonsExclusion(o, r, ctx) {
    ctx = ctx || {};
    var titre = str(o.titre), texte = [o.titre, o.entreprise, o.lieu, o.extrait, o.description, o.contrat, o.tempsTravail].join(' ');
    var avecDescription = str(o.description).length > 150;
    var raisons = [];
    var oblig = liste(r.motsObligatoires);
    if (oblig.length && !oblig.some(function (m) { return contientMot(titre, m); })) raisons.push('aucun mot obligatoire dans l\'intitulé');
    var exclu = liste(r.exclure).filter(function (m) { return contientMot(titre + ' ' + str(o.extrait) + ' ' + str(o.contrat), m); });
    if (exclu.length) raisons.push('mot exclu : ' + exclu[0]);
    var ent = sansAccents(o.entreprise);
    var noire = liste(ctx.entreprisesExclues).filter(function (e) { return ent && ent.indexOf(sansAccents(e)) >= 0; });
    if (noire.length) raisons.push('entreprise exclue');
    if (r.exclureInterim && (AGENCES_INTERIM.some(function (a) { return ent && (' ' + ent + ' ').indexOf(' ' + a) >= 0; }) || /agence d'?\s*interim|mission d'?\s*interim/i.test(sansAccents(texte)))) raisons.push('agence d\'intérim');
    if (r.exclureCabinets && (CABINETS.some(function (a) { return ent && (' ' + ent + ' ').indexOf(' ' + a + ' ') >= 0; }) || /cabinet de recrutement|pour le compte de notre client|notre client,? (un|une|leader)/i.test(sansAccents(texte)))) raisons.push('cabinet de recrutement');
    var villes = liste(r.villesExclues).filter(function (v) { return contientMot(o.lieu, v); });
    if (villes.length) raisons.push('ville exclue : ' + villes[0]);
    // Distance réelle entre la ville de l'offre et la ville choisie (base des communes sur l'appareil).
    var geo = lieuOffre(o, r); // recalculé : la ville ou le rayon ont pu changer depuis
    if (geo.statut === 'hors') raisons.push('trop loin : ' + geo.ville + ' à ' + geo.km + ' km (rayon ' + rayonKm(r) + ' km)');
    if (geo.statut === 'departement' && !geo.memeDep && geo.horsRayon) raisons.push('hors zone : ' + geo.ville);
    if (r.lieuStrict && !geo.sansCentre && (geo.statut === 'inconnu' || geo.statut === 'departement')) raisons.push('ville de l\'offre non reconnue');
    if (r.contrats && r.contrats.length) {
      var detectes = CONTRATS.filter(function (c) { return c.motifs.some(function (m) { return m.test(titre + ' ' + str(o.contrat) + ' ' + str(o.extrait)); }); }).map(function (c) { return c.id; });
      if (detectes.length && !detectes.some(function (c) { return r.contrats.indexOf(c) >= 0; })) raisons.push('contrat non souhaité');
    }
    var dureeMin = Number(r.dureeMinCDD) || 0;
    var duree = moisCDD(o);
    if (dureeMin && duree !== null && /cdd/i.test(str(o.contrat) + titre) && duree < dureeMin) raisons.push('CDD trop court (' + duree + ' mois)');
    var tt = sansAccents(str(o.tempsTravail) + ' ' + titre + ' ' + str(o.extrait));
    if (r.tempsTravail === 'plein' && /temps partiel/.test(tt)) raisons.push('temps partiel');
    if (r.tempsTravail === 'partiel' && /temps plein/.test(tt) && !/partiel/.test(tt)) raisons.push('temps plein');
    (r.horairesExclus || []).forEach(function (id) {
      var hz = HORAIRES.filter(function (x) { return x.id === id; })[0];
      if (hz && hz.motifs.some(function (m) { return m.test(titre + ' ' + str(o.extrait) + ' ' + str(o.description).slice(0, 4000)); })) raisons.push('horaires : ' + hz.nom.toLowerCase());
    });
    var salMin = salaireAnnuelDemande(r);
    var sal = salaireAnnuelOffre(o);
    if (salMin && sal && sal < salMin) raisons.push('salaire trop bas');
    if (r.masquerSansSalaire && !sal) raisons.push('salaire non indiqué');
    var expMax = r.experienceMax === '' || r.experienceMax == null ? null : Number(r.experienceMax);
    if (expMax !== null && !isNaN(expMax)) {
      var ans = anneesExperience(o);
      if (ans !== null && ans > expMax) raisons.push('expérience demandée : ' + ans + ' ans');
    }
    if (r.niveau === 'non-cadre' && /\bcadre\b/i.test(sansAccents(titre))) raisons.push('poste cadre');
    if (r.sansPermis && (o.permisExige || /permis\s*(b\s*)?(exige|obligatoire|indispensable|requis)/i.test(sansAccents(str(o.description) + ' ' + str(o.extrait))))) raisons.push('permis exigé');
    if (avecDescription && r.teletravail === 'complet' && !/(teletravail|remote)\s*(complet|total|100|integral)|full remote|100\s*%\s*(teletravail|remote)/i.test(sansAccents(o.description))) raisons.push('pas en télétravail complet');
    if (avecDescription && r.teletravail === 'partiel' && !/teletravail|remote|hybride/i.test(sansAccents(o.description))) raisons.push('pas de télétravail');
    if (r.masquerSansDescription && !avecDescription && str(o.extrait).length < 80) raisons.push('annonce sans description');
    return raisons;
  }

  // ---------- Note de pertinence (gratuite) ----------
  function notePertinence(o, r, profil, ctx) {
    ctx = ctx || {};
    var raisons = [];
    var titre = str(o.titre);
    var texte = [titre, o.extrait, o.description].join(' ');
    // 1) Intitulé (45 points)
    var cibles = liste(r.intitules).concat([str(profil && profil.identite && profil.identite.titre)]).concat(((profil && profil.experiences) || []).slice(0, 4).map(function (e) { return e.poste; })).filter(Boolean);
    var motsTitre = mots(titre);
    var meilleur = 0;
    cibles.forEach(function (c) {
      var mc = mots(c);
      if (!mc.length) return;
      var communs = mc.filter(function (m) { return motsTitre.indexOf(m) >= 0 || motsTitre.some(function (t) { return t.length > 4 && m.length > 4 && t.slice(0, 5) === m.slice(0, 5); }); }).length;
      meilleur = Math.max(meilleur, communs / mc.length);
    });
    var pIntitule = Math.round(meilleur * 45);
    if (meilleur >= 0.99) raisons.push('intitulé correspondant'); else if (meilleur >= 0.5) raisons.push('intitulé proche');
    // 2) Compétences du profil présentes dans l'offre (30 points)
    var comps = ((profil && profil.competences) || []).map(function (c) { return c.nom; }).filter(function (n) { return n && n.length >= 2; });
    var trouvees = comps.filter(function (c) { return contientMot(texte, c); });
    var pComp = str(o.description).length > 150 || str(o.extrait).length > 150 ? Math.round(Math.min(trouvees.length, 4) / 4 * 30) : 10;
    if (trouvees.length) raisons.push(trouvees.length + ' compétence' + (trouvees.length > 1 ? 's' : '') + ' (' + trouvees.slice(0, 3).join(', ') + ')');
    // 3) Lieu (10) et contrat (10)
    var g = lieuOffre(o, r);
    var pLieu = !str(r.lieu) ? 10 : g.statut === 'dans' ? 10 : g.statut === 'hors' ? 0 : !str(o.lieu) ? 3 : contientMot(o.lieu, r.lieu) ? 10 : 4;
    if (g.statut === 'dans' && g.km !== undefined) raisons.push(g.km <= 1 ? 'dans la ville choisie' : 'à ' + g.km + ' km');
    if (str(r.lieu) && !g.sansCentre && (g.statut === 'inconnu' || g.statut === 'departement')) raisons.push('lieu à vérifier');
    var detectes = CONTRATS.filter(function (c) { return c.motifs.some(function (m) { return m.test(titre + ' ' + str(o.contrat) + ' ' + str(o.extrait)); }); }).map(function (c) { return c.id; });
    var pContrat = !(r.contrats || []).length ? 10 : !detectes.length ? 5 : detectes.some(function (c) { return r.contrats.indexOf(c) >= 0; }) ? 10 : 0;
    // 4) Bonus
    var bonus = 0;
    var ent = sansAccents(o.entreprise);
    if (ent && liste(ctx.entreprisesFavorites).some(function (e) { return ent.indexOf(sansAccents(e)) >= 0; })) { bonus += 10; raisons.push('entreprise favorite'); }
    var sal = salaireAnnuelOffre(o), salMin = salaireAnnuelDemande(r);
    if (sal && salMin && sal >= salMin) { bonus += 5; raisons.push('salaire OK'); }
    return { note: Math.max(0, Math.min(100, pIntitule + pComp + pLieu + pContrat + bonus)), raisons: raisons };
  }

  function dejaPostule(o, candidatures) {
    var ent = mots(o.entreprise).join(' ');
    if (!ent) return false;
    return (candidatures || []).some(function (c) { return c.statut !== 'brouillon' && mots(c.entreprise).join(' ') === ent; });
  }

  // ---------- Fusion des offres trouvées ----------
  // Renvoie { nouvelles, ecartees, doublons }.
  // Reconnaissance « large » pour un site inconnu : liens du même site, texte qui ressemble à
  // un intitulé de poste, adresse avec un identifiant (chiffres ou au moins 3 tirets).
  var MOTS_NAVIGATION = /^(accueil|connexion|se connecter|inscription|cr[ée]er (un )?compte|mon compte|recherche|rechercher|filtres?|trier|suivant|pr[ée]c[ée]dent|page \d+|\d+|voir plus|plus d'offres|aide|contact|cookies?|mentions l[ée]gales|confidentialit[ée]|cgu|cgv|blog|actualit[ée]s|entreprises?|recruteurs?|employeurs?|t[ée]l[ée]charger|partager|alerte|cr[ée]er une alerte|menu|fermer|retour)$/i;
  function liensOffresLarges(liens, urlPage) {
    var hote = (/^https?:\/\/([^\/?#]+)/i.exec(String(urlPage || '')) || [])[1] || '';
    var racine = hote.split('.').slice(-2).join('.');
    var parChemin = {};
    var candidats = (liens || []).filter(function (l) {
      var u = str(l.url), t = str(l.titre);
      var h = (/^https?:\/\/([^\/?#]+)/i.exec(u) || [])[1] || '';
      if (!h || (racine && h.split('.').slice(-2).join('.') !== racine)) return false;
      var chemin = u.replace(/^https?:\/\/[^\/]+/, '').split(/[?#]/)[0];
      if (chemin.length < 6 || /\.(pdf|jpg|png|css|js)$/i.test(chemin)) return false;
      if (t.length < 8 || t.length > 140 || MOTS_NAVIGATION.test(t)) return false;
      var dernier = chemin.replace(/\/+$/, '').split('/').pop();
      if (!(/[a-z0-9]*\d[a-z0-9]*/i.test(dernier) && /\d{3,}|[a-z]+\d|\d+[a-z]/i.test(dernier)) && (dernier.match(/-/g) || []).length < 3) return false;
      var gabarit = chemin.replace(/\/[^\/]*$/, '');
      parChemin[gabarit] = (parChemin[gabarit] || 0) + 1;
      return true;
    });
    // On garde les liens qui partagent le même « dossier » qu'au moins 2 autres (liste de résultats).
    return candidats.filter(function (l) {
      var chemin = str(l.url).replace(/^https?:\/\/[^\/]+/, '').split(/[?#]/)[0];
      return parChemin[chemin.replace(/\/[^\/]*$/, '')] >= 3;
    }).filter(function (l) { return !pageDeRecherche(l.url); }).map(function (l) { return Object.assign({}, l, { valide: true }); });
  }

  // IA : trier les liens d'une page de résultats pour garder les offres.
  var SCHEMA_TRI_LIENS = { type: 'object', additionalProperties: false, required: ['offres'], properties: { offres: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['url', 'titre', 'entreprise', 'lieu'], properties: { url: { type: 'string' }, titre: { type: 'string' }, entreprise: { type: 'string' }, lieu: { type: 'string' } } } } } };
  function buildPromptTriLiens(liens, urlPage) {
    var l = (liens || []).slice(0, 250).map(function (x) { return { url: x.url, texte: str(x.titre).slice(0, 120), contexte: str(x.extrait).slice(0, 160) }; });
    return [
      "Voici les liens d'une page de résultats de recherche d'emploi (" + urlPage + ").",
      "Garde UNIQUEMENT les liens qui mènent à UNE offre d'emploi précise (pas les menus, filtres, pages de recherche, entreprises, conseils, connexion).",
      "Pour chaque offre : l'adresse exacte telle que donnée, l'intitulé du poste, l'entreprise et le lieu s'ils apparaissent dans le texte ou le contexte (sinon \"\"). N'invente rien.",
      'LIENS : ' + JSON.stringify(l),
      'Réponds UNIQUEMENT avec un objet JSON : {"offres":[{"url":"","titre":"","entreprise":"","lieu":""}]}'
    ].join('\n');
  }
  function offresDepuisTriIA(rep, liens) {
    var connus = {};
    (liens || []).forEach(function (l) { connus[str(l.url)] = l; });
    return ((rep && rep.offres) || []).filter(function (o) { return connus[str(o.url)] && !pageDeRecherche(o.url); }).map(function (o) {
      var l = connus[str(o.url)];
      return { url: l.url, titre: str(o.titre) || l.titre, entreprise: str(o.entreprise), lieu: str(o.lieu), extrait: l.extrait, source: 'site', valide: true };
    });
  }

  function fusionnerOffres(veille, trouvees, recherche, aujourdhui, contexte) {
    aujourdhui = aujourdhui || Core.todayISO();
    contexte = contexte || {};
    var r = recherche || nouvelleRecherche();
    var ctx = { entreprisesExclues: veille.entreprisesExclues, entreprisesFavorites: veille.entreprisesFavorites };
    var parCle = {}, parEmpreinte = {};
    veille.offres.forEach(function (o) { parCle[o.cle] = o; if (o.empreinte) parEmpreinte[o.empreinte] = o; });
    var nouvelles = [], ecartees = 0, doublons = 0;
    (trouvees || []).forEach(function (t) {
      if (!t || !(t.valide || estLienOffre(t.url)) || pageDeRecherche(t.url)) return;
      var cle = cleOffre(t.url);
      if (parCle[cle] || veille.memoire[cle]) return; // déjà connue, ignorée ou supprimée
      var titre = str(t.titre).replace(/\s+/g, ' ').slice(0, 160);
      var o = {
        cle: cle, titre: titre, entreprise: str(t.entreprise).slice(0, 100), lieu: str(t.lieu).slice(0, 80),
        extrait: str(t.extrait).slice(0, 300), description: str(t.description).slice(0, 3000),
        contrat: str(t.contrat).slice(0, 60), tempsTravail: str(t.tempsTravail).slice(0, 60), salaire: str(t.salaire).slice(0, 120),
        salaireAnnuel: Number(t.salaireAnnuel) || 0, experience: str(t.experience).slice(0, 80), permisExige: !!t.permisExige, date: str(t.date).slice(0, 10)
      };
      o.geo = lieuOffre(o, r);
      if (raisonsExclusion(o, r, ctx).length) { ecartees++; parCle[cle] = { exclue: true }; return; }
      var emp = empreinteOffre(o);
      if (emp && veille.memoire['e:' + emp]) { doublons++; parCle[cle] = { exclue: true }; return; }
      if (emp && parEmpreinte[emp]) {
        var deja = parEmpreinte[emp];
        if (deja.site) { deja.autresSources = (deja.autresSources || []).concat(Core.analyserUrl(t.url).nom).filter(function (x, i, a) { return a.indexOf(x) === i && x !== deja.site; }); }
        doublons++; parCle[cle] = deja; return;
      }
      var info = Core.analyserUrl(t.url);
      var n = notePertinence(o, r, contexte.profil, ctx);
      var rf = Core.referenceOffre(t.url, [o.description, o.extrait].join(' '));
      var offre = Object.assign(o, {
        id: Core.uid('off'), url: info.url, titre: titre || 'Offre ' + info.nom, empreinte: emp,
        site: t.source === 'adzuna' ? 'Adzuna' : t.source === 'francetravail' ? 'France Travail' : info.nom,
        source: t.source || 'site', rechercheId: r.id, trouveeLe: aujourdhui, statut: 'nouvelle',
        note: n.note, raisonsNote: n.raisons, dejaPostule: dejaPostule(o, contexte.candidatures), reference: rf.reference
      });
      parCle[cle] = offre;
      if (emp) parEmpreinte[emp] = offre;
      nouvelles.push(offre);
    });
    var toutes = nouvelles.concat(veille.offres);
    // Au-delà de MAX_OFFRES, les plus anciennes déjà vues sortent de la liste mais restent en mémoire.
    toutes.slice(MAX_OFFRES).forEach(function (o) { if (o.statut !== 'nouvelle') memoriser(veille, o, o.statut === 'ignoree' ? 'i' : 'v'); });
    veille.offres = toutes.slice(0, MAX_OFFRES);
    return { nouvelles: nouvelles, ecartees: ecartees, doublons: doublons };
  }

  function noteAffichee(o) { return typeof o.noteIA === 'number' ? o.noteIA : (typeof o.note === 'number' ? o.note : 50); }
  function estPertinente(o, veille) { return noteAffichee(o) >= (Number(veille.seuil) || 0) && !(veille.cacherDejaPostule && o.dejaPostule); }

  function trierOffres(offres, tri) {
    return offres.slice().sort(function (a, b) {
      if (tri === 'date') return String(b.trouveeLe + (b.date || '')).localeCompare(String(a.trouveeLe + (a.date || '')));
      return noteAffichee(b) - noteAffichee(a);
    });
  }

  function rechercheDue(veille, aujourdhui) {
    aujourdhui = aujourdhui || Core.todayISO();
    return !!veille.auto && (veille.recherches.some(function (r) { return r.active; }) || (veille.sitesPerso || []).length > 0) && veille.derniereRecherche !== aujourdhui;
  }

  // ---------- Apprentissage : filtres proposés d'après les offres ignorées ----------
  function suggestionsFiltres(veille) {
    var refuses = {};
    (veille.filtresRefuses || []).forEach(function (k) { refuses[k] = true; });
    var ignorees = veille.offres.filter(function (o) { return o.statut === 'ignoree' && o.raisonIgnore; });
    var out = [];
    var compter = function (raison, extraire) {
      var c = {};
      ignorees.filter(function (o) { return o.raisonIgnore === raison; }).forEach(function (o) {
        var vus = {};
        extraire(o).forEach(function (v) { if (v && !vus[v]) { vus[v] = 1; c[v] = (c[v] || 0) + 1; } });
      });
      return c;
    };
    var deja = function (r, champ, v) { return veille.recherches.some(function (x) { return liste(x[champ]).some(function (m) { return sansAccents(m) === sansAccents(v); }); }); };
    // Entreprise : dès la première fois.
    Object.keys(compter('entreprise', function (o) { return [str(o.entreprise)]; })).forEach(function (e) {
      if (!liste(veille.entreprisesExclues).some(function (x) { return sansAccents(x) === sansAccents(e); })) out.push({ cle: 'entreprise:' + sansAccents(e), type: 'entreprise', valeur: e, texte: 'Ne plus jamais montrer les offres de « ' + e + ' » ?' });
    });
    // Métier : un mot qui revient dans au moins 2 intitulés ignorés et absent des intitulés recherchés.
    var motsCibles = {};
    veille.recherches.forEach(function (r) { liste(r.intitules).forEach(function (t) { mots(t).forEach(function (m) { motsCibles[m] = 1; }); }); });
    var cm = compter('metier', function (o) { return mots(o.titre); });
    Object.keys(cm).filter(function (m) { return cm[m] >= 2 && !motsCibles[m] && m.length >= 4; }).sort(function (a, b) { return cm[b] - cm[a]; }).slice(0, 3).forEach(function (m) {
      if (!deja(null, 'exclure', m)) out.push({ cle: 'mot:' + m, type: 'mot', valeur: m, texte: 'Exclure les offres avec le mot « ' + m + ' » (' + cm[m] + ' offres ignorées) ?' });
    });
    // Lieu : une ville qui revient au moins 2 fois.
    var cl = compter('loin', function (o) { return [mots(String(o.lieu || '').replace(/\d+/g, ''))[0]]; });
    Object.keys(cl).filter(function (v) { return cl[v] >= 2; }).forEach(function (v) {
      if (!deja(null, 'villesExclues', v)) out.push({ cle: 'ville:' + v, type: 'ville', valeur: v, texte: 'Exclure la ville « ' + v + ' » (' + cl[v] + ' offres ignorées car trop loin) ?' });
    });
    // Horaires : au moins 2 fois.
    var ch = compter('horaires', function (o) { var t = o.titre + ' ' + (o.extrait || '') + ' ' + (o.description || ''); return HORAIRES.filter(function (x) { return x.motifs.some(function (m) { return m.test(t); }); }).map(function (x) { return x.id; }); });
    Object.keys(ch).filter(function (k) { return ch[k] >= 2; }).forEach(function (k) {
      var hz = HORAIRES.filter(function (x) { return x.id === k; })[0];
      out.push({ cle: 'horaire:' + k, type: 'horaire', valeur: k, texte: 'Exclure : ' + hz.nom.toLowerCase() + ' ?' });
    });
    // Salaire : au moins 2 fois → proposer un salaire minimum s'il n'y en a pas.
    if (ignorees.filter(function (o) { return o.raisonIgnore === 'salaire'; }).length >= 2 && veille.recherches.some(function (r) { return !Number(r.salaireMin); }))
      out.push({ cle: 'salaire', type: 'salaire', valeur: '', texte: 'Plusieurs offres ignorées pour le salaire : indique un salaire minimum dans tes recherches.' });
    return out.filter(function (s) { return !refuses[s.cle]; });
  }

  function appliquerSuggestion(veille, s) {
    if (s.type === 'entreprise') veille.entreprisesExclues = liste(veille.entreprisesExclues).concat(s.valeur).join(', ');
    if (s.type === 'mot') veille.recherches.forEach(function (r) { r.exclure = liste(r.exclure).concat(s.valeur).join(', '); });
    if (s.type === 'ville') veille.recherches.forEach(function (r) { r.villesExclues = liste(r.villesExclues).concat(s.valeur).join(', '); });
    if (s.type === 'horaire') veille.recherches.forEach(function (r) { if (r.horairesExclus.indexOf(s.valeur) < 0) r.horairesExclus.push(s.valeur); });
    veille.filtresRefuses = (veille.filtresRefuses || []).concat(s.cle);
    // Les offres nouvelles qui tombent sous le nouveau filtre sont rangées dans « ignorées ».
    var ctx = { entreprisesExclues: veille.entreprisesExclues };
    var r0 = function (o) { return veille.recherches.filter(function (r) { return r.id === o.rechercheId; })[0] || nouvelleRecherche(); };
    var n = 0;
    veille.offres.forEach(function (o) {
      if (o.statut === 'nouvelle' && raisonsExclusion(o, r0(o), ctx).length) { o.statut = 'ignoree'; o.raisonIgnore = 'filtre'; n++; }
    });
    return n;
  }

  // ---------- Résumé du jour ----------
  function resumeDuJour(veille, aujourdhui) {
    aujourdhui = aujourdhui || Core.todayISO();
    var du = veille.offres.filter(function (o) { return o.trouveeLe === aujourdhui; });
    var pert = du.filter(function (o) { return estPertinente(o, veille); });
    var top = trierOffres(pert, 'note').slice(0, 3).map(function (o) { return o.titre + (o.entreprise ? ' — ' + o.entreprise : '') + ' (' + noteAffichee(o) + ')'; });
    return { date: aujourdhui, trouvees: du.length, pertinentes: pert.length, top: top };
  }

  // ---------- IA : recherche et notes ----------
  var SCHEMA_OFFRES = {
    type: 'object', additionalProperties: false, required: ['offres'],
    properties: { offres: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['titre', 'entreprise', 'lieu', 'url', 'date'], properties: { titre: { type: 'string' }, entreprise: { type: 'string' }, lieu: { type: 'string' }, url: { type: 'string' }, date: { type: 'string' } } } } }
  };
  var SCHEMA_NOTES = {
    type: 'object', additionalProperties: false, required: ['notes'],
    properties: { notes: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['cle', 'note', 'raison'], properties: { cle: { type: 'string' }, note: { type: 'integer' }, raison: { type: 'string' } } } } }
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
      liste(r.intitules).length ? 'Intitulés recherchés (un seul suffit) : ' + liste(r.intitules).join(' ; ') : 'Aucun intitulé précisé : toutes les offres qui respectent les critères ci-dessous, tous métiers confondus.',
      str(r.lieu) ? 'Lieu : ' + str(r.lieu) + (rayonKm(r) ? ' (rayon ' + rayonKm(r) + ' km, à respecter strictement)' : ' (uniquement dans cette ville)') : 'Lieu : toute la France',
      contrats.length ? 'Contrat : ' + contrats.join(' ou ') : '',
      str(r.exclure) ? 'À exclure : ' + str(r.exclure) : '',
      salaireAnnuelDemande(r) ? 'Salaire minimum : ' + salaireAnnuelDemande(r) + ' € brut par an' : '',
      'RÈGLES : uniquement des offres réelles trouvées dans les résultats, avec l\'adresse EXACTE de la page de l\'offre (pas une page de recherche). N\'invente jamais une offre ni une adresse. Maximum 15 offres. date = date de publication si connue, sinon "".',
      'Réponds UNIQUEMENT avec un objet JSON : {"offres":[{"titre":"","entreprise":"","lieu":"","url":"","date":""}]}'
    ].filter(Boolean).join('\n');
  }

  function buildPromptNotes(profil, offres) {
    var p = { titre: profil.identite && profil.identite.titre, ville: profil.identite && profil.identite.ville, mobilite: profil.identite && profil.identite.mobilite,
      experiences: (profil.experiences || []).slice(0, 6).map(function (e) { return e.poste + ' — ' + e.entreprise + ' (' + [e.debut, e.enCours ? "aujourd'hui" : e.fin].filter(Boolean).join('-') + ')'; }),
      formations: (profil.formations || []).map(function (f) { return f.diplome; }), competences: (profil.competences || []).map(function (c) { return c.nom; }) };
    return [
      "Tu évalues la pertinence d'offres d'emploi pour une personne, d'après son profil. Note de 0 à 100 : 80+ = très adaptée, 50-79 = possible, moins de 50 = peu adaptée.",
      "Tiens compte du métier, de l'expérience exigée par rapport à la sienne, des compétences, du lieu et de sa mobilité. Sois honnête et précis.",
      'raison : une phrase courte en français, avec le point fort principal et le principal manque éventuel.',
      'PROFIL : ' + JSON.stringify(p),
      'OFFRES : ' + JSON.stringify(offres.map(function (o) { return { cle: o.cle, titre: o.titre, entreprise: o.entreprise, lieu: o.lieu, contrat: o.contrat, salaire: o.salaire, texte: (o.description || o.extrait || '').slice(0, 1500) }; })),
      'Réponds UNIQUEMENT avec un objet JSON : {"notes":[{"cle":"","note":0,"raison":""}]} — une entrée par offre, avec la même cle.'
    ].join('\n');
  }

  function appliquerNotesIA(veille, notes) {
    var parCle = {};
    veille.offres.forEach(function (o) { parCle[o.cle] = o; });
    var n = 0;
    ((notes && notes.notes) || []).forEach(function (x) {
      var o = parCle[x.cle];
      if (!o || typeof x.note !== 'number') return;
      o.noteIA = Math.max(0, Math.min(100, Math.round(x.note)));
      o.raisonIA = str(x.raison).slice(0, 200);
      n++;
    });
    return n;
  }

  var api = {
    CONTRATS: CONTRATS, PERIODES: PERIODES, HORAIRES: HORAIRES, RAISONS_IGNORE: RAISONS_IGNORE, SITES_RECHERCHE: SITES_RECHERCHE, SOURCES_API: SOURCES_API,
    SCHEMA_OFFRES: SCHEMA_OFFRES, SCHEMA_NOTES: SCHEMA_NOTES, FT_JETON: FT_JETON, FT_SCOPE: FT_SCOPE,
    nouvelleRecherche: nouvelleRecherche, defautVeille: defautVeille, migrerVeille: migrerVeille, migrerRecherche: migrerRecherche, rechercheDepuisProfil: rechercheDepuisProfil,
    adressesRecherche: adressesRecherche, requeteAdzuna: requeteAdzuna, requeteFranceTravail: requeteFranceTravail, depuisAdzuna: depuisAdzuna, depuisFranceTravail: depuisFranceTravail,
    estLienOffre: estLienOffre, ajouterSitePerso: ajouterSitePerso, intitulesEffectifs: intitulesEffectifs, rayonKm: rayonKm, memoriser: memoriser, remettreOffre: remettreOffre, pageDeRecherche: pageDeRecherche, ignorerOffres: ignorerOffres, marquerVues: marquerVues, supprimerOffres: supprimerOffres, nettoyerOffres: nettoyerOffres, viderOffres: viderOffres, oublierMemoire: oublierMemoire, tailleMemoire: tailleMemoire, MAX_OFFRES: MAX_OFFRES, resumeRecherche: resumeRecherche, enregistrerProfilRecherche: enregistrerProfilRecherche, utiliserProfilRecherche: utiliserProfilRecherche, centreRecherche: centreRecherche, lieuOffre: lieuOffre, postesDuProfil: postesDuProfil, pageSuivante: pageSuivante, PAGES_MAX: PAGES_MAX, adresseResultatsDouteuse: adresseResultatsDouteuse, liensOffresLarges: liensOffresLarges, SCHEMA_TRI_LIENS: SCHEMA_TRI_LIENS, buildPromptTriLiens: buildPromptTriLiens, offresDepuisTriIA: offresDepuisTriIA, cleOffre: cleOffre, empreinteOffre: empreinteOffre, salaireAnnuelDemande: salaireAnnuelDemande, salaireAnnuelOffre: salaireAnnuelOffre,
    anneesExperience: anneesExperience, raisonsExclusion: raisonsExclusion, notePertinence: notePertinence, dejaPostule: dejaPostule,
    fusionnerOffres: fusionnerOffres, noteAffichee: noteAffichee, estPertinente: estPertinente, trierOffres: trierOffres, rechercheDue: rechercheDue,
    suggestionsFiltres: suggestionsFiltres, appliquerSuggestion: appliquerSuggestion, resumeDuJour: resumeDuJour,
    domainesRecherche: domainesRecherche, buildPromptRecherche: buildPromptRecherche, buildPromptNotes: buildPromptNotes, appliquerNotesIA: appliquerNotesIA, liste: liste
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CEVeille = api;
})(this);
