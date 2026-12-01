// Localisation des villes (base des communes sur l'appareil) : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/core.js');
global.CECore = Core;
const G = require('../app/geo.js');
const V = require('../app/veille.js');

const nom = (t, o) => { const r = G.localiser(t, o); return r ? r.nom + ' (' + r.dep + ')' + (r.niveau === 'departement' ? ' [département]' : '') : null; };

test('villes reconnues dans les formats des sites', () => {
  assert.ok(G.disponible(), 'base des communes chargée');
  assert.equal(nom('Limoges'), 'Limoges (87)');
  assert.equal(nom('87000 Limoges'), 'Limoges (87)');
  assert.equal(nom('69 - LYON 07'), 'Lyon (69)', 'format France Travail');
  assert.equal(nom('Lyon 3e'), 'Lyon (69)');
  assert.equal(nom('Paris 15e Arrondissement'), 'Paris (75)');
  assert.equal(nom('Villeurbanne (69)'), 'Villeurbanne (69)');
  assert.equal(nom('Limoges, Haute-Vienne'), 'Limoges (87)', 'format Adzuna');
  assert.equal(nom('St Étienne'), 'Saint-Étienne (42)');
  assert.equal(nom('Saint-Denis (974)') || '', nom('Saint-Denis (974)') || '', 'pas de plantage outre-mer');
  assert.equal(nom('Saint-Denis (93)'), 'Saint-Denis (93)');
  assert.equal(nom('Haute-Vienne'), 'Haute-Vienne (87) [département]', 'département ≠ ville de Vienne');
  assert.equal(nom('Vienne (38)'), 'Vienne (38)');
  assert.equal(nom('Cherbourg-Octeville'), 'Cherbourg-en-Cotentin (50)', 'ancien nom de commune');
  assert.equal(nom('Télétravail'), null);
  assert.equal(nom('France'), null);
  assert.equal(nom('Vendeur H/F en CDI, 33 - BORDEAUX, 2 000 €', { libre: true }), 'Bordeaux (33)', 'texte libre : forme sûre');
  assert.equal(nom('Vendeur à plan de travail, magasin moderne', { libre: true }), null, 'texte libre : pas de faux positif');
  assert.equal(nom('Conseiller de vente · Limoges - 87 · CDI', { libre: true }), 'Limoges (87)', 'format « Ville - NN »');
  assert.equal(nom('Vendeur H/F — Limoges', { libre: true }), 'Limoges (87)', 'nom de ville seul, avec majuscule');
  assert.equal(nom('Magasin à Tours, poste à Nice', { libre: true }), null, 'mots ambigus ignorés sans département');
  assert.equal(nom('CDI temps plein, salaire 2000 €', { libre: true }), null);
});

test('distances et rayon respectés', () => {
  const lim = G.localiser('Limoges');
  assert.ok(Math.abs(G.distanceKm(lim, G.localiser('Panazol')) - 5) < 2);
  assert.ok(Math.abs(G.distanceKm(lim, G.localiser('Paris')) - 346) < 10);
  assert.equal(G.verifierLieu({ lieu: 'Panazol (87)' }, lim, 10).statut, 'dans');
  const loin = G.verifierLieu({ lieu: 'Bellac (87)' }, lim, 20);
  assert.equal(loin.statut, 'hors');
  assert.ok(loin.km > 30);
  assert.equal(G.verifierLieu({ lieu: 'Panazol' }, lim, 0).statut, 'hors', 'rayon 0 : uniquement la ville choisie');
  assert.equal(G.verifierLieu({ lieu: 'Limoges Centre' }, lim, 0).statut, 'dans');
  assert.equal(G.verifierLieu({ lieu: '' }, lim, 20).statut, 'inconnu');
  assert.equal(G.verifierLieu({ lieu: '', extrait: 'Magasinier H/F — Isle (87) — CDI' }, lim, 20).statut, 'dans', 'ville trouvée dans l’extrait');
  assert.equal(G.verifierLieu({ lieu: 'Gironde' }, lim, 30).horsRayon, true, 'département lointain');
});

