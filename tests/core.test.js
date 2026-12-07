// Tests de la logique pure : node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const Core = require('../app/core.js');

function profilExemple() {
  return Core.normalizeProfil({
    identite: { prenom: 'Camille', nom: 'Martin', titre: 'Assistante commerciale', ville: 'Lyon' },
    accroche: 'Assistante commerciale avec 6 ans d’expérience.',
    experiences: [
      { id: 'e1', poste: 'Assistante commerciale', entreprise: 'Rhône Distribution', debut: '2021', fin: '', enCours: true, missions: ['Gestion de 120 comptes clients', 'Devis et relances', 'Salons professionnels'] },
      { id: 'e2', poste: 'Vendeuse', entreprise: 'Maison & Déco', debut: '2018', fin: '2021', missions: ['Conseil client', 'Gestion des stocks'] }
    ],
    formations: [{ id: 'f1', diplome: 'BTS NRC', etablissement: 'Lycée X', fin: '2018' }],
    competences: [{ id: 'c1', nom: 'Excel', categorie: 'logiciel' }, { id: 'c2', nom: 'Négociation', categorie: 'technique' }],
    langues: [{ id: 'l1', langue: 'Anglais', niveau: 'Intermédiaire (B1)' }],
    interets: ['Course à pied', 'Photographie']
  }, true);
}

test('normalizeProfil garde les ids et nettoie les entrées vides', () => {
  const p = profilExemple();
  assert.equal(p.experiences.length, 2);
  assert.equal(p.experiences[0].id, 'e1');
  const q = Core.normalizeProfil({ experiences: [{}, { poste: 'X' }], competences: ['Excel', { nom: 'Écoute', categorie: 'savoir-être' }] }, false);
  assert.equal(q.experiences.length, 1);
  assert.ok(q.experiences[0].id.startsWith('exp_'));
  assert.equal(q.competences[0].categorie, 'technique');
  assert.equal(q.competences[1].categorie, 'savoir-etre');
});

test('parseJSONLenient lit du JSON entouré de texte ou de ```', () => {
  assert.deepEqual(Core.parseJSONLenient('{"a":1}'), { a: 1 });
  assert.deepEqual(Core.parseJSONLenient('```json\n{"a":"b}"}\n```'), { a: 'b}' });
  assert.deepEqual(Core.parseJSONLenient('Voici :\n{"a":{"b":[1,2]}}\nBonne chance !'), { a: { b: [1, 2] } });
  assert.throws(() => Core.parseJSONLenient('pas de json'), /JSON/);
  assert.throws(() => Core.parseJSONLenient(''), /vide/);
});

