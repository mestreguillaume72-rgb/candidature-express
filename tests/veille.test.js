// Tests de la veille des offres : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/core.js');
global.CECore = Core;
const V = require('../app/veille.js');

const rech = (x) => Object.assign(V.nouvelleRecherche(), { intitules: ['assistante commerciale'], lieu: 'Lyon', departement: '69', rayon: 20, jours: 1, contrats: ['cdi'], sites: ['indeed', 'linkedin', 'francetravail'], exclure: 'stage, alternance' }, x || {});
const profil = Core.normalizeProfil({
  identite: { titre: 'Assistante commerciale', ville: 'Lyon (69)', mobilite: 'Lyon et 30 km', permis: 'B' },
  experiences: [{ id: 'e1', poste: 'Assistante ADV', entreprise: 'Rhône Distribution' }, { id: 'e2', poste: 'Vendeuse conseil', entreprise: 'Maison & Déco' }],
  competences: [{ nom: 'Excel', categorie: 'logiciel' }, { nom: 'Salesforce', categorie: 'logiciel' }, { nom: 'Négociation' }]
}, true);
const offre = (x) => Object.assign({ url: 'https://fr.indeed.com/viewjob?jk=' + Math.random().toString(16).slice(2, 14), titre: 'Assistante commerciale H/F', entreprise: 'ACME', lieu: 'Lyon 3e' }, x || {});

test('adresses : un lien par intitulé et par site, plus les adresses collées', () => {
  const r = rech({ intitules: ['assistante commerciale', 'assistante ADV'], urlsPerso: ['https://www.hellowork.com/fr-fr/emploi/recherche.html?k=vendeur', 'pas une adresse'] });
  const a = V.adressesRecherche(r);
  assert.equal(a.length, 7);
  assert.equal(a[0].url, 'https://fr.indeed.com/jobs?q=assistante%20commerciale&l=Lyon&radius=20&fromage=1&sort=date&jt=permanent');
  assert.ok(a.some(x => /keywords=assistante%20ADV/.test(x.url)));
  assert.match(a.find(x => x.site === 'francetravail').url, /lieux=69123&rayon=20/, 'code INSEE de Lyon + rayon');
  assert.ok(a.find(x => x.perso));
});

test('requêtes API : Adzuna et France Travail', () => {
  const r = rech({ tempsTravail: 'plein', salaireMin: '2000', periodeSalaire: 'mois', niveau: 'non-cadre', handicap: true });
  const az = V.requeteAdzuna(r, 'assistante commerciale', { id: 'ID1', cle: 'CLE2' });
  assert.match(az, /^https:\/\/api\.adzuna\.com\/v1\/api\/jobs\/fr\/search\/1\?app_id=ID1&app_key=CLE2/);
  assert.match(az, /what=assistante%20commerciale/);
  assert.match(az, /where=Lyon&distance=20/);
  assert.match(az, /what_exclude=stage%20alternance/);
  assert.match(az, /full_time=1/);
  assert.match(az, /permanent=1/);
  assert.match(az, /salary_min=24000/);
  const ft = V.requeteFranceTravail(r, 'assistante commerciale');
  assert.match(ft, /^https:\/\/api\.francetravail\.io\/partenaire\/offresdemploi\/v2\/offres\/search\?motsCles=assistante%20commerciale/);
  assert.match(ft, /commune=69123&distance=20/, 'ville reconnue : code INSEE + distance');
  assert.doesNotMatch(ft, /departement=/);
  assert.match(V.requeteFranceTravail(rech({ lieu: '', departement: '69' }), 'x'), /departement=69/, 'sans ville : département');
  assert.match(ft, /typeContrat=CDI/);
  assert.match(ft, /minCreationDate=\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/);
  assert.match(ft, /tempsPlein=true/);
  assert.match(ft, /qualification=0/);
  assert.match(ft, /accesTravailleurHandicape=true/);
});

