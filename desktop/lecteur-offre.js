// Lit une offre d'emploi dans une fenêtre invisible (vrai navigateur Chromium),
// pour les sites qui affichent l'offre avec du JavaScript.
// Priorité aux données structurées « JobPosting » (schema.org) que publient beaucoup de sites.
'use strict';
const { BrowserWindow } = require('electron');
// Session gardée sur le disque : cookies acceptés, « je ne suis pas un robot » réussi ou
// connexion faite dans la fenêtre « Débloquer » restent valables pour les lectures suivantes.
const PARTITION = 'persist:offres';

// Exécuté DANS la page de l'offre : renvoie { titre, texte, source, bloque }.
const EXTRAIRE = `(() => {
  const html2txt = (h) => { const d = new DOMParser().parseFromString(String(h || ''), 'text/html'); return (d.body && d.body.innerText ? d.body.innerText : d.documentElement.textContent || '').replace(/\\n{3,}/g, '\\n\\n').trim(); };
  const nom = (x) => (x && typeof x === 'object') ? (x.name || '') : (x || '');
  const trouver = (o) => {
    if (!o || typeof o !== 'object') return null;
    if (Array.isArray(o)) { for (const x of o) { const r = trouver(x); if (r) return r; } return null; }
    const t = [].concat(o['@type'] || []);
    if (t.includes('JobPosting')) return o;
    return trouver(o['@graph']);
  };
  let job = null;
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try { job = trouver(JSON.parse(s.textContent)); } catch (e) {}
    if (job) break;
  }
  if (job) {
    const lieux = [].concat(job.jobLocation || []).map(l => { const a = (l && l.address) || {}; return [a.addressLocality, a.postalCode, a.addressRegion].filter(Boolean).join(' '); }).filter(Boolean);
    const sal = job.baseSalary && job.baseSalary.value ? [job.baseSalary.value.minValue, job.baseSalary.value.maxValue, job.baseSalary.value.value].filter(Boolean).join(' - ') + ' ' + (job.baseSalary.currency || '') + ' ' + (job.baseSalary.value.unitText || '') : '';
    const lignes = [
      'Intitulé : ' + (job.title || ''),
      'Entreprise : ' + nom(job.hiringOrganization),
      lieux.length ? 'Lieu : ' + lieux.join(', ') : '',
      job.employmentType ? 'Contrat : ' + [].concat(job.employmentType).join(', ') : '',
      sal.trim() ? 'Salaire : ' + sal.trim() : '',
      job.datePosted ? 'Publiée le : ' + job.datePosted : '',
      job.validThrough ? 'Valable jusqu\\'au : ' + job.validThrough : '',
      job.identifier ? 'Référence : ' + (nom(job.identifier) || job.identifier.value || '') : '',
      '',
      html2txt(job.description),
      job.qualifications ? '\\nProfil : ' + html2txt(job.qualifications) : '',
      job.skills ? '\\nCompétences : ' + html2txt([].concat(job.skills).join(', ')) : ''
    ].filter(l => l !== null);
    return { titre: job.title || document.title, texte: lignes.join('\\n').trim(), source: 'jobposting' };
  }
  const zone = document.querySelector('main, article, [role=main]') || document.body;
  const texte = (zone ? zone.innerText : '').replace(/\\n{3,}/g, '\\n\\n').trim();
  // Bloqué = vérification anti-robot, ou page presque vide qui demande de se connecter.
  // (« Connectez-vous pour postuler » est courant sur une vraie offre : ce n'est pas un blocage.)
  const robot = /captcha|access denied|just a moment|v\\u00e9rifi(er|ons) que vous [\\u00eae]tes|are you a robot|unusual traffic|security check/i.test(texte.slice(0, 2000)) && texte.length < 2500;
  const connexion = /connectez-vous|sign in to view|log in to view|authwall/i.test(texte.slice(0, 1500)) && texte.length < 600;
  const bloque = robot || connexion;
  return { titre: document.title, texte: texte.slice(0, 40000), source: 'page', bloque };
})()`;

