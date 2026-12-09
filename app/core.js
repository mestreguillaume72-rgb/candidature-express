/*
 * Candidature Express — logique pure (sans écran, sans réseau).
 * Utilisable dans le navigateur (window.CECore) et dans Node (tests).
 */
(function (root) {
  'use strict';

  var VERSION = '1.7.0';

  var MODELES = [
    { id: 'claude-opus-5-5', nom: 'Claude Opus 5.5 (meilleure qualité)', entree: 4, sortie: 20 },
    { id: 'claude-sonnet-5-5', nom: 'Claude Sonnet 5.5 (très bon, 2x moins cher)', entree: 2, sortie: 10 },
    { id: 'claude-haiku-5-5', nom: 'Claude Haiku 5.5 (le moins cher, plus simple)', entree: 0.1, sortie: 0.5 }
  ];

  var STATUTS = [
    { id: 'brouillon', nom: 'À générer' },
    { id: 'prete', nom: 'Prête à relire' },
    { id: 'envoyee', nom: 'Envoyée' },
    { id: 'relancee', nom: 'Relancée' },
    { id: 'entretien', nom: 'Entretien' },
    { id: 'refusee', nom: 'Refusée' },
    { id: 'acceptee', nom: 'Acceptée' },
    { id: 'abandonnee', nom: 'Abandonnée' }
  ];

  var NIVEAUX_LANGUE = ['Langue maternelle', 'Bilingue (C2)', 'Courant (C1)', 'Avancé (B2)', 'Intermédiaire (B1)', 'Notions (A2)', 'Débutant (A1)'];

  var LIMITES = { experiences: 4, missions: 4, formations: 3, competences: 12, interets: 4, certifications: 3, projets: 2 };

  var compteur = 0;
  function uid(prefixe) {
    compteur += 1;
    return (prefixe || 'id') + '_' + Date.now().toString(36) + compteur.toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function str(v) { return typeof v === 'string' ? v.trim() : (typeof v === 'number' ? String(v) : ''); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function strList(v) { return arr(v).map(str).filter(Boolean); }

  function emptyProfil() {
    return {
      identite: { prenom: '', nom: '', titre: '', email: '', telephone: '', adresse: '', ville: '', linkedin: '', site: '', permis: '', mobilite: '', disponibilite: '' },
      photo: '',
      signature: { image: '', source: '', texte: '', police: '', largeur: 0, hauteur: 0, active: true },
      accroche: '',
      experiences: [],
      formations: [],
      competences: [],
      langues: [],
      certifications: [],
      projets: [],
      interets: []
    };
  }

  function defaultData() {
    return {
      version: 1,
      reglages: { mode: 'api', cleApi: '', modele: 'claude-opus-5-5', ton: 'professionnel et chaleureux', longueurLettre: 300, couleur: '#1f4e79', delaiRelance: 7, theme: 'clair', fournisseur: 'claude', autreCle: '', autreModele: '', autreBase: '', mails: [], mailParDefaut: '' },
      profil: emptyProfil(),
      candidatures: []
    };
  }

  // Complète des données anciennes ou partielles sans rien perdre.
  function migrate(data) {
    var base = defaultData();
    if (!data || typeof data !== 'object') return base;
    var out = {
      version: 1,
      reglages: Object.assign({}, base.reglages, data.reglages || {}, { mails: normaliserMails(data.reglages && data.reglages.mails) }),
      veille: data.veille && typeof data.veille === 'object' ? data.veille : null,
      profil: normalizeProfil(data.profil || {}, true),
      candidatures: arr(data.candidatures).filter(function (c) { return c && typeof c === 'object'; }).map(function (c) {
        return Object.assign({ id: uid('cand'), url: '', texteOffre: '', pointsForts: '', entreprise: '', poste: '', lieu: '', creeLe: todayISO(), statut: 'brouillon', dateEnvoi: '', dateRelance: '', notes: '', resultat: null, erreur: '' }, c);
      })
    };
    return out;
  }

  // Met n'importe quel objet « profil » (import IA, ancienne sauvegarde) au bon format.
  // ---------- Abréviations développées automatiquement (sans IA) ----------
  // Uniquement des abréviations sans ambiguïté (mois, jours, quelques mots courants).
  var ABREVIATIONS = [
    [/\bjanv\b\.?/gi, 'janvier'], [/\bf[ée]vr?\b\.?/gi, 'février'], [/\bavr\b\.?/gi, 'avril'], [/\bjuil\b\.?/gi, 'juillet'],
    [/\bsept\b\.?(?=\s*(\d|$|[,;)\-–]))/gi, 'septembre'], [/\boct\b\.?(?=\s*(\d|$|[,;)\-–]))/gi, 'octobre'], [/\bnov\b\.?(?=\s*(\d|$|[,;)\-–]))/gi, 'novembre'], [/\bd[ée]c\b\.?(?=\s*(\d|$|[,;)\-–]))/gi, 'décembre'],
    [/\baout\b(?=\s*(\d|$|[,;)\-–]))/gi, 'août'],
    [/\blun\b\./gi, 'lundi'], [/\bmar\b\./gi, 'mardi'], [/\bmer\b\./gi, 'mercredi'], [/\bjeu\b\./gi, 'jeudi'], [/\bven\b\./gi, 'vendredi'], [/\bsam\b\./gi, 'samedi'], [/\bdim\b\./gi, 'dimanche'],
    [/\bst[ée]\.?(?=\s)/gi, 'société'], [/\bd[ée]p(ar)?t\b\.?(?=\s|$)/gi, 'département'], [/\benv\b\.(?=\s*\d)/gi, 'environ'],
    [/\bauj\b\.?/gi, "aujourd'hui"], [/\baujourd hui\b/gi, "aujourd'hui"], [/\bqqn\b/gi, "quelqu'un"], [/\bqqch\b/gi, 'quelque chose'], [/\bpdt\b/gi, 'pendant'], [/\bds\b(?=\s+(le|la|les|l'|un|une)\b)/gi, 'dans']
  ];
  function garderCasse(modele, mot) { return modele && modele[0] === modele[0].toUpperCase() && modele[0] !== modele[0].toLowerCase() ? mot[0].toUpperCase() + mot.slice(1) : mot; }
  function developperAbreviations(t) {
    if (typeof t !== 'string' || !t) return t;
    var out = t;
    ABREVIATIONS.forEach(function (a) { out = out.replace(a[0], function (m) { return garderCasse(m, a[1]); }); });
    return out;
  }

  // Signature manuscrite (image PNG transparente) : dessinée, écrite avec une police manuscrite, ou photo.
  var POLICES_SIGNATURE = [
    { id: 'great-vibes', nom: 'Élégante', famille: 'CE Great Vibes' },
    { id: 'dancing-script', nom: 'Naturelle', famille: 'CE Dancing Script' },
    { id: 'allura', nom: 'Classique', famille: 'CE Allura' },
    { id: 'sacramento', nom: 'Fine', famille: 'CE Sacramento' }
  ];
  function normaliserSignature(sg) {
    sg = sg && typeof sg === 'object' ? sg : {};
    var image = typeof sg.image === 'string' && /^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(sg.image) && sg.image.length < 400000 ? sg.image : '';
    return {
      image: image,
      source: image && ['dessin', 'texte', 'photo'].indexOf(sg.source) >= 0 ? sg.source : '',
      texte: str(sg.texte).slice(0, 60),
      police: POLICES_SIGNATURE.some(function (x) { return x.id === sg.police; }) ? sg.police : '',
      largeur: Math.max(0, Math.min(2000, Number(sg.largeur) || 0)),
      hauteur: Math.max(0, Math.min(1000, Number(sg.hauteur) || 0)),
      active: sg.active !== false
    };
  }
  function signatureActive(profil) { return !!(profil && profil.signature && profil.signature.image && profil.signature.active !== false); }

  function normalizeProfil(p, garderIds) {
    p = p && typeof p === 'object' ? p : {};
    var e = emptyProfil();
    var idt = p.identite || {};
    Object.keys(e.identite).forEach(function (k) { e.identite[k] = str(idt[k]); });
    e.photo = typeof p.photo === 'string' && p.photo.indexOf('data:image/') === 0 ? p.photo : '';
    e.signature = normaliserSignature(p.signature);
    e.accroche = str(p.accroche);
    var id = function (o, pre) { return garderIds && o && typeof o.id === 'string' && o.id ? o.id : uid(pre); };
    e.experiences = arr(p.experiences).map(function (x) {
      x = x || {};
      return { id: id(x, 'exp'), poste: str(x.poste), entreprise: str(x.entreprise), lieu: str(x.lieu), debut: str(x.debut), fin: str(x.fin), enCours: !!x.enCours, missions: strList(x.missions) };
    }).filter(function (x) { return x.poste || x.entreprise || x.missions.length; });
    e.formations = arr(p.formations).map(function (x) {
      x = x || {};
      return { id: id(x, 'for'), diplome: str(x.diplome), etablissement: str(x.etablissement), lieu: str(x.lieu), debut: str(x.debut), fin: str(x.fin), details: str(x.details) };
    }).filter(function (x) { return x.diplome || x.etablissement; });
    var cats = ['technique', 'logiciel', 'savoir-etre'];
    e.competences = arr(p.competences).map(function (x) {
      if (typeof x === 'string') x = { nom: x };
      x = x || {};
      var c = str(x.categorie).toLowerCase().replace('ê', 'e');
      return { id: id(x, 'comp'), nom: str(x.nom), categorie: cats.indexOf(c) >= 0 ? c : 'technique' };
    }).filter(function (x) { return x.nom; });
    e.langues = arr(p.langues).map(function (x) {
      x = x || {};
      return { id: id(x, 'lang'), langue: str(x.langue), niveau: str(x.niveau) };
    }).filter(function (x) { return x.langue; });
    e.certifications = arr(p.certifications).map(function (x) {
      x = x || {};
      return { id: id(x, 'cert'), nom: str(x.nom), organisme: str(x.organisme), date: str(x.date) };
    }).filter(function (x) { return x.nom; });
    e.projets = arr(p.projets).map(function (x) {
      x = x || {};
      return { id: id(x, 'proj'), titre: str(x.titre), description: str(x.description), date: str(x.date) };
    }).filter(function (x) { return x.titre || x.description; });
    e.interets = strList(p.interets);
    // Abréviations développées partout où la personne écrit du texte.
    var D = developperAbreviations;
    e.accroche = D(e.accroche);
    e.experiences.forEach(function (x) { x.debut = D(x.debut); x.fin = D(x.fin); x.poste = D(x.poste); x.missions = x.missions.map(D); });
    e.formations.forEach(function (x) { x.debut = D(x.debut); x.fin = D(x.fin); x.details = D(x.details); });
    e.certifications.forEach(function (x) { x.date = D(x.date); });
    e.projets.forEach(function (x) { x.date = D(x.date); x.description = D(x.description); });
    ['disponibilite', 'mobilite'].forEach(function (k) { e.identite[k] = D(e.identite[k]); });
    return e;
  }

  // Complète un profil existant avec un profil importé, sans rien effacer ni dupliquer.
  function completerProfil(existant, nouveau) {
    var p = JSON.parse(JSON.stringify(existant));
    var n = nouveau || emptyProfil();
    Object.keys(p.identite).forEach(function (k) { if (!str(p.identite[k]) && str(n.identite[k])) p.identite[k] = n.identite[k]; });
    if (!str(p.accroche)) p.accroche = n.accroche;
    var cle = function (x, champs) { return champs.map(function (c) { return String(x[c] || '').toLowerCase().replace(/\s+/g, ' ').trim(); }).join('|'); };
    var ajouter = function (liste, champs) {
      var vus = {};
      p[liste].forEach(function (x) { vus[cle(x, champs)] = true; });
      (n[liste] || []).forEach(function (x) { var k = cle(x, champs); if (!vus[k]) { vus[k] = true; p[liste].push(x); } });
    };
    ajouter('experiences', ['poste', 'entreprise']);
    ajouter('formations', ['diplome', 'etablissement']);
    ajouter('competences', ['nom']);
    ajouter('langues', ['langue']);
    ajouter('certifications', ['nom']);
    ajouter('projets', ['titre']);
    var vusI = {};
    p.interets.forEach(function (i) { vusI[i.toLowerCase()] = 1; });
    (n.interets || []).forEach(function (i) { if (!vusI[i.toLowerCase()]) { vusI[i.toLowerCase()] = 1; p.interets.push(i); } });
    return p;
  }

  // Pourcentage de remplissage du profil (pour l'accueil).
  function completude(p) {
    var i = p.identite || {};
    var points = [
      [!!(str(i.prenom) && str(i.nom)), 'Prénom et nom'], [!!(str(i.email) || str(i.telephone)), 'E-mail ou téléphone'], [!!str(i.ville), 'Ville'],
      [!!str(i.titre), 'Titre / métier'], [!!str(p.accroche), 'Accroche'], [p.experiences.length > 0, 'Au moins une expérience'],
      [p.experiences.some(function (e) { return e.missions.length > 0; }), 'Missions des expériences'], [p.formations.length > 0, 'Une formation'],
      [p.competences.length >= 3, 'Au moins 3 compétences'], [p.langues.length > 0, 'Une langue']
    ];
    var faits = points.filter(function (x) { return x[0]; }).length;
    return { pourcent: Math.round(faits / points.length * 100), manque: points.filter(function (x) { return !x[0]; }).map(function (x) { return x[1]; }) };
  }

  // Lit une réponse d'IA qui doit contenir du JSON (même entourée de texte ou de ```).
  function parseJSONLenient(texte) {
    if (texte && typeof texte === 'object') return texte;
    var t = String(texte || '').trim();
    if (!t) throw new Error('Réponse vide.');
    t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
    try { return JSON.parse(t); } catch (e) { /* on cherche le premier objet complet */ }
    var debut = t.indexOf('{');
    if (debut < 0) throw new Error("La réponse ne contient pas de données lisibles (JSON).");
    var prof = 0, dansChaine = false, echap = false;
    for (var i = debut; i < t.length; i++) {
      var ch = t[i];
      if (dansChaine) {
        if (echap) echap = false;
        else if (ch === '\\') echap = true;
        else if (ch === '"') dansChaine = false;
        continue;
      }
      if (ch === '"') dansChaine = true;
      else if (ch === '{') prof++;
      else if (ch === '}') {
        prof--;
        if (prof === 0) {
          try { return JSON.parse(t.slice(debut, i + 1)); } catch (e2) { break; }
        }
      }
    }
    throw new Error("La réponse est incomplète ou mal formée. Copie bien toute la réponse.");
  }

  function profilPourPrompt(profil) {
    var p = JSON.parse(JSON.stringify(profil));
    delete p.photo; delete p.signature; // jamais envoyées à l'IA
    return p;
  }

  // Galerie de modèles de CV (créés pour l'application, libres de droits).
  // disposition : gauche, gauche-sombre, bandeau, bandeau-degrade, colonne, duo.
  var MODELES_CV = [
    { id: 'classique', humeur: 2, nom: 'Classique', categories: ['classique'], description: 'Colonne colorée à gauche, expériences à droite. Sûr pour tous les postes.', disposition: 'gauche', titres: 'ligne', competences: 'puces', police: 'inter' },
    { id: 'compact', humeur: 1, nom: 'Compact', categories: ['classique', 'long'], description: 'Serré et lisible : idéal quand le parcours est long.', disposition: 'gauche', titres: 'ligne', competences: 'puces', dense: true, police: 'inter' },
    { id: 'moderne', humeur: 3, nom: 'Moderne', categories: ['moderne'], description: 'Grand bandeau de couleur en haut, compétences en étiquettes.', disposition: 'bandeau', titres: 'ligne', competences: 'etiquettes', police: 'inter' },
    { id: 'pratique', humeur: 2, nom: 'Pratique (intérim, terrain)', categories: ['terrain'], description: 'Permis, habilitations, disponibilité et mobilité en tête.', disposition: 'bandeau', titres: 'ligne', competences: 'etiquettes', atouts: true, police: 'inter' },
    { id: 'elegant', humeur: 2, nom: 'Élégant', categories: ['elegant'], description: 'Sobre et aéré, nom en capitales fines, une seule colonne.', disposition: 'colonne', centre: true, titres: 'fin', competences: 'ligne', police: 'georgia' },
    { id: 'minimal', humeur: 1, nom: 'Minimaliste', categories: ['minimal'], description: 'Épuré : beaucoup de blanc, une touche de couleur.', disposition: 'colonne', titres: 'simple', competences: 'ligne', police: 'inter' },
    { id: 'ats', humeur: 1, nom: 'Lisible par les robots (ATS)', categories: ['minimal', 'classique'], description: 'Sans photo ni colonnes : bien lu par les logiciels de tri des grandes entreprises et agences.', disposition: 'colonne', titres: 'ligne', competences: 'ligne', police: 'arial', sansPhoto: true, couleur: '#111827' },
    { id: 'executive', humeur: 2, nom: 'Cadre', categories: ['cadre', 'elegant'], description: 'Colonne foncée pleine hauteur, titres à empattements.', disposition: 'gauche-sombre', titres: 'ligne', competences: 'puces', police: 'lora', couleur: '#1e293b' },
    { id: 'creatif', humeur: 4, nom: 'Créatif', categories: ['creatif', 'moderne'], description: 'Colonne de couleur vive, titres en pastilles.', disposition: 'gauche-sombre', titres: 'pastille', competences: 'etiquettes', police: 'montserrat', couleur: '#7c3aed' },
    { id: 'chrono', humeur: 3, nom: 'Chronologique', categories: ['moderne'], description: 'Frise chronologique : le parcours se lit d\'un coup d\'œil.', disposition: 'colonne', titres: 'barre', competences: 'etiquettes', chrono: true, police: 'montserrat', couleur: '#0e7490' },
    { id: 'duo', humeur: 3, nom: 'Duo', categories: ['moderne'], description: 'En-tête partagé, deux colonnes égales.', disposition: 'duo', titres: 'barre', competences: 'etiquettes', police: 'inter', couleur: '#2563eb' },
    { id: 'cartes', humeur: 3, nom: 'Cartes', categories: ['creatif', 'moderne'], description: 'Chaque rubrique dans un encadré doux.', disposition: 'colonne', titres: 'simple', competences: 'etiquettes', cartes: true, police: 'inter', couleur: '#059669' },
    { id: 'etudiant', humeur: 4, nom: 'Premier emploi', categories: ['etudiant'], description: 'Formation en premier, idéal pour un étudiant ou une reconversion.', disposition: 'bandeau', titres: 'barre', competences: 'etiquettes', formationDabord: true, police: 'montserrat', couleur: '#db2777' },
    { id: 'horizon', humeur: 4, nom: 'Horizon', categories: ['creatif'], description: 'Bandeau en dégradé et colonne claire à gauche.', disposition: 'bandeau-degrade', titres: 'ligne', competences: 'etiquettes', police: 'montserrat', couleur: '#e05d44' },
    { id: 'nordique', humeur: 2, nom: 'Nordique', categories: ['minimal', 'moderne'], description: 'Colonne pâle sans bordure, titres espacés.', disposition: 'gauche', titres: 'espace', competences: 'etiquettes', clair: true, police: 'montserrat', couleur: '#334155' },
    { id: 'prestige', humeur: 2, nom: 'Prestige', categories: ['elegant', 'cadre'], description: 'Centré, double filet, typographie classique.', disposition: 'colonne', centre: true, titres: 'double', competences: 'ligne', police: 'lora', couleur: '#9f1239' }
  ];
  // 84 modèles de plus, composés à partir des mêmes briques (disposition, titres, compétences,
  // police, couleur, décor, photo), rangés du plus sobre (1) au plus fun (5).
  (function () {
    var NOMS = ['Aurore', 'Brise', 'Cèdre', 'Dune', 'Écume', 'Falaise', 'Galet', 'Havre', 'Iris', 'Jade', 'Kiosque', 'Lagune', 'Mistral', 'Nacre', 'Opale', 'Pivoine',
      'Quartz', 'Rivage', 'Saphir', 'Tilleul', 'Ursa', 'Vanille', 'Wapiti', 'Xénon', 'Yuzu', 'Zénith', 'Ambre', 'Basalte', 'Cobalt', 'Délice', 'Étoile', 'Figue',
      'Granit', 'Hibiscus', 'Indigo', 'Jasmin', 'Kumquat', 'Lilas', 'Myrtille', 'Néon', 'Olive', 'Papaye', 'Quetsche', 'Réglisse', 'Sésame', 'Tonic', 'Ultramarin', 'Velours',
      'Wasabi', 'Yéti', 'Zéphyr', 'Agrume', 'Banquise', 'Cerise', 'Dahlia', 'Éclair', 'Flamant', 'Grenade', 'Hélium', 'Igloo', 'Jungle', 'Koala', 'Lagon', 'Mangue',
      'Nuage', 'Orage', 'Pixel', 'Quasar', 'Rubis', 'Safran', 'Tango', 'Ukulélé', 'Volcan', 'Wifi', 'Yoyo', 'Zigzag', 'Arc-en-ciel', 'Bulle', 'Comète', 'Disco',
      'Fusée', 'Galaxie', 'Hula', 'Kaléidoscope'];
    var DISPOS = ['gauche', 'colonne', 'bandeau', 'duo', 'gauche-sombre', 'bandeau-degrade'];
    var TITRES = ['ligne', 'simple', 'fin', 'barre', 'espace', 'double', 'pastille', 'souligne'];
    var COMPS = ['puces', 'etiquettes', 'ligne'];
    var POLICES = ['inter', 'lora', 'montserrat', 'georgia', 'arial'];
    var COULEURS = ['#1f4e79', '#2563eb', '#0e7490', '#166534', '#059669', '#7c3aed', '#86198f', '#9f1239', '#db2777', '#e05d44', '#c2410c', '#a16207', '#334155', '#111827'];
    var MOTIFS = ['', '', 'cadre', 'degrade', 'diagonale', 'points', 'formes', 'coins', 'vagues', 'confettis'];
    var PHOTOS = ['rond', 'carre', 'rond', 'hexa'];
    var VIFS = { '#db2777': 1, '#e05d44': 1, '#c2410c': 1, '#7c3aed': 1, '#86198f': 1, '#a16207': 1, '#059669': 1 };
    var NOMS_DISPO = { gauche: 'colonne colorée à gauche', colonne: 'une seule colonne', bandeau: 'bandeau en haut', duo: 'deux colonnes égales', 'gauche-sombre': 'colonne foncée pleine hauteur', 'bandeau-degrade': 'bandeau en dégradé' };
    var NOMS_TITRES = { ligne: 'titres soulignés', simple: 'titres simples', fin: 'titres fins', barre: 'titres à barre', espace: 'titres espacés', double: 'double filet', pastille: 'titres en pastilles', souligne: 'titres surlignés' };
    var NOMS_MOTIFS = { cadre: 'cadre fin', degrade: 'fond en dégradé', diagonale: 'bandes diagonales', points: 'motif à pois', formes: 'grands cercles', coins: 'coins colorés', vagues: 'vagues', confettis: 'confettis' };
    for (var i = 0; i < NOMS.length; i++) {
      var dispo = DISPOS[i % DISPOS.length], titres = TITRES[(i * 3 + Math.floor(i / 6)) % TITRES.length], comp = COMPS[(i * 5 + 1) % COMPS.length];
      var police = POLICES[(i * 7 + 2) % POLICES.length], couleur = COULEURS[(i * 11 + 3) % COULEURS.length], motif = MOTIFS[(i * 13 + Math.floor(i / 10)) % MOTIFS.length];
      var photo = PHOTOS[(i * 3 + 1) % PHOTOS.length];
      var fun = 1 + (motif ? (['cadre', 'degrade'].indexOf(motif) >= 0 ? 1 : 2) : 0) + (VIFS[couleur] ? 1 : 0) + (titres === 'pastille' || titres === 'souligne' ? 1 : 0) + (dispo === 'bandeau-degrade' || dispo === 'gauche-sombre' ? 1 : 0) - (police === 'arial' || police === 'georgia' ? 1 : 0);
      var humeur = Math.max(1, Math.min(5, fun));
      var cats = humeur >= 4 ? ['fun', 'creatif'] : humeur === 3 ? ['moderne'] : ['classique'];
      if (humeur <= 2 && (dispo === 'colonne' || titres === 'fin' || titres === 'simple')) cats.push('minimal');
      if (police === 'lora' || police === 'georgia' || titres === 'double') cats.push('elegant');
      if (dispo === 'gauche-sombre' && humeur <= 3) cats.push('cadre');
      var details = [NOMS_DISPO[dispo], NOMS_TITRES[titres], motif ? NOMS_MOTIFS[motif] : ''].filter(Boolean).join(', ');
      MODELES_CV.push({ id: 'g' + (i + 1), nom: NOMS[i], humeur: humeur, categories: cats, description: details.charAt(0).toUpperCase() + details.slice(1) + '.', disposition: dispo, titres: titres, competences: comp, police: police, couleur: couleur, motif: motif, photo: photo, chrono: i % 9 === 4, cartes: i % 11 === 7 && dispo === 'colonne', dense: i % 7 === 3, centre: dispo === 'colonne' && i % 4 === 1, clair: dispo === 'gauche' && i % 3 === 0 });
    }
  })();
  var CATEGORIES_CV = [
    { id: 'tous', nom: 'Tous' }, { id: 'fun', nom: 'Fun' }, { id: 'classique', nom: 'Classiques' }, { id: 'moderne', nom: 'Modernes' }, { id: 'creatif', nom: 'Créatifs' },
    { id: 'minimal', nom: 'Minimalistes' }, { id: 'elegant', nom: 'Élégants' }, { id: 'cadre', nom: 'Cadres' }, { id: 'terrain', nom: 'Intérim / terrain' },
    { id: 'etudiant', nom: 'Premier emploi' }, { id: 'long', nom: 'Parcours long' }
  ];
  var PALETTES_CV = [
    { id: '#1f4e79', nom: 'Bleu marine' }, { id: '#2563eb', nom: 'Bleu roi' }, { id: '#0e7490', nom: 'Turquoise' }, { id: '#166534', nom: 'Vert sapin' },
    { id: '#059669', nom: 'Vert menthe' }, { id: '#7c3aed', nom: 'Violet' }, { id: '#86198f', nom: 'Prune' }, { id: '#9f1239', nom: 'Bordeaux' },
    { id: '#db2777', nom: 'Rose' }, { id: '#e05d44', nom: 'Corail' }, { id: '#c2410c', nom: 'Orange' }, { id: '#a16207', nom: 'Moutarde' },
    { id: '#334155', nom: 'Ardoise' }, { id: '#111827', nom: 'Noir' }
  ];
  var POLICES_CV = [
    { id: 'inter', nom: 'Inter (moderne)', word: 'Calibri' }, { id: 'montserrat', nom: 'Montserrat (géométrique)', word: 'Century Gothic' },
    { id: 'lora', nom: 'Lora (à empattements)', word: 'Georgia' }, { id: 'georgia', nom: 'Georgia (classique)', word: 'Georgia' },
    { id: 'arial', nom: 'Arial (sobre)', word: 'Arial' }
  ];
  // Réglages personnels de l'éditeur de CV (chaque valeur est contrôlée).
  var PERSO_CV = {
    disposition: ['gauche', 'gauche-sombre', 'bandeau', 'bandeau-degrade', 'colonne', 'duo'],
    titres: ['ligne', 'simple', 'fin', 'barre', 'espace', 'double', 'pastille', 'souligne'],
    competences: ['puces', 'etiquettes', 'ligne'],
    motif: ['', 'cadre', 'degrade', 'diagonale', 'points', 'formes', 'coins', 'vagues', 'confettis'],
    photo: ['rond', 'carre', 'hexa']
  };
  function persoValide(p) {
    p = p && typeof p === 'object' ? p : {};
    var o = {};
    Object.keys(PERSO_CV).forEach(function (k) { if (typeof p[k] === 'string' && PERSO_CV[k].indexOf(p[k]) >= 0) o[k] = p[k]; });
    ['dense', 'formationDabord', 'centre', 'chrono', 'cartes', 'clair'].forEach(function (k) { if (typeof p[k] === 'boolean') o[k] = p[k]; });
    var t = Number(p.taille);
    if (t >= 0.95 && t <= 1.15) o.taille = Math.round(t * 100) / 100;
    return o;
  }
  function modeleCV(id) { return MODELES_CV.filter(function (x) { return x.id === id; })[0] || MODELES_CV[0]; }
  function policeValide(p) { return POLICES_CV.some(function (x) { return x.id === p; }) ? p : ''; }
  function modeleValide(m) { return MODELES_CV.some(function (x) { return x.id === m; }) ? m : ''; }
  function couleurValide(c) { return /^#[0-9a-f]{6}$/i.test(str(c)) ? str(c).toLowerCase() : ''; }

  // ---------- Schémas de réponse (sorties structurées) ----------
  function obj(props) {
    return { type: 'object', properties: props, required: Object.keys(props), additionalProperties: false };
  }
  var S = { type: 'string' };
  var SL = { type: 'array', items: S };

  var SCHEMA_IMPORT = obj({
    identite: obj({ prenom: S, nom: S, titre: S, email: S, telephone: S, adresse: S, ville: S, linkedin: S, site: S, permis: S, mobilite: S, disponibilite: S }),
    accroche: S,
    experiences: { type: 'array', items: obj({ poste: S, entreprise: S, lieu: S, debut: S, fin: S, enCours: { type: 'boolean' }, missions: SL }) },
    formations: { type: 'array', items: obj({ diplome: S, etablissement: S, lieu: S, debut: S, fin: S, details: S }) },
    competences: { type: 'array', items: obj({ nom: S, categorie: { type: 'string', enum: ['technique', 'logiciel', 'savoir-etre'] } }) },
    langues: { type: 'array', items: obj({ langue: S, niveau: S }) },
    certifications: { type: 'array', items: obj({ nom: S, organisme: S, date: S }) },
    projets: { type: 'array', items: obj({ titre: S, description: S, date: S }) },
    interets: SL
  });

  var SCHEMA_GENERATION = obj({
    offreLue: { type: 'boolean' },
    reference: S,
    erreurOffre: S,
    entreprise: S,
    poste: S,
    lieu: S,
    titreCV: S,
    accroche: S,
    experiences: { type: 'array', items: obj({ id: S, missions: SL }) },
    formations: SL,
    competences: SL,
    langues: SL,
    certifications: SL,
    projets: SL,
    interets: SL,
    lettre: obj({ objet: S, corps: S }),
    motsCles: SL,
    competencesManquantes: SL,
    suggestions: SL,
    contact: obj({ email: S, nom: S, telephone: S, commentPostuler: S, lienCandidature: S }),
    style: obj({ modele: { type: 'string', enum: [''].concat(MODELES_CV.map(function (m) { return m.id; })) }, couleur: S })
  });

  var SCHEMA_LETTRE = obj({ objet: S, corps: S });

  // ---------- Consignes envoyées à l'IA ----------
  // ---------- Capture d'écran d'une annonce ----------
  var SCHEMA_TRANSCRIPTION = obj({ estOffre: { type: 'boolean' }, texte: S, raison: S });
  function buildTranscriptionOffrePrompt(nbImages) {
    return [
      "Les " + (nbImages > 1 ? nbImages + ' images ci-dessus sont des captures d\'écran' : "image ci-dessus est une capture d'écran") + " d'une annonce d'offre d'emploi (téléphone ou ordinateur).",
      "Recopie FIDÈLEMENT tout le texte de l'annonce, dans l'ordre de lecture, en suivant les captures dans l'ordre : intitulé du poste, entreprise, lieu, numéro ou référence de l'offre, site où elle est publiée, date, type de contrat, durée, horaires, salaire, missions, profil recherché, compétences, avantages, comment postuler.",
      "RÈGLES : n'invente rien, ne résume pas, ne corrige pas les chiffres. Ignore les menus, publicités, boutons (« Postuler », « Se connecter »…) et les autres offres suggérées. Un mot illisible : écris [illisible]. Si une même partie apparaît sur deux captures (défilement), ne la recopie qu'une fois.",
      "estOffre = false si les images ne montrent pas d'annonce d'emploi lisible (raison : pourquoi, en une phrase). Sinon raison = \"\".",
      'Réponds UNIQUEMENT avec un objet JSON : {"estOffre":true,"texte":"…","raison":""}'
    ].join('\n');
  }
  // Ajoute le texte lu sur une capture au texte déjà collé (sans le recopier deux fois).
  function fusionnerTexteOffre(existant, ajout) {
    existant = String(existant || '').trim(); ajout = String(ajout || '').trim();
    if (!ajout) return existant;
    if (!existant) return ajout;
    var norme = function (t) { return t.toLowerCase().replace(/\s+/g, ' '); };
    if (norme(existant).indexOf(norme(ajout)) >= 0) return existant;
    return existant + '\n\n— Texte lu sur la capture d\'écran —\n' + ajout;
  }

  function buildImportPrompt(texteCV) {
    return [
      "Tu reçois le texte brut d'un CV (extrait d'un fichier Word ou PDF). Range son contenu dans la structure demandée.",
      '',
      'RÈGLES :',
      "- Recopie fidèlement. N'invente rien, ne corrige pas les faits, n'ajoute aucune compétence.",
      '- Une information absente = chaîne vide "" (ou liste vide).',
      '- Dates : garde le format du CV (ex. "03/2021", "2021"). Poste actuel : enCours = true et fin = "".',
      '- missions : une phrase courte par élément, telles qu\'écrites dans le CV.',
      '- Corrige au passage les fautes d\'orthographe et de frappe évidentes, et écris les mots en entier au lieu des abréviations (ex. « févr. » → « février », « sté » → « société »), sans rien changer au sens ni aux faits.',
      '- competences.categorie : "logiciel" pour les outils et logiciels, "savoir-etre" pour les qualités humaines, sinon "technique".',
      '- titre : le titre ou métier affiché en haut du CV s\'il existe.',
      '',
      'Réponds UNIQUEMENT avec un objet JSON de cette forme :',
      '{"identite":{"prenom":"","nom":"","titre":"","email":"","telephone":"","adresse":"","ville":"","linkedin":"","site":"","permis":"","mobilite":"","disponibilite":""},"accroche":"","experiences":[{"poste":"","entreprise":"","lieu":"","debut":"","fin":"","enCours":false,"missions":[""]}],"formations":[{"diplome":"","etablissement":"","lieu":"","debut":"","fin":"","details":""}],"competences":[{"nom":"","categorie":"technique"}],"langues":[{"langue":"","niveau":""}],"certifications":[{"nom":"","organisme":"","date":""}],"projets":[{"titre":"","description":"","date":""}],"interets":[""]}',
      '',
      'TEXTE DU CV :',
      '"""',
      String(texteCV || '').slice(0, 60000),
      '"""'
    ].join('\n');
  }

  // Candidature sans annonce (spontanée, intérim, CV général) : l'objectif remplace l'offre.
  function texteObjectif(o) {
    o = o || {};
    return [
      'Poste(s) visé(s) : ' + (str(o.poste) || 'non précisé (CV général)'),
      str(o.contrat) ? 'Type de contrat : ' + str(o.contrat) : '',
      str(o.secteur) ? 'Secteur / domaine : ' + str(o.secteur) : '',
      str(o.entreprise) ? 'Entreprise ou agence visée : ' + str(o.entreprise) : 'Pas d\'entreprise précise (CV à envoyer à plusieurs employeurs ou agences).',
      str(o.lieu) ? 'Lieu : ' + str(o.lieu) : '',
      str(o.destinataire) ? 'Lettre adressée à : ' + str(o.destinataire) + ' (formule d\'appel avec ce nom, ex. « Madame Dupont, »)' : '',
      str(o.motivation) ? 'Raisons de la personne (à utiliser dans la lettre, sans rien ajouter d\'inventé) : ' + str(o.motivation) : ''
    ].filter(Boolean).join('\n');
  }
  function lignesStyle(consignes) {
    consignes = str(consignes);
    return [
      'STYLE ET CONSIGNES DE LA PERSONNE (à respecter en priorité, sans jamais inventer) : ' + (consignes || 'aucune consigne particulière.'),
      '- style.modele : le modèle de mise en page qui correspond le mieux à la demande, parmi : ' + MODELES_CV.map(function (m) { return '"' + m.id + '" (' + m.nom + ' : ' + m.description + ')'; }).join(' ; ') + ' ; "" si la personne n\'a rien demandé sur le style.',
      '- style.couleur : une couleur hexadécimale (ex. "#1f4e79") seulement si la personne parle de couleur, sinon "".',
      '- Si la personne demande un CV court, garde moins d\'expériences (les plus utiles) et des missions plus courtes.'
    ];
  }

  // ---------- Langue des documents (CV et lettre) ----------
  var LANGUE_DOCS = 'fr';
  var NOMS_LANGUES = { fr: 'français', en: 'anglais', es: 'espagnol' };
  var MOTS_DOCS = {
    en: { 'Expériences professionnelles': 'Work experience', 'Formation': 'Education', 'Compétences': 'Skills', 'Langues': 'Languages', 'Langues : ': 'Languages: ',
      'Certifications': 'Certifications', 'Habilitations et certifications': 'Licences and certifications', 'Habilitations': 'Licences', 'Projets et engagements': 'Projects and volunteering',
      "Centres d'intérêt": 'Interests', 'Profil': 'Profile', 'Contact': 'Contact', 'Logiciels': 'Software', 'Savoir-être': 'Soft skills', 'Qualités': 'Strengths', 'Atouts': 'Key assets',
      'Logiciels : ': 'Software: ', 'Savoir-être : ': 'Soft skills: ', 'Compétences : ': 'Skills: ', 'Permis': 'Driving licence', 'Permis : ': 'Driving licence: ', 'Mobilité': 'Mobility', 'Mobilité : ': 'Mobility: ',
      'Disponibilité': 'Availability', 'Disponibilité : ': 'Availability: ', "aujourd'hui": 'present', 'Objet : ': 'Subject: ', "À l'attention de ": 'For the attention of ', 'Signature': 'Signature', 'Photo': 'Photo',
      'Infos': 'Details', 'Savoir-faire': 'Skills', 'Informations': 'Details', 'Permis ': 'Driving licence ', 'Savoir-faire : ': 'Skills: ', 'Qualités : ': 'Strengths: ', 'En bref': 'At a glance', 'Coordonnées': 'Contact details', 'Parcours': 'Career' },
    es: { 'Expériences professionnelles': 'Experiencia profesional', 'Formation': 'Formación', 'Compétences': 'Competencias', 'Langues': 'Idiomas', 'Langues : ': 'Idiomas: ',
      'Certifications': 'Certificaciones', 'Habilitations et certifications': 'Habilitaciones y certificaciones', 'Habilitations': 'Habilitaciones', 'Projets et engagements': 'Proyectos y voluntariado',
      "Centres d'intérêt": 'Intereses', 'Profil': 'Perfil', 'Contact': 'Contacto', 'Logiciels': 'Programas informáticos', 'Savoir-être': 'Competencias personales', 'Qualités': 'Cualidades', 'Atouts': 'Puntos fuertes',
      'Logiciels : ': 'Programas: ', 'Savoir-être : ': 'Competencias personales: ', 'Compétences : ': 'Competencias: ', 'Permis': 'Permiso de conducir', 'Permis : ': 'Permiso de conducir: ', 'Mobilité': 'Movilidad', 'Mobilité : ': 'Movilidad: ',
      'Disponibilité': 'Disponibilidad', 'Disponibilité : ': 'Disponibilidad: ', "aujourd'hui": 'actualidad', 'Objet : ': 'Asunto: ', "À l'attention de ": 'A la atención de ', 'Signature': 'Firma', 'Photo': 'Foto',
      'Infos': 'Datos', 'Savoir-faire': 'Saber hacer', 'Informations': 'Datos', 'Permis ': 'Permiso de conducir ', 'Savoir-faire : ': 'Saber hacer: ', 'Qualités : ': 'Cualidades: ', 'En bref': 'En resumen', 'Coordonnées': 'Datos de contacto', 'Parcours': 'Trayectoria' }
  };
  var MOIS_DOCS = {
    fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
  };
  function reglerLangueDocs(l) { LANGUE_DOCS = (l === 'en' || l === 'es') ? l : 'fr'; return LANGUE_DOCS; }
  function langueDocs() { return LANGUE_DOCS; }
  // Exécute f avec la langue des documents l (celle d'une candidature), puis remet la langue d'avant.
  function avecLangue(l, f) {
    var avant = LANGUE_DOCS;
    reglerLangueDocs(l || 'fr');
    try { return f(); } finally { LANGUE_DOCS = avant; }
  }
  function motDoc(fr) { var d = MOTS_DOCS[LANGUE_DOCS]; return (d && d[fr]) || fr; }
  // Ligne de date de la lettre : « À Lyon, le 3 mars 2026 » / « Lyon, March 3, 2026 » / « Lyon, 3 de marzo de 2026 ».
  function ligneDateLettre(ville, iso) {
    var p = String(iso || '').split('-').map(Number);
    if (p.length !== 3 || !p[0]) return '';
    var m = MOIS_DOCS[LANGUE_DOCS][p[1] - 1];
    if (LANGUE_DOCS === 'en') return (ville ? ville + ', ' : '') + m + ' ' + p[2] + ', ' + p[0];
    if (LANGUE_DOCS === 'es') return (ville ? ville + ', ' : '') + p[2] + ' de ' + m + ' de ' + p[0];
    return (ville ? 'À ' + ville + ', le ' : 'Le ') + dateLongue(iso);
  }
  function consigneLangue() {
    if (LANGUE_DOCS === 'fr') return '';
    var n = NOMS_LANGUES[LANGUE_DOCS];
    return 'LANGUE DES DOCUMENTS : écris tout le texte du CV et de la lettre (titreCV, accroche, missions, lettre.objet, lettre.corps) en ' + n + ' soigné et naturel, avec les formules d\'appel et de politesse habituelles en ' + n + ' (ex. ' + (LANGUE_DOCS === 'en' ? '« Dear Hiring Manager, » … « Yours faithfully, »' : '« Estimados señores: » … « Atentamente, »') + '). Traduis fidèlement les missions du profil sans rien ajouter. Recopie les interets du profil tels quels (sans les traduire). Les champs motsCles, competencesManquantes et suggestions restent en français.';
  }

  function buildGenerationPrompt(profil, cand, options) {
    options = options || {};
    var mots = Number(options.longueurLettre) || 300;
    var spontanee = cand.type === 'spontanee';
    var offre;
    if (spontanee) {
      offre = texteObjectif(cand.objectif);
    } else if (str(cand.texteOffre)) {
      offre = 'Adresse de l\'offre : ' + (str(cand.url) || 'non fournie') + '\nTexte de l\'offre :\n"""\n' + String(cand.texteOffre).slice(0, 40000) + '\n"""';
    } else if (options.peutLireUrl) {
      var info = analyserUrl(cand.url);
      offre = "Site : " + info.nom + "\nAdresse de l'offre : " + info.url + (info.url !== str(cand.url) ? "\n(adresse d'origine : " + str(cand.url) + ")" : '') +
        "\n1) Lis l'offre avec l'outil web_fetch à cette adresse." +
        "\n2) Si la page est illisible (connexion requise, page vide, robot bloqué), cherche LA MÊME offre avec l'outil web_search (même intitulé, même entreprise, même lieu ou même référence) sur un autre site, puis lis-la avec web_fetch." +
        "\n3) N'utilise jamais une autre offre qui ressemble. Si tu n'es pas certain d'avoir le contenu de cette offre précise, ou si elle est expirée, mets offreLue = false, explique le problème en une phrase dans erreurOffre, et laisse les autres champs vides.";
    } else {
      offre = "Adresse de l'offre : " + str(cand.url) + "\nOuvre cette adresse si tu le peux. Si tu ne peux pas lire l'offre, mets offreLue = false et explique pourquoi dans erreurOffre.";
    }
    return [
      spontanee
        ? "Tu es un conseiller en recrutement français expérimenté. Il n'y a PAS d'annonce : la personne prépare une candidature spontanée, une inscription en agence d'intérim ou un CV général pour le ou les postes visés ci-dessous. Tu adaptes son CV à cet objectif (une page) et tu rédiges une lettre de candidature spontanée."
        : "Tu es un conseiller en recrutement français expérimenté. Tu adaptes le CV d'une personne à une offre d'emploi précise et tu rédiges sa lettre de motivation.",
      '',
      'RÈGLE N°1 — HONNÊTETÉ ABSOLUE :',
      "- N'invente AUCUN fait : ni expérience, ni diplôme, ni compétence, ni outil, ni chiffre, ni date, ni employeur.",
      '- Tu peux reformuler les missions avec le vocabulaire de l\'offre UNIQUEMENT si le sens reste vrai.',
      '- Orthographe et grammaire impeccables ; mots écrits en entier, sans abréviations (« février » et non « févr. »).',
      '- Ce qui manque au profil va dans competencesManquantes et suggestions, JAMAIS dans le CV ni la lettre.',
      consigneLangue(),
      '',
      'LE CV DOIT TENIR SUR UNE PAGE A4 :',
      '- experiences : au maximum ' + LIMITES.experiences + ', les plus pertinentes pour ce poste en premier. Utilise les "id" du profil, tels quels. Écarte les expériences sans rapport si la place manque.',
      '- missions : au maximum ' + LIMITES.missions + ' par expérience (1 ou 2 pour les moins pertinentes), 130 caractères maximum chacune, en commençant par un verbe d\'action.',
      '- formations : au maximum ' + LIMITES.formations + ' id. competences : au maximum ' + LIMITES.competences + ' id, les plus utiles pour le poste en premier. langues : tous les id. certifications : au maximum ' + LIMITES.certifications + ' id. projets : au maximum ' + LIMITES.projets + ' id, seulement s\'ils servent ce poste. interets : au maximum ' + LIMITES.interets + ', recopiés du profil.',
      '- titreCV : intitulé court proche du poste visé, cohérent avec le parcours réel (ex. "Assistante commerciale").',
      '- accroche : 2 à 3 phrases (300 caractères maximum) qui relient le parcours réel au poste.',
      '',
      'LA LETTRE DE MOTIVATION :',
      '- Environ ' + mots + ' mots, ton ' + (str(options.ton) || 'professionnel') + ', en ' + NOMS_LANGUES[LANGUE_DOCS] + ' soigné, sans formule creuse ni cliché.',
      '- 3 ou 4 paragraphes : 1) pourquoi cette entreprise et ce poste (éléments précis tirés de l\'offre), 2) ce que la personne apporte, avec des exemples concrets tirés de son profil, 3) motivation et adéquation, 4) conclusion avec proposition d\'entretien.',
      '- corps : commence par la formule d\'appel ("Madame, Monsieur," si aucun nom de recruteur n\'est donné) et finit par une formule de politesse complète. Paragraphes séparés par une ligne vide. Sans en-tête, sans adresse, sans date, sans signature (l\'application les ajoute).',
      '- objet : "Réponse à l\'annonce n° [référence] de [site] concernant le poste de [intitulé]" si la référence est connue, sinon "Candidature au poste de [intitulé]".',
      str(options.pointsForts) ? '- La personne veut mettre en avant : ' + str(options.pointsForts) : '',
      '',
      spontanee ? '- C\'est une lettre de CANDIDATURE SPONTANÉE : pas de référence d\'annonce. Si une entreprise ou agence est donnée, adresse-toi à elle ; sinon, écris une lettre valable pour plusieurs employeurs (sans nom d\'entreprise). Pour une agence d\'intérim, insiste sur la disponibilité, la mobilité, les habilitations et la polyvalence réelles du profil. objet : "Candidature spontanée — [poste visé]". Structure : 3 paragraphes — 1) pourquoi cette entreprise ou ce type de poste (raisons données par la personne, sinon le métier visé), 2) ce que la personne apporte avec des exemples réels de son profil, 3) disponibilité et proposition de rencontre.' : '',
      '',
      lignesStyle(options.consignesStyle).join('\n'),
      '',
      'AUTRES CHAMPS :',
      spontanee ? '- entreprise, lieu : ceux de l\'objectif ("" si absent) ; poste : le poste visé ; reference : "" ; offreLue : true ; erreurOffre : "" ; contact : tous les champs "" ; motsCles : les compétences clés du poste visé que le CV met en avant ; competencesManquantes : les compétences souvent demandées pour ce poste et absentes du profil.' : '',
      '- entreprise, poste, lieu : tirés de l\'offre ("" si inconnu).',
      '- reference : le numéro ou la référence de l\'offre tel qu\'écrit dans l\'annonce (ex. "185QWXY", "Réf. 2024-123") ; "" si absent.',
      '- motsCles : jusqu\'à 10 mots-clés importants de l\'offre que le CV adapté reprend vraiment.',
      '- competencesManquantes : compétences ou exigences de l\'offre absentes du profil.',
      '- suggestions : jusqu\'à 6 conseils concrets, formulés au conditionnel, sur ce que la personne pourrait ajouter à son profil SI c\'est vrai (ex. "Si tu as déjà utilisé SAP, ajoute-le dans tes logiciels").',
      '- offreLue : true si tu as bien eu le contenu de l\'offre ; erreurOffre : "" sinon une phrase d\'explication.',
      '- contact : ce que l\'annonce dit pour postuler, recopié EXACTEMENT (jamais inventé, "" si absent) : email = adresse e-mail où envoyer la candidature ; nom = nom du ou de la recruteur(se) ; telephone ; commentPostuler = la consigne de l\'annonce en une phrase (ex. « Envoyer CV et lettre à … avant le 15 décembre ») ; lienCandidature = adresse du formulaire de candidature si elle est indiquée.',
      '',
      'Réponds UNIQUEMENT avec un objet JSON de cette forme :',
      '{"offreLue":true,"erreurOffre":"","entreprise":"","poste":"","lieu":"","titreCV":"","accroche":"","experiences":[{"id":"","missions":[""]}],"formations":["id"],"competences":["id"],"langues":["id"],"certifications":["id"],"projets":["id"],"interets":[""],"lettre":{"objet":"","corps":""},"motsCles":[""],"competencesManquantes":[""],"suggestions":[""],"contact":{"email":"","nom":"","telephone":"","commentPostuler":"","lienCandidature":""},"style":{"modele":"","couleur":""}}',
      '',
      'PROFIL COMPLET DE LA PERSONNE (JSON) :',
      JSON.stringify(profilPourPrompt(profil)),
      '',
      spontanee ? 'OBJECTIF (SANS ANNONCE) :' : 'OFFRE D\'EMPLOI :',
      offre
    ].filter(function (l) { return l !== '' && !(spontanee && LIGNES_ANNONCE.test(l)); }).join('\n');
  }
  // Consignes propres aux annonces, retirées pour une candidature spontanée (évite les contradictions).
  var LIGNES_ANNONCE = /^- (objet : "Réponse à l'annonce|entreprise, poste, lieu : tirés de l'offre|reference : le numéro|motsCles : jusqu'à 10 mots-clés importants de l'offre|competencesManquantes : compétences ou exigences de l'offre|offreLue : true si tu as bien eu|contact : ce que l'annonce dit|1\) pourquoi cette entreprise|3 ou 4 paragraphes : 1\) pourquoi cette entreprise et ce poste \(éléments précis tirés de l'offre\))/;

  function buildLettrePrompt(profil, cand, consigne, options) {
    options = options || {};
    var r = cand.resultat || {};
    var l = r.lettre || {};
    return [
      str(l.corps) ? 'Tu améliores une lettre de motivation en ' + NOMS_LANGUES[LANGUE_DOCS] + ' selon la consigne de la personne.' : "Tu rédiges une lettre de motivation en " + NOMS_LANGUES[LANGUE_DOCS] + " pour cette offre, à partir du profil de la personne : 3 ou 4 paragraphes (pourquoi cette entreprise et ce poste, ce que la personne apporte avec des exemples tirés de son profil, motivation, conclusion avec proposition d'entretien), ton " + (str(options.ton) || 'professionnel') + ".",
      "RÈGLES : n'invente aucun fait (expérience, chiffre, diplôme, outil). Garde environ " + (Number(options.longueurLettre) || 300) + " mots sauf si la consigne demande autre chose. Le corps commence par la formule d'appel et finit par la formule de politesse, paragraphes séparés par une ligne vide, sans en-tête ni signature.",
      consigneLangue(),
      'CONSIGNE : ' + (str(consigne) || 'Améliore le style et la précision.'),
      cand.type === 'spontanee' ? "C'EST UNE CANDIDATURE SPONTANÉE (pas d'annonce).\n" + texteObjectif(cand.objectif) : 'POSTE : ' + str(r.poste || cand.poste) + ' chez ' + str(r.entreprise || cand.entreprise),
      'PROFIL (JSON) : ' + JSON.stringify(profilPourPrompt(profil)),
      cand.texteOffre ? 'OFFRE :\n"""\n' + String(cand.texteOffre).slice(0, 20000) + '\n"""' : '',
      str(l.corps) ? 'LETTRE ACTUELLE :\nObjet : ' + str(l.objet) + '\n' + str(l.corps) : 'OBJET : "Candidature au poste de …" (+ référence de l\'offre si elle existe).',
      'Réponds UNIQUEMENT avec un objet JSON : {"objet":"","corps":""}'
    ].filter(Boolean).join('\n\n');
  }

  // ---------- Application du résultat de l'IA, avec garde-fous ----------
  function idsConnus(liste, ids, max) {
    var connus = {};
    liste.forEach(function (x) { connus[x.id] = true; });
    var vus = {};
    return strList(ids).filter(function (id) {
      if (!connus[id] || vus[id]) return false;
      vus[id] = true;
      return true;
    }).slice(0, max);
  }

  function couper(t, n) {
    t = str(t);
    return t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…' : t;
  }

  // ---------- Référence de l'offre et objet de la lettre ----------
  var SITES_NOMS_COURTS = { adzuna: 'Adzuna', francetravail: 'France Travail', indeed: 'Indeed', linkedin: 'LinkedIn', hellowork: 'HelloWork', wttj: 'Welcome to the Jungle', apec: 'l\'Apec', cadremploi: 'Cadremploi', monster: 'Monster', meteojob: 'Meteojob', jobteaser: 'JobTeaser', leboncoin: 'leboncoin', glassdoor: 'Glassdoor', servicepublic: 'Choisir le service public' };
  function referenceOffre(url, texte) {
    url = str(url);
    var info = analyserUrl(url);
    var ref = '', m;
    var u = info.url || url;
    if ((m = /\/offres\/recherche\/detail\/([A-Za-z0-9]+)/.exec(u))) ref = m[1];
    else if ((m = /[?&](?:jk|vjk)=([a-z0-9]+)/i.exec(u))) ref = m[1];
    else if ((m = /linkedin\.com\/jobs\/view\/(?:[^\/?#]*-)?(\d{6,})/i.exec(u))) ref = m[1];
    else if ((m = /hellowork\.com\/fr-fr\/emplois\/(\d+)\.html/i.exec(u))) ref = m[1];
    else if ((m = /adzuna\.[a-z.]+\/(?:land\/)?(?:ad|details)\/(\d+)/i.exec(u))) ref = m[1];
    var t = str(texte);
    var mt = /(?:r[ée]f[ée]rence(?:\s+de\s+l'offre)?|r[ée]f\.?|n°\s*(?:d['’]\s*)?offre|offre\s*n°|num[ée]ro\s+(?:de\s+l['’]\s*|d['’]\s*)?offre)\s*[:#]?\s*(?:n°\s*)?([A-Z0-9][A-Z0-9\-\/_.]{3,24})/i.exec(t);
    if (mt && /\d/.test(mt[1])) ref = mt[1].replace(/[.\-\/_]+$/, '');
    if (!ref && ['indeed', 'linkedin', 'francetravail', 'wttj'].indexOf(info.site) < 0) { var mn = /\/(\d{5,})(?:[\/\-.?#]|$)/.exec(url.replace(/^https?:\/\/[^\/]+/, '')); if (mn) ref = mn[1]; }
    return { reference: ref, site: info.site, nomSite: SITES_NOMS_COURTS[info.site] || (info.site === 'autre' ? info.nom : info.nom) };
  }
  function objetLettre(ref, nomSite, poste) {
    poste = str(poste);
    var de = function (n) { return /^[aeiouyéèêàâîôûh]/i.test(n) && !/^l'/i.test(n) ? " d'" + n : ' de ' + n; };
    if (str(ref)) return 'Réponse à l\'annonce n° ' + str(ref) + (str(nomSite) ? de(str(nomSite)) : '') + (poste ? ' concernant le poste de ' + poste : '');
    return poste ? 'Candidature au poste de ' + poste : '';
  }

  function applyGeneration(profil, ia, cand) {
    ia = ia || {};
    cand = cand || {};
    var res;
    var connues = {};
    profil.experiences.forEach(function (x) { connues[x.id] = x; });
    var vues = {};
    var exps = arr(ia.experiences).filter(function (x) {
      if (!x || !connues[x.id] || vues[x.id]) return false;
      vues[x.id] = true;
      return true;
    }).slice(0, LIMITES.experiences).map(function (x) {
      var m = strList(x.missions).slice(0, LIMITES.missions).map(function (t) { return couper(developperAbreviations(t), 160); });
      if (!m.length) m = connues[x.id].missions.slice(0, 2);
      return { id: x.id, inclus: true, missions: m };
    });
    var interetsProfil = profil.interets.map(function (i) { return i.toLowerCase(); });
    var interets = strList(ia.interets).filter(function (i) { return interetsProfil.indexOf(i.toLowerCase()) >= 0; }).slice(0, LIMITES.interets);
    res = {
      offreLue: ia.offreLue !== false,
      erreurOffre: str(ia.erreurOffre),
      entreprise: str(ia.entreprise),
      poste: str(ia.poste),
      lieu: str(ia.lieu),
      cv: {
        titre: couper(ia.titreCV, 80) || profil.identite.titre,
        accroche: couper(ia.accroche, 420) || profil.accroche,
        experiences: exps,
        formations: idsConnus(profil.formations, ia.formations, LIMITES.formations),
        competences: idsConnus(profil.competences, ia.competences, LIMITES.competences),
        langues: idsConnus(profil.langues, ia.langues, 10),
        certifications: idsConnus(profil.certifications, ia.certifications, LIMITES.certifications),
        projets: idsConnus(profil.projets, ia.projets, LIMITES.projets),
        interets: interets,
        langue: LANGUE_DOCS
      },
      langue: LANGUE_DOCS,
      lettre: { objet: str(ia.lettre && ia.lettre.objet), corps: str(ia.lettre && ia.lettre.corps) },
      reference: '', nomSite: '',
      motsCles: strList(ia.motsCles).slice(0, 10),
      competencesManquantes: strList(ia.competencesManquantes).slice(0, 12),
      suggestions: strList(ia.suggestions).slice(0, 6),
      genereLe: todayISO()
    };
    // Mise en page : le modèle choisi par la personne prime ; sinon celui que l'IA déduit de la consigne.
    var style = ia.style || {};
    res.cv.modele = (cand.modele && cand.modele !== 'auto' ? modeleValide(cand.modele) : '') || modeleValide(style.modele) || '';
    res.cv.couleur = couleurValide(cand.couleur) || couleurValide(style.couleur) || '';
    if (cand.type === 'spontanee') {
      res.contact = fusionnerContact({}, '');
      res.reference = ''; res.nomSite = '';
      if (!res.poste) res.poste = str(cand.objectif && cand.objectif.poste);
      if (!res.entreprise) res.entreprise = str(cand.objectif && cand.objectif.entreprise);
      if (!res.lettre.objet) res.lettre.objet = 'Candidature spontanée — ' + (res.poste || 'poste');
      res.spontanee = true;
      res.offreLue = true; res.erreurOffre = ''; // pas d'annonce à lire : jamais de refus pour cette raison
      return res;
    }
    res.contact = fusionnerContact(ia.contact, cand.texteOffre);
    var refUrl = referenceOffre(cand.url, cand.texteOffre);
    res.reference = str(ia.reference) || refUrl.reference;
    res.nomSite = refUrl.nomSite;
    if (res.reference || !res.lettre.objet) res.lettre.objet = objetLettre(res.reference, cand.url ? refUrl.nomSite : '', res.poste || cand.poste) || res.lettre.objet;
    return res;
  }

  // ---------- Contact de l'employeur (lu dans l'annonce, jamais inventé) ----------
  var EMAILS_IGNORES = /^(no-?reply|ne-?pas-?repondre|noreply|donotreply|privacy|dpo|rgpd|cnil|support|webmaster|abuse|newsletter|info-?cookies?)@|@(francetravail|pole-emploi|indeed|linkedin|hellowork|meteojob|apec|welcometothejungle|monster|jobteaser|glassdoor|adzuna|cadremploi|regionsjob)\./i;
  function contactsOffre(texte) {
    texte = String(texte || '');
    var emails = [];
    // Extension en minuscules OU en majuscules, suivie d'une fin de mot : « rh@societe.fr.Merci » → rh@societe.fr.
    (texte.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?:[a-z]{2,6}|[A-Z]{2,6})(?![A-Za-z0-9])/g) || []).forEach(function (e) {
      e = e.replace(/\.+$/, '').toLowerCase();
      if (!EMAILS_IGNORES.test(e) && emails.indexOf(e) < 0) emails.push(e);
    });
    var tels = [];
    var vus = {};
    (texte.match(/(?:\+33\s?|0)[1-9](?:[ .-]?\d{2}){4}/g) || []).forEach(function (t) { var n = t.replace(/[^\d+]/g, ''); if (!vus[n]) { vus[n] = 1; tels.push(t.trim()); } });
    var consignes = (texte.match(/[^.!?\n]+[.!?]?/g) || []).map(function (p) { return p.trim(); }).filter(function (p) {
      return p.length >= 15 && p.length <= 260 && /(envoy|adress|transmet|faire parvenir|postul|candidat)/i.test(p) && /(mail|courriel|cv|lettre|candidature)/i.test(p) && !/cookies?|connectez-vous|cr[ée]ez (un|votre) compte/i.test(p);
    }).slice(0, 2);
    return { emails: emails.slice(0, 3), telephones: tels.slice(0, 2), consignes: consignes };
  }
  // Contact donné par l'IA + ce que l'annonce contient vraiment. Une adresse e-mail donnée par
  // l'IA est gardée seulement si elle figure dans le texte de l'annonce (quand on l'a).
  // Avec le texte de l'annonce, chaque information de l'IA (adresse, nom, téléphone, lien) doit y figurer.
  // Sans texte (offre lue par l'IA sur le site), tout est gardé mais marqué « à vérifier » (verifie = false).
  function fusionnerContact(ia, texteOffre) {
    ia = ia || {};
    var lu = contactsOffre(texteOffre);
    var aTexte = str(texteOffre).length > 50;
    var bas = sansAccentsMin(texteOffre);
    var present = function (v) { return !aTexte || (v && bas.indexOf(sansAccentsMin(v)) >= 0); };
    var chiffres = function (v) { return String(v || '').replace(/\D/g, ''); };
    var email = str(ia.email).toLowerCase();
    if (email && (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email) || EMAILS_IGNORES.test(email) || !present(email))) email = '';
    var nom = couper(ia.nom, 80);
    if (nom && !present(nom.replace(/^(m\.|mme|mlle|monsieur|madame)\s+/i, ''))) nom = '';
    var tel = str(ia.telephone);
    if (tel && (chiffres(tel).length < 9 || (aTexte && chiffres(texteOffre).indexOf(chiffres(tel).slice(-9)) < 0))) tel = '';
    var lien = /^https?:\/\//i.test(str(ia.lienCandidature)) && present(str(ia.lienCandidature).replace(/^https?:\/\//i, '').replace(/\/$/, '')) ? str(ia.lienCandidature) : '';
    return {
      email: email || lu.emails[0] || '',
      autresEmails: lu.emails.filter(function (e) { return e !== (email || lu.emails[0]); }),
      nom: nom,
      telephone: tel || lu.telephones[0] || '',
      commentPostuler: couper(ia.commentPostuler, 300) || lu.consignes[0] || '',
      lienCandidature: lien,
      verifie: aTexte
    };
  }
  function sansAccentsMin(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' '); }

  // ---------- Mails ----------
  var CLIENTS_MAIL = [
    { id: 'defaut', nom: 'Application mail par défaut', pj: false, ordi: true, web: true },
    { id: 'apple-mail', nom: 'Mail (Apple)', pj: true, mac: true },
    { id: 'outlook-mac', nom: 'Outlook (application Mac)', pj: true, mac: true },
    { id: 'gmail', nom: 'Gmail (dans le navigateur)', pj: false, ordi: true, web: true },
    { id: 'outlook-web', nom: 'Outlook.com / Hotmail (navigateur)', pj: false, ordi: true, web: true },
    { id: 'outlook-365', nom: 'Outlook Microsoft 365 (navigateur)', pj: false, ordi: true, web: true },
    { id: 'yahoo', nom: 'Yahoo Mail (navigateur)', pj: false, ordi: true, web: true }
  ];
  function normaliserMails(l) {
    return (Array.isArray(l) ? l : []).filter(function (m) { return m && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(str(m.adresse)); }).map(function (m) {
      var client = CLIENTS_MAIL.some(function (c) { return c.id === m.client; }) ? m.client : clientConseille(m.adresse);
      return { id: str(m.id) || uid('mail'), adresse: str(m.adresse).toLowerCase(), client: client, signature: str(m.signature).slice(0, 500) };
    });
  }
  function clientConseille(adresse, plateforme) {
    var a = str(adresse).toLowerCase();
    if (/@(gmail|googlemail)\./.test(a)) return 'gmail';
    if (/@(outlook|hotmail|live|msn)\./.test(a)) return 'outlook-web';
    if (/@(yahoo|ymail)\./.test(a)) return 'yahoo';
    if (/@(icloud|me|mac)\.com$/.test(a) && plateforme === 'darwin') return 'apple-mail';
    return plateforme === 'darwin' ? 'apple-mail' : 'defaut';
  }
  // Message d'accompagnement : court (CV et lettre en pièces jointes) ou lettre complète.
  function messageMail(profil, cand, options) {
    options = options || {};
    var r = cand.resultat || {};
    var idt = (profil && profil.identite) || {};
    var nom = [idt.prenom, idt.nom].filter(Boolean).join(' ');
    var poste = str(r.poste) || str(cand.poste) || 'le poste proposé';
    var ref = str(r.reference);
    var objet = str(r.lettre && r.lettre.objet) || ('Candidature au poste de ' + poste + (ref ? ' (réf. ' + ref + ')' : ''));
    // Le nom du recruteur n'est repris que s'il a été vérifié dans le texte de l'annonce.
    var salut = r.contact && str(r.contact.nom) && r.contact.verifie !== false ? 'Bonjour ' + str(r.contact.nom) + ',' : 'Madame, Monsieur,';
    var signature = [nom, idt.telephone, idt.email].filter(Boolean).join('\n');
    if (options.signature) signature = str(options.signature);
    var corps;
    if (options.mode === 'lettre' && r.lettre && str(r.lettre.corps)) corps = str(r.lettre.corps) + '\n\n' + signature;
    else corps = [salut, '',
      'Je vous adresse ma candidature au poste de ' + poste + (ref ? ' (offre n° ' + ref + ')' : '') + (str(r.entreprise) || str(cand.entreprise) ? ' au sein de ' + (str(r.entreprise) || str(cand.entreprise)) : '') + '.',
      options.piecesJointes === false ? 'Vous trouverez ma lettre de motivation ci-dessous ; mon CV peut vous être transmis sur simple demande.' : options.sansLettre ? 'Vous trouverez mon CV ci-joint.' : 'Vous trouverez ci-joint mon CV et ma lettre de motivation.',
      '', 'Je reste à votre disposition pour un entretien.', '', 'Cordialement,', signature].join('\n');
    if (options.mode !== 'lettre' && options.piecesJointes === false && r.lettre && str(r.lettre.corps)) corps += '\n\n— Lettre de motivation —\n\n' + str(r.lettre.corps);
    return { objet: objet, corps: corps };
  }
  // Adresse qui ouvre un nouveau message (application de mail ou webmail).
  function lienComposition(client, m) {
    m = m || {};
    var e = encodeURIComponent, a = str(m.a), o = str(m.objet), c = str(m.corps);
    if (client === 'gmail') return 'https://mail.google.com/mail/?view=cm&fs=1&to=' + e(a) + '&su=' + e(o) + '&body=' + e(c) + (m.compte ? '&authuser=' + e(m.compte) : '');
    if (client === 'outlook-web') return 'https://outlook.live.com/mail/0/deeplink/compose?to=' + e(a) + '&subject=' + e(o) + '&body=' + e(c);
    if (client === 'outlook-365') return 'https://outlook.office.com/mail/deeplink/compose?to=' + e(a) + '&subject=' + e(o) + '&body=' + e(c);
    if (client === 'yahoo') return 'https://compose.mail.yahoo.com/?to=' + e(a) + '&subject=' + e(o) + '&body=' + e(c);
    return 'mailto:' + a.split(/[,;\s]+/).filter(Boolean).map(function (x) { return e(x).replace(/%40/g, '@'); }).join(',') + '?subject=' + e(o) + '&body=' + e(c);
  }

  // CV vierge (sans IA) : tout le profil, dans l'ordre, pour partir d'une base.
  function cvComplet(profil) {
    return {
      titre: profil.identite.titre,
      accroche: profil.accroche,
      experiences: profil.experiences.map(function (x) { return { id: x.id, inclus: true, missions: x.missions.slice() }; }),
      formations: profil.formations.map(function (x) { return x.id; }),
      competences: profil.competences.map(function (x) { return x.id; }),
      langues: profil.langues.map(function (x) { return x.id; }),
      certifications: profil.certifications.map(function (x) { return x.id; }),
      projets: profil.projets.map(function (x) { return x.id; }),
      interets: profil.interets.slice()
    };
  }

  // Assemble le CV à afficher : identité, dates, postes et employeurs viennent TOUJOURS du profil.
  // Modèles de mise en page du CV.

  // CV d'une candidature : titres et dates dans la langue où il a été écrit (français pour les anciens).
  function resolveCV(profil, cv) {
    if (cv) return avecLangue(cv.langue || 'fr', function () { var r = resolveCVBrut(profil, cv); r.langue = cv.langue || 'fr'; return r; });
    var r0 = resolveCVBrut(profil, cvComplet(profil)); r0.langue = LANGUE_DOCS; return r0;
  }
  function resolveCVBrut(profil, cv) {
    var parId = function (liste) { var m = {}; liste.forEach(function (x) { m[x.id] = x; }); return m; };
    var E = parId(profil.experiences), F = parId(profil.formations), C = parId(profil.competences), L = parId(profil.langues), CE = parId(profil.certifications), P = parId(profil.projets);
    var pick = function (ids, m) { return arr(ids).map(function (id) { return m[id]; }).filter(Boolean); };
    return {
      identite: profil.identite,
      photo: profil.photo,
      modele: modeleValide(cv.modele) || 'classique',
      couleur: couleurValide(cv.couleur),
      police: policeValide(cv.police),
      perso: persoValide(cv.perso),
      titre: str(cv.titre),
      accroche: str(cv.accroche),
      experiences: arr(cv.experiences).filter(function (x) { return x && x.inclus !== false && E[x.id]; }).map(function (x) {
        var e = E[x.id];
        return { id: e.id, poste: e.poste, entreprise: e.entreprise, lieu: e.lieu, periode: periode(e.debut, e.fin, e.enCours), missions: strList(x.missions) };
      }),
      formations: pick(cv.formations, F).map(function (f) { return Object.assign({ periode: periode(f.debut, f.fin, false) }, f); }),
      competences: pick(cv.competences, C),
      langues: pick(cv.langues, L),
      certifications: pick(cv.certifications, CE),
      projets: pick(cv.projets, P),
      interets: strList(cv.interets)
    };
  }

  function periode(debut, fin, enCours) {
    debut = str(debut); fin = enCours ? motDoc("aujourd'hui") : str(fin);
    if (debut && fin && debut !== fin) return debut + ' – ' + fin;
    return debut || fin;
  }

  // ---------- Dates et suivi ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function addDays(iso, n) {
    var p = String(iso).split('-').map(Number);
    var d = new Date(p[0], p[1] - 1, p[2] + n);
    return todayISO(d);
  }
  function dateLongue(iso) {
    var mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
    var p = String(iso).split('-').map(Number);
    if (p.length !== 3 || !p[0]) return '';
    return (p[2] === 1 ? '1er' : p[2]) + ' ' + mois[p[1] - 1] + ' ' + p[0];
  }
  function dateCourte(iso) {
    var p = String(iso || '').split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : '';
  }
  function relanceAFaire(c, aujourdhui) {
    aujourdhui = aujourdhui || todayISO();
    return (c.statut === 'envoyee') && !!c.dateRelance && c.dateRelance <= aujourdhui;
  }
  function marquerEnvoyee(c, aujourdhui, delaiRelance) {
    aujourdhui = aujourdhui || todayISO();
    c.statut = 'envoyee';
    c.dateEnvoi = aujourdhui;
    c.dateRelance = addDays(aujourdhui, delaiRelance || 7);
    return c;
  }
  function nomStatut(id) {
    for (var i = 0; i < STATUTS.length; i++) if (STATUTS[i].id === id) return STATUTS[i].nom;
    return id;
  }

  // Export du suivi pour Excel / Numbers (séparateur « ; », BOM UTF-8).
  function toCSV(candidatures) {
    var cell = function (v) {
      v = String(v == null ? '' : v);
      if (/^[=+\-@]/.test(v)) v = "'" + v; // évite l'exécution de formules dans Excel
      return '"' + v.replace(/"/g, '""') + '"';
    };
    var lignes = [['Entreprise', 'Poste', 'Lieu', 'Référence', 'Site', 'Statut', 'Créée le', 'Envoyée le', 'Relance prévue', 'Adresse de l\'offre', 'Notes'].map(cell).join(';')];
    arr(candidatures).forEach(function (c) {
      var rf = (c.resultat && c.resultat.reference) || referenceOffre(c.url, c.texteOffre).reference;
      lignes.push([c.entreprise, c.poste, c.lieu, rf, c.url ? referenceOffre(c.url).nomSite : '', nomStatut(c.statut), dateCourte(c.creeLe), dateCourte(c.dateEnvoi), dateCourte(c.dateRelance), c.url, c.notes].map(cell).join(';'));
    });
    return '﻿' + lignes.join('\r\n') + '\r\n';
  }

  // ---------- Coût estimé ----------
  // Hypothèse : ~5 000 jetons envoyés et ~3 000 reçus (réflexion comprise) par candidature.
  function estimerCout(modeleId, nombre) {
    var m = MODELES.filter(function (x) { return x.id === modeleId; })[0] || MODELES[0];
    var parCand = (5000 * m.entree + 3000 * m.sortie) / 1e6;
    return Math.round(parCand * (nombre || 1) * 100) / 100;
  }

  function nomFichier(t) {
    return (str(t) || 'document').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'document';
  }

  function extraireUrls(texte) {
    var vus = {};
    return String(texte || '').split(/\s+/).map(function (u) { return u.trim().replace(/[),.;]+$/, ''); }).filter(function (u) {
      if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(u) || vus[u]) return false;
      vus[u] = true;
      return true;
    });
  }

  // ---------- Correction des fautes du profil (par l'IA, avec contrôle) ----------
  // On envoie les textes avec un chemin ; l'IA renvoie les mêmes chemins corrigés.
  function textesProfil(p) {
    var t = [];
    var ajouter = function (chemin, v) { if (str(v)) t.push({ chemin: chemin, texte: str(v) }); };
    ajouter('identite.titre', p.identite.titre); ajouter('accroche', p.accroche);
    p.experiences.forEach(function (x, i) { ajouter('experiences.' + i + '.poste', x.poste); x.missions.forEach(function (m, j) { ajouter('experiences.' + i + '.missions.' + j, m); }); });
    p.formations.forEach(function (x, i) { ajouter('formations.' + i + '.diplome', x.diplome); ajouter('formations.' + i + '.details', x.details); });
    p.competences.forEach(function (x, i) { ajouter('competences.' + i + '.nom', x.nom); });
    p.projets.forEach(function (x, i) { ajouter('projets.' + i + '.titre', x.titre); ajouter('projets.' + i + '.description', x.description); });
    p.interets.forEach(function (x, i) { ajouter('interets.' + i, x); });
    return t;
  }
  var SCHEMA_CORRECTION = { type: 'object', additionalProperties: false, required: ['corrections'], properties: { corrections: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['chemin', 'texte'], properties: { chemin: { type: 'string' }, texte: { type: 'string' } } } } } };
  function buildCorrectionPrompt(profil) {
    return [
      "Corrige l'orthographe, la grammaire, la ponctuation et les fautes de frappe de ces textes de CV, en français.",
      "Écris aussi en entier les abréviations (ex. « févr. » → « février », « sté » → « société », « resp. » → « responsable »).",
      "RÈGLES : ne change NI le sens, NI les faits, NI les chiffres, NI les noms propres (entreprises, logiciels, écoles). Ne reformule pas, n'ajoute rien. Les sigles connus (BTS, CDI, SST, CACES, Excel…) restent tels quels.",
      "Renvoie UNIQUEMENT les textes qui changent, avec le même « chemin ».",
      'TEXTES : ' + JSON.stringify(textesProfil(profil)),
      'Réponds UNIQUEMENT avec un objet JSON : {"corrections":[{"chemin":"","texte":""}]}'
    ].join('\n');
  }
  // Distance d'édition (pour refuser une « correction » qui changerait trop le texte).
  function distance(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= n; i++) d[i] = i;
    for (i = 1; i <= m; i++) { var prec = d[0]; d[0] = i; for (j = 1; j <= n; j++) { var t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prec + (a[i - 1] === b[j - 1] ? 0 : 1)); prec = t; } }
    return d[n];
  }
  function comparerCorrections(profil, reponse) {
    var avant = {};
    textesProfil(profil).forEach(function (x) { avant[x.chemin] = x.texte; });
    var out = [];
    ((reponse && reponse.corrections) || []).forEach(function (c) {
      var a = avant[c.chemin], b = str(c.texte);
      if (!a || !b || a === b) return;
      var ecart = distance(a.toLowerCase(), b.toLowerCase()) / Math.max(a.length, 1);
      var chiffresA = (a.match(/\d+/g) || []).join(','), chiffresB = (b.match(/\d+/g) || []).join(',');
      out.push({ chemin: c.chemin, avant: a, apres: b, sur: ecart <= 0.35 && chiffresA === chiffresB });
    });
    return out;
  }
  function appliquerCorrections(profil, corrections) {
    var p = JSON.parse(JSON.stringify(profil));
    (corrections || []).forEach(function (c) {
      var parts = c.chemin.split('.'), o = p;
      for (var i = 0; i < parts.length - 1; i++) { o = o[/^\d+$/.test(parts[i]) ? Number(parts[i]) : parts[i]]; if (!o) return; }
      var k = parts[parts.length - 1];
      o[/^\d+$/.test(k) ? Number(k) : k] = c.apres;
    });
    return p;
  }

  // ---------- Assistant (discussion avec l'IA, modifications proposées) ----------
  var TYPES_ACTIONS = ['lettre_objet', 'lettre_corps', 'cv_titre', 'cv_accroche', 'cv_missions', 'profil_titre', 'profil_accroche', 'profil_competence', 'profil_mission', 'profil_interet'];
  var SCHEMA_ASSISTANT = {
    type: 'object', additionalProperties: false, required: ['reponse', 'actions'],
    properties: {
      reponse: { type: 'string' },
      actions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['type', 'cible', 'valeur', 'liste'], properties: { type: { type: 'string', enum: TYPES_ACTIONS }, cible: { type: 'string' }, valeur: { type: 'string' }, liste: { type: 'array', items: { type: 'string' } } } } }
    }
  };

  function contexteAssistant(D, candId) {
    var profil = JSON.parse(JSON.stringify(D.profil)); delete profil.photo; delete profil.signature;
    var ctx = { profil: profil };
    var c = candId && (D.candidatures || []).filter(function (x) { return x.id === candId; })[0];
    if (c && c.resultat) {
      var cv = resolveCV(D.profil, c.resultat.cv);
      ctx.candidature = {
        poste: c.poste, entreprise: c.entreprise, reference: c.resultat.reference || '',
        offre: String(c.texteOffre || '').slice(0, 6000),
        cv: { titre: cv.titre, accroche: cv.accroche, experiences: cv.experiences.map(function (e) { return { id: e.id, poste: e.poste, entreprise: e.entreprise, missions: e.missions }; }) },
        lettre: c.resultat.lettre,
        langue: c.resultat.langue || 'fr'
      };
    }
    return ctx;
  }

  function buildPromptAssistant(ctx, historique, message) {
    var avecCand = !!ctx.candidature;
    return [
      "Tu es l'assistant de l'application Candidature Express. Tu aides une personne en recherche d'emploi à améliorer son CV, sa lettre de motivation et son profil, et tu réponds à ses questions. Tu parles français, tu tutoies, tu es clair et concret.",
      'RÈGLES :',
      "- N'invente jamais de fait (expérience, diplôme, chiffre, compétence). Tu ne peux ajouter au profil que ce que la personne t'a dit elle-même dans cette discussion.",
      "- Quand la personne demande une modification, propose-la dans « actions » (elle sera appliquée seulement si elle clique « Appliquer ») et explique-la en une ou deux phrases dans « reponse ».",
      "- Orthographe impeccable, mots écrits en entier (pas d'abréviations).",
      'ACTIONS POSSIBLES (type → champs utilisés) :',
      avecCand && ctx.candidature.langue && ctx.candidature.langue !== 'fr' ? '- La lettre et le CV de cette candidature sont en ' + NOMS_LANGUES[ctx.candidature.langue] + ' : écris lettre_objet, lettre_corps, cv_titre, cv_accroche et cv_missions dans cette langue (tes explications restent en français).' : '',
      avecCand ? '- lettre_objet → valeur ; lettre_corps → valeur (lettre complète : formule d\'appel, paragraphes séparés par une ligne vide, formule de politesse, sans en-tête ni signature)' : '- (pas de candidature ouverte : pas d\'actions sur la lettre ou le CV adapté)',
      avecCand ? '- cv_titre → valeur ; cv_accroche → valeur ; cv_missions → cible = id de l\'expérience du CV, liste = missions (4 maximum, 130 caractères maximum chacune)' : '',
      '- profil_titre → valeur ; profil_accroche → valeur ; profil_competence → valeur = compétence, cible = "technique", "logiciel" ou "savoir-etre" ; profil_mission → cible = id de l\'expérience du profil, valeur = mission ; profil_interet → valeur',
      "- Pour une simple question, actions = [].",
      'CONTEXTE (JSON) : ' + JSON.stringify(ctx),
      'DISCUSSION :',
      (historique || []).slice(-12).map(function (m) { return (m.role === 'ia' ? 'Assistant : ' : 'Personne : ') + m.texte; }).join('\n'),
      'Personne : ' + message,
      'Réponds UNIQUEMENT avec un objet JSON : {"reponse":"","actions":[{"type":"","cible":"","valeur":"","liste":[]}]}'
    ].filter(Boolean).join('\n');
  }

  function decrireAction(a) {
    var court = function (t) { t = str(t); return t.length > 90 ? t.slice(0, 88) + '…' : t; };
    return ({
      lettre_objet: 'Objet de la lettre → « ' + court(a.valeur) + ' »', lettre_corps: 'Remplacer le texte de la lettre',
      cv_titre: 'Titre du CV → « ' + court(a.valeur) + ' »', cv_accroche: 'Accroche du CV → « ' + court(a.valeur) + ' »',
      cv_missions: 'Missions de l\'expérience sur le CV (' + (a.liste || []).length + ')', profil_titre: 'Titre du profil → « ' + court(a.valeur) + ' »',
      profil_accroche: 'Accroche du profil → « ' + court(a.valeur) + ' »', profil_competence: 'Ajouter la compétence « ' + court(a.valeur) + ' »',
      profil_mission: 'Ajouter la mission « ' + court(a.valeur) + ' »', profil_interet: 'Ajouter le centre d\'intérêt « ' + court(a.valeur) + ' »'
    })[a.type] || a.type;
  }

  // Applique une action proposée par l'assistant. Renvoie true si appliquée.
  function appliquerActionAssistant(D, candId, a) {
    if (!a || TYPES_ACTIONS.indexOf(a.type) < 0) return false;
    var p = D.profil, v = developperAbreviations(str(a.valeur));
    var c = candId && (D.candidatures || []).filter(function (x) { return x.id === candId; })[0];
    var r = c && c.resultat;
    switch (a.type) {
      case 'lettre_objet': if (!r || !v) return false; r.lettre.objet = v; return true;
      case 'lettre_corps': if (!r || !v) return false; r.lettre.corps = v; return true;
      case 'cv_titre': if (!r || !v) return false; r.cv.titre = couper(v, 80); return true;
      case 'cv_accroche': if (!r || !v) return false; r.cv.accroche = couper(v, 420); return true;
      case 'cv_missions':
        if (!r) return false;
        var e = r.cv.experiences.filter(function (x) { return x.id === a.cible; })[0];
        if (!e) return false;
        e.missions = strList(a.liste).slice(0, LIMITES.missions).map(function (t) { return couper(developperAbreviations(t), 160); });
        return true;
      case 'profil_titre': if (!v) return false; p.identite.titre = v; return true;
      case 'profil_accroche': if (!v) return false; p.accroche = v; return true;
      case 'profil_competence':
        if (!v || p.competences.some(function (x) { return x.nom.toLowerCase() === v.toLowerCase(); })) return false;
        p.competences.push({ id: uid('comp'), nom: v, categorie: ['technique', 'logiciel', 'savoir-etre'].indexOf(a.cible) >= 0 ? a.cible : 'technique' }); return true;
      case 'profil_mission':
        var x = p.experiences.filter(function (y) { return y.id === a.cible; })[0];
        if (!x || !v) return false; x.missions.push(v); return true;
      case 'profil_interet':
        if (!v || p.interets.some(function (y) { return y.toLowerCase() === v.toLowerCase(); })) return false;
        p.interets.push(v); return true;
    }
    return false;
  }

  // ---------- Sites d'offres d'emploi en France ----------
  // lecture : « bonne » = page publique généralement lisible ; « variable » = parfois bloquée ;
  // « difficile » = souvent bloquée ou réservée aux connectés (coller le texte).
  // Ce sont des indications, à confirmer à l'usage.
  var SITES_EMPLOI = [
    { id: 'francetravail', nom: 'France Travail', domaines: ['francetravail.fr', 'pole-emploi.fr'], lecture: 'bonne', copier: "Ouvre l'offre, bouton « Partager » puis « Copier le lien »." },
    { id: 'indeed', nom: 'Indeed', domaines: ['indeed.com', 'indeed.fr'], lecture: 'difficile', copier: "Dans l'application : Partager → Copier le lien. Si la lecture échoue, colle le texte de l'annonce." },
    { id: 'linkedin', nom: 'LinkedIn', domaines: ['linkedin.com', 'lnkd.in'], lecture: 'variable', copier: 'Sur l\'offre : « … » ou Partager → Copier le lien.' },
    { id: 'wttj', nom: 'Welcome to the Jungle', domaines: ['welcometothejungle.com', 'wttj.co'], lecture: 'variable', copier: 'Bouton Partager de l\'offre → Copier le lien.' },
    { id: 'hellowork', nom: 'HelloWork', domaines: ['hellowork.com', 'regionsjob.com'], lecture: 'bonne', copier: 'Partager → Copier le lien.' },
    { id: 'apec', nom: 'Apec', domaines: ['apec.fr'], lecture: 'variable', copier: "Copie l'adresse de la page de l'offre." },
    { id: 'cadremploi', nom: 'Cadremploi', domaines: ['cadremploi.fr'], lecture: 'bonne', copier: "Copie l'adresse de la page de l'offre." },
    { id: 'monster', nom: 'Monster', domaines: ['monster.fr', 'monster.com'], lecture: 'variable', copier: "Copie l'adresse de la page de l'offre." },
    { id: 'meteojob', nom: 'Meteojob', domaines: ['meteojob.com'], lecture: 'bonne', copier: 'Partager → Copier le lien.' },
    { id: 'jobteaser', nom: 'JobTeaser', domaines: ['jobteaser.com'], lecture: 'difficile', copier: 'Réservé aux connectés : colle le texte de l\'annonce.' },
    { id: 'leboncoin', nom: 'leboncoin Emploi', domaines: ['leboncoin.fr'], lecture: 'difficile', copier: 'Souvent bloqué : colle le texte de l\'annonce.' },
    { id: 'glassdoor', nom: 'Glassdoor', domaines: ['glassdoor.fr', 'glassdoor.com'], lecture: 'difficile', copier: 'Souvent bloqué : colle le texte de l\'annonce.' },
    { id: 'servicepublic', nom: 'Choisir le service public', domaines: ['choisirleservicepublic.gouv.fr', 'place-emploi-public.gouv.fr'], lecture: 'bonne', copier: "Copie l'adresse de la page de l'offre." },
    { id: 'adzuna', nom: 'Adzuna', domaines: ['adzuna.fr', 'adzuna.com'], lecture: 'variable', copier: "Copie l'adresse de la page de l'offre." },
    { id: 'jobijoba', nom: 'Jobijoba / Jooble / Optioncarrière', domaines: ['jobijoba.com', 'jooble.org', 'optioncarriere.com', 'talent.com', 'keljob.com'], lecture: 'variable', copier: "Ces sites renvoient souvent vers l'offre d'origine : ouvre-la et copie plutôt son adresse." },
    { id: 'interim', nom: 'Agences d\'intérim (Adecco, Randstad, Manpower…)', domaines: ['adecco.fr', 'randstad.fr', 'manpower.fr', 'startpeople.fr', 'proman-emploi.fr', 'crit-job.com', 'synergie.fr', 'qapa.fr', 'staffme.fr', 'side.co', 'gojob.com', 'iziwork.com', 'temporis-franchise.fr', 'partnaire.fr', 'supplay.fr', 'actual.fr'], lecture: 'variable', copier: "Copie l'adresse de la page de l'offre." }
  ];

  function domaineDe(u) {
    var m = /^https?:\/\/([^\/?#:]+)/i.exec(String(u || ''));
    return m ? m[1].toLowerCase().replace(/^www\./, '') : '';
  }
  function parametre(u, nom) {
    var m = new RegExp('[?&#]' + nom + '=([^&#]+)', 'i').exec(String(u || ''));
    return m ? decodeURIComponent(m[1]) : '';
  }

  // Reconnaît le site et, quand c'est possible, transforme un lien de recherche
  // ou de partage en lien direct vers l'offre (plus facile à lire).
  function analyserUrl(url) {
    url = str(url);
    var dom = domaineDe(url);
    var site = null;
    for (var i = 0; i < SITES_EMPLOI.length && !site; i++) {
      for (var j = 0; j < SITES_EMPLOI[i].domaines.length; j++) {
        var d = SITES_EMPLOI[i].domaines[j];
        if (dom === d || dom.slice(-(d.length + 1)) === '.' + d) { site = SITES_EMPLOI[i]; break; }
      }
    }
    var direct = url, m, id;
    if (site && site.id === 'indeed') {
      id = parametre(url, 'jk') || parametre(url, 'vjk');
      if (id) direct = 'https://fr.indeed.com/viewjob?jk=' + id;
    } else if (site && site.id === 'linkedin') {
      id = parametre(url, 'currentJobId') || ((m = /\/jobs\/view\/(?:[^\/?#]*-)?(\d{6,})/.exec(url)) ? m[1] : '');
      if (id) direct = 'https://www.linkedin.com/jobs/view/' + id;
    } else if (site && site.id === 'francetravail') {
      m = /\/offres\/recherche\/detail\/([A-Za-z0-9]+)/.exec(url);
      id = m ? m[1] : parametre(url, 'offre') || parametre(url, 'id');
      if (id) direct = 'https://candidat.francetravail.fr/offres/recherche/detail/' + id;
    } else {
      direct = url.replace(/[?&](utm_[a-z]+|xtor|at_[a-z]+|fbclid|gclid|ref|refId|trackingId|from)=[^&#]*/gi, '').replace(/[?&]$/, '').replace(/\?&/, '?');
    }
    return {
      site: site ? site.id : 'autre',
      nom: site ? site.nom : (dom || 'Site inconnu'),
      lecture: site ? site.lecture : 'variable',
      conseil: site ? site.copier : "Copie l'adresse de la page qui affiche l'offre complète.",
      url: direct,
      valide: /^https?:\/\/[^\s]+\.[^\s]+/i.test(url)
    };
  }

  // Trouve un lien dans un texte partagé (ex. « Regarde cette offre : https://… »).
  function lienDansTexte(t) {
    var u = extraireUrls(String(t || '').replace(/([^\s])(https?:\/\/)/g, '$1 $2'));
    return u[0] || '';
  }

  var api = {
    VERSION: VERSION, SITES_EMPLOI: SITES_EMPLOI, analyserUrl: analyserUrl, lienDansTexte: lienDansTexte, MODELES: MODELES, STATUTS: STATUTS, NIVEAUX_LANGUE: NIVEAUX_LANGUE, LIMITES: LIMITES,
    SCHEMA_TRANSCRIPTION: SCHEMA_TRANSCRIPTION, buildTranscriptionOffrePrompt: buildTranscriptionOffrePrompt, fusionnerTexteOffre: fusionnerTexteOffre,
    SCHEMA_IMPORT: SCHEMA_IMPORT, SCHEMA_GENERATION: SCHEMA_GENERATION, SCHEMA_LETTRE: SCHEMA_LETTRE,
    uid: uid, emptyProfil: emptyProfil, completerProfil: completerProfil, completude: completude, defaultData: defaultData, migrate: migrate, normalizeProfil: normalizeProfil,
    parseJSONLenient: parseJSONLenient, buildImportPrompt: buildImportPrompt, buildGenerationPrompt: buildGenerationPrompt,
    buildLettrePrompt: buildLettrePrompt, applyGeneration: applyGeneration, cvComplet: cvComplet, resolveCV: resolveCV,
    periode: periode, todayISO: todayISO, addDays: addDays, dateLongue: dateLongue, dateCourte: dateCourte,
    reglerLangueDocs: reglerLangueDocs, langueDocs: langueDocs, avecLangue: avecLangue, motDoc: motDoc, ligneDateLettre: ligneDateLettre, consigneLangue: consigneLangue,
    relanceAFaire: relanceAFaire, marquerEnvoyee: marquerEnvoyee, nomStatut: nomStatut, toCSV: toCSV,
    contactsOffre: contactsOffre, fusionnerContact: fusionnerContact, CLIENTS_MAIL: CLIENTS_MAIL, normaliserMails: normaliserMails, clientConseille: clientConseille, messageMail: messageMail, lienComposition: lienComposition,
    POLICES_SIGNATURE: POLICES_SIGNATURE, normaliserSignature: normaliserSignature, signatureActive: signatureActive,
    MODELES_CV: MODELES_CV, CATEGORIES_CV: CATEGORIES_CV, PALETTES_CV: PALETTES_CV, POLICES_CV: POLICES_CV, modeleCV: modeleCV, policeValide: policeValide, persoValide: persoValide, PERSO_CV: PERSO_CV, modeleValide: modeleValide, couleurValide: couleurValide,
    estimerCout: estimerCout, SCHEMA_ASSISTANT: SCHEMA_ASSISTANT, contexteAssistant: contexteAssistant, buildPromptAssistant: buildPromptAssistant, decrireAction: decrireAction, appliquerActionAssistant: appliquerActionAssistant, developperAbreviations: developperAbreviations, buildCorrectionPrompt: buildCorrectionPrompt, comparerCorrections: comparerCorrections, appliquerCorrections: appliquerCorrections, SCHEMA_CORRECTION: SCHEMA_CORRECTION, referenceOffre: referenceOffre, objetLettre: objetLettre, nomFichier: nomFichier, extraireUrls: extraireUrls
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CECore = api;
})(this);