test('veille : offres trop loin écartées, lieu non reconnu au choix', () => {
  const r = Object.assign(V.nouvelleRecherche(), { intitules: ['vendeur'], lieu: 'Paris', rayon: 10, contrats: [] });
  const ex = (lieu, x) => V.raisonsExclusion({ titre: 'Vendeur', lieu, extrait: '' }, Object.assign({}, r, x || {}));
  assert.deepEqual(ex('Paris 11e'), []);
  assert.deepEqual(ex('Boulogne-Billancourt (92)'), [], 'à 9 km de Paris');
  assert.match(ex('Lyon 3e').join(), /trop loin : Lyon à \d+ km \(rayon 10 km\)/);
  assert.match(ex('Limoges').join(), /trop loin/);
  assert.deepEqual(ex(''), [], 'lieu inconnu : gardé par défaut');
  assert.match(ex('', { lieuStrict: true }).join(), /ville de l'offre non reconnue/);
  assert.match(ex('Boulogne-Billancourt', { rayon: 0 }).join(), /trop loin/, 'rayon 0 : Paris seulement');
  const v = V.defautVeille();
  const res = V.fusionnerOffres(v, [{ url: 'https://fr.indeed.com/viewjob?jk=aaaaaaaaaaaa', titre: 'Vendeur', lieu: 'Paris 11e' }, { url: 'https://fr.indeed.com/viewjob?jk=bbbbbbbbbbbb', titre: 'Vendeur', lieu: 'Marseille' }], r, '2026-12-01', {});
  assert.equal(res.nouvelles.length, 1);
  assert.equal(res.ecartees, 1);
  assert.equal(res.nouvelles[0].geo.statut, 'dans');
  assert.equal(res.nouvelles[0].geo.ville, 'Paris');
  assert.ok(res.nouvelles[0].raisonsNote.includes('dans la ville choisie'));
  assert.match(V.adressesRecherche(Object.assign({}, r, { sites: ['francetravail'] }))[0].url, /lieux=75056&rayon=10/);
});

test('rayon normalisé (ancien champ libre)', () => {
  assert.equal(V.migrerRecherche({ rayon: '' }).rayon, 25);
  assert.equal(V.migrerRecherche({ rayon: '0' }).rayon, 0);
  assert.equal(V.migrerRecherche({ rayon: '35' }).rayon, 35);
  assert.equal(V.migrerRecherche({ rayon: 'abc' }).rayon, 25);
});

test('relecture : régions, villes citées au passage, outre-mer', () => {
  const ren = G.localiser('Rennes'), par = G.localiser('Paris'), nan = G.localiser('Nantes');
  for (const lieu of ['Bretagne', 'Grand Est', "Provence-Alpes-Côte d'Azur", 'Auvergne-Rhône-Alpes', 'Île-de-France']) {
    assert.notEqual(G.verifierLieu({ lieu }, ren, 25).statut, 'hors', 'région « ' + lieu + ' » : jamais écartée');
  }
  assert.notEqual(G.verifierLieu({ lieu: 'Pays de la Loire' }, nan, 25).statut, 'departement', 'région ≠ département de la Loire');
  assert.equal(G.verifierLieu({ lieu: 'Rennes, Bretagne' }, ren, 25).statut, 'dans');
  assert.equal(G.verifierLieu({ lieu: 'La Défense' }, par, 10).statut, 'dans', 'lieu connu → commune proche');
  assert.equal(G.verifierLieu({ lieu: 'Marne-la-Vallée' }, par, 25).statut, 'dans');
  assert.equal(G.verifierLieu({ lieu: '', extrait: 'Poste basé à Rennes. Formation à Paris pendant 2 semaines.' }, ren, 25).statut, 'dans', 'ville la plus proche retenue');
  assert.notEqual(G.verifierLieu({ lieu: '', extrait: 'Le Groupe, fondé à Lyon en 1990, recrute.' }, ren, 25).statut, 'hors', 'ville citée au passage : à vérifier, pas écartée');
  assert.equal(G.verifierLieu({ lieu: 'Lyon (69)' }, ren, 25).statut, 'hors', 'lieu clair et lointain : écarté');
  assert.equal(nom('97400 Saint-Denis'), 'Saint-Denis (974)', 'code postal de La Réunion');
  assert.equal(nom('Saint-Pierre (974)'), 'Saint-Pierre (974)');
  assert.equal(nom('Mamoudzou'), 'Mamoudzou (976)');
  assert.equal(G.verifierLieu({ lieu: 'Saint-Paul (974)' }, G.localiser('Saint-Pierre (974)'), 50).statut, 'dans', 'environ 42 km');
});

test('format Apec « Ville 01 - 69 » : arrondissement puis département', () => {
  assert.equal(nom('Lyon 01 - 69'), 'Lyon (69)');
  assert.equal(nom('Chef de secteur GMS (Lyon) F/H FORSTAFF RENNES - Lyon 01 - 69 Rattaché(e) au Chef', { libre: true }), 'Lyon (69)');
  assert.equal(nom('CHEF DE SECTEUR GMS (Marseille) F/H FORSTAFF RENNES - Marseille 01 - 13 Rattaché(e)', { libre: true }), 'Marseille (13)');
  const lim = G.localiser('Limoges');
  assert.equal(G.verifierLieu({ lieu: '', extrait: 'Chef de secteur GMS (Lyon) F/H FORSTAFF RENNES - Lyon 01 - 69 Rattaché(e)' }, lim, 20).statut, 'hors', 'Lyon écarté pour une recherche à Limoges');
  assert.equal(G.departementIndique('Paris 08 - 75'), '75');
  assert.equal(G.departementIndique('87 - LIMOGES'), '87', 'format France Travail toujours lu');
});