test('conversion des réponses API', () => {
  const az = V.depuisAdzuna({ results: [{ redirect_url: 'https://www.adzuna.fr/land/ad/4567891234?se=x', title: '<strong>Assistante</strong> commerciale', company: { display_name: 'ACME' }, location: { display_name: 'Lyon, Rhône' }, description: 'Excel...', contract_type: 'permanent', contract_time: 'full_time', salary_min: 26000, created: '2026-11-29T10:00:00Z' }] });
  assert.equal(az[0].titre, 'Assistante commerciale');
  assert.equal(az[0].contrat, 'CDI');
  assert.equal(az[0].salaireAnnuel, 26000);
  assert.ok(V.estLienOffre(az[0].url));
  const ft = V.depuisFranceTravail({ resultats: [{ id: '201ABCD', intitule: 'Assistant ADV (H/F)', entreprise: { nom: 'BETA' }, lieuTravail: { libelle: '69 - LYON 03' }, typeContratLibelle: 'Contrat à durée indéterminée', salaire: { libelle: 'Mensuel de 2100.00 Euros sur 12 mois' }, experienceLibelle: '2 ans', dateCreation: '2026-11-29T08:00:00.000Z', permis: [{ libelle: 'B' }] }] });
  assert.equal(ft[0].url, 'https://candidat.francetravail.fr/offres/recherche/detail/201ABCD');
  assert.equal(ft[0].permisExige, true);
  assert.equal(V.salaireAnnuelOffre(ft[0]), 25200);
});

test('salaires lus dans les textes', () => {
  assert.equal(V.salaireAnnuelOffre({ salaire: 'Annuel de 28000,00 Euros' }), 28000);
  assert.equal(V.salaireAnnuelOffre({ salaire: 'Horaire de 11.88 Euros' }), Math.round(11.88 * 1607));
  assert.equal(V.salaireAnnuelOffre({ salaire: '32 k€ brut / an' }), 32000);
  assert.equal(V.salaireAnnuelOffre({ description: 'Rémunération : 1900 € brut par mois.' }), 22800);
  assert.equal(V.salaireAnnuelOffre({ description: 'Salaire selon profil' }), 0);
  assert.equal(V.salaireAnnuelDemande({ salaireMin: '12', periodeSalaire: 'heure' }), 19284);
});

test('filtres : chaque filtre écarte ce qu’il doit, et seulement ça', () => {
  const ok = (o, r, ctx) => assert.deepEqual(V.raisonsExclusion(offre(o), rech(r), ctx), []);
  const ko = (o, r, motif, ctx) => assert.ok(V.raisonsExclusion(offre(o), rech(r), ctx).some(x => motif.test(x)), JSON.stringify(V.raisonsExclusion(offre(o), rech(r), ctx)));
  ok({});
  ko({ titre: 'Responsable logistique' }, { motsObligatoires: 'commercial, ADV' }, /mot obligatoire/);
  ok({ titre: 'Assistante ADV' }, { motsObligatoires: 'commercial, ADV' });
  ko({ titre: 'Assistante commerciale en alternance' }, {}, /mot exclu/);
  ko({ entreprise: 'Adecco Lyon' }, { exclureInterim: true }, /intérim/);
  ko({ entreprise: 'Michael Page' }, { exclureCabinets: true }, /cabinet/);
  ko({ description: 'Pour le compte de notre client, une PME...' }, { exclureCabinets: true }, /cabinet/);
  ko({ entreprise: 'Société Truc' }, {}, /entreprise exclue/, { entreprisesExclues: 'truc' });
  ko({ lieu: 'Vénissieux' }, { villesExclues: 'venissieux' }, /ville exclue/);
  ko({ titre: 'Assistante commerciale CDD' }, {}, /contrat/);
  ok({ titre: 'Assistante commerciale' }, {}, 'contrat inconnu = gardée');
  ko({ titre: 'Assistante commerciale CDD', contrat: 'CDD - 3 Mois' }, { contrats: ['cdd'], dureeMinCDD: 6 }, /CDD trop court/);
  ko({ tempsTravail: 'Temps partiel' }, { tempsTravail: 'plein' }, /temps partiel/);
  ko({ extrait: 'Travail le samedi et dimanche' }, { horairesExclus: ['weekend'] }, /week-end/);
  ko({ salaire: 'Mensuel de 1700 Euros' }, { salaireMin: '2000' }, /salaire trop bas/);
  ok({ salaire: 'Mensuel de 2100 Euros' }, { salaireMin: '2000' });
  ko({}, { masquerSansSalaire: true }, /salaire non indiqué/);
  ko({ experience: '5 ans' }, { experienceMax: '3' }, /expérience/);
  ok({ experience: 'Débutant accepté' }, { experienceMax: '0' });
  ko({ permisExige: true }, { sansPermis: true }, /permis/);
  ko({ description: 'Poste sur site à Lyon. '.repeat(10) }, { teletravail: 'partiel' }, /télétravail/);
  ok({ description: 'Deux jours de télétravail par semaine. '.repeat(5) }, { teletravail: 'partiel' });
  ok({}, { teletravail: 'partiel' }, 'sans description, on ne peut pas juger : gardée');
});