function agentNavigateur() {
  const chrome = process.versions.chrome;
  const plateforme = process.platform === 'darwin' ? 'Macintosh; Intel Mac OS X 10_15_7' : process.platform === 'win32' ? 'Windows NT 10.0; Win64; x64' : 'X11; Linux x86_64';
  return 'Mozilla/5.0 (' + plateforme + ') AppleWebKit/537.36 (KHTML, like Gecko) Chrome/' + chrome + ' Safari/537.36';
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function lireOffre(url, options) {
  options = options || {};
  if (typeof url !== 'string' || !/^https?:\/\/[^\s]+$/i.test(url)) return { texte: '', erreur: 'Adresse invalide.' };
  const fenetre = new BrowserWindow({
    show: false, width: 1280, height: 900,
    webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, images: false, backgroundThrottling: false }
  });
  const wc = fenetre.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.session.on('will-download', (e) => e.preventDefault());
  try {
    const chargement = wc.loadURL(url, { userAgent: agentNavigateur() }).catch(() => { /* redirections : on lit quand même */ });
    await Promise.race([chargement, pause(options.delaiChargement || 25000)]);
    // Laisse le temps aux sites « JavaScript » d'afficher l'offre ; on relit jusqu'à 3 fois.
    // Relit jusqu'à ce que le texte ne bouge plus (sites qui affichent l'offre en JavaScript), ~12 s maximum.
    // Vérifie toutes les 0,6 s (au lieu de 1,2 s) : même délai maximum, mais on repart dès que c'est prêt.
    let res = { texte: '' }, avant = -1, stable = 0;
    for (let essai = 0; essai < 20 && stable < 2; essai++) {
      await pause(essai === 0 ? 400 : 600);
      try { res = await wc.executeJavaScript(EXTRAIRE, true); } catch (e) { res = { texte: '' }; }
      if (res && res.source === 'jobposting') break;
      const n = (res && res.texte || '').length;
      stable = n > 300 && n === avant ? stable + 1 : 0;
      avant = n;
    }
    if (!res || !res.texte || res.texte.length < 200 || res.bloque) {
      return { texte: '', erreur: 'Le site n\'a pas montré l\'offre (connexion demandée ou protection anti-robot).', adresse: wc.getURL() };
    }
    return { texte: res.texte, titre: res.titre || '', source: res.source, adresse: wc.getURL() };
  } finally {
    if (!fenetre.isDestroyed()) fenetre.destroy();
  }
}

// Exécuté DANS une page de résultats de recherche : liste des liens avec leur contexte.
const EXTRAIRE_LIENS = `(() => {
  const vus = new Set(); const out = [];
  // Indeed : chaque offre porte son identifiant « data-jk » (le lien peut être un simple #).
  for (const el of document.querySelectorAll('[data-jk]')) {
    const jk = el.getAttribute('data-jk');
    if (!/^[a-z0-9]{8,}$/i.test(jk || '')) continue;
    const url = location.origin + '/viewjob?jk=' + jk;
    if (vus.has(url)) continue;
    vus.add(url);
    const t = el.querySelector('h2, [class*="jobTitle"], a') || el;
    out.push({ url, titre: (t.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 200), extrait: (el.closest('li, td, [class*="card"]') || el).innerText.replace(/\\s+/g, ' ').trim().slice(0, 300) });
  }
  for (const a of document.querySelectorAll('a[href]')) {
    const url = a.href;
    if (!/^https?:/i.test(url) || vus.has(url)) continue;
    vus.add(url);
    // Le « bloc » d'une offre : on remonte depuis le lien tant que le texte reste court,
    // pour ne jamais mélanger le texte de plusieurs offres voisines.
    let bloc = a;
    for (let n = 0; n < 6; n++) {
      const parent = bloc.parentElement;
      if (!parent || parent === document.body) break;
      const t = (parent.innerText || '').length;
      // Arrêt dès que le parent contient le lien d'une autre offre (autre adresse, texte d'intitulé).
      const autre = Array.from(parent.querySelectorAll('a[href]')).some(x => x.href !== url && (x.innerText || '').trim().length >= 12);
      if (t > 700 || autre) break;
      bloc = parent;
    }
    const titre = (a.getAttribute('aria-label') || a.innerText || a.title || '').replace(/\\s+/g, ' ').trim();
    const extrait = bloc ? (bloc.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 300) : '';
    out.push({ url, titre: titre.slice(0, 200), extrait });
    if (out.length >= 400) break;
  }
  return { liens: out, texte: (document.body ? document.body.innerText : '').slice(0, 1500), titre: document.title };
})()`;
const COMPTER_LIENS = 'document.querySelectorAll("a[href], [data-jk]").length';

