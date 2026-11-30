// Lit une offre d'emploi dans une fenêtre invisible (vrai navigateur Chromium),
// pour les sites qui affichent l'offre avec du JavaScript.
// Priorité aux données structurées « JobPosting » (schema.org) que publient beaucoup de sites.
'use strict';
const { BrowserWindow } = require('electron');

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
  const bloque = /captcha|access denied|just a moment|v\\u00e9rifi(er|ons) que vous|are you a robot|unusual traffic|forbidden|connectez-vous pour|sign in to view|log in to view/i.test(texte.slice(0, 2000)) && texte.length < 3000;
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
    webPreferences: { partition: 'offres', sandbox: true, contextIsolation: true, nodeIntegration: false, images: false, backgroundThrottling: false }
  });
  const wc = fenetre.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.session.on('will-download', (e) => e.preventDefault());
  try {
    const chargement = wc.loadURL(url, { userAgent: agentNavigateur() }).catch(() => { /* redirections : on lit quand même */ });
    await Promise.race([chargement, pause(options.delaiChargement || 25000)]);
    // Laisse le temps aux sites « JavaScript » d'afficher l'offre ; on relit jusqu'à 3 fois.
    let res = { texte: '' };
    for (let essai = 0; essai < 3; essai++) {
      await pause(essai === 0 ? 1500 : 2500);
      try { res = await wc.executeJavaScript(EXTRAIRE, true); } catch (e) { res = { texte: '' }; }
      if (res && (res.source === 'jobposting' || (res.texte && res.texte.length > 1500))) break;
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
  for (const a of document.querySelectorAll('a[href]')) {
    const url = a.href;
    if (!/^https?:/i.test(url) || vus.has(url)) continue;
    vus.add(url);
    const bloc = a.closest('li, article, [data-jk], [data-testid*="job"], [class*="job"], [class*="offre"], [class*="card"]') || a.parentElement;
    const titre = (a.getAttribute('aria-label') || a.innerText || a.title || '').replace(/\\s+/g, ' ').trim();
    const extrait = bloc ? (bloc.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 300) : '';
    out.push({ url, titre: titre.slice(0, 200), extrait });
    if (out.length >= 400) break;
  }
  return { liens: out, texte: (document.body ? document.body.innerText : '').slice(0, 1500) };
})()`;

// Ouvre une page de résultats de recherche et renvoie les liens trouvés.
async function chercherOffres(url, options) {
  options = options || {};
  if (typeof url !== 'string' || !/^https?:\/\/[^\s]+$/i.test(url)) return { liens: [], erreur: 'Adresse invalide.' };
  const fenetre = new BrowserWindow({
    show: false, width: 1280, height: 1600,
    webPreferences: { partition: 'offres', sandbox: true, contextIsolation: true, nodeIntegration: false, images: false, backgroundThrottling: false }
  });
  const wc = fenetre.webContents;
  wc.setAudioMuted(true);
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  try {
    const chargement = wc.loadURL(url, { userAgent: agentNavigateur() }).catch(() => {});
    await Promise.race([chargement, pause(options.delaiChargement || 25000)]);
    await pause(2000);
    // Fait défiler pour charger les résultats affichés au fur et à mesure.
    for (let i = 0; i < 3; i++) {
      try { await wc.executeJavaScript('window.scrollTo(0, document.body.scrollHeight); true', true); } catch (e) {}
      await pause(1200);
    }
    let res;
    try { res = await wc.executeJavaScript(EXTRAIRE_LIENS, true); } catch (e) { res = { liens: [], texte: '' }; }
    const bloque = /captcha|access denied|just a moment|are you a robot|unusual traffic|connectez-vous|sign in/i.test(res.texte || '') && (res.liens || []).length < 15;
    return { liens: res.liens || [], bloque, adresse: wc.getURL() };
  } finally {
    if (!fenetre.isDestroyed()) fenetre.destroy();
  }
}

module.exports = { lireOffre, chercherOffres, agentNavigateur };