test('note de pertinence : intitulé, compétences, lieu, contrat, favoris', () => {
  const r = rech();
  const bonne = V.notePertinence(offre({ titre: 'Assistante commerciale H/F', description: 'Gestion clients sous Salesforce et Excel, négociation. '.repeat(4), contrat: 'CDI' }), r, profil);
  const moyenne = V.notePertinence(offre({ titre: 'Assistante ADV', lieu: 'Grenoble' }), r, profil);
  const mauvaise = V.notePertinence(offre({ titre: 'Chauffeur poids lourd', description: 'Conduite de camion. '.repeat(10), lieu: 'Marseille', contrat: 'CDD' }), r, profil);
  assert.ok(bonne.note >= 85, 'bonne ' + bonne.note);
  assert.ok(moyenne.note > mauvaise.note && moyenne.note < bonne.note, moyenne.note + ' / ' + mauvaise.note);
  assert.ok(mauvaise.note < 30, 'mauvaise ' + mauvaise.note);
  assert.ok(bonne.raisons.some(x => /compétences/.test(x)));
  const fav = V.notePertinence(offre({ titre: 'Assistante ADV', lieu: 'Grenoble', entreprise: 'ACME' }), r, profil, { entreprisesFavorites: 'acme' });
  assert.equal(fav.note, moyenne.note + 10);
});

test('fusion : doublons (lien et autre site), filtres, déjà postulé, note', () => {
  const v = V.defautVeille();
  const r = rech();
  const ctx = { profil, candidatures: [{ entreprise: 'Gamma SA', statut: 'envoyee' }] };
  const res = V.fusionnerOffres(v, [
    offre({ url: 'https://fr.indeed.com/viewjob?jk=aaaa1111bbbb', titre: 'Assistante commerciale (H/F)', entreprise: 'ACME', lieu: 'Lyon' }),
    offre({ url: 'https://fr.indeed.com/rc/clk?jk=aaaa1111bbbb', titre: 'Même lien' }),
    offre({ url: 'https://www.hellowork.com/fr-fr/emplois/55555555.html', titre: 'Assistante Commerciale H/F', entreprise: 'Acme', lieu: 'Lyon 2e' }),
    offre({ url: 'https://www.linkedin.com/jobs/view/3900000001', titre: 'Assistante commerciale en alternance' }),
    offre({ url: 'https://www.linkedin.com/jobs/view/3900000002', titre: 'Assistante commerciale', entreprise: 'Gamma SA' }),
    offre({ url: 'https://fr.indeed.com/jobs?q=autre', titre: 'Page de recherche' })
  ], r, '2026-11-30', ctx);
  assert.equal(res.nouvelles.length, 2);
  assert.equal(res.ecartees, 1);
  assert.equal(res.doublons, 1);
  assert.deepEqual(v.offres.find(o => o.entreprise === 'ACME').autresSources, ['HelloWork']);
  assert.equal(v.offres.find(o => o.entreprise === 'Gamma SA').dejaPostule, true);
  assert.ok(v.offres.every(o => typeof o.note === 'number'));
  const res2 = V.fusionnerOffres(v, [offre({ url: 'https://fr.indeed.com/viewjob?jk=aaaa1111bbbb' })], r, '2026-12-01', ctx);
  assert.equal(res2.nouvelles.length, 0, 'jamais deux fois');
});