// Ouvre une page de résultats de recherche et renvoie les liens trouvés.
async function chercherOffres(url, options) {
  options = options || {};
  if (typeof url !== 'string' || !/^https?:\/\/[^\s]+$/i.test(url)) return { liens: [], erreur: 'Adresse invalide.' };
  const fenetre = new BrowserWindow({
    show: false, width: 1280, height: 1600,
    webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false, images: false, backgroundThrottling: false }
  });
  const wc = fenetre.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  try {
    const chargement = wc.loadURL(url, { userAgent: agentNavigateur() }).catch(() => {});
    await Promise.race([chargement, pause(options.delaiChargement || 25000)]);
    // Attend que la page ait fini d'afficher ses résultats (sites « JavaScript » : jusqu'à ~15 s),
    // en faisant défiler pour charger les résultats affichés au fur et à mesure.
    // Vérifie toutes les 0,5 s : on repart dès que la liste ne bouge plus (même délai maximum qu'avant).
    let avant = -1, stable = 0;
    for (let i = 0; i < 30 && stable < 2; i++) {
      await pause(i === 0 ? 300 : 500);
      try { await wc.executeJavaScript('window.scrollTo(0, document.body ? document.body.scrollHeight : 0); true', true); } catch (e) {}
      let n = 0;
      try { n = await wc.executeJavaScript(COMPTER_LIENS, true); } catch (e) {}
      stable = n > 20 && n === avant ? stable + 1 : 0;
      avant = n;
    }
    let res;
    try { res = await wc.executeJavaScript(EXTRAIRE_LIENS, true); } catch (e) { res = { liens: [], texte: '', titre: '' }; }
    const texte = res.texte || '';
    const bloque = (/captcha|access denied|just a moment|are you a robot|unusual traffic|v[ée]rifi(ez|ons) que vous [êe]tes|security check|cloudflare/i.test(texte + ' ' + (res.titre || '')) && (res.liens || []).length < 40) ||
      (/authwall|login|connexion|sign ?in|se connecter/i.test(wc.getURL()) && !/recherche|search|jobs/i.test(wc.getURL().split('?')[0].slice(-20)));
    return { liens: res.liens || [], bloque, adresse: wc.getURL(), titrePage: res.titre || '' };
  } finally {
    if (!fenetre.isDestroyed()) fenetre.destroy();
  }
}

// Capture de secours : la page s'ouvre dans une vraie fenêtre ; quand la personne la ferme,
// on récupère tout le texte affiché (offre comprise, même après connexion ou vérification).
function capturerPage(url, parent) {
  return new Promise((resolve) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return resolve({ texte: '', erreur: 'Adresse invalide.' });
    const f = new BrowserWindow({ width: 1100, height: 900, parent: parent || undefined, title: "Attends que l'offre s'affiche (connecte-toi si besoin), puis FERME cette fenêtre : le texte sera capturé", webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    let fini = false;
    f.webContents.setWindowOpenHandler(({ url: u }) => { f.loadURL(u, { userAgent: agentNavigateur() }); return { action: 'deny' }; });
    f.on('page-title-updated', (e) => e.preventDefault());
    f.loadURL(url, { userAgent: agentNavigateur() }).catch(() => {});
    f.on('close', async (e) => {
      if (fini) return;
      e.preventDefault();
      fini = true;
      let res = { texte: '' };
      try { res = await f.webContents.executeJavaScript(EXTRAIRE, true); } catch (err) { /* page fermée */ }
      const adresse = f.webContents.getURL();
      f.destroy();
      resolve({ texte: res && res.texte || '', titre: res && res.titre || '', source: res && res.source || 'capture', adresse });
    });
  });
}

// Ouvre le site dans une vraie fenêtre (même session) pour accepter les cookies, passer
// « je ne suis pas un robot » ou se connecter. Résolu quand la fenêtre est fermée.
function ouvrirSiteVisible(url, parent) {
  return new Promise((resolve) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return resolve(false);
    const f = new BrowserWindow({ width: 1100, height: 850, parent: parent || undefined, title: 'Débloquer le site — ferme cette fenêtre quand les offres s\'affichent', webPreferences: { partition: PARTITION, sandbox: true, contextIsolation: true, nodeIntegration: false } });
    f.webContents.setWindowOpenHandler(({ url: u }) => { f.loadURL(u, { userAgent: agentNavigateur() }); return { action: 'deny' }; });
    f.loadURL(url, { userAgent: agentNavigateur() }).catch(() => {});
    f.on('closed', () => resolve(true));
  });
}

module.exports = { lireOffre, chercherOffres, ouvrirSiteVisible, capturerPage, agentNavigateur, PARTITION };
