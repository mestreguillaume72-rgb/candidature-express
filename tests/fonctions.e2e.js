// Nouvelles fonctions : explications « ? », lieu vérifié (base des communes), profils de recherche,
// arrêt d'une recherche, test des sites, contact de l'employeur, mail, téléchargements.
// Lancement : node tests/fonctions.e2e.js
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert/strict');
const { spawn } = require('child_process');

const RACINE = path.resolve(__dirname, '..');
const PORT = 8767;
const URL_APP = 'http://127.0.0.1:' + PORT + '/index.html';
const etape = (t) => console.log('• ' + t);

// Faux logiciel : chaque site renvoie 3 pages de 4 offres (villes variées), lecture lente pour tester l'arrêt.
const FAUX_LOGICIEL = () => {
  window.__lues = [];
  window.__lent = 0;
  const VILLES = ['Limoges (87)', 'Panazol - 87', 'Bordeaux (33)', 'Agent polyvalent'];
  window.CEDesktop = {
    plateforme: 'linux',
    http: async () => ({ status: 500, body: '' }),
    demarrageAuto: async (v) => !!v,
    chercherOffres: async (url) => {
      window.__lues.push(url);
      if (window.__lent) await new Promise(r => setTimeout(r, window.__lent));
      const u = new URL(url);
      if (u.hostname !== 'fr.indeed.com') return { liens: [] };
      const n = Number(u.searchParams.get('start') || 0) / 10;
      if (n >= 3) return { adresse: url, liens: [] };
      return { adresse: url, titrePage: 'Indeed', liens: VILLES.map((v, i) => ({ url: 'https://fr.indeed.com/viewjob?jk=' + (n * 10 + i + 0x100000).toString(16).padStart(12, '0'), titre: 'Vendeur conseil H/F', extrait: 'Magasin Sport — ' + v + ' — CDI' })) };
    }
  };
};

