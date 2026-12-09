// Exploration complète : chaque écran, chaque onglet, chaque rubrique dépliable et chaque « ? »,
// sur ordinateur et téléphone, en thème clair et sombre. On vérifie : aucune erreur JavaScript,
// aucun texte « undefined / NaN / [object Object] », aucun débordement horizontal sur téléphone,
// et des données d'anciennes versions affichées sans erreur.
// Puis la même exploration en anglais et en espagnol : chaque texte affiché doit être traduit
// (hors données de la personne), et changer de langue ne doit rien effacer.
// Lancement : node tests/exploration.e2e.js   (COLLECTE=fichier.json : liste les textes à traduire)
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert/strict');
const { spawn } = require('child_process');

const RACINE = path.resolve(__dirname, '..');
const PORT = 8768;
const URL_APP = 'http://127.0.0.1:' + PORT + '/index.html';
const COLLECTE = process.env.COLLECTE || '';
const fs = require('fs');

const PREPARER = () => {
  const D = CEApp.donnees();
  D.reglages.mode = 'manuel'; D.veille.auto = false;
  D.reglages.mails = [{ id: 'm1', adresse: 'max@gmail.com', client: 'gmail', signature: '' }]; D.reglages.mailParDefaut = 'm1';
  D.profil = CECore.normalizeProfil({
    identite: { prenom: 'Maxime', nom: 'Arnaud', titre: 'Cariste', ville: 'Limoges (87)', telephone: '06 00 00 00 00', email: 'max@exemple.fr', permis: 'B', disponibilite: 'Immédiate', mobilite: 'Limoges et 30 km' },
    accroche: 'Cariste rigoureux.', experiences: [{ poste: 'Cariste', entreprise: 'Logis', debut: '2020', enCours: true, missions: ['Charger les camions'] }, { poste: 'Vendeur', entreprise: 'Boutique', debut: '2018', fin: '2019', missions: ['Conseil'] }],
    formations: [{ diplome: 'CAP', etablissement: 'Lycée', debut: '2014', fin: '2016' }], competences: [{ nom: 'Chariots', categorie: 'technique' }, { nom: 'Excel', categorie: 'logiciel' }, { nom: 'Ponctualité', categorie: 'savoir-etre' }],
    langues: [{ langue: 'Anglais', niveau: 'A2' }], certifications: [{ nom: 'CACES R489', date: '2021' }], interets: ['Football'],
    signature: { image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', source: 'dessin', largeur: 200, hauteur: 60 }
  }, true);
  const ia = (entreprise, extra) => Object.assign({ offreLue: true, erreurOffre: '', entreprise, poste: 'Cariste', lieu: 'Limoges', titreCV: 'Cariste', accroche: 'Cariste.', experiences: D.profil.experiences.map(e => ({ id: e.id, missions: ['Mission'] })), formations: D.profil.formations.map(f => f.id), competences: D.profil.competences.map(c => c.id), langues: [], certifications: [], projets: [], interets: [], reference: '', lettre: { objet: '', corps: 'Madame, Monsieur,\n\nTexte.\n\nCordialement.' }, motsCles: ['chariot'], competencesManquantes: ['SAP'], suggestions: ['Si tu as fait X, ajoute-le.'], contact: { email: '', nom: '', telephone: '', commentPostuler: '', lienCandidature: '' }, style: { modele: '', couleur: '' } }, extra || {});
  const c1 = { id: 'c-annonce', url: 'https://candidat.francetravail.fr/offres/recherche/detail/199ABCD', texteOffre: 'Offre cariste. Envoyez CV à rh@gamma.fr.', creeLe: CECore.todayISO(), statut: 'prete', entreprise: 'GAMMA', poste: 'Cariste', lieu: 'Limoges' };
  c1.resultat = CECore.applyGeneration(D.profil, ia('GAMMA', { contact: { email: 'rh@gamma.fr', nom: '', telephone: '', commentPostuler: '', lienCandidature: '' } }), c1);
  const c2 = { id: 'c-spont', type: 'spontanee', objectif: { poste: 'Cariste', contrat: 'Intérim', entreprise: 'Adecco', adresse: '1 rue X', destinataire: 'Mme Dupont', lettre: true }, url: '', texteOffre: '', creeLe: CECore.todayISO(), statut: 'envoyee', dateEnvoi: CECore.todayISO(), dateRelance: '2026-01-01', entreprise: 'Adecco', poste: 'Cariste' };
  c2.resultat = CECore.applyGeneration(D.profil, ia('Adecco', { style: { modele: 'g42', couleur: '' } }), Object.assign({ modele: 'auto' }, c2));
  // Données d'une ancienne version : pas de modèle, modèle inconnu, pas de contact ni de style.
  const c3 = { id: 'c-ancien', url: 'https://fr.indeed.com/viewjob?jk=abcdef1234567890', creeLe: '2026-11-01', statut: 'entretien', entreprise: 'Ancienne', poste: 'Vendeur',
    resultat: { offreLue: true, entreprise: 'Ancienne', poste: 'Vendeur', cv: { titre: 'Vendeur', accroche: '', modele: 'inconnu', experiences: [{ id: D.profil.experiences[1].id, missions: ['Conseil'] }], formations: [], competences: [], langues: [], certifications: [], projets: [], interets: [] }, lettre: { objet: 'Candidature', corps: 'Texte.' }, motsCles: [], competencesManquantes: [], suggestions: [] } };
  const c4 = { id: 'c-brouillon', url: '', texteOffre: 'Texte collé', creeLe: CECore.todayISO(), statut: 'brouillon', entreprise: '', poste: '', erreur: "L'offre n'a pas pu être lue." };
  D.candidatures = [c1, c2, c3, c4];
  const r = Object.assign(CEVeille.nouvelleRecherche(), { intitules: ['cariste'], lieu: 'Limoges', rayon: 20 });
  D.veille.recherches = [r]; D.veille.seuil = 0;
  CEVeille.enregistrerProfilRecherche(D.veille, r, 'Cariste Limoges');
  CEVeille.fusionnerOffres(D.veille, [{ url: 'https://fr.indeed.com/viewjob?jk=aaaaaaaaaaaa', titre: 'Cariste H/F', entreprise: 'Logis', extrait: 'Panazol (87) — CDI' }, { url: 'https://fr.indeed.com/viewjob?jk=bbbbbbbbbbbb', titre: 'Magasinier', entreprise: 'Stock', extrait: 'CDI' }], r, CECore.todayISO(), { profil: D.profil });
  D.veille.rapport = [{ nom: 'Indeed', statut: 'ok', vues: 2, nouvelles: 2, pertinentes: 2, ecartees: 0, doublons: 0, deja: 0, pages: 3 }, { nom: 'LinkedIn', statut: 'bloque', url: 'https://www.linkedin.com/jobs/search/?keywords=x' }];
  D.veille.dernierBilan = '10:00 — 2 nouvelle(s) offre(s).'; D.veille.derniereRecherche = CECore.todayISO();
  CEApp.rendre();
};

(async () => {
  const serveur = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: RACINE, stdio: 'ignore' });
  process.on('exit', () => serveur.kill());
  await new Promise(r => setTimeout(r, 800));
  const navigateur = await chromium.launch();
  const problemes = [];
  let ecrans = 0;
  const nonTraduits = new Map();
  const combinaisons = [];
  for (const langue of COLLECTE ? ['en'] : ['fr', 'en', 'es']) {
    for (const [largeur, hauteur, appareil] of [[1280, 900, 'ordinateur'], [390, 844, 'téléphone']]) {
      for (const theme of ['clair', 'sombre']) {
        if (langue !== 'fr' && (appareil === 'ordinateur') !== (theme === 'clair')) continue;
        combinaisons.push([langue, largeur, hauteur, appareil, theme]);
      }
    }
  }
  for (const [langue, largeur, hauteur, appareil, theme] of combinaisons) {
    {
      const page = await navigateur.newPage({ viewport: { width: largeur, height: hauteur } });
      const ou = () => langue + '/' + appareil + '/' + theme + '/' + page.__ecran;
      page.on('pageerror', e => problemes.push(ou() + ' : erreur JS : ' + e.message));
      page.on('console', m => { if (m.type() === 'error' && !/favicon|ERR_|net::/.test(m.text())) problemes.push(ou() + ' : console : ' + m.text()); });
      await page.goto(URL_APP);
      await page.waitForSelector('#nav-profil');
      await page.evaluate(PREPARER);
      await page.evaluate((t) => { CEApp.donnees().reglages.theme = t; CEApp.rendre(); }, theme);
      const avant = await page.evaluate(() => { const D = JSON.parse(JSON.stringify(CEApp.donnees())); delete D.reglages.langue; return JSON.stringify(D); });
      await page.evaluate(async ([l, collecte]) => { if (collecte) window.CE_I18N_EN = {}; await CEApp.changerLangue(l); }, [langue, !!COLLECTE]);
      const apres = await page.evaluate(() => { const D = JSON.parse(JSON.stringify(CEApp.donnees())); delete D.reglages.langue; return JSON.stringify(D); });
      if (apres !== avant) problemes.push(langue + ' : changer de langue a modifié les données');
      const verifier = async (ecran) => {
        page.__ecran = ecran; ecrans++;
        await page.waitForTimeout(80);
        // Tout déplier et ouvrir toutes les explications.
        await page.evaluate(() => {
          document.querySelectorAll('main details').forEach(d => { d.open = true; });
          document.querySelectorAll('main .aide-texte').forEach(t => { t.hidden = false; });
        });
        const res = await page.evaluate(() => {
          const texte = document.querySelector('main') ? document.querySelector('main').innerText : document.body.innerText;
          const mauvais = (texte.match(/\b(undefined|NaN)\b|\[object Object\]|null null/g) || []);
          const deborde = document.documentElement.scrollWidth - window.innerWidth;
          // Boutons ou champs plus larges que l'écran (téléphone).
          const larges = [...document.querySelectorAll('main button, main input, main select, main textarea, main .carte')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 2 || r.left < -2); }).slice(0, 3).map(e => (e.id || e.className || e.tagName) + ' ' + Math.round(e.getBoundingClientRect().right));
          return { mauvais, deborde, larges };
        });
        if (res.mauvais.length) problemes.push(langue + '/' + appareil + '/' + theme + '/' + ecran + ' : texte suspect ' + res.mauvais.join(', '));
        if (res.deborde > 2) problemes.push(langue + '/' + appareil + '/' + theme + '/' + ecran + ' : débordement horizontal de ' + res.deborde + ' px');
        if (res.larges.length && appareil === 'téléphone') problemes.push(langue + '/' + appareil + '/' + theme + '/' + ecran + ' : éléments hors écran : ' + res.larges.join(' | '));
      };
      const vues = ['accueil', 'profil', 'veille', 'candidatures', 'suivi', 'reglages', 'aide'];
      for (const v of vues) {
        await page.evaluate((v) => document.getElementById('nav-' + v).click(), v);
        await verifier(v);
      }
      // Candidatures : mode sans annonce
      await page.evaluate(() => document.getElementById('nav-candidatures').click());
      await page.click('#mode-spontanee');
      await verifier('candidatures-sans-annonce');
      await page.click('#mode-annonce');
      // Chaque candidature, chaque onglet
      for (const id of ['c-annonce', 'c-spont', 'c-ancien', 'c-brouillon']) {
        await page.evaluate((id) => { const D = CEApp.donnees(); const c = D.candidatures.find(x => x.id === id); window.__aller = c; }, id);
        await page.evaluate(() => document.getElementById('nav-candidatures').click());
        await page.locator('#liste-cand .cand[data-id="' + id + '"]').locator('button.ouvrir-cand').first().click();
        if (id === 'c-brouillon') { await verifier('detail-' + id); continue; }
        for (const o of ['cv', 'lettre', 'envoi']) {
          await page.click('#onglet-' + o);
          await page.waitForTimeout(150);
          await verifier('detail-' + id + '-' + o);
        }
      }
      // Réglages en mode clé API (Claude puis autre IA)
      await page.evaluate(() => { const D = CEApp.donnees(); D.reglages.mode = 'api'; D.reglages.fournisseur = 'claude'; CEApp.rendre(); document.getElementById('nav-reglages').click(); });
      await verifier('reglages-claude');
      await page.evaluate(() => { const D = CEApp.donnees(); D.reglages.fournisseur = 'autre'; CEApp.rendre(); });
      await verifier('reglages-ia-perso');
      await page.evaluate(() => { const D = CEApp.donnees(); D.reglages.mode = 'manuel'; CEApp.rendre(); });
      if (langue !== 'fr') {
        // Textes restés en français : tout ce qui n'est pas une donnée de la personne.
        const reste = await page.evaluate(() => {
          const donnees = [];
          const parcourir = (x) => { if (typeof x === 'string') donnees.push(x.toLowerCase()); else if (x && typeof x === 'object') Object.values(x).forEach(parcourir); };
          parcourir(CEApp.donnees());
          const tout = donnees.join('\n');
          return [...CEI18n.manquants].filter(m => m.split(/\s[·—–]\s|\s?:\s|\s·\s/).some(p => /[A-Za-zÀ-ÿ]{2}/.test(p) && !tout.includes(p.trim().toLowerCase().replace(/\s*\d+\s*%$/, ''))));
        });
        reste.forEach(m => nonTraduits.set(m, (nonTraduits.get(m) || ou())));
      }
      await page.close();
    }
  }
  await navigateur.close();
  serveur.kill();
  if (COLLECTE) { fs.writeFileSync(COLLECTE, JSON.stringify([...nonTraduits.keys()], null, 1)); console.log(nonTraduits.size + ' textes à traduire → ' + COLLECTE); return; }
  for (const [m, ou] of nonTraduits) problemes.push(ou + ' : non traduit : « ' + m + ' »');
  if (problemes.length) { console.error('PROBLÈMES TROUVÉS (' + problemes.length + ') :\n' + [...new Set(problemes)].join('\n')); process.exit(1); }
  console.log('• ' + ecrans + ' écrans explorés (ordinateur et téléphone, clair et sombre, français / anglais / espagnol) : aucune erreur, aucun débordement, aucun texte suspect, tout est traduit');
  console.log('EXPLORATION PASSÉE');
})().catch((e) => { console.error('ÉCHEC :', e); process.exit(1); });
