// Traduction de l'interface : phrases entières, nombres et citations, morceaux, langue des documents.
const test = require('node:test');
const assert = require('assert/strict');
const CoreMod = require('../app/core.js');
require('../app/i18n.js');
require('../app/aide.js');
globalThis.CE_I18N_EN = (new Function('window', require('fs').readFileSync(require('path').join(__dirname, '../app/i18n-en.js'), 'utf8') + '; return window.CE_I18N_EN;'))({});
const I = globalThis.CEI18n, Core = globalThis.CECore || CoreMod;

test('anglais : phrase entière, nombres, citations et morceaux', () => {
  I.choisir('en');
  assert.equal(I.t('Réglages'), 'Settings');
  assert.equal(I.t('  Réglages '), '  Settings ', 'les espaces autour sont gardés');
  assert.equal(I.t('3 déjà envoyée(s)'), '3 already sent');
  assert.match(I.t('Vérifier et compléter mon profil (manque : « photo »)'), /^Check and complete my profile \(missing: photo\)$/);
  assert.equal(I.t('Accueil · Réglages'), 'Home · Settings');
  assert.equal(I.t('Maxime'), 'Maxime', 'une donnée inconnue reste telle quelle');
  assert.equal(I.t(I.t('Réglages')), 'Settings', 'un texte déjà traduit ne bouge plus');
  I.choisir('fr');
  assert.equal(I.t('Réglages'), 'Réglages', 'en français, rien ne change');
});

test('dictionnaires : mêmes repères {n} / {q} que le français, et toutes les explications traduites', () => {
  for (const l of ['en', 'es']) {
    const d = (new Function('window', require('fs').readFileSync(require('path').join(__dirname, '../app/i18n-' + l + '.js'), 'utf8') + '; return window.CE_I18N_' + l.toUpperCase() + ';'))({});
    for (const [k, v] of Object.entries(d)) assert.deepEqual(v.match(/\{[nq]\}/g) || [], k.match(/\{[nq]\}/g) || [], l + ' : ' + k);
    for (const r of globalThis.CEAide.FAQ) { assert.ok(d[r.titre], l + ' : ' + r.titre); r.questions.forEach(([q, rep]) => { assert.ok(d[q], l + ' : ' + q); assert.ok(d[rep], l + ' : ' + rep.slice(0, 40)); }); }
    for (const v of Object.values(globalThis.CEAide.NAV)) assert.ok(d[v], l + ' : ' + v);
  }
});

test('langue des documents : titres, date, consigne à l\'IA', () => {
  Core.reglerLangueDocs('en');
  assert.equal(Core.motDoc('Expériences professionnelles'), 'Work experience');
  assert.equal(Core.ligneDateLettre('Lyon', '2026-03-01'), 'Lyon, March 1, 2026');
  assert.match(Core.consigneLangue(), /anglais/);
  Core.reglerLangueDocs('es');
  assert.equal(Core.ligneDateLettre('', '2026-03-01'), '1 de marzo de 2026');
  Core.reglerLangueDocs('fr');
  assert.equal(Core.ligneDateLettre('Lyon', '2026-03-01'), 'À Lyon, le 1er mars 2026');
  assert.equal(Core.consigneLangue(), '');
  assert.equal(Core.motDoc('Formation'), 'Formation');
});

test('chaque candidature garde la langue de ses documents', () => {
  const p = Core.normalizeProfil({ identite: { prenom: 'A', nom: 'B' }, experiences: [{ poste: 'Cariste', entreprise: 'X', debut: '2020', enCours: true }], interets: ['Lecture'] }, true);
  Core.reglerLangueDocs('en');
  const res = Core.applyGeneration(p, { offreLue: true, titreCV: 'Forklift driver', experiences: [{ id: p.experiences[0].id, missions: ['Loading'] }], interets: ['Lecture'], lettre: { objet: 'Application', corps: 'Dear Sir,' } }, {});
  assert.equal(res.langue, 'en'); assert.equal(res.cv.langue, 'en');
  assert.deepEqual(res.cv.interets, ['Lecture'], 'intérêts gardés tels quels');
  assert.doesNotMatch(Core.consigneLangue(), /interets\)/);
  Core.reglerLangueDocs('fr');
  const cv = Core.resolveCV(p, res.cv);
  assert.equal(cv.langue, 'en');
  assert.match(cv.experiences[0].periode, /present/, 'CV anglais même quand le réglage est en français');
  assert.equal(Core.langueDocs(), 'fr', 'le réglage n\'a pas bougé');
  const ancien = Core.resolveCV(p, { experiences: [{ id: p.experiences[0].id, inclus: true, missions: [] }], formations: [], competences: [], langues: [], certifications: [], projets: [], interets: [] });
  Core.reglerLangueDocs('es');
  assert.match(Core.resolveCV(p, { experiences: [{ id: p.experiences[0].id, inclus: true, missions: [] }], formations: [], competences: [], langues: [], certifications: [], projets: [], interets: [] }).experiences[0].periode, /aujourd'hui/, 'ancienne candidature : français');
  assert.match(ancien.experiences[0].periode, /aujourd'hui/);
  Core.reglerLangueDocs('fr');
});