test('pertinence, seuil, tri et résumé du jour', () => {
  const v = V.defautVeille();
  v.seuil = 50;
  v.offres = [
    { cle: 'a', titre: 'A', note: 80, trouveeLe: '2026-11-30', statut: 'nouvelle' },
    { cle: 'b', titre: 'B', note: 30, trouveeLe: '2026-11-30', statut: 'nouvelle' },
    { cle: 'c', titre: 'C', note: 40, noteIA: 90, trouveeLe: '2026-11-30', statut: 'nouvelle' },
    { cle: 'd', titre: 'D', note: 95, trouveeLe: '2026-11-29', statut: 'nouvelle', dejaPostule: true }
  ];
  assert.deepEqual(v.offres.filter(o => V.estPertinente(o, v)).map(o => o.cle), ['a', 'c', 'd']);
  v.cacherDejaPostule = true;
  assert.ok(!V.estPertinente(v.offres[3], v));
  assert.deepEqual(V.trierOffres(v.offres, 'note').map(o => o.cle), ['d', 'c', 'a', 'b']);
  const r = V.resumeDuJour(v, '2026-11-30');
  assert.equal(r.trouvees, 3);
  assert.equal(r.pertinentes, 2);
  assert.match(r.top[0], /^C .*\(90\)$/);
  assert.equal(V.appliquerNotesIA(v, { notes: [{ cle: 'b', note: 140, raison: 'ok' }, { cle: 'inconnue', note: 50, raison: '' }] }), 1);
  assert.equal(v.offres[1].noteIA, 100);
});

test('apprentissage : filtres proposés d’après les offres ignorées', () => {
  const v = V.defautVeille();
  v.recherches.push(rech());
  const ign = (titre, raison, x) => Object.assign({ cle: Math.random() + '', titre, statut: 'ignoree', raisonIgnore: raison, entreprise: '', lieu: '' }, x || {});
  v.offres = [
    ign('Assistante commerciale terrain', 'metier'), ign('Commerciale terrain B2B', 'metier'),
    ign('X', 'loin', { lieu: 'Villefranche-sur-Saône' }), ign('Y', 'loin', { lieu: 'Villefranche 69400' }),
    ign('Z', 'entreprise', { entreprise: 'Truc SA' }),
    { cle: 'n1', titre: 'Assistante commerciale terrain', statut: 'nouvelle', rechercheId: v.recherches[0].id, entreprise: 'Autre', lieu: 'Lyon' }
  ];
  const s = V.suggestionsFiltres(v);
  assert.ok(s.find(x => x.type === 'mot' && x.valeur === 'terrain'));
  assert.ok(s.find(x => x.type === 'ville' && x.valeur === 'villefranche'));
  assert.ok(s.find(x => x.type === 'entreprise' && x.valeur === 'Truc SA'));
  const n = V.appliquerSuggestion(v, s.find(x => x.type === 'mot'));
  assert.equal(n, 1, 'l’offre nouvelle concernée est rangée');
  assert.match(v.recherches[0].exclure, /terrain/);
  assert.ok(!V.suggestionsFiltres(v).find(x => x.cle === 'mot:terrain'), 'plus proposée ensuite');
});

test('recherche selon le profil', () => {
  const r = V.rechercheDepuisProfil(profil);
  assert.deepEqual(r.intitules, ['Assistante commerciale', 'Assistante ADV', 'Vendeuse conseil']);
  assert.equal(r.lieu, 'Lyon');
  assert.equal(r.departement, '69');
  assert.equal(r.rayon, 30);
  assert.equal(r.sansPermis, false);
});

