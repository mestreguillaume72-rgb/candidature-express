// Tests de la veille des offres : node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/core.js');
global.CECore = Core;
const V = require('../app/veille.js');

const rech = () => Object.assign(V.nouvelleRecherche(), { motsCles: 'assistante commerciale', lieu: 'Lyon', departement: '69', rayon: 20, jours: 1, contrats: ['cdi'], sites: ['indeed', 'linkedin', 'francetravail'], exclure: 'stage, alternance' });

test('adresses de recherche générées pour les sites choisis + adresse collée', () => {
  const r = rech();
  r.urlsPerso = ['https://www.hellowork.com/fr-fr/emploi/recherche.html?k=vendeur&l=Lyon', 'pas une adresse'];
  const a = V.adressesRecherche(r);
  assert.equal(a.length, 4);
  const indeed = a.find(x => x.site === 'indeed');
  assert.equal(indeed.url, 'https://fr.indeed.com/jobs?q=assistante%20commerciale&l=Lyon&radius=20&fromage=1&sort=date&jt=permanent');
  assert.match(a.find(x => x.site === 'linkedin').url, /keywords=assistante%20commerciale&location=Lyon&f_TPR=r86400&sortBy=DD&f_JT=F/);
  assert.match(a.find(x => x.site === 'francetravail').url, /motsCles=assistante%20commerciale&lieux=69D&rayon=20/);
  assert.ok(a.find(x => x.perso).nom.includes('HelloWork'));
  assert.equal(V.adressesRecherche(Object.assign(rech(), { motsCles: '' })).length, 0, 'sans mots-clés : seulement les adresses collées');
});

test('estLienOffre distingue une offre d’une page de recherche', () => {
  for (const u of ['https://fr.indeed.com/viewjob?jk=1a2b3c4d5e6f7a8b', 'https://fr.indeed.com/rc/clk?jk=1a2b3c4d5e6f7a8b&from=serp', 'https://www.linkedin.com/jobs/view/3912345678', 'https://candidat.francetravail.fr/offres/recherche/detail/185QWXY', 'https://www.hellowork.com/fr-fr/emplois/12345678.html', 'https://www.welcometothejungle.com/fr/companies/acme/jobs/assistant-e_lyon', 'https://carrieres.exemple.fr/offre-emploi/12345-assistant'])
    assert.ok(V.estLienOffre(u), u);
  for (const u of ['https://fr.indeed.com/jobs?q=x&l=Lyon', 'https://www.linkedin.com/jobs/search/?keywords=x', 'https://candidat.francetravail.fr/offres/recherche?motsCles=x', 'https://www.hellowork.com/fr-fr/emploi/recherche.html?k=x', 'https://www.exemple.fr/a-propos', 'javascript:void(0)'])
    assert.ok(!V.estLienOffre(u), u);
});

test('cleOffre : la même offre vue par deux liens différents a la même clé', () => {
  assert.equal(V.cleOffre('https://fr.indeed.com/rc/clk?jk=abc12345def&from=serp'), V.cleOffre('https://fr.indeed.com/viewjob?jk=abc12345def&tk=zz'));
  assert.equal(V.cleOffre('https://fr.linkedin.com/jobs/view/assistante-at-acme-3912345678?trk=x'), V.cleOffre('https://www.linkedin.com/jobs/view/3912345678/'));
  assert.notEqual(V.cleOffre('https://www.linkedin.com/jobs/view/3912345678'), V.cleOffre('https://www.linkedin.com/jobs/view/3912345679'));
});

test('fusionnerOffres : doublons, mots exclus et liens non-offre écartés', () => {
  const v = V.defautVeille();
  const r = rech();
  const n1 = V.fusionnerOffres(v, [
    { url: 'https://fr.indeed.com/viewjob?jk=aaaa1111bbbb', titre: 'Assistante commerciale H/F', entreprise: 'ACME' },
    { url: 'https://fr.indeed.com/rc/clk?jk=aaaa1111bbbb', titre: 'Même offre' },
    { url: 'https://www.linkedin.com/jobs/view/3900000001', titre: 'Assistante commerciale en alternance' },
    { url: 'https://fr.indeed.com/jobs?q=autre', titre: 'Page de recherche' }
  ], r, '2026-11-30');
  assert.equal(n1.length, 1);
  assert.equal(n1[0].statut, 'nouvelle');
  assert.equal(n1[0].trouveeLe, '2026-11-30');
  assert.equal(n1[0].url, 'https://fr.indeed.com/viewjob?jk=aaaa1111bbbb');
  const n2 = V.fusionnerOffres(v, [{ url: 'https://fr.indeed.com/viewjob?jk=aaaa1111bbbb', titre: 'x' }, { url: 'https://www.linkedin.com/jobs/view/3900000002', titre: 'Assistante ADV' }], r, '2026-12-01');
  assert.equal(n2.length, 1, 'le lendemain, seule la vraie nouveauté est ajoutée');
  assert.equal(v.offres.length, 2);
});

test('recherche automatique : une fois par jour, seulement si activée', () => {
  const v = V.defautVeille();
  assert.equal(V.rechercheDue(v, '2026-11-30'), false, 'aucune recherche enregistrée');
  v.recherches.push(rech());
  assert.equal(V.rechercheDue(v, '2026-11-30'), true);
  v.derniereRecherche = '2026-11-30';
  assert.equal(V.rechercheDue(v, '2026-11-30'), false);
  assert.equal(V.rechercheDue(v, '2026-12-01'), true);
  v.auto = false;
  assert.equal(V.rechercheDue(v, '2026-12-01'), false);
});

test('recherche par l’IA : consigne honnête et domaines des sites choisis', () => {
  const p = V.buildPromptRecherche(rech(), '2026-11-30');
  assert.match(p, /N'invente jamais une offre/);
  assert.match(p, /Contrat : CDI/);
  assert.match(p, /À exclure : stage, alternance/);
  const d = V.domainesRecherche(rech());
  assert.ok(d.includes('indeed.fr') && d.includes('linkedin.com') && d.includes('francetravail.fr'));
});

test('migrate garde la veille ; migrerVeille complète', () => {
  const D = Core.migrate({ veille: { recherches: [{ motsCles: 'x' }], offres: [{ url: 'https://a.fr/offre/123' }, {}] } });
  const v = V.migrerVeille(D.veille);
  assert.equal(v.recherches[0].motsCles, 'x');
  assert.ok(v.recherches[0].id);
  assert.equal(v.offres.length, 1);
  assert.equal(v.auto, true);
});