(async () => {
  const serveur = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: RACINE, stdio: 'ignore' });
  process.on('exit', () => serveur.kill());
  await new Promise(r => setTimeout(r, 800));
  const navigateur = await chromium.launch();
  const erreurs = [];

  // ---------- 1) Logiciel simulé : recherche, lieu, profils, arrêt, test des sites ----------
  {
    const page = await navigateur.newPage({ viewport: { width: 1280, height: 900 } });
    page.on('pageerror', e => erreurs.push(e.message));
    await page.addInitScript(FAUX_LOGICIEL);
    await page.goto(URL_APP);
    await page.waitForSelector('#nav-veille');
    await page.evaluate(() => { const D = CEApp.donnees(); D.veille.auto = false; D.veille.seuil = 0; CEApp.rendre(); });
    await page.click('#nav-veille');
    await page.click('#ajout-recherche');

    // Explication « ? »
    const bulle = page.locator('#veille-lancer ~ .aide .aide-texte');
    assert.ok(await bulle.isHidden(), 'explication cachée au départ');
    await page.click('#veille-lancer ~ .aide .aide-btn');
    assert.ok(await bulle.isVisible(), 'explication affichée au clic');
    assert.match(await bulle.textContent(), /Arrêter la recherche/);
    await page.click('#veille-lancer ~ .aide .aide-btn');
    assert.ok(await bulle.isHidden());
    assert.ok(await page.locator('.aide-btn').count() >= 20, 'explications présentes partout : ' + await page.locator('.aide-btn').count());
    etape('Explications « ? » : affichées et cachées au clic, présentes sur les réglages importants');

    // Ville vérifiée
    await page.fill('#r0-intitules', 'vendeur');
    await page.fill('#r0-lieu', 'Limogs');
    assert.match(await page.textContent('#r0-ville-verif'), /Ville non reconnue/);
    await page.fill('#r0-lieu', 'Limoges');
    assert.match(await page.textContent('#r0-ville-verif'), /✓ Limoges \(87\) reconnue — offres à 25 km au plus/);
    await page.selectOption('#r0-rayon', '20');
    assert.match(await page.textContent('#r0-ville-verif'), /20 km au plus/);
    assert.ok((await page.locator('#r0-rayon option').allTextContents()).includes('Uniquement cette ville'));
    await page.evaluate(() => { CEApp.donnees().veille.recherches[0].sites = ['indeed']; CEApp.donnees().veille.recherches[0].api = []; CEApp.rendre(); });
    etape('Ville vérifiée pendant la saisie (base des communes), rayon au choix');

    // Recherche complète : offres hors rayon écartées
    await page.click('#veille-lancer');
    await page.waitForFunction(() => !document.querySelector('#veille-progression') && document.querySelector('#rapport-sites'), null, { timeout: 60000 });
    const offres = await page.evaluate(() => CEApp.donnees().veille.offres.map(o => ({ ville: o.geo && o.geo.ville, statut: o.geo && o.geo.statut })));
    assert.equal(offres.length, 9, '3 pages × (Limoges + Panazol + sans ville) ; Bordeaux écarté : ' + JSON.stringify(offres));
    assert.ok(!offres.some(o => o.ville === 'Bordeaux'), 'Bordeaux (220 km) écarté');
    assert.equal(offres.filter(o => o.statut === 'inconnu').length, 3, 'offres sans ville : gardées, « lieu à vérifier »');
    await page.click('#filtre-toutes');
    const badges = await page.locator('.badge-lieu').allTextContents();
    assert.ok(badges.some(b => /📍 Limoges — ta ville/.test(b)), badges.join(' | '));
    assert.ok(badges.some(b => /📍 Panazol — 5 km de ta ville/.test(b)), badges.join(' | '));
    assert.ok(badges.some(b => /Lieu à vérifier/.test(b)));
    await page.click('#rapport-sites summary').catch(() => {});
    assert.match(await page.textContent('#rapport-sites'), /3 écartée\(s\) par tes filtres/);
    etape('Recherche : villes placées sur la carte, offres hors rayon écartées, distance affichée');

    // Ville non reconnue cachée sur demande
    await page.evaluate(() => { const D = CEApp.donnees(); D.veille.offres = []; D.veille.derniereRecherche = ''; D.veille.recherches[0].lieuStrict = true; CEApp.rendre(); });
    await page.click('#veille-lancer');
    await page.waitForFunction(() => !document.querySelector('#veille-progression'), null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => CEApp.donnees().veille.offres.length), 6, 'case cochée : offres sans ville cachées');
    etape('« Cacher les offres dont la ville n\'est pas reconnue » OK');

    // Arrêter la recherche
    await page.evaluate(() => { const D = CEApp.donnees(); D.veille.offres = []; D.veille.recherches[0].lieuStrict = false; window.__lues = []; window.__lent = 700; CEApp.rendre(); });
    await page.click('#veille-lancer');
    await page.waitForSelector('#veille-arreter');
    await page.waitForFunction(() => window.__lues.length >= 1);
    await page.click('#veille-arreter');
    await page.waitForFunction(() => !document.querySelector('#veille-progression'), null, { timeout: 30000 });
    const lues = await page.evaluate(() => window.__lues.length);
    assert.ok(lues <= 2, 'arrêt après la page en cours (' + lues + ' page(s) lue(s) sur 4)');
    assert.match(await page.textContent('#notifs'), /Recherche arrêtée\. \d+ nouvelle\(s\) offre\(s\) gardée\(s\)/);
    assert.ok(await page.evaluate(() => CEApp.donnees().veille.offres.length) >= 1, 'offres déjà trouvées gardées');
    assert.match(await page.textContent('#veille-bilan'), /Recherche arrêtée avant la fin/);
    await page.evaluate(() => { window.__lent = 0; });
    etape('« Arrêter la recherche » : arrêt propre, offres déjà trouvées gardées');

    // Profils de recherche : enregistrer, supprimer la recherche, réutiliser, supprimer le profil (+ annuler)
    await page.fill('#r0-intitules', 'vendeur conseil');
    await page.click('#r0-enregistrer-profil');
    assert.match(await page.textContent('#liste-profils'), /vendeur conseil · Limoges \+ 20 km/);
    await page.click('#r0-supprimer');
    assert.equal(await page.evaluate(() => CEApp.donnees().veille.recherches.length), 0, 'recherche supprimée');
    assert.equal(await page.locator('#liste-profils li').count(), 1, 'le profil reste enregistré');
    await page.click('#profil-utiliser-0');
    assert.equal(await page.inputValue('#r0-lieu'), 'Limoges', 'recherche recréée depuis le profil');
    assert.equal(await page.inputValue('#r0-intitules'), 'vendeur conseil');
    await page.click('#profil-supprimer-0');
    assert.equal(await page.locator('#liste-profils li').count(), 0);
    await page.click('.notif-action');
    assert.equal(await page.locator('#liste-profils li').count(), 1, 'suppression annulée');
    await page.reload();
    await page.waitForSelector('#nav-veille');
    await page.click('#nav-veille');
    assert.equal(await page.locator('#liste-profils li').count(), 1, 'profil conservé après rechargement');
    etape('Profils de recherche : enregistrer, supprimer la recherche, réutiliser, supprimer (+ annuler), conservés');

    // Test des sites
    await page.click('#diagnostic-sites summary');
    await page.click('#diagnostic-lancer');
    await page.waitForSelector('#diagnostic-tableau', { timeout: 60000 });
    await page.waitForFunction(() => !document.querySelector('#diagnostic-etat'), null, { timeout: 60000 });
    const lignes = await page.locator('#diagnostic-tableau tbody tr').allTextContents();
    assert.equal(lignes.length, 7, 'un test par site connu');
    const cellules = await page.locator('#diagnostic-tableau tbody tr').first().locator('td').allTextContents();
    assert.deepEqual(cellules.slice(1), ['✓ lue', '4', '3 / 4', '2', '1 (écartées)'], cellules.join(' | '));
    assert.ok(lignes.filter(l => /aucune offre reconnue/.test(l)).length === 6);
    etape('« Tester les sites » : tableau site par site (lecture, offres, villes, rayon)');

    // Sélection multiple, nettoyage, vidage, mémoire
    await page.evaluate(() => {
      const D = CEApp.donnees(), v = D.veille, r = v.recherches[0];
      v.offres = []; v.memoire = {}; v.seuil = 0;
      const lot = Array.from({ length: 8 }, (_, i) => ({ url: 'https://fr.indeed.com/viewjob?jk=' + (0x200000 + i).toString(16).padStart(12, '0'), titre: 'Vendeur ' + 'ABCDEFGH'[i], entreprise: ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'][i], extrait: 'Limoges (87)' }));
      CEVeille.fusionnerOffres(v, lot, r, CECore.todayISO(), {});
      v.offres.push(Object.assign({}, v.offres[0], { id: 'vieille-lyon', cle: 'vieille-lyon', empreinte: 'x1', titre: 'Chef de secteur (ancienne)', extrait: 'Chef de secteur - Lyon 01 - 69', statut: 'nouvelle' }));
      CEApp.rendre();
    });
    await page.click('#filtre-toutes');
    assert.equal(await page.locator('.choix-offre').count(), 9);
    assert.ok(await page.isHidden('#selection-actions'), 'actions cachées sans sélection');
    await page.locator('.choix-offre').nth(0).check();
    await page.locator('.choix-offre').nth(1).check();
    assert.equal(await page.textContent('#selection-nombre'), '2 offre(s) sélectionnée(s)');
    await page.click('#selection-ignorer');
    assert.equal(await page.evaluate(() => CEApp.donnees().veille.offres.filter(o => o.statut === 'ignoree').length), 2);
    await page.check('#selection-tout');
    assert.match(await page.textContent('#selection-nombre'), /^7 offre/);
    await page.click('#selection-vues');
    assert.equal(await page.evaluate(() => CEApp.donnees().veille.offres.filter(o => o.statut === 'nouvelle').length), 0);
    etape('Sélection multiple : cocher, tout sélectionner, ignorer et marquer comme vues en une fois');
    await page.click('#offres-nettoyer');
    assert.match(await page.textContent('#notifs'), /1 offre\(s\) retirée\(s\)/);
    assert.equal(await page.evaluate(() => CEApp.donnees().veille.offres.some(o => o.id === 'vieille-lyon')), false, 'ancienne offre de Lyon retirée');
    await page.click('#offres-vider');
    await page.click('#offres-vider');
    assert.equal(await page.evaluate(() => CEApp.donnees().veille.offres.length), 0);
    const revient = await page.evaluate(() => {
      const v = CEApp.donnees().veille;
      const lot = Array.from({ length: 8 }, (_, i) => ({ url: 'https://fr.indeed.com/viewjob?jk=' + (0x200000 + i).toString(16).padStart(12, '0'), titre: 'Vendeur ' + 'ABCDEFGH'[i], entreprise: ['Alpha', 'Bravo', 'Charlie', 'Delta', 'Echo', 'Foxtrot', 'Golf', 'Hotel'][i], extrait: 'Limoges (87)' }));
      return CEVeille.fusionnerOffres(v, lot, v.recherches[0], CECore.todayISO(), {}).nouvelles.length;
    });
    assert.equal(revient, 0, 'offres vidées : elles ne reviennent pas à la recherche suivante');
    etape('« Nettoyer avec mes critères » et « Vider toute la liste » : les anciennes offres ne reviennent plus');
    await page.close();
  }

  // ---------- 2) Version en ligne : contact de l'employeur, mail, téléchargements ----------
  {
    const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => erreurs.push(e.message));
    await page.addInitScript(() => { window.__ouvert = []; window.open = (u) => { window.__ouvert.push(u); return null; }; });
    await page.goto(URL_APP);
    await page.waitForSelector('#nav-profil');
    await page.evaluate(() => {
      const D = CEApp.donnees();
      D.reglages.mode = 'manuel';
      D.profil = CECore.normalizeProfil({ identite: { prenom: 'Camille', nom: 'Martin', telephone: '06 00 00 00 00', email: 'camille.martin@exemple.fr', ville: 'Limoges' }, experiences: [{ poste: 'Vendeuse', entreprise: 'Maison & Déco', debut: '2018', fin: '2021', missions: ['Conseil client'] }], formations: [{ diplome: 'BTS NRC', etablissement: 'Lycée X', fin: '2018' }] }, true);
      const texte = "Magasinier cariste H/F — GAMMA Logistique, Limoges. Offre n° 199ABCD. Envoyez votre CV et votre lettre de motivation à recrutement@gamma-logistique.fr avant le 15 décembre. Contact : Mme Durand, 05 55 12 34 56. Candidature aussi possible via noreply@hellowork.com.";
      const c = { id: 'cand-test', url: 'https://candidat.francetravail.fr/offres/recherche/detail/199ABCD', texteOffre: texte, pointsForts: '', entreprise: '', poste: '', lieu: '', creeLe: CECore.todayISO(), statut: 'brouillon', dateEnvoi: '', dateRelance: '', notes: '', erreur: '' };
      const ia = { offreLue: true, erreurOffre: '', entreprise: 'GAMMA Logistique', poste: 'Magasinier cariste', lieu: 'Limoges', reference: '199ABCD', titreCV: 'Magasinier', accroche: '', experiences: [{ id: D.profil.experiences[0].id, missions: ['Conseil client'] }], formations: [D.profil.formations[0].id], competences: [], langues: [], certifications: [], projets: [], interets: [],
        lettre: { objet: '', corps: 'Madame, Monsieur,\n\nJe suis motivée.\n\nCordialement.' }, motsCles: [], competencesManquantes: [], suggestions: [],
        contact: { email: 'recrutement@gamma-logistique.fr', nom: 'Mme Durand', telephone: '', commentPostuler: 'Envoyez votre CV et votre lettre de motivation avant le 15 décembre.', lienCandidature: '' } };
      c.resultat = CECore.applyGeneration(D.profil, ia, c);
      c.entreprise = 'GAMMA Logistique'; c.poste = 'Magasinier cariste'; c.statut = 'prete';
      D.candidatures.unshift(c);
      CEApp.rendre();
    });
    // Adresse mail Gmail dans Réglages
    await page.click('#nav-reglages');
    await page.fill('#mail-nouvelle', 'camille.martin@gmail.com');
    assert.equal(await page.inputValue('#mail-nouveau-client'), 'gmail', 'Gmail proposé automatiquement');
    await page.click('#mail-ajouter');
    assert.match(await page.textContent('#liste-mails'), /camille\.martin@gmail\.com — par défaut/);
    etape('Réglages : adresse mail ajoutée (Gmail reconnu), par défaut');

    // Candidature → Postuler
    await page.click('#nav-candidatures');
    await page.locator('#liste-cand .cand', { hasText: 'GAMMA' }).locator('button:has-text("Postuler")').click();
    await page.waitForSelector('#comment-postuler');
    const comment = await page.textContent('#comment-postuler');
    assert.match(comment, /recrutement@gamma-logistique\.fr/);
    assert.match(comment, /avant le 15 décembre/);
    assert.match(comment, /Mme Durand/);
    assert.match(comment, /05 55 12 34 56|0555123456/);
    assert.doesNotMatch(comment, /noreply@hellowork/, 'adresse du site ignorée');
    assert.equal(await page.getAttribute('#ouvrir-offre', 'href'), 'https://candidat.francetravail.fr/offres/recherche/detail/199ABCD');
    assert.equal(await page.inputValue('#mail-a'), 'recrutement@gamma-logistique.fr', 'destinataire prérempli');
    assert.match(await page.inputValue('#mail-objet'), /Réponse à l'annonce n° 199ABCD/);
    const corps = await page.inputValue('#mail-corps');
    assert.match(corps, /^Bonjour Mme Durand,/);
    assert.match(corps, /ci-joint mon CV et ma lettre/);
    assert.match(corps, /Camille Martin\n06 00 00 00 00/);
    etape("Postuler : contact de l'employeur lu dans l'annonce (mail, nom, téléphone, consigne), bouton vers l'annonce");

    // Ouvrir le mail (Gmail) : fichiers téléchargés + composition ouverte
    const telechargements = [];
    page.on('download', d => telechargements.push(d.suggestedFilename()));
    await page.click('#mail-ouvrir');
    await page.waitForFunction(() => window.__ouvert.length === 1);
    const lien = await page.evaluate(() => window.__ouvert[0]);
    assert.match(lien, /^https:\/\/mail\.google\.com\/mail\/\?view=cm&fs=1&to=recrutement%40gamma-logistique\.fr&su=R%C3%A9ponse/);
    assert.match(lien, /&authuser=camille\.martin%40gmail\.com$/);
    await page.waitForFunction(() => true);
    await new Promise(r => setTimeout(r, 500));
    assert.deepEqual(telechargements.sort(), ['CV-Camille-Martin-GAMMA-Logistique.docx', 'Lettre-Camille-Martin-GAMMA-Logistique.docx'], telechargements.join(', '));
    assert.match(await page.textContent('#notifs'), /ajoute-les en pièces jointes/);
    etape('Contacter par mail (version en ligne) : Gmail du bon compte ouvert, CV et lettre téléchargés');

    // Lettre dans le message
    await page.click('#mail-lettre');
    assert.match(await page.inputValue('#mail-corps'), /^Madame, Monsieur,\n\nJe suis motivée/);
    await page.click('#mail-court');
    assert.match(await page.inputValue('#mail-corps'), /^Bonjour Mme Durand/);

    // Téléchargements depuis les onglets
    telechargements.length = 0;
    await page.click('#onglet-cv');
    await page.click('#haut-cv-word');
    await page.click('#haut-l-word');
    await new Promise(r => setTimeout(r, 500));
    assert.deepEqual(telechargements.sort(), ['CV-Camille-Martin-GAMMA-Logistique.docx', 'Lettre-Camille-Martin-GAMMA-Logistique.docx']);
    assert.ok(await page.isVisible('#haut-cv-pdf') && await page.isVisible('#haut-l-pdf'));
    etape('Télécharger CV et lettre (PDF ou Word) depuis chaque onglet');
    // Tout dans un dossier (version en ligne) : un .zip au nom de la candidature
    const zipAttendu = page.waitForEvent('download');
    await page.click('#haut-dossier');
    const zip = await zipAttendu;
    assert.match(zip.suggestedFilename(), /^GAMMA Logistique - Magasinier cariste - \d{4}-\d\d-\d\d\.zip$/);
    const octetsZip = require('fs').readFileSync(await zip.path());
    assert.equal(octetsZip.slice(0, 4).toString('hex'), '504b0304', 'fichier zip valide');
    const contenuZip = octetsZip.toString('latin1');
    for (const f of ['CV-Camille-Martin-GAMMA-Logistique.docx', 'Lettre-Camille-Martin-GAMMA-Logistique.docx', 'Annonce.txt']) assert.ok(contenuZip.includes('/' + f), 'zip : ' + f);
    assert.ok(contenuZip.includes('recrutement@gamma-logistique.fr'), "texte de l'annonce dans le dossier");
    // Le zip est lisible : on vérifie les sommes de contrôle avec Python
    const tmpZip = require('path').join(require('os').tmpdir(), 'ce-test.zip'); require('fs').writeFileSync(tmpZip, octetsZip);
    const verif = require('child_process').execFileSync('python3', ['-I', '-c', 'import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);print(z.testzip() or "ok", len(z.namelist()))', tmpZip]).toString().trim();
    assert.equal(verif, 'ok 3', 'zip ouvert et vérifié : ' + verif);
    etape('« 📁 Tout dans un dossier » (en ligne) : un .zip au nom de la candidature, CV + lettre + annonce, archive valide');

    // Sans adresse dans l'annonce : explication + lien vers l'annonce
    await page.evaluate(() => { const c = CEApp.donnees().candidatures[0]; c.resultat.contact = CECore.fusionnerContact({}, 'Pas de contact.'); delete c.mail; CEApp.rendre(); });
    await page.click('#onglet-envoi');
    assert.match(await page.textContent('#comment-postuler'), /Pas d'adresse mail dans l'annonce : postule sur le site/);
    assert.equal(await page.inputValue('#mail-a'), '');
    etape("Sans adresse dans l'annonce : explication claire et bouton vers l'annonce");
    // Lien enregistré = page de recherche France Travail : lien direct reconstruit grâce au numéro
    await page.evaluate(() => { const c = CEApp.donnees().candidatures[0]; c.url = 'https://candidat.francetravail.fr/offres/recherche?motsCles=magasinier&lieux=87085'; CEApp.rendre(); });
    await page.click('#onglet-cv'); await page.click('#onglet-envoi');
    assert.equal(await page.getAttribute('#ouvrir-offre', 'href'), 'https://candidat.francetravail.fr/offres/recherche/detail/199ABCD', 'lien direct vers l’annonce');
    assert.equal(await page.getAttribute('#voir-offre', 'href'), 'https://candidat.francetravail.fr/offres/recherche/detail/199ABCD');
    // Sans numéro : avertissement + recherche de l'annonce
    await page.evaluate(() => { const c = CEApp.donnees().candidatures[0]; c.resultat.reference = ''; c.texteOffre = 'Magasinier, pas de numéro.'; CEApp.rendre(); });
    await page.click('#onglet-cv'); await page.click('#onglet-envoi');
    assert.match(await page.textContent('#lien-douteux'), /page de recherche du site/);
    assert.match(await page.getAttribute('#chercher-annonce', 'href'), /^https:\/\/www\.google\.com\/search\?q=Magasinier%20cariste%20GAMMA%20Logistique%20site%3Acandidat\.francetravail\.fr$/);
    etape("Lien vers une page de recherche : lien direct reconstruit, sinon avertissement et « Chercher l'annonce »");
    await ctx.close();
  }

  // ---------- 3) Signature : dessin, écriture prête, photo ; dans la lettre PDF et Word ----------
  {
    const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => erreurs.push(e.message));
    await page.goto(URL_APP);
    await page.waitForSelector('#nav-profil');
    await page.evaluate(() => {
      const D = CEApp.donnees(); D.reglages.mode = 'manuel';
      D.profil = CECore.normalizeProfil({ identite: { prenom: 'Camille', nom: 'Martin', ville: 'Limoges' }, experiences: [{ poste: 'Vendeuse', entreprise: 'Maison', debut: '2018', missions: ['Conseil'] }] }, true);
      const c = { id: 'c-sig', url: '', texteOffre: 'x', creeLe: CECore.todayISO(), statut: 'prete', entreprise: 'GAMMA', poste: 'Magasinier' };
      c.resultat = CECore.applyGeneration(D.profil, { offreLue: true, entreprise: 'GAMMA', poste: 'Magasinier', experiences: [], lettre: { objet: 'Candidature', corps: 'Madame, Monsieur,\n\nTexte.\n\nCordialement.' } }, c);
      D.candidatures = [c];
      CEApp.rendre();
    });
    await page.click('#nav-profil');
    await page.waitForSelector('#pad-signature');
    // Dessin à la souris
    await page.locator('#pad-signature').scrollIntoViewIfNeeded();
    await page.waitForTimeout(600);
    const pad = await page.locator('#pad-signature').boundingBox();
    await page.mouse.move(pad.x + 60, pad.y + pad.height * 0.6);
    await page.mouse.down();
    for (let i = 1; i <= 30; i++) await page.mouse.move(pad.x + 60 + i * 12, pad.y + pad.height * (0.6 - 0.25 * Math.sin(i / 3)));
    await page.mouse.up();
    await page.click('#sig-enregistrer');
    const sig1 = await page.evaluate(() => CEApp.donnees().profil.signature);
    assert.equal(sig1.source, 'dessin');
    assert.match(sig1.image, /^data:image\/png;base64,/);
    assert.ok(sig1.largeur > 100 && sig1.hauteur > 20, 'signature recadrée : ' + sig1.largeur + '×' + sig1.hauteur);
    assert.ok(await page.isVisible('#signature-actuelle'));
    etape('Signature dessinée à la main : enregistrée, recadrée');
    // Écriture prête
    await page.click('#sig-mode-texte');
    await page.fill('#sig-texte', 'Camille Martin');
    assert.equal(await page.locator('.police-signature').count(), 4);
    await page.click('#sig-police-great-vibes');
    await page.waitForFunction(() => CEApp.donnees().profil.signature.source === 'texte');
    const sig2 = await page.evaluate(() => CEApp.donnees().profil.signature);
    assert.equal(sig2.police, 'great-vibes');
    assert.equal(sig2.texte, 'Camille Martin');
    assert.ok(sig2.largeur > sig2.hauteur * 2, 'nom écrit en longueur');
    etape('Signature « écriture prête » : nom écrit dans une police manuscrite');
    // Photo d'une signature sur papier blanc
    const png = await page.evaluate(() => {
      const c = document.createElement('canvas'); c.width = 800; c.height = 300;
      const g = c.getContext('2d'); g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 800, 300);
      g.strokeStyle = '#222'; g.lineWidth = 6; g.beginPath(); g.moveTo(120, 200); g.bezierCurveTo(250, 40, 380, 260, 520, 90); g.lineTo(650, 180); g.stroke();
      return c.toDataURL('image/png').split(',')[1];
    });
    await page.click('#sig-mode-photo');
    await page.setInputFiles('#sig-photo', { name: 'signature.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
    await page.waitForFunction(() => CEApp.donnees().profil.signature.source === 'photo');
    const transparence = await page.evaluate(async () => {
      const sg = CEApp.donnees().profil.signature;
      const img = new Image(); img.src = sg.image; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, c.width, c.height).data;
      let transp = 0, encre = 0; for (let i = 3; i < d.length; i += 4) { if (d[i] === 0) transp++; else if (d[i] > 200) encre++; }
      return { transp, encre, total: d.length / 4, l: sg.largeur };
    });
    assert.ok(transparence.transp > transparence.total * 0.5, 'fond du papier retiré');
    assert.ok(transparence.encre > 200, 'encre gardée');
    assert.ok(transparence.l < 620, 'recadrée autour du trait (' + transparence.l + ' px)');
    etape('Signature en photo : fond du papier retiré, trait gardé, recadrée');
    // Dans la lettre (aperçu / PDF) et le Word
    await page.click('#nav-candidatures');
    await page.locator('#liste-cand .cand').first().locator('button:has-text("Ouvrir")').click();
    await page.click('#onglet-lettre');
    await page.waitForSelector('#apercu .l-signature-img');
    assert.ok(await page.isVisible('#l-signature .signature-mini'));
    const telech = page.waitForEvent('download');
    await page.click('#haut-l-word');
    const f = await telech;
    const contenu = require('fs').readFileSync(await f.path());
    assert.ok(contenu.includes(Buffer.from('word/media/')), 'image de la signature dans le Word');
    // Ne pas signer : décocher
    await page.locator('#l-signature input[type=checkbox]').uncheck();
    await page.waitForFunction(() => !document.querySelector('#apercu .l-signature-img'));
    const versIA = await page.evaluate(() => { const D = CEApp.donnees(); return [JSON.stringify(CECore.buildGenerationPrompt(D.profil, D.candidatures[0], {})), JSON.stringify(CECore.contexteAssistant(D, 'c-sig')), JSON.stringify(CECore.buildLettrePrompt(D.profil, D.candidatures[0], '', {}))].join(' '); });
    assert.ok(versIA.length > 500, 'demandes à l’IA construites');
    assert.ok(!/data:image|"signature"\s*:/i.test(versIA), "signature jamais envoyée à l'IA");
    etape('Signature dans la lettre (aperçu, PDF, Word) ; case « Signer mes lettres » ; jamais envoyée à l’IA');
    await ctx.close();
  }

  // ---------- 4) CV sans annonce (candidature spontanée / intérim), modèles de CV, refaire le CV ----------
  {
    const ctx = await navigateur.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => erreurs.push(e.message));
    await page.goto(URL_APP);
    await page.waitForSelector('#nav-profil');
    const ids = await page.evaluate(() => {
      const D = CEApp.donnees(); D.reglages.mode = 'manuel'; D.veille.auto = false;
      D.profil = CECore.normalizeProfil({ identite: { prenom: 'Maxime', nom: 'Arnaud', ville: 'Limoges', permis: 'B', disponibilite: 'Immédiate', mobilite: 'Limoges et 30 km' },
        experiences: [{ poste: 'Cariste', entreprise: 'Logis', debut: '2020', missions: ['Charger les camions'] }, { poste: 'Vendeur', entreprise: 'Boutique', debut: '2018', fin: '2019', missions: ['Conseil'] }, { poste: 'Serveur', entreprise: 'Café', debut: '2016', fin: '2017', missions: ['Service'] }],
        certifications: [{ nom: 'CACES R489 cat. 3', organisme: 'AFPA', date: '2021' }], competences: [{ nom: 'Gestion de stock', categorie: 'technique' }] }, true);
      CEApp.rendre();
      return { e: D.profil.experiences.map(x => x.id), c: D.profil.certifications.map(x => x.id), k: D.profil.competences.map(x => x.id) };
    });
    await page.click('#nav-candidatures');
    await page.click('#mode-spontanee');
    await page.fill('#sp-poste', 'Cariste');
    await page.selectOption('#sp-contrat', 'Intérim');
    await page.fill('#sp-entreprise', 'Adecco Limoges');
    await page.fill('#sp-adresse', '12 rue de la Gare, 87000 Limoges');
    await page.fill('#sp-destinataire', 'Mme Dupont');
    await page.fill('#sp-motivation', 'agence proche de chez moi');
    await page.click('.etiquettes .cliquable >> text=CV court');
    assert.match(await page.inputValue('#sp-consignes'), /cv court/);
    await page.click('#sp-modele-pratique');
    await page.click('#sp-creer');
    await page.waitForSelector('#manuel-prompt');
    const demande = await page.inputValue('#manuel-prompt');
    assert.match(demande, /OBJECTIF \(SANS ANNONCE\)/);
    assert.match(demande, /Type de contrat : Intérim/);
    assert.match(demande, /cv court/);
    const reponse = (exps, modele) => JSON.stringify({ offreLue: true, erreurOffre: '', entreprise: 'Adecco Limoges', poste: 'Cariste', lieu: 'Limoges', titreCV: 'Cariste', accroche: 'Cariste CACES 3, disponible immédiatement.', experiences: exps.map(id => ({ id, missions: ['Charger et décharger les camions'] })), formations: [], competences: ids.k, langues: [], certifications: ids.c, projets: [], interets: [], reference: '',
      lettre: { objet: '', corps: 'Madame Dupont,\n\nJe vous propose ma candidature spontanée.\n\nCordialement.' }, motsCles: [], competencesManquantes: [], suggestions: [], contact: { email: '', nom: '', telephone: '', commentPostuler: '', lienCandidature: '' }, style: { modele, couleur: '' } });
    await page.fill('#manuel-reponse', reponse([ids.e[0], ids.e[1]], 'moderne'));
    await page.click('#manuel-valider');
    await page.waitForSelector('#apercu .page');
    assert.ok(await page.$('#apercu .page.modele-pratique'), 'modèle choisi par la personne appliqué (pratique)');
    assert.match(await page.textContent('#apercu .cv-atouts'), /Permis B.*CACES R489/);
    assert.match(await page.textContent('.titre-vue'), /Candidature spontanée, sans annonce/);
    await page.click('#onglet-lettre');
    await page.waitForSelector('#apercu .l-dest');
    const dest = await page.textContent('#apercu .l-dest');
    assert.match(dest, /Adecco Limoges/); assert.match(dest, /À l'attention de Mme Dupont/); assert.match(dest, /12 rue de la Gare, 87000 Limoges/);
    assert.match(await page.textContent('#apercu .l-objet'), /Candidature spontanée — Cariste/);
    etape('CV sans annonce (intérim) : objectif, consignes, modèle « Pratique », lettre spontanée adressée (destinataire, adresse)');
    // Changer de modèle en un clic (sans IA) : les 5 modèles s'affichent et tiennent sur une page
    await page.click('#onglet-cv');
    for (const m of ['classique', 'moderne', 'compact', 'elegant', 'pratique']) {
      if (!(await page.isVisible('#cv-modele-' + m))) await page.click('#carte-modele-cv summary');
      await page.click('#cv-modele-' + m);
      await page.waitForSelector('#apercu .page.modele-' + m);
      await page.waitForSelector('#indicateur-page.bon', { timeout: 5000 });
    }
    etape('Les 5 modèles de CV (Classique, Moderne, Compact, Élégant, Pratique) : changement en un clic, une page');
    // Refaire le CV avec une consigne, sans toucher à la lettre
    const lettreAvant = await page.evaluate(() => CEApp.donnees().candidatures[0].resultat.lettre.corps);
    await page.click('#carte-refaire-cv summary');
    await page.fill('#cv-consigne', 'garde seulement le poste de cariste, style moderne');
    await page.click('#cv-refaire');
    await page.waitForSelector('#manuel-prompt');
    assert.match(await page.inputValue('#manuel-prompt'), /garde seulement le poste de cariste/);
    await page.fill('#manuel-reponse', reponse([ids.e[0]], 'moderne'));
    await page.click('#manuel-valider');
    await page.waitForFunction(() => CEApp.donnees().candidatures[0].resultat.cv.experiences.length === 1);
    const apres = await page.evaluate(() => { const r = CEApp.donnees().candidatures[0].resultat; return { m: r.cv.modele, l: r.lettre.corps }; });
    assert.equal(apres.m, 'moderne', 'modèle « Automatique » : celui de la consigne');
    assert.equal(apres.l, lettreAvant, 'lettre inchangée');
    await page.click('.notif-action');
    assert.equal(await page.evaluate(() => CEApp.donnees().candidatures[0].resultat.cv.experiences.length), 2, '« Annuler » remet l’ancien CV');
    etape('« Refaire ce CV avec mes consignes » : CV refait, lettre gardée, Annuler possible');
    // Les 100 modèles : affichage sans erreur, une page A4, texte lisible (≥ 8,5 pt)
    const bilan = await page.evaluate(() => {
      const D = CEApp.donnees(), res = [];
      const zone = document.createElement('div'); zone.style.cssText = 'position:fixed;left:-3000px;top:0'; document.body.appendChild(zone);
      for (const m of CECore.MODELES_CV) {
        const cv = Object.assign(CECore.cvComplet(D.profil), { modele: m.id });
        zone.textContent = '';
        const p = CEDocs.pageCV(CECore.resolveCV(D.profil, cv), '#1f4e79');
        zone.appendChild(p);
        const tient = CEDocs.ajuster(p);
        res.push({ id: m.id, tient, px: parseFloat(getComputedStyle(p).fontSize), classes: p.className });
      }
      zone.remove();
      return res;
    });
    assert.equal(bilan.length, 100, '100 modèles');
    assert.deepEqual(bilan.filter(b => !b.tient).map(b => b.id), [], 'tous tiennent sur une page');
    assert.deepEqual(bilan.filter(b => b.px < 11.3).map(b => b.id + ' ' + b.px), [], 'texte jamais sous 8,5 pt');
    assert.ok(bilan.some(b => /motif-confettis/.test(b.classes)) && bilan.some(b => /dispo-duo/.test(b.classes)) && bilan.some(b => /police-lora/.test(b.classes)));
    etape('Les 100 modèles : affichés sans erreur, une page A4 chacun, texte toujours lisible');
    // Galerie : filtres et curseur sobre → fun
    if (!(await page.isVisible('#cv-modele-cat-fun'))) await page.click('#carte-modele-cv summary');
    await page.click('#cv-modele-cat-fun');
    const nbFun = await page.locator('#carte-modele-cv .vignette-modele').count();
    assert.ok(nbFun >= 20, 'catégorie Fun : ' + nbFun);
    await page.locator('#cv-modele-humeur').fill('1');
    await page.locator('#cv-modele-humeur').dispatchEvent('change');
    await page.click('#cv-modele-cat-tous');
    assert.match(await page.textContent('#carte-modele-cv'), /\d+ modèle\(s\)/);
    const vignettes = await page.locator('#carte-modele-cv .vignette-modele small').allTextContents();
    assert.ok(vignettes.length && vignettes.every(t => /^●○○○○ sobre/.test(t) || /Pratique|Moderne/.test(t) === false), 'curseur « très sobre » : ' + vignettes.slice(0, 3).join(' | '));
    await page.click('#carte-modele-cv .vignette-modele >> nth=1');
    etape('Galerie : catégories (Fun…), curseur du plus sobre au plus fun, aperçus réels');
    // Éditeur : police, couleur, décor, taille, revenir au modèle
    await page.click('#carte-editeur-cv summary b');
    await page.selectOption('#ed-police', 'lora');
    await page.waitForSelector('#apercu .page.police-lora');
    await page.click('#ed-couleur-e05d44');
    await page.waitForFunction(() => { const p = document.querySelector('#apercu .page'); return p && /#e05d44/.test(p.getAttribute('style') || ''); });
    await page.selectOption('#ed-motif', 'confettis');
    await page.waitForSelector('#apercu .page.motif-confettis');
    await page.selectOption('#ed-disposition', 'duo');
    await page.waitForSelector('#apercu .page.dispo-duo');
    await page.selectOption('#ed-titres', 'pastille');
    await page.waitForSelector('#apercu .page.titres-pastille');
    await page.check('#ed-formationDabord');
    await page.waitForFunction(() => CEApp.donnees().candidatures[0].resultat.cv.perso.formationDabord === true);
    const ordre = await page.evaluate(() => { const D = CEApp.donnees(); const cv = Object.assign({}, D.candidatures[0].resultat.cv, { formations: [] }); D.profil.formations = [{ id: 'f-test', diplome: 'CAP Logistique', etablissement: 'Lycée', debut: '2014', fin: '2016', details: '' }]; cv.formations = ['f-test']; const p = CEDocs.pageCV(CECore.resolveCV(D.profil, cv), '#1f4e79'); return [...p.querySelectorAll('.cv-principal h2')].map(x => x.textContent); });
    assert.ok(ordre.indexOf('Formation') >= 0 && ordre.indexOf('Formation') < ordre.indexOf('Expériences professionnelles'), 'formation avant les expériences : ' + ordre.join(', '));
    await page.waitForSelector('#indicateur-page.bon');
    const perso = await page.evaluate(() => CEApp.donnees().candidatures[0].resultat.cv);
    assert.equal(perso.police, 'lora'); assert.equal(perso.couleur, '#e05d44'); assert.equal(perso.perso.motif, 'confettis');
    await page.click('#ed-reinitialiser');
    await page.waitForFunction(() => !document.querySelector('#apercu .page.motif-confettis'));
    etape('Éditeur : police, couleur, décor, disposition, titres, ordre des rubriques ; « Revenir au modèle »');
    // Corrections après relecture
    const rel = await page.evaluate(async () => {
      const D = CEApp.donnees(), out = {};
      const base = Object.assign(CECore.cvComplet(D.profil), { modele: 'pratique' });
      // 1) Pratique + disposition à gauche : permis / disponibilité toujours présents
      for (const dispo of ['gauche', 'gauche-sombre', 'colonne', 'duo']) {
        const p = CEDocs.pageCV(CECore.resolveCV(D.profil, Object.assign({}, base, { perso: { disposition: dispo } })), '#1f4e79');
        out['infos-' + dispo] = /Permis B/.test(p.textContent) && /Immédiate/.test(p.textContent);
      }
      // 2) Duo : certifications dans la colonne avec un petit titre (h3), pas un grand titre de l'app
      const duo = CEDocs.pageCV(CECore.resolveCV(D.profil, Object.assign(CECore.cvComplet(D.profil), { modele: 'duo' })), '#1f4e79');
      out.duoH2Cote = duo.querySelectorAll('.cv-cote h2').length;
      out.duoCertif = /CACES/.test(duo.querySelector('.cv-cote').textContent);
      // 7) ATS : pas de photo, même dans le Word
      D.profil.photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      const blob = await CEDocs.wordCV(CECore.resolveCV(D.profil, Object.assign(CECore.cvComplet(D.profil), { modele: 'ats' })), '#1f4e79');
      out.atsWordImage = (await blob.text()).indexOf('word/media/') >= 0;
      const blob2 = await CEDocs.wordCV(CECore.resolveCV(D.profil, Object.assign(CECore.cvComplet(D.profil), { modele: 'classique' })), '#1f4e79');
      out.classiqueWordImage = (await blob2.text()).indexOf('word/media/') >= 0;
      D.profil.photo = '';
      // 3) Candidature sans lettre : pas de lettre jointe, message adapté
      const c = D.candidatures[0];
      const lettre = c.resultat.lettre.corps; c.resultat.lettre.corps = ''; delete c.mail;
      out.msgSansLettre = CECore.messageMail(D.profil, c, { sansLettre: true }).corps;
      c.resultat.lettre.corps = lettre;
      // 5 et régénération) mise en page conservée
      const cv = c.resultat.cv; cv.modele = 'g42'; c.modele = 'g42'; cv.police = 'lora'; cv.perso = { motif: 'vagues' };
      return out;
    });
    for (const d of ['gauche', 'gauche-sombre', 'colonne', 'duo']) assert.ok(rel['infos-' + d], 'Pratique + ' + d + ' : permis et disponibilité affichés');
    assert.equal(rel.duoH2Cote, 0, 'duo : pas de grand titre dans la colonne');
    assert.ok(rel.duoCertif);
    assert.equal(rel.atsWordImage, false, 'ATS : pas de photo dans le Word');
    assert.equal(rel.classiqueWordImage, true, 'les autres modèles gardent la photo');
    assert.match(rel.msgSansLettre, /Vous trouverez mon CV ci-joint\./);
    // Sans lettre : la lettre n'est pas cochée en pièce jointe
    await page.evaluate(() => { const c = CEApp.donnees().candidatures[0]; c._lettre = c.resultat.lettre.corps; c.resultat.lettre.corps = ''; delete c.mail; CEApp.rendre(); });
    await page.click('#onglet-envoi');
    assert.equal(await page.isChecked('#mail-pj-lettrePdf'), false, 'lettre vide : pas jointe');
    assert.equal(await page.isChecked('#mail-pj-cvPdf'), true);
    await page.evaluate(() => { const c = CEApp.donnees().candidatures[0]; c.resultat.lettre.corps = c._lettre; delete c._lettre; delete c.mail; CEApp.rendre(); });
    // Refaire le CV : les réglages personnels sont gardés quand l'IA ne propose pas de modèle
    await page.click('#onglet-cv');
    await page.click('#carte-refaire-cv summary b');
    await page.fill('#cv-consigne', 'plus court');
    await page.click('#cv-refaire');
    await page.waitForSelector('#manuel-prompt');
    await page.fill('#manuel-reponse', reponse([ids.e[0]], ''));
    await page.click('#manuel-valider');
    await page.waitForFunction(() => CEApp.donnees().candidatures[0].resultat.cv.experiences.length === 1);
    const garde = await page.evaluate(() => { const cv = CEApp.donnees().candidatures[0].resultat.cv; return [cv.modele, cv.police, cv.perso && cv.perso.motif].join('|'); });
    assert.equal(garde, 'g42|lora|vagues', 'refaire : modèle, police et décor gardés');
    // Régénérer : mise en page gardée aussi
    await page.evaluate(() => document.getElementById('nav-candidatures').click());
    await page.locator('#liste-cand .cand').first().locator('button:has-text("Régénérer")').click();
    await page.locator('#liste-cand .cand').first().locator('button:has-text("Écraser")').click().catch(() => {});
    await page.waitForSelector('#manuel-prompt');
    await page.fill('#manuel-reponse', reponse([ids.e[0], ids.e[1]], ''));
    await page.click('#manuel-valider');
    await page.waitForFunction(() => CEApp.donnees().candidatures[0].resultat.cv.experiences.length === 2);
    const garde2 = await page.evaluate(() => { const cv = CEApp.donnees().candidatures[0].resultat.cv; return [cv.modele, cv.police, cv.perso && cv.perso.motif].join('|'); });
    assert.equal(garde2, 'g42|lora|vagues', 'régénérer : modèle, police et décor gardés');
    etape('Corrections après relecture : Pratique + colonne, duo, ATS sans photo (Word), lettre absente, refaire et régénérer gardent la mise en page');
    await ctx.close();
  }

  assert.deepEqual(erreurs, [], 'aucune erreur JavaScript : ' + erreurs.join(' | '));
  await navigateur.close();
  serveur.kill();
  console.log('TESTS DES FONCTIONS PASSÉS');
})().catch((e) => { console.error('ÉCHEC :', e); process.exit(1); });
