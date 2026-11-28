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

module.exports = { lireOffre, agentNavigateur };
