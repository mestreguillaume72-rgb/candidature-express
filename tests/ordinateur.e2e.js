// Test du logiciel pour ordinateur (Electron), sous Linux avec écran virtuel.
// Lancement : cd desktop && npm install && cd .. && xvfb-run -a node tests/ordinateur.e2e.js
const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const assert = require('assert/strict');
const { spawn, execFileSync } = require('child_process');

const RACINE = path.resolve(__dirname, '..');
const BUREAU = path.join(RACINE, 'desktop');
const PORT = 8766;
const SITE = 'http://127.0.0.1:' + PORT + '/tests/fixtures/';

(async () => {
  execFileSync('node', ['preparer.js'], { cwd: BUREAU, stdio: 'ignore' });
  const serveur = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: RACINE, stdio: 'ignore' });
  process.on('exit', () => serveur.kill());
  await new Promise(r => setTimeout(r, 800));
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), 'ce-test-'));

  const appli = await electron.launch({
    executablePath: require(path.join(BUREAU, 'node_modules', 'electron')),
    args: [BUREAU, '--no-sandbox'],
    env: Object.assign({}, process.env, { CE_TEST_DOSSIER: dossier, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' })
  });
  const page = await appli.firstWindow();
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  await page.waitForSelector('#nav-profil');
  const etape = (t) => console.log('• ' + t);
  etape('Logiciel lancé (Electron ' + await appli.evaluate(() => process.versions.electron) + ')');
  assert.equal(await page.evaluate(() => typeof window.require), 'undefined', 'pas d\'accès Node dans l\'interface');

  // Lecture des offres par le logiciel
  const a = await page.evaluate((u) => window.CEDesktop.lireOffre(u), SITE + 'offre-jsonld.html');
  assert.equal(a.source, 'jobposting');
  assert.match(a.texte, /Intitulé : Chargé de clientèle H\/F/);
  assert.match(a.texte, /Entreprise : ACME Services/);
  assert.match(a.texte, /Suivi des commandes sous Salesforce/);
  etape('Offre lue via ses données structurées (JobPosting)');
  const b = await page.evaluate((u) => window.CEDesktop.lireOffre(u), SITE + 'offre-javascript.html');
  assert.match(b.texte, /BETA Transports/);
  etape('Offre affichée par JavaScript lue');
  const c = await page.evaluate((u) => window.CEDesktop.lireOffre(u), SITE + 'offre-bloquee.html');
  assert.equal(c.texte, '');
  assert.match(c.erreur, /anti-robot|connexion/);
  const d = await page.evaluate(() => window.CEDesktop.lireOffre('file:///etc/passwd'));
  assert.equal(d.texte, '');
  etape('Page bloquée et adresse non web refusées proprement');
  const e = await page.evaluate((u) => window.CEDesktop.lireOffre(u), SITE + 'offre-connexion.html');
  assert.ok(!e.erreur, 'un lien « Connectez-vous » ne veut pas dire page bloquée : ' + e.erreur);
  assert.match(e.texte, /CACES 1, 3 et 5/);
  etape('Offre avec « Connectez-vous pour postuler » lue (pas de faux blocage)');
  const capture = page.evaluate((u) => window.CEDesktop.capturerPage(u), SITE + 'offre-connexion.html');
  await appli.evaluate(async ({ BrowserWindow }) => {
    for (let i = 0; i < 50; i++) {
      const f = BrowserWindow.getAllWindows().find(w => /FERME cette fenêtre/.test(w.getTitle()));
      if (f && !f.webContents.isLoading() && /offre-connexion/.test(f.webContents.getURL())) { await new Promise(r => setTimeout(r, 300)); f.close(); return; }
      await new Promise(r => setTimeout(r, 200));
    }
    throw new Error('fenêtre de capture introuvable');
  });
  const cap = await capture;
  assert.match(cap.texte, /GAMMA Logistique/);
  assert.match(cap.adresse, /offre-connexion\.html$/);
  assert.equal(await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length), 1, 'fenêtre de capture fermée');
  etape('Capture de la page affichée à la fermeture de la fenêtre OK');

  // Profil minimal, mode sans clé
  await page.evaluate(() => {
    const D = CEApp.donnees();
    D.reglages.mode = 'manuel';
    D.profil.identite.prenom = 'Camille'; D.profil.identite.nom = 'Martin'; D.profil.identite.ville = 'Lyon';
    D.profil.experiences.push({ id: 'e1', poste: 'Assistante commerciale', entreprise: 'Rhône Distribution', lieu: 'Lyon', debut: '2021', fin: '', enCours: true, missions: ['Gestion de 120 comptes clients'] });
    D.profil.formations.push({ id: 'f1', diplome: 'BTS NRC', etablissement: 'Lycée X', lieu: 'Lyon', debut: '2016', fin: '2018', details: '' });
    CEApp.rendre();
  });
  await page.click('#nav-candidatures');
  await page.fill('#nouvelles-urls', SITE + 'offre-jsonld.html');
  await page.click('#btn-creer');
  await page.waitForSelector('#manuel-prompt');
  const prompt = await page.inputValue('#manuel-prompt');
  assert.match(prompt, /Suivi des commandes sous Salesforce/, "le texte lu par le logiciel est dans la demande");
  etape('Mode sans clé : l\'offre est lue par le logiciel puis mise dans la demande');
  await page.fill('#manuel-reponse', JSON.stringify({
    offreLue: true, erreurOffre: '', entreprise: 'ACME Services', poste: 'Chargé de clientèle', lieu: 'Lyon', titreCV: 'Chargée de clientèle', accroche: 'Six ans de relation client.',
    experiences: [{ id: 'e1', missions: ['Suivi de 120 comptes clients professionnels'] }], formations: ['f1'], competences: [], langues: [], certifications: [], projets: [], interets: [],
    lettre: { objet: 'Candidature au poste de Chargé de clientèle', corps: 'Madame, Monsieur,\n\nTexte.\n\nCordialement.' }, motsCles: [], competencesManquantes: [], suggestions: []
  }));
  await page.click('#manuel-valider');
  await page.waitForSelector('#indicateur-page.bon');


  await page.click('#cv-pdf');
  await page.waitForSelector('.notif.ok');
  const pdf = path.join(dossier, 'CV-Camille-Martin-ACME-Services.pdf');
  assert.ok(fs.existsSync(pdf), 'PDF enregistré');
  const contenu = fs.readFileSync(pdf, 'latin1');
  assert.ok(contenu.startsWith('%PDF'));
  assert.equal((contenu.match(/\/Type\s*\/Page[^s]/g) || []).length, 1, 'le PDF fait une seule page');
  etape('CV enregistré en PDF A4 d\'une page');

  await page.click('#cv-word');
  const word = path.join(dossier, 'CV-Camille-Martin-ACME-Services.docx');
  for (let i = 0; i < 50 && !fs.existsSync(word); i++) await new Promise(r => setTimeout(r, 100));
  assert.ok(fs.existsSync(word), 'Word enregistré');
  etape('CV enregistré en Word');

  await page.click('#onglet-lettre');
  await page.waitForSelector('#apercu .l-corps p');
  await page.click('#l-pdf');
  for (let i = 0; i < 50 && !fs.existsSync(path.join(dossier, 'Lettre-Camille-Martin-ACME-Services.pdf')); i++) await new Promise(r => setTimeout(r, 100));
  assert.ok(fs.existsSync(path.join(dossier, 'Lettre-Camille-Martin-ACME-Services.pdf')));
  etape('Lettre enregistrée en PDF');
  // Lettre signée : la signature est dans le PDF, qui tient toujours sur une page
  const fichierLettre = path.join(dossier, 'Lettre-Camille-Martin-ACME-Services.pdf');
  const sansSignature = fs.statSync(fichierLettre).size;
  fs.unlinkSync(fichierLettre);
  await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 200;
    const g = c.getContext('2d'); g.strokeStyle = '#1b2a6b'; g.lineWidth = 8; g.beginPath(); g.moveTo(20, 150); g.bezierCurveTo(150, 10, 300, 190, 580, 40); g.stroke();
    const D = CEApp.donnees(); D.profil.signature = CECore.normaliserSignature({ image: c.toDataURL('image/png'), source: 'dessin', largeur: 600, hauteur: 200 });
    CEApp.rendre();
  });
  await page.waitForSelector('#apercu .l-signature-img');
  await page.click('#l-pdf');
  for (let i = 0; i < 50 && !fs.existsSync(fichierLettre); i++) await new Promise(r => setTimeout(r, 100));
  const pdfSigne = fs.readFileSync(fichierLettre, 'latin1');
  assert.match(pdfSigne, /\/Subtype\s*\/Image/, 'image de la signature dans le PDF');
  assert.ok(fs.statSync(fichierLettre).size > sansSignature, 'PDF plus lourd avec la signature');
  assert.equal((pdfSigne.match(/\/Type\s*\/Page[^s]/g) || []).length, 1, 'lettre signée : une seule page');
  await page.evaluate(() => { CEApp.donnees().profil.signature = CECore.normaliserSignature(null); CEApp.rendre(); });
  etape('Lettre signée en PDF : signature incluse, une seule page');
  // PDF des modèles à décors (pseudo-éléments, dégradés, colonnes foncées) : une page, couleurs imprimées
  for (const id of ["g4","g7","g10","g6","executive","duo","elegant","ats"]) {
    await page.evaluate((id) => { const c = CEApp.donnees().candidatures.find(x => /ACME/.test(x.entreprise || '')); c.resultat.cv.modele = id; c.resultat.cv.perso = {}; CEApp.rendre(); }, id);
    await page.click('#onglet-cv');
    await page.waitForSelector('#apercu .page.modele-' + id);
    const fichierCV = path.join(dossier, 'CV-Camille-Martin-ACME-Services.pdf');
    if (fs.existsSync(fichierCV)) fs.unlinkSync(fichierCV);
    await page.click('#cv-pdf');
    for (let i = 0; i < 50 && !fs.existsSync(fichierCV); i++) await new Promise(r => setTimeout(r, 100));
    const pdfModele = fs.readFileSync(fichierCV, 'latin1');
    assert.equal((pdfModele.match(/\/Type\s*\/Page[^s]/g) || []).length, 1, 'modèle ' + id + ' : une seule page');
    assert.ok(pdfModele.length > 15000, 'modèle ' + id + ' : contenu imprimé');
  }
  await page.evaluate(() => { const c = CEApp.donnees().candidatures.find(x => /ACME/.test(x.entreprise || '')); c.resultat.cv.modele = 'classique'; CEApp.rendre(); });
  etape('PDF des modèles à décors (confettis, vagues, coins, dégradé, colonne foncée, duo, élégant, ATS) : une page chacun');

  // Veille : le logiciel lit lui-même une page de résultats (sans clé)
  await page.click('#nav-veille');
  await page.click('#ajout-recherche');
  await page.fill('#r0-intitules', '');
  await page.evaluate(() => { const v = CEApp.donnees().veille; v.recherches[0].sites = []; v.recherches[0].api = []; CEApp.rendre(); }); // pages de test uniquement (pas d'Internet ici)
  await page.fill('#r0-perso', SITE + 'resultats.html');
  await page.fill('#r0-exclure', 'alternance');
  await page.click('#veille-lancer');
  await page.waitForSelector('#veille-bilan', { timeout: 90000 });
  await page.click('#filtre-toutes');
  const titres = await page.locator('#liste-offres .offre-trouvee b').allTextContents();
  assert.deepEqual(titres.sort(), ['Assistant commercial H/F', 'Assistante ADV H/F', 'Chargé de clientèle B2B'].sort(), 'offres lues, alternance exclue, liens de navigation ignorés');
  await page.click('#veille-lancer');
  await page.waitForFunction(() => /0 nouvelle/.test((document.querySelector('#veille-bilan') || {}).textContent || ''), null, { timeout: 90000 });
  assert.equal(await page.locator('#liste-offres .offre-trouvee').count(), 3, 'aucun doublon au 2e passage');
  etape('Veille : page de résultats lue par le logiciel, pas de doublon au 2e passage');
  await page.click('#rapport-sites summary').catch(() => {});
  assert.match(await page.textContent('#rapport-sites'), /✓ 4 offre\(s\) vue\(s\) : 0 nouvelle\(s\), 1 écartée\(s\) par tes filtres, 3 déjà connue\(s\)/, 'rapport du 2e passage');

  // Site type Indeed (identifiants data-jk, liens « # ») + site qui bloque → rapport et « Débloquer »
  await page.fill('#r0-perso', SITE + 'resultats-indeed.html\n' + SITE + 'offre-bloquee.html');
  await page.click('#veille-lancer');
  await page.waitForFunction(() => !document.querySelector('#veille-progression') && document.querySelector('#rapport-sites'), null, { timeout: 120000 });
  const rapport = await page.textContent('#rapport-sites');
  assert.match(rapport, /✓ 2 offre\(s\) vue\(s\) : 2 nouvelle\(s\)/, 'offres Indeed reconnues par data-jk : ' + rapport);
  assert.match(rapport, /bloqué la lecture automatique/);
  const titresIndeed = await page.evaluate(() => CEApp.donnees().veille.offres.map(o => o.titre));
  assert.ok(titresIndeed.includes('Assistante commerciale sédentaire'), 'les « s » sont conservés : ' + titresIndeed.join(' | '));
  const nbFen = appli.windows().length;
  await page.click('[id^=debloquer-]');
  await page.waitForFunction((n) => true, nbFen);
  for (let i = 0; i < 20 && appli.windows().length <= nbFen; i++) await new Promise(r => setTimeout(r, 200));
  assert.equal(appli.windows().length, nbFen + 1, 'fenêtre « Débloquer » ouverte');
  await appli.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().filter(w => /Débloquer/.test(w.getTitle()) || w.getParentWindow()).forEach(w => w.close()); });
  await page.waitForSelector('.notif.ok');
  etape('Rapport par site : offres Indeed (data-jk) reconnues, site bloqué signalé, fenêtre « Débloquer » OK');

  // Copier-coller : menu Édition, collage clavier, bouton « Coller », copie depuis l'application
  const menu = await appli.evaluate(({ Menu }) => Menu.getApplicationMenu().items.map(i => i.label + ':' + (i.submenu ? i.submenu.items.map(x => x.label).join('|') : '')).join(' / '));
  assert.match(menu, /Édition:.*Copier\|Coller/, 'menu Édition présent : ' + menu);
  await appli.evaluate(({ clipboard }) => clipboard.writeText('https://exemple.fr/recherche-test'));
  await page.click('#site-perso-url');
  await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.paste());
  await page.waitForFunction(() => document.querySelector('#site-perso-url').value === 'https://exemple.fr/recherche-test');
  await page.fill('#site-perso-url', '');
  await appli.evaluate(({ clipboard }, u) => clipboard.writeText(u), SITE + 'resultats.html');
  await page.click('#site-perso-url ~ *, .ajout-site .coller');
  await page.waitForFunction((u) => document.querySelector('#site-perso-url').value === u, SITE + 'resultats.html');
  await page.fill('#site-perso-nom', 'Mon site test');
  await page.click('#site-perso-ajouter');
  await page.waitForSelector('#liste-sites');
  assert.match(await page.textContent('#liste-sites'), /Mon site test/);
  await page.evaluate(() => window.CEDesktop.copier('texte copié par l\'application'));
  assert.equal(await appli.evaluate(({ clipboard }) => clipboard.readText()), "texte copié par l'application");
  etape('Copier-coller : menu Édition, Cmd/Ctrl+V, bouton « Coller », copie OK ; site ajouté');

  // IA perso (compatible OpenAI) installée sur l'ordinateur, sans clé
  const http = require('http');
  const recues = [];
  const iaLocale = http.createServer((req, res) => {
    let corps = '';
    req.on('data', d => { corps += d; });
    req.on('end', () => {
      recues.push({ url: req.url, auth: req.headers.authorization || '', corps });
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'mon-ia-perso' }] }));
      const gen = { offreLue: true, erreurOffre: '', reference: '', entreprise: 'IA PERSO SA', poste: 'Assistante', lieu: 'Lyon', titreCV: 'Assistante', accroche: 'Accroche.', experiences: [{ id: 'e1', missions: ['Mission'] }], formations: ['f1'], competences: [], langues: [], certifications: [], projets: [], interets: [], lettre: { objet: 'Candidature', corps: 'Madame, Monsieur,\n\nTexte de mon IA.\n\nCordialement.' }, motsCles: [], competencesManquantes: [], suggestions: [] };
      res.end(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(gen) } }] }));
    });
  });
  await new Promise(r => iaLocale.listen(8767, '127.0.0.1', r));
  await page.click('#nav-reglages');
  await page.check('#mode-api');
  await page.selectOption('#fournisseur', 'autre');
  await page.fill('#base-autre', 'http://127.0.0.1:8767/v1');
  await page.click('#charger-modeles');
  await page.waitForFunction(() => /Choisi : mon-ia-perso/.test(document.querySelector('#etat-autre').textContent));
  await page.click('#nav-candidatures');
  await page.fill('#nouvelles-urls', '');
  await page.fill('#nouveau-texte', 'Offre IA PERSO : assistante à Lyon.');
  await page.click('#btn-creer');
  await page.waitForFunction(() => CEApp.donnees().candidatures.some(c => c.entreprise === 'IA PERSO SA' && c.resultat), null, { timeout: 30000 });
  const appel = recues.find(r => r.url === '/v1/chat/completions');
  assert.ok(appel && JSON.parse(appel.corps).model === 'mon-ia-perso', 'mon IA a été appelée');
  assert.equal(appel.auth, '', 'pas de clé envoyée quand il n\'y en a pas');
  iaLocale.close();
  etape('IA perso sur l\'ordinateur (compatible OpenAI, sans clé) : modèles chargés, CV et lettre générés');

  // Extrait de chaque offre limité à l'offre elle-même (pas de mélange avec les voisines)
  const lus = await page.evaluate((u) => window.CEDesktop.chercherOffres(u), SITE + 'resultats-liste.html');
  const parTitre = {};
  lus.liens.forEach(l => { parTitre[l.titre] = l.extrait; });
  assert.match(parTitre['Assistante commerciale'], /ACME/);
  assert.doesNotMatch(parTitre['Assistante commerciale'], /alternance|Stage|BETA/i, 'extrait propre : ' + parTitre['Assistante commerciale']);
  const vRes = await page.evaluate((liens) => { const v = CEVeille.defautVeille(); const r = Object.assign(CEVeille.nouvelleRecherche(), { exclure: 'alternance, stage', contrats: ['cdi'] }); return CEVeille.fusionnerOffres(v, liens.map(l => Object.assign({ source: 'site' }, l)), r, '2026-12-01', {}); }, lus.liens);
  assert.equal(vRes.nouvelles.length, 2, 'les 2 offres CDI sont gardées, alternance et stage écartés');
  etape('Extraits par offre : filtres appliqués offre par offre (bug de mélange corrigé)');

  // Lien externe : ne doit pas ouvrir de fenêtre dans le logiciel
  await page.click('#nav-candidatures');
  await page.locator('#liste-cand .cand', { hasText: 'ACME' }).locator('text=Ouvrir').click();
  await page.click("text=Voir l'offre");
  await new Promise(r => setTimeout(r, 500));
  assert.equal(appli.windows().length, 1, 'les liens externes partent dans le navigateur habituel');
  await page.screenshot({ path: path.join(__dirname, 'captures', '6-ordinateur.png') });

  // Contacter par mail : CV et lettre préparés en PDF dans le dossier d'envoi, messagerie ouverte
  await page.evaluate(() => { const D = CEApp.donnees(); D.reglages.mails = [{ id: 'm1', adresse: 'camille@orange.fr', client: 'defaut', signature: '' }]; D.reglages.mailParDefaut = 'm1'; CEApp.rendre(); });
  await page.click('#nav-candidatures');
  await page.locator('#liste-cand .cand', { hasText: 'ACME' }).locator('button:has-text("Postuler")').click();
  await page.waitForSelector('#mail-ouvrir');
  await page.fill('#mail-a', 'rh@acme-services.fr');
  await page.check('#mail-pj-cvWord');
  await page.click('#mail-ouvrir');
  const fichierMail = path.join(dossier, 'dernier-mail.json');
  for (let i = 0; i < 50 && !fs.existsSync(fichierMail); i++) await new Promise(r => setTimeout(r, 200));
  const mail = JSON.parse(fs.readFileSync(fichierMail, 'utf8'));
  assert.equal(mail.client, 'defaut');
  assert.equal(mail.a, 'rh@acme-services.fr');
  assert.match(mail.lien, /^mailto:rh@acme-services\.fr\?subject=/);
  assert.equal(mail.chemins.length, 3, 'CV PDF + lettre PDF + CV Word');
  assert.deepEqual(mail.chemins.map(c => path.basename(c)).sort(), ['CV-Camille-Martin-ACME-Services.docx', 'CV-Camille-Martin-ACME-Services.pdf', 'Lettre-Camille-Martin-ACME-Services.pdf']);
  for (const c of mail.chemins.filter(c => c.endsWith('.pdf'))) {
    const pdfMail = fs.readFileSync(c, 'latin1');
    assert.ok(pdfMail.startsWith('%PDF'));
    assert.equal((pdfMail.match(/\/Type\s*\/Page[^s]/g) || []).length, 1, path.basename(c) + ' : une seule page');
  }
  assert.ok(fs.readFileSync(mail.chemins.find(c => c.endsWith('.docx'))).slice(0, 2).toString() === 'PK', 'fichier Word valide');
  // Sécurité : fichiers hors du dossier d'envoi refusés, extensions contrôlées
  fs.unlinkSync(fichierMail);
  await page.evaluate(() => window.CEDesktop.ouvrirMail({ client: 'defaut', a: '', objet: 'x', corps: 'y', lien: 'mailto:?subject=x', chemins: ['/etc/passwd'] }));
  assert.deepEqual(JSON.parse(fs.readFileSync(fichierMail, 'utf8')).chemins, [], 'fichier hors du dossier refusé');
  await assert.rejects(page.evaluate(() => window.CEDesktop.fichierEnvoi('virus.sh', new Uint8Array([1, 2]), 'x')), /Type de fichier refusé/);
  assert.equal((await page.evaluate(() => window.CEDesktop.ouvrirMail({ client: 'defaut', a: 'pas une adresse', lien: 'mailto:' }))).ok, false);
  etape('Contacter par mail : CV et lettre en PDF (1 page) + Word préparés, messagerie ouverte ; fichiers étrangers refusés');
  // Tout dans un dossier (logiciel) : dossier au nom de la candidature avec PDF, Word et annonce
  await page.click('#onglet-cv');
  await page.click('#haut-dossier');
  const racineDossiers = path.join(dossier, 'candidatures');
  for (let i = 0; i < 60 && !(fs.existsSync(racineDossiers) && fs.readdirSync(racineDossiers).length && fs.readdirSync(path.join(racineDossiers, fs.readdirSync(racineDossiers)[0])).length >= 5); i++) await new Promise(r => setTimeout(r, 200));
  const nomDossier = fs.readdirSync(racineDossiers)[0];
  assert.match(nomDossier, /^ACME Services - .* - \d{4}-\d\d-\d\d$/);
  const fichiersDossier = fs.readdirSync(path.join(racineDossiers, nomDossier)).sort();
  assert.deepEqual(fichiersDossier, ['Annonce.txt', 'CV-Camille-Martin-ACME-Services.docx', 'CV-Camille-Martin-ACME-Services.pdf', 'Lettre-Camille-Martin-ACME-Services.docx', 'Lettre-Camille-Martin-ACME-Services.pdf']);
  assert.equal((fs.readFileSync(path.join(racineDossiers, nomDossier, 'CV-Camille-Martin-ACME-Services.pdf'), 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length, 1);
  // Sécurité : la page ne peut ni imposer un emplacement non choisi, ni ouvrir un fichier ou un dossier quelconque.
  const intrus = path.join(dossier, 'intrus');
  await page.evaluate((r) => window.CEDesktop.fichierEnvoi('x.txt', new Uint8Array([65]), 'piege', r), intrus);
  assert.ok(!fs.existsSync(intrus), 'emplacement non choisi refusé');
  assert.ok(fs.existsSync(path.join(racineDossiers, 'piege', 'x.txt')), 'fichier rangé dans le dossier par défaut');
  assert.equal(await page.evaluate((c) => window.CEDesktop.ouvrirDossier(c), path.join(racineDossiers, 'piege', 'x.txt')), false, 'un fichier ne s\'ouvre pas');
  assert.equal(await page.evaluate((c) => window.CEDesktop.ouvrirDossier(c), dossier), false, 'dossier hors des candidatures refusé');
  assert.equal(await page.evaluate((c) => window.CEDesktop.ouvrirDossier(c), path.join(racineDossiers, nomDossier)), true);
  // Dossier choisi par la personne (fenêtre « Choisir un dossier ») : accepté ensuite
  const choisi = await page.evaluate(() => window.CEDesktop.choisirDossier());
  await page.evaluate((r) => window.CEDesktop.fichierEnvoi('y.txt', new Uint8Array([66]), 'cand', r), choisi);
  assert.ok(fs.existsSync(path.join(choisi, 'cand', 'y.txt')), 'dossier choisi utilisé');
  await page.evaluate(() => { CEApp.donnees().reglages.dossierCandidatures = ''; });
  etape('« 📁 Tout dans un dossier » (logiciel) : dossier au nom de la candidature avec CV et lettre en PDF et Word + annonce');

  // Annonce en capture d'écran, sans clé : texte reconnu dans le logiciel (fichiers locaux, sans Internet)
  await page.evaluate(() => { CEApp.donnees().reglages.mode = 'manuel'; CEApp.rendre(); });
  await page.click('#nav-candidatures');
  await page.setInputFiles('#nouvelles-captures-fichier', path.join(__dirname, 'fixtures/capture-annonce.png'));
  await page.click('#btn-creer');
  await page.waitForSelector('#manuel-prompt', { timeout: 120000 });
  const promptCap = await page.inputValue('#manuel-prompt');
  assert.match(promptCap, /GAMMA/i, 'texte de la capture reconnu dans le logiciel');
  assert.match(promptCap, /CACES/i);
  await page.click('.modal button:has-text("Annuler")');
  await page.waitForSelector('#manuel-prompt', { state: 'detached' });
  etape("Annonce en capture d'écran : texte reconnu dans le logiciel (sans clé, sans Internet)");

  assert.deepEqual(erreurs, [], 'aucune erreur JavaScript');

  // Réouverture (Mac) : fenêtre fermée pendant qu'une fenêtre invisible de lecture existe, puis clic sur
  // l'icône du Dock (« activate ») ou nouveau lancement (« second-instance ») : la fenêtre revient.
  await appli.evaluate(({ BrowserWindow }) => { global.__cachee = new BrowserWindow({ show: false }); });
  const nouvelle = appli.waitForEvent('window');
  await appli.evaluate(({ BrowserWindow }) => { BrowserWindow.getAllWindows().find(w => w.isVisible()).close(); });
  await new Promise(r => setTimeout(r, 500));
  await appli.evaluate(({ app }) => { app.emit('activate'); });
  const page2 = await nouvelle;
  await page2.waitForSelector('#nav-profil', { timeout: 20000 });
  assert.ok(await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some(w => w.isVisible())), 'fenêtre principale revenue');
  assert.match(await page2.textContent('#tuile-profil, .hero'), /Camille|profil/i, 'données conservées');
  await appli.evaluate(({ app }) => { app.emit('second-instance'); });
  assert.equal(await appli.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().filter(w => w.isVisible()).length), 1, 'pas de deuxième fenêtre');
  await appli.evaluate(() => { global.__cachee.destroy(); });
  etape('Réouverture après fermeture (Dock / nouveau lancement) : la fenêtre revient avec les données, sans doublon');
  await appli.close();
  serveur.kill();
  console.log('\nTOUS LES TESTS DU LOGICIEL SONT PASSÉS');
})().catch(e => { console.error('ÉCHEC :', e); process.exit(1); });