test('applyGeneration rejette les ids inventés et limite les missions', () => {
  const p = profilExemple();
  const r = Core.applyGeneration(p, {
    offreLue: true, entreprise: 'ACME', poste: 'Chargée de clientèle',
    titreCV: 'Chargée de clientèle', accroche: 'Accroche.',
    experiences: [
      { id: 'e2', missions: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6'] },
      { id: 'INVENTE', missions: ['Directrice générale'] },
      { id: 'e2', missions: ['doublon'] },
      { id: 'e1', missions: [] }
    ],
    formations: ['f1', 'f_inconnue'], competences: ['c2', 'c9'], langues: ['l1'],
    certifications: [], projets: [], interets: ['Photographie', 'Parapente'],
    lettre: { objet: 'Candidature', corps: 'Madame, Monsieur,' },
    motsCles: ['relation client'], competencesManquantes: ['SAP'], suggestions: ['Si tu connais SAP, ajoute-le']
  });
  assert.deepEqual(r.cv.experiences.map(x => x.id), ['e2', 'e1']);
  assert.equal(r.cv.experiences[0].missions.length, Core.LIMITES.missions);
  assert.deepEqual(r.cv.experiences[1].missions, ['Gestion de 120 comptes clients', 'Devis et relances'], 'missions vides → reprises du profil');
  assert.deepEqual(r.cv.formations, ['f1']);
  assert.deepEqual(r.cv.competences, ['c2']);
  assert.deepEqual(r.cv.interets, ['Photographie'], 'un intérêt inventé est retiré');
  assert.equal(r.entreprise, 'ACME');
});

test('resolveCV prend postes, employeurs et dates dans le profil', () => {
  const p = profilExemple();
  const cv = Core.resolveCV(p, { titre: 'T', accroche: 'A', experiences: [{ id: 'e1', inclus: true, missions: ['Mission réécrite'] }, { id: 'e2', inclus: false, missions: [] }], formations: ['f1'], competences: ['c1'], langues: ['l1'], certifications: [], projets: [], interets: [] });
  assert.equal(cv.experiences.length, 1, 'expérience décochée retirée');
  assert.equal(cv.experiences[0].entreprise, 'Rhône Distribution');
  assert.equal(cv.experiences[0].periode, "2021 – aujourd'hui");
  assert.deepEqual(cv.experiences[0].missions, ['Mission réécrite']);
  assert.equal(cv.formations[0].periode, '2018');
});

test('cvComplet reprend tout le profil', () => {
  const p = profilExemple();
  const cv = Core.cvComplet(p);
  assert.equal(cv.experiences.length, 2);
  assert.deepEqual(cv.interets, p.interets);
});

test('prompt de génération : règles d’honnêteté, ids et mode lecture d’URL', () => {
  const p = profilExemple();
  const avecTexte = Core.buildGenerationPrompt(p, { url: 'https://x.fr/1', texteOffre: 'Offre ACME' }, { ton: 'formel', longueurLettre: 250 });
  assert.match(avecTexte, /N'invente AUCUN fait/);
  assert.match(avecTexte, /"id":"e1"/);
  assert.match(avecTexte, /Offre ACME/);
  assert.match(avecTexte, /Environ 250 mots, ton formel/);
  assert.doesNotMatch(avecTexte, /web_fetch/);
  const avecUrl = Core.buildGenerationPrompt(p, { url: 'https://x.fr/1', texteOffre: '' }, { peutLireUrl: true });
  assert.match(avecUrl, /web_fetch/);
  p.photo = 'data:image/jpeg;base64,AAAA';
  assert.doesNotMatch(Core.buildGenerationPrompt(p, { texteOffre: 'x' }, {}), /base64/, 'la photo n’est jamais envoyée');
});

test('dates, relance et suivi', () => {
  assert.equal(Core.addDays('2026-11-27', 7), '2026-12-04');
  assert.equal(Core.addDays('2026-12-28', 7), '2027-01-04');
  assert.equal(Core.dateLongue('2026-03-01'), '1er mars 2026');
  const c = Core.marquerEnvoyee({ statut: 'prete' }, '2026-11-27', 7);
  assert.equal(c.statut, 'envoyee');
  assert.equal(c.dateRelance, '2026-12-04');
  assert.equal(Core.relanceAFaire(c, '2026-12-03'), false);
  assert.equal(Core.relanceAFaire(c, '2026-12-04'), true);
  assert.equal(Core.relanceAFaire(Object.assign({}, c, { statut: 'entretien' }), '2026-12-10'), false);
});

test('export CSV : séparateur ;, guillemets échappés, formules neutralisées', () => {
  const csv = Core.toCSV([{ entreprise: 'A "B"', poste: '=HYPERLINK("x")', statut: 'envoyee', creeLe: '2026-11-27', notes: 'ok;ok' }]);
  assert.ok(csv.startsWith('﻿'));
  assert.match(csv, /"A ""B"""/);
  assert.match(csv, /"'=HYPERLINK/);
  assert.match(csv, /"Envoyée"/);
  assert.match(csv, /"ok;ok"/);
});

test('estimation de coût et noms de fichiers', () => {
  assert.equal(Core.estimerCout('claude-opus-5-5', 100), 8);
  assert.equal(Core.estimerCout('claude-sonnet-5-5', 100), 4);
  assert.equal(Core.estimerCout('claude-haiku-5-5', 100), 0.2);
  assert.equal(Core.nomFichier('CV Camille Martin Société Générale'), 'CV-Camille-Martin-Societe-Generale');
});

test('extraireUrls : une par ligne, sans doublon ni texte', () => {
  assert.deepEqual(Core.extraireUrls('https://a.fr/1\n  https://a.fr/1\nbonjour\nhttps://b.com/x).'), ['https://a.fr/1', 'https://b.com/x']);
});

test('migrate complète une sauvegarde ancienne sans perte', () => {
  const d = Core.migrate({ profil: { identite: { nom: 'Martin' } }, candidatures: [{ id: 'c1', url: 'https://x' }, null] });
  assert.equal(d.profil.identite.nom, 'Martin');
  assert.equal(d.reglages.mode, 'api');
  assert.equal(d.reglages.delaiRelance, 7);
  assert.equal(d.candidatures.length, 1);
  assert.equal(d.candidatures[0].statut, 'brouillon');
});

test('schémas de sortie structurée : tous les champs requis, pas de champ libre', () => {
  const verifier = (s) => {
    if (s.type === 'object') {
      assert.equal(s.additionalProperties, false);
      assert.deepEqual(s.required.slice().sort(), Object.keys(s.properties).sort());
      Object.values(s.properties).forEach(verifier);
    } else if (s.type === 'array') verifier(s.items);
  };
  [Core.SCHEMA_IMPORT, Core.SCHEMA_GENERATION, Core.SCHEMA_LETTRE].forEach(verifier);
});

test('analyserUrl : reconnaît les sites français et simplifie les liens', () => {
  const i = Core.analyserUrl('https://fr.indeed.com/jobs?q=vendeur&l=Lyon&vjk=abc123def456');
  assert.equal(i.site, 'indeed');
  assert.equal(i.url, 'https://fr.indeed.com/viewjob?jk=abc123def456');
  const l = Core.analyserUrl('https://www.linkedin.com/jobs/search/?currentJobId=3912345678&keywords=assistante');
  assert.equal(l.nom, 'LinkedIn');
  assert.equal(l.url, 'https://www.linkedin.com/jobs/view/3912345678');
  assert.equal(Core.analyserUrl('https://fr.linkedin.com/jobs/view/assistante-commerciale-at-acme-3912345678?trk=x').url, 'https://www.linkedin.com/jobs/view/3912345678');
  const ft = Core.analyserUrl('https://candidat.pole-emploi.fr/offres/recherche/detail/185QWXY?at_medium=x');
  assert.equal(ft.site, 'francetravail');
  assert.equal(ft.url, 'https://candidat.francetravail.fr/offres/recherche/detail/185QWXY');
  const hw = Core.analyserUrl('https://www.hellowork.com/fr-fr/emplois/12345.html?utm_source=app&utm_medium=share');
  assert.equal(hw.site, 'hellowork');
  assert.equal(hw.url, 'https://www.hellowork.com/fr-fr/emplois/12345.html');
  assert.equal(Core.analyserUrl('https://emplois.adecco.fr/offre/1').site, 'interim');
  const autre = Core.analyserUrl('https://carrieres.entreprise-x.fr/poste/42');
  assert.equal(autre.site, 'autre');
  assert.equal(autre.nom, 'carrieres.entreprise-x.fr');
  assert.equal(Core.analyserUrl('pas un lien').valide, false);
  assert.ok(!Core.analyserUrl('https://fauxindeed.com/x').site.includes('indeed'), 'domaine voisin non confondu');
});

test('lienDansTexte : lien partagé depuis une appli d’emploi', () => {
  assert.equal(Core.lienDansTexte('Regarde cette offre : Vendeur H/F https://www.hellowork.com/fr-fr/emplois/1.html'), 'https://www.hellowork.com/fr-fr/emplois/1.html');
  assert.equal(Core.lienDansTexte('Offre Indeedhttps://fr.indeed.com/viewjob?jk=1a2b'), 'https://fr.indeed.com/viewjob?jk=1a2b');
  assert.equal(Core.lienDansTexte('aucun lien'), '');
});

test('prompt URL : lien simplifié et recherche de secours de la même offre', () => {
  const p = Core.normalizeProfil({ experiences: [{ id: 'e1', poste: 'X' }] }, true);
  const t = Core.buildGenerationPrompt(p, { url: 'https://fr.indeed.com/jobs?vjk=zz9' }, { peutLireUrl: true });
  assert.match(t, /Site : Indeed/);
  assert.match(t, /viewjob\?jk=zz9/);
  assert.match(t, /web_search/);
  assert.match(t, /N'utilise jamais une autre offre/);
});

test('lettre vide : la consigne demande de RÉDIGER la lettre (pas de l’améliorer)', () => {
  const p = Core.normalizeProfil({ experiences: [{ id: 'e1', poste: 'Vendeuse' }] }, true);
  const vide = Core.buildLettrePrompt(p, { texteOffre: 'Offre X', resultat: { lettre: { objet: '', corps: '' } } }, '', { ton: 'formel' });
  assert.match(vide, /Tu rédiges une lettre de motivation/);
  assert.match(vide, /ton formel/);
  assert.doesNotMatch(vide, /LETTRE ACTUELLE/);
  const pleine = Core.buildLettrePrompt(p, { resultat: { lettre: { objet: 'O', corps: 'Madame,' } } }, 'Plus courte', {});
  assert.match(pleine, /Tu améliores/);
  assert.match(pleine, /LETTRE ACTUELLE/);
});

test('référence de l’offre (lien ou texte) et objet de la lettre', () => {
  const ft = Core.referenceOffre('https://candidat.francetravail.fr/offres/recherche/detail/185QWXY');
  assert.deepEqual([ft.reference, ft.nomSite], ['185QWXY', 'France Travail']);
  assert.equal(Core.referenceOffre('https://fr.indeed.com/jobs?q=x&vjk=abc123def456').reference, 'abc123def456');
  assert.equal(Core.referenceOffre('https://www.linkedin.com/jobs/view/vendeur-at-x-3912345678').reference, '3912345678');
  assert.equal(Core.referenceOffre('https://www.hellowork.com/fr-fr/emplois/12345678.html').reference, '12345678');
  assert.equal(Core.referenceOffre('', 'Poste : vendeur. Référence : 2024-ABC-77. Lieu : Lyon').reference, '2024-ABC-77');
  assert.equal(Core.referenceOffre('', "Offre n° 125456 - CDI").reference, '125456');
  assert.equal(Core.referenceOffre('https://www.gojob.com/fr/missions/987654-preparateur').reference, '987654');
  assert.equal(Core.referenceOffre('https://exemple.fr/a-propos').reference, '');
  assert.equal(Core.objetLettre('125456', 'France Travail', 'Assistante commerciale'), "Réponse à l'annonce n° 125456 de France Travail concernant le poste de Assistante commerciale");
  assert.equal(Core.objetLettre('', '', 'Vendeur'), 'Candidature au poste de Vendeur');
  const p = Core.normalizeProfil({ experiences: [{ id: 'e1', poste: 'X' }] }, true);
  const r = Core.applyGeneration(p, { poste: 'Assistante ADV', lettre: { objet: 'Candidature', corps: 'x' } }, { url: 'https://candidat.francetravail.fr/offres/recherche/detail/201ABCD' });
  assert.equal(r.reference, '201ABCD');
  assert.equal(r.lettre.objet, "Réponse à l'annonce n° 201ABCD de France Travail concernant le poste de Assistante ADV");
  const r2 = Core.applyGeneration(p, { poste: 'Vendeur', reference: 'REF-99', lettre: { objet: '', corps: 'x' } }, { texteOffre: 'Offre…' });
  assert.equal(r2.lettre.objet, "Réponse à l'annonce n° REF-99 concernant le poste de Vendeur");
});

test('abréviations développées automatiquement (dates, mots courants)', () => {
  const D = Core.developperAbreviations;
  assert.equal(D('févr. 2021'), 'février 2021');
  assert.equal(D('Janv. 2019 - déc. 2020'), 'Janvier 2019 - décembre 2020');
  assert.equal(D('sept 2018'), 'septembre 2018');
  assert.equal(D('Sté Dupont'), 'Société Dupont');
  assert.equal(D('env. 30 clients'), 'environ 30 clients');
  assert.equal(D('Assistante commerciale'), 'Assistante commerciale', 'rien à changer');
  assert.equal(D('Logiciel Octave'), 'Logiciel Octave', 'pas de faux positif');
  const p = Core.normalizeProfil({ experiences: [{ poste: 'Vendeuse', debut: 'févr. 2021', fin: 'oct. 2022', missions: ['Suivi de 50 clients depuis janv. 2022'] }] }, false);
  assert.equal(p.experiences[0].debut, 'février 2021');
  assert.equal(p.experiences[0].fin, 'octobre 2022');
  assert.match(p.experiences[0].missions[0], /janvier 2022/);
});

test('correction des fautes : seules les corrections sûres sont proposées', () => {
  const p = Core.normalizeProfil({ accroche: 'Assistante comerciale rigoureuse', experiences: [{ id: 'e1', poste: 'Vendeuse', missions: ['Gestion de 120 compte clients', 'Accueil'] }] }, true);
  const prompt = Core.buildCorrectionPrompt(p);
  assert.match(prompt, /experiences\.0\.missions\.0/);
  const corr = Core.comparerCorrections(p, { corrections: [
    { chemin: 'accroche', texte: 'Assistante commerciale rigoureuse' },
    { chemin: 'experiences.0.missions.0', texte: 'Gestion de 150 comptes clients' },
    { chemin: 'experiences.0.missions.1', texte: 'Accueil et conseil de la clientèle en magasin' },
    { chemin: 'inexistant', texte: 'x' }
  ] });
  assert.deepEqual(corr.map(c => [c.chemin, c.sur]), [['accroche', true], ['experiences.0.missions.0', false], ['experiences.0.missions.1', false]]);
  const p2 = Core.appliquerCorrections(p, corr.filter(c => c.sur));
  assert.equal(p2.accroche, 'Assistante commerciale rigoureuse');
  assert.equal(p2.experiences[0].missions[0], 'Gestion de 120 compte clients', 'chiffre modifié = refusé');
  assert.equal(p.accroche, 'Assistante comerciale rigoureuse', "l'original n'est pas modifié");
});

test('assistant : contexte, consigne honnête et actions appliquées', () => {
  const D = { profil: Core.normalizeProfil({ identite: { titre: 'Vendeuse' }, experiences: [{ id: 'e1', poste: 'Vendeuse', entreprise: 'X', missions: ['Accueil'] }], competences: [{ id: 'c1', nom: 'Excel', categorie: 'logiciel' }] }, true), candidatures: [] };
  const c = { id: 'k1', poste: 'Conseillère', entreprise: 'ACME', texteOffre: 'Offre ACME', resultat: Core.applyGeneration(D.profil, { poste: 'Conseillère', experiences: [{ id: 'e1', missions: ['Accueil client'] }], lettre: { objet: 'O', corps: 'C' } }, {}) };
  D.candidatures.push(c);
  const ctx = Core.contexteAssistant(D, 'k1');
  assert.equal(ctx.candidature.entreprise, 'ACME');
  assert.ok(!('photo' in ctx.profil));
  const pr = Core.buildPromptAssistant(ctx, [{ role: 'moi', texte: 'Bonjour' }, { role: 'ia', texte: 'Salut' }], 'Raccourcis ma lettre');
  assert.match(pr, /N'invente jamais de fait/);
  assert.match(pr, /Personne : Raccourcis ma lettre/);
  assert.match(pr, /lettre_corps/);
  assert.ok(!/lettre_corps/.test(Core.buildPromptAssistant(Core.contexteAssistant(D, null), [], 'x')), 'sans candidature : pas d’action lettre');
  const ok = (a) => Core.appliquerActionAssistant(D, 'k1', a);
  assert.ok(ok({ type: 'lettre_objet', valeur: 'Nouvel objet' }));
  assert.ok(ok({ type: 'lettre_corps', valeur: 'Madame,\n\nTexte depuis févr. 2021.' }));
  assert.match(c.resultat.lettre.corps, /février 2021/, 'abréviations développées');
  assert.ok(ok({ type: 'cv_missions', cible: 'e1', liste: ['Accueil', 'Conseil', 'Vente', 'Caisse', 'Trop'] }));
  assert.equal(c.resultat.cv.experiences[0].missions.length, 4);
  assert.ok(!ok({ type: 'cv_missions', cible: 'inconnue', liste: ['x'] }));
  assert.ok(ok({ type: 'profil_competence', valeur: 'SAP', cible: 'logiciel' }));
  assert.ok(!ok({ type: 'profil_competence', valeur: 'excel' }), 'déjà présente');
  assert.ok(ok({ type: 'profil_mission', cible: 'e1', valeur: 'Inventaire mensuel' }));
  assert.ok(!ok({ type: 'supprimer_tout' }), 'action inconnue refusée');
  assert.equal(Core.decrireAction({ type: 'profil_competence', valeur: 'SAP' }), 'Ajouter la compétence « SAP »');
});

test("capture d'écran d'une annonce : consigne de recopie et fusion du texte", () => {
  const p = Core.buildTranscriptionOffrePrompt(2);
  assert.match(p, /2 images ci-dessus sont des captures/);
  assert.match(p, /n'invente rien/);
  assert.match(p, /estOffre = false/);
  assert.deepEqual(Core.SCHEMA_TRANSCRIPTION.required.sort(), ['estOffre', 'raison', 'texte']);
  assert.equal(Core.fusionnerTexteOffre('', 'Vendeur H/F'), 'Vendeur H/F');
  assert.equal(Core.fusionnerTexteOffre('Vendeur  H/F chez ACME', 'vendeur h/f'), 'Vendeur  H/F chez ACME', 'pas de doublon');
  assert.match(Core.fusionnerTexteOffre('Offre collée', 'Texte de la capture'), /Offre collée\n\n— Texte lu sur la capture d'écran —\nTexte de la capture/);
});

test("contact de l'employeur lu dans l'annonce, jamais inventé", () => {
  const texte = "Magasinier H/F. Envoyez votre CV et lettre de motivation à recrutement@gamma-logistique.fr avant le 15 décembre. Tél : 05 55 12 34 56. Contact site : noreply@hellowork.com. Postulez via Indeed.";
  const c = Core.contactsOffre(texte);
  assert.deepEqual(c.emails, ['recrutement@gamma-logistique.fr'], 'adresses des sites ignorées');
  assert.deepEqual(c.telephones, ['05 55 12 34 56'], 'écrit comme dans l’annonce');
  assert.match(c.consignes[0], /Envoyez votre CV/);
  const f = Core.fusionnerContact({ email: 'invente@acme.fr', nom: 'Mme Durand', telephone: '', commentPostuler: '', lienCandidature: 'pas une url' }, texte);
  assert.equal(f.email, 'recrutement@gamma-logistique.fr', "adresse de l'IA absente du texte : refusée");
  assert.equal(f.nom, '', 'nom absent du texte de l’annonce : refusé');
  assert.equal(f.telephone, '05 55 12 34 56');
  assert.equal(f.lienCandidature, '');
  assert.equal(Core.fusionnerContact({ email: 'rh@acme.fr' }, '').email, 'rh@acme.fr', 'sans texte (lien lu par l’IA) : gardée');
  assert.equal(Core.fusionnerContact({}, 'Aucune adresse ici.').email, '');
  const g = Core.fusionnerContact({ email: '', nom: 'M. Dupont', telephone: '01 23 45 67 89', commentPostuler: '', lienCandidature: 'https://inventé.fr/postuler' }, texte);
  assert.equal(g.nom, '', 'nom absent du texte : refusé');
  assert.equal(g.telephone, '05 55 12 34 56', 'téléphone de l’IA absent du texte : remplacé par celui de l’annonce');
  assert.equal(g.lienCandidature, '');
  assert.equal(Core.fusionnerContact({ nom: 'Mme Durand' }, 'Contact : Madame Durand, service RH. ' + 'x'.repeat(60)).nom, 'Mme Durand', 'nom présent (civilité différente) : gardé');
  assert.equal(Core.contactsOffre('Envoyez CV à rh@societe.fr.Merci de préciser la référence.').emails[0], 'rh@societe.fr', 'mot suivant non avalé');
  assert.equal(Core.contactsOffre('Écrire à RH@SOCIETE.FR').emails[0], 'rh@societe.fr');
  const sansTexte = Core.fusionnerContact({ email: 'rh@acme.fr', nom: 'Mme X' }, '');
  assert.equal(sansTexte.verifie, false);
  const p0 = Core.normalizeProfil({ identite: { prenom: 'A', nom: 'B' } }, true);
  assert.match(Core.messageMail(p0, { resultat: { poste: 'X', contact: sansTexte, lettre: {} } }, {}).corps, /^Madame, Monsieur,/, 'nom non vérifié : pas dans le message');
});

test('mails : comptes, message et adresses de composition', () => {
  const m = Core.normaliserMails([{ adresse: 'Camille@Gmail.com' }, { adresse: 'pas une adresse' }, { adresse: 'c@orange.fr', client: 'inconnu' }]);
  assert.equal(m.length, 2);
  assert.equal(m[0].adresse, 'camille@gmail.com');
  assert.equal(m[0].client, 'gmail');
  assert.equal(m[1].client, 'defaut');
  assert.equal(Core.clientConseille('x@orange.fr', 'darwin'), 'apple-mail');
  assert.equal(Core.migrate({ reglages: { mails: [{ adresse: 'a@b.fr' }] } }).reglages.mails.length, 1);
  assert.deepEqual(Core.migrate({}).reglages.mails, []);
  const profil = Core.normalizeProfil({ identite: { prenom: 'Camille', nom: 'Martin', telephone: '06 00 00 00 00', email: 'camille@gmail.com' } }, true);
  const cand = { poste: '', entreprise: '', resultat: { poste: 'Magasinier', entreprise: 'GAMMA', reference: '199ABCD', lettre: { objet: "Réponse à l'annonce n° 199ABCD", corps: 'Madame, Monsieur,\n\nTexte.\n\nCordialement.' }, contact: { nom: 'Mme Durand' } } };
  const court = Core.messageMail(profil, cand, {});
  assert.equal(court.objet, "Réponse à l'annonce n° 199ABCD");
  assert.match(court.corps, /^Bonjour Mme Durand,/);
  assert.match(court.corps, /poste de Magasinier \(offre n° 199ABCD\) au sein de GAMMA/);
  assert.match(court.corps, /ci-joint mon CV et ma lettre/);
  assert.match(court.corps, /Camille Martin\n06 00 00 00 00/);
  const sansPj = Core.messageMail(profil, cand, { piecesJointes: false });
  assert.match(sansPj.corps, /— Lettre de motivation —\n\nMadame, Monsieur,/);
  assert.match(Core.messageMail(profil, cand, { mode: 'lettre' }).corps, /^Madame, Monsieur,\n\nTexte/);
  const g = Core.lienComposition('gmail', { a: 'rh@x.fr', objet: 'Objet é', corps: 'L1\nL2', compte: 'camille@gmail.com' });
  assert.match(g, /^https:\/\/mail\.google\.com\/mail\/\?view=cm&fs=1&to=rh%40x\.fr&su=Objet%20%C3%A9&body=L1%0AL2&authuser=camille%40gmail\.com$/);
  assert.match(Core.lienComposition('defaut', { a: 'rh@x.fr', objet: 'O', corps: 'C' }), /^mailto:rh@x\.fr\?subject=O&body=C$/);
  assert.match(Core.lienComposition('outlook-web', { a: '', objet: 'O', corps: 'C' }), /^https:\/\/outlook\.live\.com\/mail\/0\/deeplink\/compose\?to=&subject=O/);
  assert.match(Core.lienComposition('yahoo', { a: 'a@b.fr' }), /^https:\/\/compose\.mail\.yahoo\.com\/\?to=a%40b\.fr/);
});

test('CV sans annonce : demande à l’IA, modèles de CV, style', () => {
  const profil = Core.normalizeProfil({ identite: { prenom: 'Max', nom: 'Arnaud' }, experiences: [{ id: 'e1', poste: 'Cariste', entreprise: 'X', missions: ['Charger'] }] }, true);
  const c = { type: 'spontanee', objectif: { poste: 'Cariste', contrat: 'Intérim', entreprise: 'Adecco Limoges', destinataire: 'Mme Dupont', motivation: 'proche de chez moi' }, consignes: 'CV court et moderne' };
  const p = Core.buildGenerationPrompt(profil, c, { consignesStyle: c.consignes });
  assert.match(p, /Il n'y a PAS d'annonce/);
  assert.match(p, /OBJECTIF \(SANS ANNONCE\) :/);
  assert.doesNotMatch(p, /OFFRE D'EMPLOI :/);
  assert.match(p, /Poste\(s\) visé\(s\) : Cariste/);
  assert.match(p, /Entreprise ou agence visée : Adecco Limoges/);
  assert.match(p, /Lettre adressée à : Mme Dupont/);
  assert.match(p, /Raisons de la personne.*proche de chez moi/);
  assert.match(p, /STYLE ET CONSIGNES DE LA PERSONNE.*CV court et moderne/);
  assert.match(p, /"style":\{"modele":"","couleur":""\}/);
  assert.deepEqual(Core.SCHEMA_GENERATION.properties.style.properties.modele.enum, [''].concat(Core.MODELES_CV.map(m => m.id)));
  assert.ok(Core.MODELES_CV.length >= 16, 'galerie de modèles');
  assert.equal(new Set(Core.MODELES_CV.map(m => m.id)).size, Core.MODELES_CV.length, 'identifiants uniques');
  for (const m of Core.MODELES_CV) {
    assert.ok(m.nom && m.description && m.categories.length, m.id);
    assert.ok(m.categories.every(c => Core.CATEGORIES_CV.some(x => x.id === c)), m.id + ' : catégories connues');
    assert.ok(Core.policeValide(m.police), m.id + ' : police connue');
    assert.match(p, new RegExp('"' + m.id + '"'), m.id + " : proposé à l'IA");
  }
  assert.ok(Core.PALETTES_CV.length >= 12 && Core.PALETTES_CV.every(x => Core.couleurValide(x.id)));
  // Résultat : pas de référence ni de contact inventés, objet « candidature spontanée », style de l'IA
  const ia = { offreLue: true, entreprise: '', poste: '', experiences: [{ id: 'e1', missions: ['Charger les camions'] }], lettre: { objet: '', corps: 'Madame Dupont,\n\nTexte.' }, contact: { email: 'invente@x.fr' }, reference: '123', style: { modele: 'moderne', couleur: '#AA3300' } };
  const r = Core.applyGeneration(profil, ia, Object.assign({ modele: 'auto' }, c));
  assert.equal(r.reference, '');
  assert.equal(r.contact.email, '', 'pas de contact pour une candidature sans annonce');
  assert.equal(r.lettre.objet, 'Candidature spontanée — Cariste');
  assert.equal(r.entreprise, 'Adecco Limoges');
  assert.equal(r.cv.modele, 'moderne', "modèle choisi par l'IA d'après la consigne");
  assert.equal(r.cv.couleur, '#aa3300');
  assert.equal(Core.applyGeneration(profil, ia, Object.assign({}, c, { modele: 'pratique' })).cv.modele, 'pratique', 'le choix de la personne prime');
  assert.equal(Core.applyGeneration(profil, Object.assign({}, ia, { style: { modele: 'nimporte', couleur: 'rouge' } }), c).cv.modele, '');
  assert.equal(Core.resolveCV(profil, r.cv).modele, 'moderne');
  assert.equal(Core.resolveCV(profil, null).modele, 'classique', 'par défaut : classique');
  // Avec annonce : la consigne de style est aussi transmise
  assert.match(Core.buildGenerationPrompt(profil, { texteOffre: 'Offre cariste' }, { consignesStyle: 'sobre' }), /STYLE ET CONSIGNES DE LA PERSONNE.*sobre/);
  assert.match(Core.buildLettrePrompt(profil, Object.assign({ resultat: r }, c), '', {}), /CANDIDATURE SPONTANÉE/);
});

test('candidature spontanée : pas de consignes d’annonce contradictoires, jamais refusée faute d’annonce', () => {
  const profil = Core.normalizeProfil({ identite: { prenom: 'A' }, experiences: [{ id: 'e1', poste: 'Cariste' }] }, true);
  const c = { type: 'spontanee', objectif: { poste: 'Cariste' } };
  const p = Core.buildGenerationPrompt(profil, c, {});
  assert.doesNotMatch(p, /Réponse à l'annonce|contact : ce que l'annonce dit|reference : le numéro/);
  assert.match(p, /Structure : 3 paragraphes/);
  assert.match(Core.buildGenerationPrompt(profil, { texteOffre: 'Offre' }, {}), /Réponse à l'annonce/, 'avec annonce : consignes gardées');
  const r = Core.applyGeneration(profil, { offreLue: false, erreurOffre: 'pas d’offre', experiences: [{ id: 'e1', missions: ['x'] }], lettre: { objet: '', corps: 'x' } }, c);
  assert.equal(r.offreLue, true);
  assert.equal(r.erreurOffre, '');
});
