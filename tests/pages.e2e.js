// Recherche d'offres page par page (logiciel simulé) et recherche sans intitulé.
// Lancement : node tests/pages.e2e.js
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert/strict');
const { spawn } = require('child_process');

const RACINE = path.resolve(__dirname, '..');
const PORT = 8766;

(async () => {
  const serveur = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: RACINE, stdio: 'ignore' });
  process.on('exit', () => serveur.kill());
  await new Promise(r => setTimeout(r, 800));
  const navigateur = await chromium.launch();
  const page = await navigateur.newPage();
  const erreurs = [];
  page.on('pageerror', e => erreurs.push(e.message));
  // Faux logiciel : Indeed a 4 pages de 10 offres puis répète la dernière page (comme le vrai site) ;
  // HelloWork a une seule page ; Meteojob bloque à la page 2.
  await page.addInitScript(() => {
    window.__lues = [];
    const page = (u, cle) => Number(new URL(u).searchParams.get(cle) || 0);
    window.CEDesktop = {
      plateforme: 'test',
      http: async () => ({ status: 500, body: '' }),
      demarrageAuto: async (v) => !!v,
      chercherOffres: async (url) => {
        window.__lues.push(url);
        const u = new URL(url);
        if (u.hostname === 'fr.indeed.com') {
          const n = Math.min(3, page(url, 'start') / 10);
          return { adresse: url, titrePage: 'Indeed', liens: Array.from({ length: 10 }, (_, i) => ({ url: 'https://fr.indeed.com/viewjob?jk=' + (n * 10 + i + 100000).toString(16).padStart(12, '0'), titre: 'Vendeur ' + (n * 10 + i), extrait: 'Lyon' })) };
        }
        if (u.hostname === 'www.hellowork.com') return { adresse: url, titrePage: 'HelloWork', liens: page(url, 'p') > 1 ? [] : [{ url: 'https://www.hellowork.com/fr-fr/emplois/55555555.html', titre: 'Employé polyvalent', extrait: 'Lyon' }] };
        if (u.hostname === 'www.meteojob.com') return page(url, 'page') > 1 ? { liens: [], bloque: true, titrePage: 'Just a moment' } : { adresse: url, liens: [{ url: 'https://www.meteojob.com/candidat/offres/offre-d-emploi-agent-lyon-rhone-cdi-77777777', titre: 'Agent', extrait: 'Lyon' }] };
        return { liens: [] };
      }
    };
  });
  await page.goto('http://127.0.0.1:' + PORT + '/index.html');
  await page.waitForSelector('#nav-veille');
  await page.evaluate(() => {
    const D = CEApp.donnees();
    D.profil.identite.titre = 'Vendeur';
    D.veille.seuil = 0;
    D.veille.recherches.push(Object.assign(CEVeille.nouvelleRecherche(), { intitules: [], lieu: 'Lyon', sites: ['indeed', 'hellowork', 'meteojob'], api: [] }));
    CEApp.rendre();
  });
  await page.click('#nav-veille');
  const alerte = await page.textContent('#r0-alerte-intitules');
  assert.match(alerte, /tous métiers confondus/, 'sans intitulé : recherche sur les critères seuls');
  assert.ok(await page.$('#r0-postes-cv'), 'bouton pour reprendre les postes du CV');
  assert.equal(await page.inputValue('#r0-pages'), '100', 'par défaut : toutes les pages');
  await page.click('#veille-lancer');
  await page.waitForFunction(() => !document.querySelector('#veille-progression') && document.querySelector('#rapport-sites'), null, { timeout: 60000 });
  const lues = await page.evaluate(() => window.__lues);
  const indeed = lues.filter(u => u.includes('indeed'));
  assert.equal(indeed.length, 5, 'Indeed : 4 pages utiles + 1 page sans nouveauté (arrêt) : ' + indeed.join(' '));
  assert.ok(indeed.every(u => /jobs\?q=&l=Lyon/.test(u)), 'aucun mot-clé envoyé');
  assert.match(indeed[4], /start=40/);
  assert.equal(lues.filter(u => u.includes('hellowork')).length, 2, 'HelloWork : arrêt après une page vide');
  assert.equal(lues.filter(u => u.includes('meteojob')).length, 2, 'Meteojob : arrêt sur blocage');
  await page.click('#rapport-sites summary').catch(() => {});
  const rapport = await page.textContent('#rapport-sites');
  assert.match(rapport, /40 offre\(s\) vue\(s\) : 40 nouvelle\(s\).*4 pages lues/, 'rapport Indeed regroupé : ' + rapport);
  assert.match(rapport, /arrêt : page 2 bloquée/);
  assert.equal(await page.evaluate(() => CEApp.donnees().veille.offres.length), 42);
  console.log('• Sans intitulé : sites interrogés sur les critères seuls OK');
  console.log('• Toutes les pages lues, arrêt à la dernière page / page vide / blocage, rapport regroupé OK');

  // Limite choisie : 2 pages au plus
  await page.evaluate(() => { const D = CEApp.donnees(); D.veille.pagesMax = 2; D.veille.offres = []; D.veille.derniereRecherche = ''; window.__lues = []; });
  await page.click('#veille-lancer');
  await page.waitForFunction(() => !document.querySelector('#veille-progression') && document.querySelector('#rapport-sites'), null, { timeout: 60000 });
  assert.equal((await page.evaluate(() => window.__lues)).filter(u => u.includes('indeed')).length, 2, 'limite de pages respectée');
  // Bouton « Utiliser les postes de mon CV »
  await page.click('#r0-postes-cv');
  assert.match(await page.inputValue('#r0-intitules'), /Vendeur/);
  assert.equal(await page.$('#r0-alerte-intitules'), null);
  console.log('• Limite de pages et bouton « postes de mon CV » OK');
  assert.deepEqual(erreurs, [], 'aucune erreur JavaScript');
  await navigateur.close();
  serveur.kill();
  console.log('TESTS PAGES PASSÉS');
})().catch((e) => { console.error('ÉCHEC :', e); process.exit(1); });
