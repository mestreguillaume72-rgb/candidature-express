// Test de bout en bout dans Chromium (Playwright), API Claude simulée.
// Lancement : node tests/navigateur.e2e.js   (captures dans tests/captures/)
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
const assert = require('assert/strict');

const RACINE = path.resolve(__dirname, '..');
const { spawn } = require('child_process');
const PORT = 8765;
const URL_APP = 'http://localhost:' + PORT + '/index.html'; // comme sur GitHub Pages
const URL_FICHIER = 'file://' + path.join(RACINE, 'index.html');
const CAPTURES = path.join(__dirname, 'captures');
fs.mkdirSync(CAPTURES, { recursive: true });

const IMPORT = {
  identite: { prenom: 'Camille', nom: 'Martin', titre: 'Assistante commerciale', email: 'camille.martin@exemple.fr', telephone: '06 00 00 00 00', adresse: '', ville: 'Lyon', linkedin: '', site: '', permis: 'B', mobilite: '', disponibilite: 'Immédiate' },
  accroche: "Assistante commerciale rigoureuse, 6 ans d'expérience en relation client.",
  experiences: [
    { poste: 'Assistante commerciale', entreprise: 'Rhône Distribution', lieu: 'Lyon', debut: '2021', fin: '', enCours: true, missions: ['Gestion de 120 comptes clients', 'Devis, relances et suivi des commandes', 'Mise à jour du fichier clients sous Excel et Salesforce', 'Organisation de 3 salons professionnels par an'] },
    { poste: 'Vendeuse conseil', entreprise: 'Maison & Déco', lieu: 'Villeurbanne', debut: '2018', fin: '2021', enCours: false, missions: ['Accueil et conseil client', 'Encaissement', 'Gestion des stocks'] },
    { poste: 'Serveuse (saisonnier)', entreprise: 'Camping Les Pins', lieu: 'Agde', debut: '2016', fin: '2017', enCours: false, missions: ['Service en salle'] }
  ],
  formations: [{ diplome: 'BTS Négociation et Relation Client', etablissement: 'Lycée La Martinière', lieu: 'Lyon', debut: '2016', fin: '2018', details: '' }],
  competences: [{ nom: 'Négociation', categorie: 'technique' }, { nom: 'Excel', categorie: 'logiciel' }, { nom: 'Salesforce', categorie: 'logiciel' }, { nom: 'Rigueur', categorie: 'savoir-etre' }],
  langues: [{ langue: 'Anglais', niveau: 'Intermédiaire (B1)' }],
  certifications: [], projets: [], interets: ['Course à pied', 'Photographie']
};

function generation(ids) {
  return {
    offreLue: true, erreurOffre: '', entreprise: 'ACME Services', poste: 'Chargée de clientèle', lieu: 'Lyon',
    titreCV: 'Chargée de clientèle', accroche: "Six ans de relation client B2B : je mets ma rigueur au service des clients d'ACME.",
    experiences: [{ id: ids.e[0], missions: ['Suivi de 120 comptes clients professionnels', 'Traitement des devis et relances'] }, { id: 'INVENTE', missions: ['Directrice'] }, { id: ids.e[1], missions: ['Conseil et accueil de la clientèle'] }],
    formations: [ids.f[0]], competences: ids.c, langues: ids.l, certifications: [], projets: [], interets: ['Course à pied'],
    lettre: { objet: 'Candidature au poste de Chargée de clientèle', corps: "Madame, Monsieur,\n\nVotre offre de Chargée de clientèle a retenu toute mon attention.\n\nDepuis 2021, je gère 120 comptes clients chez Rhône Distribution.\n\nJe vous prie d'agréer, Madame, Monsieur, mes salutations distinguées." },
    motsCles: ['relation client', 'Salesforce'], competencesManquantes: ['SAP'], suggestions: ['Si tu as déjà utilisé SAP, ajoute-le dans tes logiciels.']
  };
}

function reponseApi(obj) {
  return { status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ id: 'msg_test', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10 } }) };
}