test('migration : ancienne recherche (motsCles) et réglages conservés', () => {
  const v = V.migrerVeille({ recherches: [{ motsCles: 'vendeur', sites: 'indeed' }], offres: [{ url: 'https://a.fr/offre/123' }, {}], seuil: 300 });
  assert.deepEqual(v.recherches[0].intitules, ['vendeur']);
  assert.deepEqual(v.recherches[0].sites, ['indeed']);
  assert.equal(v.offres.length, 1);
  assert.equal(v.seuil, 100);
  assert.ok(Core.migrate({ veille: { recherches: [] } }).veille);
});

test('rechercheDue : une fois par jour', () => {
  const v = V.defautVeille();
  assert.equal(V.rechercheDue(v, '2026-11-30'), false);
  v.recherches.push(rech());
  assert.equal(V.rechercheDue(v, '2026-11-30'), true);
  v.derniereRecherche = '2026-11-30';
  assert.equal(V.rechercheDue(v, '2026-11-30'), false);
});

test('IA : consignes honnêtes', () => {
  assert.match(V.buildPromptRecherche(rech({ intitules: ['a', 'b'] })), /Intitulés recherchés \(un seul suffit\) : a ; b/);
  assert.match(V.buildPromptRecherche(rech()), /N'invente jamais une offre/);
  const p = V.buildPromptNotes(profil, [{ cle: 'k1', titre: 'T', description: 'x' }]);
  assert.match(p, /"cle":"k1"/);
  assert.match(p, /Assistante ADV/);
});

test('mes sites à surveiller : ajout, doublon, page d’accueil', () => {
  const v = V.defautVeille();
  const a = V.ajouterSitePerso(v, 'https://www.gojob.com/fr/recherche?q=vendeur&l=Lyon', 'Gojob');
  assert.equal(a.site.nom, 'Gojob');
  assert.equal(a.avertissement, '');
  assert.match(V.ajouterSitePerso(v, 'https://www.gojob.com/fr/recherche?q=vendeur&l=Lyon/').erreur, /déjà/);
  assert.match(V.ajouterSitePerso(v, 'gojob').erreur, /https/);
  assert.match(V.ajouterSitePerso(v, 'https://www.exemple-emploi.fr/').avertissement, /page d'accueil/);
  assert.equal(v.sitesPerso.length, 2);
  assert.equal(Core.analyserUrl('https://www.gojob.com/fr/x').site, 'interim');
  const m = V.migrerVeille({ sitesPerso: [{ url: 'https://a.fr/recherche' }, { url: 'pas un lien' }] });
  assert.equal(m.sitesPerso.length, 1);
  assert.equal(V.rechercheDue(m, '2026-11-30'), true, 'un site suffit pour la recherche automatique');
});

test('estLienOffre : autres sites (missions, adresses lisibles)', () => {
  assert.ok(V.estLienOffre('https://www.gojob.com/fr/missions/12345-preparateur-de-commandes'));
  assert.ok(V.estLienOffre('https://www.entreprise.fr/carrieres/offres/assistant-commercial-h-f-lyon'));
  assert.ok(!V.estLienOffre('https://www.entreprise.fr/carrieres/offres/'));
  assert.ok(!V.estLienOffre('https://www.gojob.com/fr/recherche?q=vendeur'));
  assert.ok(!V.estLienOffre('https://www.entreprise.fr/offres/qui-sommes-nous'));
});

test('reconnaissance « large » sur un site inconnu (liste de résultats)', () => {
  const page = 'https://www.site-emploi.fr/recherche?q=vendeur';
  const liens = [
    { url: 'https://www.site-emploi.fr/annonce/vendeur-conseil-lyon-a1b2c3', titre: 'Vendeur conseil H/F' },
    { url: 'https://www.site-emploi.fr/annonce/vendeuse-pret-a-porter-bron-d4e5f6', titre: 'Vendeuse prêt-à-porter' },
    { url: 'https://www.site-emploi.fr/annonce/responsable-rayon-caluire-778899', titre: 'Responsable de rayon' },
    { url: 'https://www.site-emploi.fr/recherche?q=vendeur&page=2', titre: 'Suivant' },
    { url: 'https://www.site-emploi.fr/connexion', titre: 'Se connecter' },
    { url: 'https://www.site-emploi.fr/conseils/reussir-son-entretien-2026', titre: 'Réussir son entretien' },
    { url: 'https://www.facebook.com/partage/123456', titre: 'Partager sur Facebook' }
  ];
  const r = V.liensOffresLarges(liens, page);
  assert.deepEqual(r.map(x => x.titre), ['Vendeur conseil H/F', 'Vendeuse prêt-à-porter', 'Responsable de rayon']);
  assert.ok(r.every(x => x.valide));
  const v = V.defautVeille();
  const res = V.fusionnerOffres(v, r, V.nouvelleRecherche(), '2026-11-30', {});
  assert.equal(res.nouvelles.length, 3, 'les offres « larges » sont acceptées');
});

test('tri des liens par l’IA : seules les adresses présentes sur la page sont gardées', () => {
  const liens = [{ url: 'https://candidat.x.fr/a/1', titre: 'Assistant H/F', extrait: 'ACME Lyon' }, { url: 'https://candidat.x.fr/menu', titre: 'Menu' }];
  const p = V.buildPromptTriLiens(liens, 'https://candidat.x.fr/r');
  assert.match(p, /UNE offre d'emploi précise/);
  const o = V.offresDepuisTriIA({ offres: [{ url: 'https://candidat.x.fr/a/1', titre: 'Assistant commercial', entreprise: 'ACME', lieu: 'Lyon' }, { url: 'https://invente.fr/x', titre: 'Inventée', entreprise: '', lieu: '' }] }, liens);
  assert.equal(o.length, 1, 'adresse inventée par l’IA refusée');
  assert.equal(o[0].entreprise, 'ACME');
  assert.ok(o[0].valide);
});

test('intitulés vides : recherche sur les critères seuls (sans mot-clé)', () => {
  const r = rech({ intitules: [], contrats: ['cdi'] });
  assert.deepEqual(V.intitulesEffectifs(r), { liste: [''], criteresSeuls: true });
  const a = V.adressesRecherche(r).filter(x => !x.perso);
  assert.equal(a.filter(x => x.site === 'indeed').length, 1, 'les sites sont interrogés quand même');
  assert.match(a.find(x => x.site === 'indeed').url, /jobs\?q=&l=Lyon/);
  assert.match(a.find(x => x.site === 'indeed').nom, /critères seuls/);
  const az = V.requeteAdzuna(r, '', { id: 'I', cle: 'C' });
  assert.ok(!/what=/.test(az), 'pas de mot-clé vide envoyé à Adzuna');
  assert.match(az, /where=Lyon/);
  const ft = V.requeteFranceTravail(r, '');
  assert.ok(!/motsCles/.test(ft));
  assert.match(ft, /typeContrat=CDI/);
  assert.match(V.buildPromptRecherche(r, '2026-11-30'), /Aucun intitulé précisé/);
  assert.deepEqual(V.postesDuProfil(profil), ['Assistante commerciale', 'Assistante ADV', 'Vendeuse conseil']);
});

test('pages de résultats suivantes (paramètre remplacé, pas ajouté deux fois)', () => {
  const a = V.adressesRecherche(rech({ intitules: ['vendeur'], sites: ['indeed', 'linkedin', 'hellowork'] }));
  const indeed = a.find(x => x.site === 'indeed');
  assert.ok(indeed.paginable);
  assert.equal(V.pageSuivante('indeed', indeed.url, 1), indeed.url);
  assert.match(V.pageSuivante('indeed', indeed.url, 2), /&start=10$/);
  assert.match(V.pageSuivante('indeed', indeed.url, 3), /&start=20$/);
  assert.match(V.pageSuivante('linkedin', a.find(x => x.site === 'linkedin').url, 2), /&start=25$/);
  assert.match(V.pageSuivante('hellowork', a.find(x => x.site === 'hellowork').url, 3), /&p=3$/);
  // Adresse collée qui contient déjà un numéro de page.
  assert.equal(V.pageSuivante('hellowork', 'https://www.hellowork.com/fr-fr/emploi/recherche.html?k=vendeur&p=2&l=Lyon', 3), 'https://www.hellowork.com/fr-fr/emploi/recherche.html?k=vendeur&l=Lyon&p=3');
  assert.equal(V.pageSuivante('indeed', 'https://fr.indeed.com/jobs?start=40', 2), 'https://fr.indeed.com/jobs?start=10');
  assert.match(V.pageSuivante('francetravail', 'https://candidat.francetravail.fr/offres/recherche?motsCles=x&range=0-19#top', 3), /&range=40-59#top$/);
  assert.equal(V.pageSuivante('inconnu', 'https://x.fr/r?a=1', 2), '', 'site sans pagination connue : pas de page 2');
  assert.match(V.requeteAdzuna(rech({}), 'x', { id: 'I', cle: 'C' }, 4), /\/search\/4\?/);
  assert.match(V.requeteFranceTravail(rech({}), 'x', 300), /range=300-449/);
  assert.equal(V.migrerVeille({ pagesParSite: 3 }).pagesMax, V.PAGES_MAX, 'par défaut : toutes les pages');
});

test('adresse collée : formulaire vide détecté', () => {
  assert.ok(V.adresseResultatsDouteuse('https://candidat.francetravail.fr/rechercheoffre/emploi'));
  assert.ok(!V.adresseResultatsDouteuse('https://candidat.francetravail.fr/offres/recherche?motsCles=vendeur&lieux=87085'));
  assert.ok(!V.adresseResultatsDouteuse('https://www.hellowork.com/fr-fr/emplois/12345678.html'), 'une offre précise n’est pas un formulaire');
  const v = V.defautVeille();
  assert.match(V.ajouterSitePerso(v, 'https://candidat.francetravail.fr/rechercheoffre/emploi').avertissement, /formulaire vide/);
});

test('profils de recherche : enregistrer, remplacer, réutiliser, conservés après migration', () => {
  const v = V.defautVeille();
  const r = rech({ nom: 'Vendeur Limoges', intitules: ['vendeur'], lieu: 'Limoges', rayon: 15 });
  const a = V.enregistrerProfilRecherche(v, r, '', '2026-12-01');
  assert.equal(a.profil.nom, 'Vendeur Limoges');
  assert.equal(a.remplace, false);
  r.rayon = 30;
  assert.equal(V.profilsRecherche === undefined, true);
  assert.equal(v.profilsRecherche[0].recherche.rayon, 15, 'copie indépendante');
  assert.equal(V.enregistrerProfilRecherche(v, r, 'vendeur limoges').remplace, true, 'même nom : remplacé');
  assert.equal(v.profilsRecherche.length, 1);
  assert.equal(v.profilsRecherche[0].recherche.rayon, 30);
  const n = V.utiliserProfilRecherche(v, v.profilsRecherche[0].id);
  assert.ok(n.id && n.id !== r.id && n.active);
  assert.equal(v.recherches.length, 1);
  assert.equal(n.lieu, 'Limoges');
  assert.match(V.resumeRecherche(n), /vendeur · Limoges \+ 30 km/);
  const m = V.migrerVeille(JSON.parse(JSON.stringify(v)));
  assert.equal(m.profilsRecherche.length, 1);
  assert.equal(m.profilsRecherche[0].recherche.lieu, 'Limoges');
  assert.equal(V.utiliserProfilRecherche(v, 'inconnu'), null);
});

test('mémoire des offres : ignorées, supprimées, vidées ne reviennent pas ; nettoyage ; liens de recherche refusés', () => {
  const r = rech({ intitules: ['vendeur'], lieu: 'Limoges', departement: '', rayon: 20, contrats: [], exclure: '', sites: [] });
  const v = V.defautVeille(); v.recherches.push(r);
  const lot = (n0, n) => Array.from({ length: n }, (_, i) => ({ url: 'https://fr.indeed.com/viewjob?jk=' + (n0 + i).toString(16).padStart(12, '0'), titre: 'Vendeur ' + (n0 + i), entreprise: 'E' + (n0 + i), extrait: 'Limoges (87)' }));
  V.fusionnerOffres(v, lot(1, 6), r, '2026-12-01', {});
  assert.equal(v.offres.length, 6);
  const ids = v.offres.map(o => o.id);
  assert.equal(V.ignorerOffres(v, ids.slice(0, 2)), 2);
  assert.equal(V.supprimerOffres(v, ids.slice(2, 3)), 1);
  assert.equal(v.offres.length, 5);
  assert.equal(V.marquerVues(v, ids.slice(3, 4)), 1);
  // Nouvelle recherche : ignorées et supprimées ne reviennent pas.
  let res = V.fusionnerOffres(v, lot(1, 6), r, '2026-12-02', {});
  assert.equal(res.nouvelles.length, 0);
  // Vider : rien ne revient, même les offres non ignorées.
  assert.equal(V.viderOffres(v), 5);
  assert.equal(v.offres.length, 0);
  res = V.fusionnerOffres(v, lot(1, 6), r, '2026-12-03', {});
  assert.equal(res.nouvelles.length, 0, 'liste vidée : les anciennes offres ne reviennent pas');
  assert.ok(V.tailleMemoire(v) >= 6);
  // Mémoire conservée par la sauvegarde / migration.
  assert.equal(V.tailleMemoire(V.migrerVeille(JSON.parse(JSON.stringify(v)))), V.tailleMemoire(v));
  // Oublier : elles peuvent revenir.
  V.oublierMemoire(v);
  assert.equal(V.fusionnerOffres(v, lot(1, 6), r, '2026-12-04', {}).nouvelles.length, 6);
  // Remettre une offre ignorée l'efface de la mémoire.
  const o = v.offres[0]; V.ignorerOffres(v, [o.id]); V.remettreOffre(v, o);
  assert.equal(o.statut, 'vue'); assert.ok(!v.memoire[o.cle]);
  // Nettoyer : offres hors rayon (ex. anciennes recherches buguées) retirées.
  v.offres.push(Object.assign({}, v.offres[1], { id: 'vieille', cle: 'vieille', statut: 'nouvelle', extrait: 'Chef de secteur - Lyon 01 - 69', lieu: '' }));
  v.offres.push(Object.assign({}, v.offres[1], { id: 'recherche', cle: 'recherche', statut: 'nouvelle', url: 'https://candidat.francetravail.fr/offres/recherche?motsCles=vendeur' }));
  assert.equal(V.nettoyerOffres(v), 2, 'offre de Lyon et lien de recherche retirés');
  // Liens de pages de recherche refusés.
  assert.ok(V.pageDeRecherche('https://candidat.francetravail.fr/offres/recherche?motsCles=x&lieux=87085'));
  assert.ok(!V.pageDeRecherche('https://candidat.francetravail.fr/offres/recherche/detail/199ABCD'));
  assert.ok(V.pageDeRecherche('https://fr.indeed.com/jobs?q=vendeur'));
  assert.ok(!V.pageDeRecherche('https://www.gojob.com/offres/vendeur-limoges-12345'));
  assert.ok(V.pageDeRecherche('https://www.gojob.com/recherche'));
  assert.deepEqual(V.offresDepuisTriIA({ offres: [{ url: 'https://candidat.francetravail.fr/offres/recherche?motsCles=x', titre: 'X', entreprise: '', lieu: '' }] }, [{ url: 'https://candidat.francetravail.fr/offres/recherche?motsCles=x', titre: 'X' }]), [], "l'IA ne peut pas proposer une page de recherche");
  // Limite de la liste : les plus anciennes déjà vues sortent mais restent en mémoire.
  const w = V.defautVeille(); w.recherches.push(r);
  V.fusionnerOffres(w, lot(1000, 1000), r, '2026-12-01', {});
  w.offres.forEach(x => { x.statut = 'vue'; });
  V.fusionnerOffres(w, lot(5000, 10), r, '2026-12-02', {});
  assert.equal(w.offres.length, V.MAX_OFFRES);
  assert.equal(V.fusionnerOffres(w, lot(1000, 10), r, '2026-12-03', {}).nouvelles.length, 0, 'offres sorties de la liste : pas de retour');
});