(async () => {
  const serveur = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: RACINE, stdio: 'ignore' });
  process.on('exit', () => serveur.kill());
  await new Promise(r => setTimeout(r, 800));
  const navigateur = await chromium.launch();

  // 1) Version en ligne : manifeste, fonctionnement hors ligne, partage depuis une appli d'emploi
  {
    const c = await navigateur.newContext({ viewport: { width: 390, height: 844 } });
    const p = await c.newPage();
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    const lienPartage = encodeURIComponent('Offre Vendeur H/F https://fr.indeed.com/jobs?q=vendeur&vjk=abc123');
    await p.goto(URL_APP + '?titre=Vendeur&texte=' + lienPartage);
    await p.waitForSelector('#nouvelles-urls');
    assert.equal(await p.inputValue('#nouvelles-urls'), 'https://fr.indeed.com/jobs?q=vendeur&vjk=abc123');
    assert.match(await p.textContent('#sites-detectes'), /Indeed/);
    assert.match(await p.textContent('#sites-detectes'), /viewjob\?jk=abc123/);
    assert.equal(new URL(p.url()).search, '', 'adresse nettoyée');
    const manifeste = await p.evaluate(async () => (await fetch('manifest.webmanifest')).json());
    assert.equal(manifeste.share_target.params.text, 'texte');
    for (const ic of manifeste.icons) assert.equal((await p.request.get('http://localhost:' + PORT + '/' + ic.src)).status(), 200, ic.src);
    const actif = await p.evaluate(() => navigator.serviceWorker.ready.then(r => !!r.active));
    assert.ok(actif, 'service worker actif');
    await c.setOffline(true);
    await p.reload();
    await p.waitForSelector('#nav-profil');
    await c.setOffline(false);
    await p.click('#nav-candidatures');
    await p.click('#aide-sites summary');
    assert.match(await p.textContent('#aide-sites'), /France Travail/);
    await p.screenshot({ path: path.join(CAPTURES, '0-partage-telephone.png') });
    assert.deepEqual(errs, []);
    await c.close();
    console.log('• En ligne : partage Android, lien simplifié, hors ligne, aide des sites OK');
  }
  // 2) Ouverture directe du fichier (sans serveur) toujours possible
  {
    const c = await navigateur.newContext();
    const p = await c.newPage();
    await p.goto(URL_FICHIER);
    await p.waitForSelector('#nav-profil');
    await c.close();
    console.log('• Ouverture en fichier local OK');
  }

  const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, serviceWorkers: 'block' });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const page = await ctx.newPage();
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  page.on('console', m => { if (m.type() === 'error') erreurs.push(m.text()); });

  const requetes = [];
  let prochaine = null; // fonction (corps) => réponse
  await page.route('https://api.anthropic.com/**', async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } });
    const corps = JSON.parse(req.postData());
    requetes.push({ corps, entetes: await req.allHeaders() });
    route.fulfill(prochaine(corps));
  });

  const etape = (t) => console.log('• ' + t);
  await page.goto(URL_APP);
  await page.waitForSelector('#nav-profil');
  etape('Page chargée (comme en ligne)');
  assert.ok(await page.evaluate(() => !window.pdfjsLib && !window.Tesseract), 'démarrage léger : bibliothèques lourdes pas encore chargées');
  await page.evaluate(() => Promise.all(['pdf', 'word', 'docx', 'claude', 'ocr'].map(n => CELibs.charger(n))));
  assert.ok(await page.evaluate(() => !!(window.Anthropic && window.pdfjsLib && window.mammoth && window.docx && window.Tesseract)), 'bibliothèques chargées à la demande');

  // Réglages : clé API
  await page.click('#nav-reglages');
  await page.fill('#cle-api', 'sk-ant-test-factice');
  etape('Clé saisie');

  // Import Word en mode API
  await page.click('#nav-profil');
  await page.setInputFiles('#import-fichier', path.join(__dirname, 'fixtures/cv-exemple.docx'));
  prochaine = () => reponseApi(IMPORT);
  await page.click('#btn-import');
  await page.waitForFunction(() => document.querySelector('#exp-poste-0') && document.querySelector('#exp-poste-0').value === 'Assistante commerciale');
  const promptImport = requetes[0].corps.messages[0].content;
  assert.match(promptImport, /Rhône Distribution/, 'le texte du Word est envoyé');
  assert.equal(requetes[0].entetes['authorization'], 'Bearer sk-ant-test-factice');
  assert.equal(requetes[0].entetes['anthropic-dangerous-direct-browser-access'], 'true');
  assert.equal(requetes[0].corps.output_config.format.type, 'json_schema');
  etape('Import Word + analyse API OK');
  await page.screenshot({ path: path.join(CAPTURES, '1-profil.png'), fullPage: false });

  // Import PDF en mode sans clé (copier-coller)
  await page.click('#nav-reglages');
  await page.check('#mode-manuel');
  await page.click('#nav-profil');
  await page.setInputFiles('#import-fichier', path.join(__dirname, 'fixtures/cv-exemple.pdf'));
  await page.click('#btn-import');
  await page.waitForSelector('#manuel-prompt');
  const promptPdf = await page.inputValue('#manuel-prompt');
  assert.match(promptPdf, /Rhone Distribution/, 'texte du PDF extrait');
  await page.fill('#manuel-reponse', 'Voici le résultat :\n```json\n' + JSON.stringify(IMPORT) + '\n```');
  await page.click('#manuel-valider');
  await page.waitForSelector('#import-remplacer');
  await page.click('#import-remplacer');
  await page.waitForFunction(() => document.querySelector('#exp-entreprise-1') && document.querySelector('#exp-entreprise-1').value === 'Maison & Déco');
  etape('Import PDF + mode sans clé OK');

  // Photo du CV, sans clé : texte reconnu sur l'appareil puis copier-coller
  await page.setInputFiles('#import-fichier', path.join(__dirname, 'fixtures/cv-photo.jpg'));
  await page.click('#btn-import');
  await page.waitForSelector('#manuel-prompt', { timeout: 120000 });
  const promptPhoto = await page.inputValue('#manuel-prompt');
  assert.match(promptPhoto, /Rh[oô]ne Distribution/, 'texte de la photo reconnu');
  assert.match(promptPhoto, /Gestion de 120 comptes clients/);
  await page.fill('#manuel-reponse', JSON.stringify(IMPORT));
  await page.click('#manuel-valider');
  await page.waitForSelector('#import-completer');
  await page.click('#import-completer');
  await page.waitForSelector('#exp-poste-0');
  assert.equal(await page.locator('[id^=exp-poste-]').count(), 3, 'compléter : pas de doublon');
  etape('Photo de CV sans clé : texte reconnu sur l\'appareil, profil complété sans doublon');

  // PDF scanné, avec clé : envoyé en image à Claude
  await page.click('#nav-reglages');
  await page.check('#mode-api');
  await page.click('#nav-profil');
  await page.setInputFiles('#import-fichier', path.join(__dirname, 'fixtures/cv-scanne.pdf'));
  const nScan = requetes.length;
  prochaine = () => reponseApi(Object.assign({}, IMPORT, { certifications: [{ nom: 'SST', organisme: 'INRS', date: '2023' }] }));
  await page.click('#btn-import');
  await page.waitForSelector('#import-completer');
  const contenuScan = requetes[nScan].corps.messages[0].content;
  assert.ok(Array.isArray(contenuScan) && contenuScan.filter(b => b.type === 'image').length === 1, 'le scan part en image');
  assert.equal(contenuScan[0].source.media_type, 'image/jpeg');
  await page.click('#import-completer');
  await page.waitForFunction(() => CEApp.donnees().profil.certifications.length === 1);
  etape('PDF scanné avec clé : lu par Claude en image, profil complété');
  await page.click('#nav-accueil');
  await page.waitForSelector('#tuile-profil');
  assert.match(await page.textContent('#tuile-profil'), /\d+ %/);
  await page.screenshot({ path: path.join(CAPTURES, '8-accueil.png') });
  await page.click('#nav-profil');
  await page.screenshot({ path: path.join(CAPTURES, '9-import.png') });
  await page.click('#nav-reglages');
  await page.check('#mode-manuel');

  // Retour mode API, nouvelle candidature par URL
  await page.click('#nav-reglages');
  await page.check('#mode-api');
  const ids = await page.evaluate(() => { const p = CEApp.donnees().profil; return { e: p.experiences.map(x => x.id), f: p.formations.map(x => x.id), c: p.competences.map(x => x.id), l: p.langues.map(x => x.id) }; });
  await page.click('#nav-candidatures');
  await page.fill('#nouvelles-urls', 'https://www.exemple-emploi.fr/offre/123');
  const n0 = requetes.length;
  prochaine = () => reponseApi(generation(ids));
  await page.click('#btn-creer');
  await page.waitForSelector('#indicateur-page.bon, #indicateur-page.mauvais');
  const reqGen = requetes[n0].corps;
  assert.ok(reqGen.tools && reqGen.tools[0].type === 'web_fetch_20260209', "outil de lecture d'URL activé");
  assert.ok(reqGen.tools[1] && reqGen.tools[1].type === 'web_search_20260209', 'recherche de secours activée');
  assert.match(reqGen.messages[0].content, /exemple-emploi\.fr\/offre\/123/);
  assert.equal(reqGen.model, 'claude-opus-5-5');
  const apercu = await page.textContent('#apercu');
  assert.match(apercu, /Rhône Distribution/);
  assert.match(apercu, /Suivi de 120 comptes clients professionnels/);
  assert.doesNotMatch(apercu, /Directrice/, 'expérience inventée ignorée');
  assert.doesNotMatch(apercu, /Camping/, "expérience non choisie absente");
  assert.match(await page.textContent('#indicateur-page'), /Tient sur une page/);
  assert.match(await page.textContent('#suggestions'), /SAP/);
  etape('Génération CV (URL lue par l\'IA) OK, tient sur une page');
  await page.screenshot({ path: path.join(CAPTURES, '2-cv.png') });

  // Ajout d'une expérience non choisie puis débordement
  await page.click('text=+ Ajouter « Serveuse (saisonnier) – Camping Les Pins »');
  await page.waitForFunction(() => /Camping/.test(document.querySelector('#apercu').textContent));
  const longues = Array.from({ length: 4 }, (_, i) => 'Mission longue numéro ' + i + ' qui décrit en détail une responsabilité importante dans le poste occupé').join('\n');
  for (let i = 0; i < 3; i++) await page.fill('#cv-missions-' + i, longues + '\n' + longues + '\n' + longues);
  await page.waitForFunction(() => document.querySelector('#indicateur-page').classList.contains('mauvais'), null, { timeout: 5000 });
  etape('Alerte « dépasse une page » OK');
  for (let i = 0; i < 3; i++) await page.fill('#cv-missions-' + i, 'Mission courte');
  await page.waitForFunction(() => document.querySelector('#indicateur-page').classList.contains('bon'));

  // Téléchargement Word du CV
  let dl = page.waitForEvent('download');
  await page.click('#cv-word');
  let f = await dl;
  assert.match(f.suggestedFilename(), /^CV-Camille-Martin-ACME-Services\.docx$/);
  assert.ok(fs.statSync(await f.path()).size > 3000);
  etape('Export Word CV OK');

  // Lettre
  await page.click('#onglet-lettre');
  await page.waitForSelector('#l-corps');
  await page.waitForSelector('#apercu .l-corps p');
  assert.match(await page.textContent('#apercu'), /Depuis 2021, je gère 120 comptes clients/);
  assert.match(await page.textContent('#apercu'), /ACME Services/);
  await page.screenshot({ path: path.join(CAPTURES, '3-lettre.png') });
  prochaine = () => reponseApi({ objet: 'Candidature au poste de Chargée de clientèle', corps: 'Madame, Monsieur,\n\nVersion plus courte.\n\nCordialement.' });
  await page.click('button:has-text("Plus courte")');
  await page.waitForFunction(() => /Version plus courte/.test(document.querySelector('#apercu').textContent));
  dl = page.waitForEvent('download');
  await page.click('#l-word');
  f = await dl;
  assert.match(f.suggestedFilename(), /^Lettre-.*\.docx$/);
  etape('Lettre : aperçu, réécriture, export Word OK');

  // Envoi manuel
  await page.click('#onglet-envoi');
  assert.ok(await page.isDisabled('#btn-envoye'), 'bouton bloqué avant vérification');
  for (const t of ["J'ai relu mon CV", "J'ai relu ma lettre", "J'ai enregistré le CV"]) await page.click('text=' + t);
  assert.ok(!(await page.isDisabled('#btn-envoye')));
  await page.click('#btn-envoye');
  await page.waitForSelector('table.suivi');
  assert.match(await page.textContent('table.suivi'), /Chargée de clientèle — ACME Services/);
  assert.equal(await page.$eval('.statut-select', s => s.value), 'envoyee');
  etape('Envoi manuel noté, suivi OK');

  // Relance à faire (date passée)
  await page.fill('table.suivi input[type=date]', '2020-01-01');
  await page.waitForSelector('#relances');
  dl = page.waitForEvent('download');
  await page.click('#export-csv');
  f = await dl;
  const csv = fs.readFileSync(await f.path(), 'utf8');
  assert.match(csv, /"ACME Services";"Chargée de clientèle";"Lyon";"[^"]*";"[^"]*";"Envoyée"/);
  await page.screenshot({ path: path.join(CAPTURES, '4-suivi.png') });
  etape('Relance + export CSV OK');

  // Repli si une option avancée est refusée (400) + texte collé
  await page.click('#nav-candidatures');
  await page.fill('#nouvelles-urls', '');
  await page.fill('#nouveau-texte', 'Offre : Conseillère clientèle chez BETA, Lyon. Excel exigé.');
  const n1 = requetes.length;
  let premier = true;
  prochaine = (corps) => {
    if (premier) { premier = false; return { status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'option non prise en charge' } }) }; }
    return reponseApi(Object.assign(generation(ids), { entreprise: 'BETA' }));
  };
  await page.click('#btn-creer');
  await page.waitForSelector('#indicateur-page');
  assert.equal(requetes.length - n1, 2, 'une seule nouvelle tentative');
  assert.ok(!requetes[n1 + 1].corps.output_config.format, 'tentative simplifiée');
  assert.ok(!requetes[n1].corps.tools, "pas de lecture d'URL quand le texte est collé");
  etape('Repli 400 + offre collée OK');

  // Erreur de clé
  await page.click('#nav-candidatures');
  await page.fill('#nouveau-texte', 'Offre test erreur');
  prochaine = () => ({ status: 401, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }) });
  await page.click('#btn-creer');
  await page.waitForSelector('.bandeau.erreur');
  assert.match(await page.textContent('.bandeau.erreur'), /Clé API refusée/);
  assert.ok(await page.isVisible('#d-texte'), "la case pour coller l'annonce est proposée");
  etape('Message clé refusée OK');

  // Sans lettre (CV complet sans IA) : l'application rédige la lettre elle-même
  await page.click('#nav-candidatures');
  await page.fill('#nouveau-texte', 'Offre GAMMA : vendeur conseil à Lyon.');
  prochaine = () => ({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'error', error: { type: 'api_error', message: 'panne' } }) });
  await page.click('#btn-creer');
  await page.waitForSelector('.bandeau.erreur');
  await page.click('text=Partir de mon CV complet, sans IA');
  await page.click('#onglet-lettre');
  await page.waitForSelector('#l-rediger');
  prochaine = () => reponseApi({ objet: 'Candidature au poste de vendeur conseil', corps: 'Madame, Monsieur,\n\nLettre rédigée automatiquement.\n\nCordialement.' });
  await page.click('#l-rediger');
  await page.waitForFunction(() => /Lettre rédigée automatiquement/.test(document.querySelector('#apercu') ? document.querySelector('#apercu').textContent : ''));
  assert.match(requetes[requetes.length - 1].corps.messages[0].content, /Tu rédiges une lettre de motivation/);
  etape('Lettre vide : rédaction automatique OK');

  // Annonce envoyée en capture d'écran
  const capturePng = path.join(__dirname, 'fixtures/capture-annonce.png'); // capture de offre-connexion.html
  const TEXTE_CAPTURE = "Magasinier cariste H/F\nOffre n° 199ABCD — Publiée le 28 novembre 2026 — 69 - LYON 07\nEntreprise : GAMMA Logistique. Contrat à durée indéterminée, 35 h par semaine, salaire mensuel de 2 000 € brut.\nProfil : CACES 1, 3 et 5 en cours de validité exigés.";
  // a) Avec clé : l'IA lit la capture, puis la candidature est générée à partir de ce texte
  await page.click('#nav-candidatures');
  await page.setInputFiles('#nouvelles-captures-fichier', capturePng);
  assert.equal(await page.locator('#nouvelles-captures-apercus .capture-vignette').count(), 1, 'vignette de la capture');
  const nCap = requetes.length;
  prochaine = (corps) => Array.isArray(corps.messages[0].content) ? reponseApi({ estOffre: true, texte: TEXTE_CAPTURE, raison: '' }) : reponseApi(Object.assign(generation(ids), { entreprise: 'GAMMA Logistique', poste: 'Magasinier cariste' }));
  await page.click('#btn-creer');
  await page.waitForSelector('#indicateur-page');
  const reqCap = requetes[nCap].corps.messages[0].content;
  assert.equal(reqCap.filter(b => b.type === 'image').length, 1, 'la capture part en image');
  assert.match(reqCap.find(b => b.type === 'text').text, /Recopie FIDÈLEMENT/);
  assert.match(requetes[nCap + 1].corps.messages[0].content, /GAMMA Logistique/, 'génération faite avec le texte lu sur la capture');
  assert.ok(!requetes[nCap + 1].corps.tools, "pas de lecture d'URL : le texte vient de la capture");
  const cCap = await page.evaluate(() => CEApp.donnees().candidatures[0]);
  assert.match(cCap.texteOffre, /CACES 1, 3 et 5/);
  assert.ok(cCap.offreDepuisCapture);
  assert.equal(cCap.entreprise, 'GAMMA Logistique');
  etape("Capture d'écran de l'annonce lue par l'IA, candidature générée OK");
  // b) Capture qui ne montre pas une annonce : message clair, rien d'inventé
  await page.click('#nav-candidatures');
  await page.setInputFiles('#nouvelles-captures-fichier', path.join(__dirname, 'fixtures/cv-photo.jpg'));
  prochaine = () => reponseApi({ estOffre: false, texte: '', raison: "c'est un CV, pas une offre" });
  await page.click('#btn-creer');
  await page.waitForSelector('.bandeau.erreur');
  assert.match(await page.textContent('.bandeau.erreur'), /ne semble pas montrer une annonce : c'est un CV/);
  assert.ok(await page.isVisible('#d-captures'), 'on peut ajouter une autre capture depuis la candidature');
  await page.setInputFiles('#d-captures-fichier', capturePng);
  prochaine = () => reponseApi({ estOffre: true, texte: TEXTE_CAPTURE, raison: '' });
  await page.click('#d-lire-captures');
  await page.waitForFunction(() => /GAMMA Logistique/.test((document.querySelector('#d-texte') || {}).value || ''));
  assert.ok(!(await page.$('.bandeau.erreur')), 'erreur effacée après une bonne capture');
  // c) Capture collée (Cmd+V) dans la case du texte
  await page.click('#nav-candidatures');
  const b64 = fs.readFileSync(capturePng).toString('base64');
  await page.evaluate((d) => {
    const octets = Uint8Array.from(atob(d), ch => ch.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([octets], 'image.png', { type: 'image/png' }));
    document.querySelector('#nouveau-texte').dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, b64);
  assert.equal(await page.locator('#nouvelles-captures-apercus .capture-vignette').count(), 1, 'capture collée ajoutée');
  await page.click('#nouvelles-captures-apercus .btn-croix');
  assert.equal(await page.locator('#nouvelles-captures-apercus .capture-vignette').count(), 0, 'capture retirée avec la croix');
  etape('Capture collée (Cmd+V) et retirée (×) OK ; capture sans annonce refusée proprement');
  // d) L'IA ne sait pas lire les images (erreur) : reconnaissance sur l'appareil à la place
  await page.setInputFiles('#nouvelles-captures-fichier', capturePng);
  const nOcr = requetes.length;
  prochaine = (corps) => Array.isArray(corps.messages[0].content)
    ? { status: 400, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'images non prises en charge' } }) }
    : reponseApi(Object.assign(generation(ids), { entreprise: 'GAMMA Logistique' }));
  await page.click('#btn-creer');
  await page.waitForSelector('#indicateur-page', { timeout: 120000 });
  const genOcr = requetes.slice(nOcr).find(r => typeof r.corps.messages[0].content === 'string').corps.messages[0].content;
  assert.match(genOcr, /GAMMA/i, 'texte reconnu sur l\'appareil envoyé pour la génération');
  assert.match(genOcr, /CACES/i);
  etape("IA sans lecture d'images : texte de la capture reconnu sur l'appareil, candidature générée OK");
  // e) Mode sans clé : capture reconnue sur l'appareil, puis copier-coller guidé
  await page.click('#nav-reglages');
  await page.check('#mode-manuel');
  await page.click('#nav-candidatures');
  await page.setInputFiles('#nouvelles-captures-fichier', capturePng);
  await page.click('#btn-creer');
  await page.waitForSelector('#manuel-prompt', { timeout: 120000 });
  const promptCap = await page.inputValue('#manuel-prompt');
  assert.match(promptCap, /Magasinier/i);
  assert.match(promptCap, /GAMMA/i);
  await page.fill('#manuel-reponse', JSON.stringify(Object.assign(generation(ids), { entreprise: 'GAMMA Logistique' })));
  await page.click('#manuel-valider');
  await page.waitForSelector('#indicateur-page');
  etape("Sans clé : capture reconnue sur l'appareil, demande prête à copier-coller OK");
  await page.click('#nav-reglages');
  await page.check('#mode-api');

  // Veille des nouvelles offres (version web : Adzuna + IA, filtres, note, apprentissage)
  await page.click('#nav-reglages');
  await page.fill('#adzuna-id', 'ID-TEST');
  await page.fill('#adzuna-cle', 'CLE-TEST');
  const appelsAdzuna = [];
  await page.route('https://api.adzuna.com/**', (route) => {
    appelsAdzuna.push(route.request().url());
    route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ results: [
      { redirect_url: 'https://www.adzuna.fr/land/ad/1111111111', title: 'Chargé de clientèle H/F', company: { display_name: 'OMEGA' }, location: { display_name: 'Lyon, Rhône' }, description: 'Relation client, Salesforce et Excel au quotidien. '.repeat(6), contract_type: 'permanent', salary_min: 26000, created: '2026-11-30T08:00:00Z' },
      { redirect_url: 'https://www.adzuna.fr/land/ad/2222222222', title: 'Conseiller clientèle', company: { display_name: 'PETITSALAIRE' }, location: { display_name: 'Lyon' }, description: 'Accueil. '.repeat(30), salary_min: 15000, created: '2026-11-30T08:00:00Z' }
    ] }) });
  });
  await page.click('#nav-veille');
  await page.click('#ajout-recherche');
  assert.match(await page.textContent('#r0-alerte-intitules'), /tous métiers confondus/, 'alerte intitulés vides : critères seuls');
  await page.fill('#r0-intitules', 'chargé de clientèle\nconseiller clientèle');
  await page.fill('#r0-exclure', 'alternance');
  await page.fill('#r0-salaire', '1800');
  prochaine = () => reponseApi({ offres: [
    { titre: 'Chargé de clientèle H/F', entreprise: 'OMEGA', lieu: 'Lyon', url: 'https://fr.indeed.com/viewjob?jk=abcdef123456', date: '' },
    { titre: 'Même offre, autre lien', entreprise: 'OMEGA', lieu: 'Lyon', url: 'https://fr.indeed.com/rc/clk?jk=abcdef123456', date: '' },
    { titre: 'Chargé de clientèle en alternance', entreprise: 'X', lieu: 'Lyon', url: 'https://www.linkedin.com/jobs/view/3900000009', date: '' },
    { titre: 'Page de recherche', entreprise: '', lieu: '', url: 'https://fr.indeed.com/jobs?q=x', date: '' },
    { titre: 'Conseiller clientèle', entreprise: 'SIGMA', lieu: 'Bron', url: 'https://candidat.francetravail.fr/offres/recherche/detail/199XYZ', date: '' }
  ] });
  const nv = requetes.length;
  await page.click('#veille-lancer');
  await page.waitForSelector('#veille-bilan');
  assert.equal(appelsAdzuna.length, 2, 'une requête Adzuna par intitulé');
  assert.match(appelsAdzuna[0], /app_id=ID-TEST&app_key=CLE-TEST.*what=charg%C3%A9%20de%20client%C3%A8le.*salary_min=21600/);
  const reqVeille = requetes[nv].corps;
  assert.ok(reqVeille.tools.find(t => t.type === 'web_search_20260209').allowed_domains.includes('indeed.fr'), 'recherche IA limitée aux sites choisis');
  await page.click('#filtre-toutes');
  const titres = await page.locator('#liste-offres .offre-trouvee b').allTextContents();
  assert.deepEqual(titres.sort(), ['Chargé de clientèle H/F', 'Conseiller clientèle'], 'salaire trop bas, alternance, page de recherche et doublons écartés : ' + titres.join(' | '));
  assert.match(await page.textContent('#liste-offres'), /Aussi sur Indeed/, 'même offre trouvée sur Adzuna et Indeed regroupée');
  assert.match(await page.textContent('#veille-bilan'), /écartée/);
  assert.match(await page.textContent('#resume-jour'), /Aujourd'hui : \d offre\(s\) pertinente\(s\)/);
  const notes = await page.locator('#liste-offres .note-offre').allTextContents();
  assert.ok(notes.every(n => /^\d+$/.test(n)), 'chaque offre a une note');
  await page.click('#filtre-pertinentes');
  await page.screenshot({ path: path.join(CAPTURES, '7-veille.png') });
  etape('Veille : Adzuna + IA, filtres (salaire, exclusion), doublons entre sites, note, résumé OK');

  // Ignorer avec raison → filtre proposé
  await page.click('#filtre-toutes');
  const sigma = page.locator('#liste-offres .offre-trouvee', { hasText: 'SIGMA' });
  await sigma.locator('text=Ignorer').click();
  await sigma.locator('text=Entreprise').click();
  await page.waitForSelector('#filtres-proposes');
  assert.match(await page.textContent('#filtres-proposes'), /SIGMA/);
  await page.click('#filtres-proposes >> text=Oui');
  assert.equal(await page.inputValue('#veille-noire'), 'SIGMA');
  etape('Ignorer avec raison → filtre proposé et ajouté OK');

  prochaine = () => reponseApi(Object.assign(generation(ids), { entreprise: 'OMEGA' }));
  await page.click('#liste-offres >> text=Préparer la candidature');
  await page.waitForSelector('#indicateur-page');
  assert.match(await page.textContent('h1'), /OMEGA/);
  const candOmega = await page.evaluate(() => CEApp.donnees().candidatures.find(c => c.entreprise === 'OMEGA'));
  assert.equal(candOmega.resultat.reference, '1111111111');
  assert.match(candOmega.resultat.lettre.objet, /^Réponse à l'annonce n° 1111111111 d'Adzuna concernant le poste de Chargée de clientèle$/);
  assert.match(await page.textContent('.reference-offre'), /Offre n° 1111111111 vue sur Adzuna/);
  const derniere = requetes[requetes.length - 1].corps.messages[0].content;
  assert.match(derniere, /Salesforce et Excel au quotidien/, "la description venue d'Adzuna sert directement à la candidature");
  // Relancer : rien de nouveau
  await page.click('#nav-veille');
  prochaine = () => reponseApi({ offres: [] });
  await page.click('#veille-lancer');
  await page.waitForFunction(() => !document.querySelector('#veille-progression') && document.querySelector('#veille-bilan'));
  assert.match(await page.textContent('#veille-bilan'), /— 0 nouvelle/);
  etape('Candidature depuis une offre + 2e passage sans doublon OK');

  // Croix × et « + Ajouter » partout dans le profil, avec « Annuler »
  await page.click('#nav-profil');
  const missions0 = () => page.evaluate(() => CEApp.donnees().profil.experiences[0].missions.slice());
  const nbAvant = (await missions0()).length;
  await page.click('#exp-missions-0-x-0');
  assert.equal((await missions0()).length, nbAvant - 1, 'mission supprimée');
  await page.click('.notif-action');
  assert.equal((await missions0()).length, nbAvant, 'Annuler remet la mission');
  await page.fill('#exp-missions-0-nouveau', 'Inventaire mensuel du stock');
  await page.press('#exp-missions-0-nouveau', 'Enter');
  assert.equal((await missions0()).slice(-1)[0], 'Inventaire mensuel du stock', 'mission ajoutée avec Entrée');
  await page.fill('#comp-logiciel-nouveau', 'SAP Business One');
  await page.click('#comp-logiciel-ajouter');
  assert.ok(await page.evaluate(() => CEApp.donnees().profil.competences.some(c => c.nom === 'SAP Business One' && c.categorie === 'logiciel')));
  const nComp = await page.evaluate(() => CEApp.donnees().profil.competences.length);
  await page.click('#comp-logiciel-x-0');
  assert.equal(await page.evaluate(() => CEApp.donnees().profil.competences.length), nComp - 1, 'compétence supprimée');
  await page.fill('#p-interets-nouveau', 'Randonnée');
  await page.click('#p-interets-ajouter');
  assert.ok(await page.evaluate(() => CEApp.donnees().profil.interets.includes('Randonnée')));
  const nExp = await page.evaluate(() => CEApp.donnees().profil.experiences.length);
  await page.click('#exp-x-' + (nExp - 1));
  assert.equal(await page.evaluate(() => CEApp.donnees().profil.experiences.length), nExp - 1, 'expérience supprimée sans confirmation');
  await page.click('.notif-action >> nth=-1');
  assert.equal(await page.evaluate(() => CEApp.donnees().profil.experiences.length), nExp, 'Annuler remet l\'expérience');
  await page.click('#p-nom ~ .btn-croix, label[for=p-nom] .btn-croix');
  assert.equal(await page.inputValue('#p-nom'), '');
  await page.click('.notif-action >> nth=-1');
  assert.equal(await page.evaluate(() => CEApp.donnees().profil.identite.nom), 'Martin', 'Annuler remet le nom');
  etape('Profil : croix × et « + Ajouter » sur missions, compétences, intérêts, expériences, champs ; Annuler OK');

  // Abréviations développées automatiquement, relecture des fautes, assistant
  await page.click('#nav-profil');
  await page.fill('#exp-debut-0', 'févr. 2021');
  await page.waitForTimeout(400);
  await page.reload();
  await page.waitForSelector('#nav-profil');
  await page.click('#nav-profil');
  assert.equal(await page.inputValue('#exp-debut-0'), 'février 2021');
  const accrocheAvant = await page.inputValue('#p-accroche');
  prochaine = () => reponseApi({ corrections: [
    { chemin: 'accroche', texte: accrocheAvant.replace('rigoureuse', 'très rigoureuse') },
    { chemin: 'experiences.0.missions.0', texte: 'Gestion de 999 comptes clients' }
  ] });
  await page.click('#btn-corriger');
  await page.waitForSelector('#appliquer-corrections');
  assert.equal(await page.locator('.liste-corrections li').count(), 1, 'la correction qui change un chiffre est écartée');
  await page.click('#appliquer-corrections');
  await page.waitForFunction(() => /très rigoureuse/.test(document.querySelector('#p-accroche').value));
  etape('Abréviations développées, relecture des fautes contrôlée OK');

  await page.click('#nav-candidatures');
  await page.locator('#liste-cand .cand', { hasText: 'ACME Services' }).locator('text=Ouvrir').click();
  await page.waitForSelector('#indicateur-page');
  const idExp = await page.evaluate(() => CEApp.donnees().candidatures.find(c => c.entreprise === 'ACME Services').resultat.cv.experiences[0].id);
  await page.click('#btn-assistant');
  await page.waitForSelector('#panneau-assistant');
  assert.match(await page.textContent('.assistant-contexte'), /ACME Services/);
  prochaine = () => reponseApi({ reponse: "Voici une lettre plus courte et une accroche plus percutante. J'ajoute aussi la compétence que tu m'as citée.", actions: [
    { type: 'lettre_corps', cible: '', valeur: 'Madame, Monsieur,\n\nLettre raccourcie par l\'assistant.\n\nCordialement.', liste: [] },
    { type: 'cv_accroche', cible: '', valeur: 'Six ans de relation client, prête à rejoindre ACME.', liste: [] },
    { type: 'cv_missions', cible: idExp, liste: ['Suivi de 120 comptes clients', 'Relances et devis'], valeur: '' },
    { type: 'profil_competence', cible: 'logiciel', valeur: 'SAP', liste: [] }
  ] });
  const nA = requetes.length;
  await page.fill('#message-assistant', "Raccourcis ma lettre. J'ai aussi utilisé SAP chez Rhône Distribution.");
  await page.click('#envoyer-assistant');
  await page.waitForSelector('.actions-ia');
  const promptA = requetes[nA].corps.messages[0].content;
  assert.match(promptA, /CONTEXTE \(JSON\)/);
  assert.match(promptA, /ACME Services/);
  assert.match(promptA, /J'ai aussi utilisé SAP/);
  assert.equal(await page.locator('.action-ia').count(), 4);
  await page.click('text=Tout appliquer');
  await page.waitForFunction(() => /Lettre raccourcie/.test(JSON.stringify(CEApp.donnees().candidatures)));
  const apres = await page.evaluate(() => { const D = CEApp.donnees(); const c = D.candidatures.find(x => x.entreprise === 'ACME Services'); return { accroche: c.resultat.cv.accroche, missions: c.resultat.cv.experiences[0].missions, sap: D.profil.competences.some(x => x.nom === 'SAP') }; });
  assert.match(apres.accroche, /prête à rejoindre ACME/);
  assert.deepEqual(apres.missions, ['Suivi de 120 comptes clients', 'Relances et devis']);
  assert.ok(apres.sap);
  await page.screenshot({ path: path.join(CAPTURES, '11-assistant.png') });
  await page.click('#panneau-assistant >> text=✕');
  etape('Assistant : contexte de la candidature, modifications proposées puis appliquées OK');

  // Autre IA : ChatGPT (OpenAI) avec liste des modèles, JSON, et garde-fou sur les liens
  const appelsOpenAI = [];
  await page.route('https://api.openai.com/**', async (route) => {
    const req = route.request();
    const h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: h });
    appelsOpenAI.push({ url: req.url(), corps: req.postData() ? JSON.parse(req.postData()) : null, entetes: await req.allHeaders() });
    if (/\/models$/.test(req.url())) return route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ data: [{ id: 'gpt-6.2-sol' }, { id: 'gpt-6.2-sol-mini' }, { id: 'text-embedding-4' }, { id: 'gpt-image-2' }] }) });
    route.fulfill({ status: 200, contentType: 'application/json', headers: h, body: JSON.stringify({ choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(Object.assign(generation(ids), { entreprise: 'ZETA', reference: 'ZT-2026-7' })) } }] }) });
  });
  await page.click('#nav-reglages');
  await page.check('#mode-api');
  await page.selectOption('#fournisseur', 'openai');
  await page.fill('#cle-autre', 'sk-openai-factice');
  await page.click('#charger-modeles');
  await page.waitForFunction(() => /Choisi : gpt-6\.2-sol$/.test(document.querySelector('#etat-autre').textContent));
  assert.deepEqual(await page.$$eval('#modele-autre option', os => os.map(o => o.value)), ['gpt-6.2-sol', 'gpt-6.2-sol-mini'], 'modèles non textuels écartés');
  await page.click('#nav-candidatures');
  await page.fill('#nouvelles-urls', '');
  await page.fill('#nouveau-texte', 'Offre ZETA : assistante commerciale à Lyon. Référence ZT-2026-7.');
  await page.click('#btn-creer');
  await page.waitForSelector('#indicateur-page');
  const appelChat = appelsOpenAI.find(a => /chat\/completions/.test(a.url));
  assert.equal(appelChat.corps.model, 'gpt-6.2-sol');
  assert.deepEqual(appelChat.corps.response_format, { type: 'json_object' });
  assert.equal(appelChat.entetes.authorization, 'Bearer sk-openai-factice');
  assert.match(appelChat.corps.messages[0].content, /Offre ZETA/);
  const candZeta = await page.evaluate(() => CEApp.donnees().candidatures.find(c => c.entreprise === 'ZETA'));
  assert.match(candZeta.resultat.lettre.objet, /^Réponse à l'annonce n° ZT-2026-7 concernant le poste de /);
  await page.click('#onglet-lettre');
  await page.fill('#l-objet', 'Objet modifié à la main');
  await page.fill('#l-corps', 'Madame, Monsieur,\n\nLettre modifiée à la main.\n\nCordialement.');
  await page.waitForFunction(() => /Lettre modifiée à la main/.test(document.querySelector('#apercu').textContent));
  assert.equal(await page.evaluate(() => CEApp.donnees().candidatures.find(c => c.entreprise === 'ZETA').resultat.lettre.objet), 'Objet modifié à la main');
  await page.click('#nav-candidatures');
  await page.fill('#nouveau-texte', '');
  await page.fill('#nouvelles-urls', 'https://fr.indeed.com/viewjob?jk=zzzz9999yyyy');
  await page.click('#btn-creer');
  await page.waitForSelector('.bandeau.erreur');
  assert.match(await page.textContent('.bandeau.erreur'), /ne peut pas ouvrir les liens.*colle le texte/);
  etape('ChatGPT : liste des modèles, génération JSON, objet avec référence, lettre modifiable, garde-fou liens OK');
  await page.click('#nav-reglages');
  await page.selectOption('#fournisseur', 'claude');

  // Thème sombre, graphique de la semaine, carte profil
  await page.click('#nav-reglages');
  await page.selectOption('#theme', 'sombre');
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'sombre');
  await page.click('#nav-accueil');
  assert.equal(await page.locator('#graphe-semaine .colonne-jour').count(), 7);
  await page.click('#carte-profil');
  assert.ok(await page.isVisible('#p-prenom'), 'la carte profil mène au profil');
  await page.click('#nav-reglages');
  await page.selectOption('#theme', 'clair');
  etape('Thème sombre, activité de la semaine, carte profil OK');

  // Persistance après rechargement
  await page.reload();
  await page.waitForSelector('#nav-suivi');
  await page.click('#nav-suivi');
  assert.match(await page.textContent('table.suivi'), /ACME Services/);
  etape('Données conservées après rechargement');

  // Affichage étroit
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#nav-accueil');
  await page.screenshot({ path: path.join(CAPTURES, '10-accueil-telephone.png') });
  await page.click('#nav-profil');
  const debord = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  assert.ok(debord <= 1, 'pas de défilement horizontal (' + debord + ')');
  await page.screenshot({ path: path.join(CAPTURES, '5-etroit.png') });

  assert.deepEqual(erreurs.filter(e => !/401|400|500|Failed to load resource/.test(e)), [], 'aucune erreur JavaScript');
  etape('Aucune erreur JavaScript');
  await navigateur.close();
  serveur.kill();
  console.log('\nTOUS LES TESTS NAVIGATEUR SONT PASSÉS');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
