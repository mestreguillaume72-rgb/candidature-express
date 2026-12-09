// Candidature Express — programme pour Mac (macOS 12+) et Windows (10/11).
'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog, Menu, clipboard } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { lireOffre, chercherOffres, ouvrirSiteVisible, capturerPage } = require('./lecteur-offre');

const TEST = process.env.CE_TEST_DOSSIER || ''; // tests automatiques : enregistre sans boîte de dialogue
let fenetre = null;
if (TEST) app.setPath('userData', path.join(TEST, 'profil')); // tests : profil vierge à chaque fois

function estLienWeb(u) { return typeof u === 'string' && /^https?:\/\//i.test(u); }

// Fenêtre principale : une seule, recréée si elle a été fermée (Mac : le logiciel reste dans le Dock).
function fenetreVivante() { return fenetre && !fenetre.isDestroyed() ? fenetre : null; }
function montrerFenetre() {
  const f = fenetreVivante();
  if (!f) { creerFenetre(); return; }
  if (f.isMinimized()) f.restore();
  if (!f.isVisible()) f.show();
  f.focus();
}
function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 500,
    title: 'Candidature Express',
    backgroundColor: '#eef1f8',
    show: false,
    icon: path.join(__dirname, 'web', 'app', 'icones', 'icone-512.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  if (process.platform !== 'darwin') { try { fenetre.webContents.session.setSpellCheckerLanguages(['fr']); } catch (e) { /* dictionnaire absent */ } }
  const f = fenetre;
  // Affichée dès que la page est prête (pas de fenêtre blanche) ; au plus tard après 4 s quoi qu'il arrive.
  let montree = false;
  const montrer = () => { if (!montree && !f.isDestroyed()) { montree = true; f.show(); f.focus(); } };
  f.once('ready-to-show', montrer);
  setTimeout(montrer, 4000);
  f.on('closed', () => { if (fenetre === f) fenetre = null; });
  // Page qui plante ou ne se charge pas : on la recharge (une fois par minute au plus).
  let dernierRechargement = 0;
  const recharger = () => { if (f.isDestroyed() || Date.now() - dernierRechargement < 60000) return; dernierRechargement = Date.now(); f.webContents.reload(); };
  f.webContents.on('render-process-gone', recharger);
  f.webContents.on('did-fail-load', (_e, code, _d, _u, principal) => { if (principal && code !== -3) setTimeout(recharger, 500); });
  // Liens externes (offres, console Anthropic…) : navigateur habituel.
  fenetre.webContents.setWindowOpenHandler(({ url }) => { if (estLienWeb(url)) shell.openExternal(url); return { action: 'deny' }; });
  fenetre.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); if (estLienWeb(url)) shell.openExternal(url); } });
  // Clic droit : Couper / Copier / Coller / Tout sélectionner (+ corrections d'orthographe).
  fenetre.webContents.on('context-menu', (_e, p) => {
    const modele = [];
    (p.dictionarySuggestions || []).slice(0, 4).forEach((mot) => modele.push({ label: mot, click: () => fenetre.webContents.replaceMisspelling(mot) }));
    if (modele.length) modele.push({ type: 'separator' });
    if (p.isEditable) modele.push({ label: 'Couper', role: 'cut', enabled: p.editFlags.canCut });
    modele.push({ label: 'Copier', role: 'copy', enabled: p.editFlags.canCopy });
    if (p.isEditable) modele.push({ label: 'Coller', role: 'paste', enabled: p.editFlags.canPaste });
    modele.push({ type: 'separator' }, { label: 'Tout sélectionner', role: 'selectAll' });
    if (p.linkURL && estLienWeb(p.linkURL)) modele.push({ type: 'separator' }, { label: 'Copier le lien', click: () => clipboard.writeText(p.linkURL) });
    Menu.buildFromTemplate(modele).popup({ window: fenetre });
  });
  fenetre.loadFile(path.join(__dirname, 'web', 'index.html'));
}

ipcMain.handle('ce:lire-offre', async (_e, url) => {
  try { return await lireOffre(url); } catch (e) { return { texte: '', erreur: String(e && e.message || e) }; }
});

ipcMain.handle('ce:enregistrer-pdf', async (e, nom) => {
  const nomPropre = String(nom || 'document').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 80) + '.pdf';
  const pdf = await e.sender.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' }, preferCSSPageSize: true });
  let chemin;
  if (TEST) chemin = path.join(TEST, nomPropre);
  else {
    const o = { title: 'Enregistrer en PDF', defaultPath: path.join(app.getPath('documents'), nomPropre), filters: [{ name: 'PDF', extensions: ['pdf'] }] };
    const r = await (fenetreVivante() ? dialog.showSaveDialog(fenetreVivante(), o) : dialog.showSaveDialog(o));
    if (r.canceled || !r.filePath) return null;
    chemin = r.filePath;
  }
  fs.writeFileSync(chemin, pdf);
  if (!TEST) shell.showItemInFolder(chemin);
  return chemin;
});

// ---------- Envoi par mail : documents préparés dans Documents/Candidature Express/Envois ----------
function nomPropre(n, defaut) {
  const v = String(n || defaut).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 90);
  return !v || /^\.+$/.test(v) ? defaut : v; // jamais « . » ni « .. » (sortie du dossier)
}
// racine : '' = dossier des envois ; 'candidatures' = dossier des candidatures (par défaut
// Documents/Candidature Express/Candidatures) ; ou un dossier choisi par la personne dans la fenêtre
// « Choisir un dossier ». Seuls les dossiers choisis ainsi sont acceptés (mémorisés ici, côté logiciel) :
// la page ne peut pas imposer un autre emplacement.
function fichierDossiers() { return TEST ? path.join(TEST, 'dossiers-autorises.json') : path.join(app.getPath('userData'), 'dossiers-autorises.json'); }
function dossiersAutorises() {
  try { const l = JSON.parse(fs.readFileSync(fichierDossiers(), 'utf8')); return Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []; } catch (e) { return []; }
}
function autoriserDossier(d) {
  const l = dossiersAutorises().filter((x) => x !== d).concat([d]).slice(-20);
  try { fs.mkdirSync(path.dirname(fichierDossiers()), { recursive: true }); fs.writeFileSync(fichierDossiers(), JSON.stringify(l)); } catch (e) { /* mémoire seule */ }
}
function racineParDefaut() { return TEST ? path.join(TEST, 'candidatures') : path.join(app.getPath('documents'), 'Candidature Express', 'Candidatures'); }
function racineEnvois() { return TEST ? path.join(TEST, 'envois') : path.join(app.getPath('documents'), 'Candidature Express', 'Envois'); }
function racineCandidatures(choisie) {
  const c = choisie && path.isAbsolute(String(choisie)) ? path.resolve(String(choisie)) : '';
  return c && dossiersAutorises().indexOf(c) >= 0 ? c : racineParDefaut();
}
function dossierEnvoi(nom, racine) {
  const base = racine ? racineCandidatures(racine === 'candidatures' ? '' : racine) : racineEnvois();
  const d = path.join(base, nomPropre(nom, 'candidature'));
  fs.mkdirSync(d, { recursive: true });
  return d;
}
ipcMain.handle('ce:choisir-dossier', async () => {
  let choix = '';
  if (TEST) { choix = path.join(TEST, 'dossier-choisi'); fs.mkdirSync(choix, { recursive: true }); }
  else {
    const o = { title: 'Dossier où ranger mes candidatures', defaultPath: racineParDefaut(), properties: ['openDirectory', 'createDirectory'] };
    const r = await (fenetreVivante() ? dialog.showOpenDialog(fenetreVivante(), o) : dialog.showOpenDialog(o));
    choix = r.canceled || !r.filePaths[0] ? '' : path.resolve(r.filePaths[0]);
  }
  if (choix) autoriserDossier(choix);
  return choix;
});
ipcMain.handle('ce:dossier-defaut', () => racineParDefaut());
// N'ouvre qu'un dossier de candidature créé par le logiciel (jamais un fichier ni une application).
ipcMain.handle('ce:ouvrir-dossier', (_e, chemin) => {
  const c = path.resolve(String(chemin || ''));
  const racines = [racineParDefaut(), racineEnvois()].concat(dossiersAutorises()).map((r) => path.resolve(r));
  const dedans = racines.some((r) => c.startsWith(r + path.sep));
  let dossier = false;
  try { dossier = fs.statSync(c).isDirectory(); } catch (e) { dossier = false; }
  if (!dedans || !dossier || /\.(app|bundle|framework|pkg|command)$/i.test(c)) return false;
  if (!TEST) shell.openPath(c);
  return true;
});
ipcMain.handle('ce:pdf-envoi', async (e, nom, dossier, racine) => {
  const pdf = await e.sender.printToPDF({ pageSize: 'A4', printBackground: true, margins: { marginType: 'none' }, preferCSSPageSize: true });
  const chemin = path.join(dossierEnvoi(dossier, racine), nomPropre(nom, 'document') + '.pdf');
  fs.writeFileSync(chemin, pdf);
  return chemin;
});
ipcMain.handle('ce:fichier-envoi', (_e, nom, octets, dossier, racine) => {
  if (!(octets instanceof Uint8Array) || octets.length > 30 * 1024 * 1024) throw new Error('Fichier invalide.');
  const n = nomPropre(nom, 'document.docx');
  if (!/\.(docx|pdf|txt)$/i.test(n)) throw new Error('Type de fichier refusé.');
  const chemin = path.join(dossierEnvoi(dossier, racine), n);
  fs.writeFileSync(chemin, Buffer.from(octets));
  return chemin;
});
const SCRIPT_MAIL_APPLE = [
  'on run argv',
  'set dest to item 1 of argv',
  'tell application "Mail"',
  'set m to make new outgoing message with properties {subject:(item 2 of argv), content:(item 3 of argv) & return & return, visible:true}',
  'tell m',
  'if dest is not "" then make new to recipient at end of to recipients with properties {address:dest}',
  'delay 0.3',
  'repeat with i from 4 to count of argv',
  'make new attachment with properties {file name:((POSIX file (item i of argv)) as alias)} at after the last paragraph',
  'end repeat',
  'end tell',
  'activate',
  'end tell',
  'end run'
];
const SCRIPT_MAIL_OUTLOOK = [
  'on run argv',
  'set dest to item 1 of argv',
  'tell application "Microsoft Outlook"',
  'set m to make new outgoing message with properties {subject:(item 2 of argv), plain text content:(item 3 of argv)}',
  'if dest is not "" then make new to recipient at m with properties {email address:{address:dest}}',
  'repeat with i from 4 to count of argv',
  'make new attachment at m with properties {file:(POSIX file (item i of argv))}',
  'end repeat',
  'open m',
  'activate',
  'end tell',
  'end run'
];
function lancerAppleScript(lignes, args) {
  return new Promise((resolve, reject) => {
    const params = [];
    lignes.forEach((l) => params.push('-e', l));
    execFile('osascript', params.concat(args), { timeout: 30000 }, (err, _out, errOut) => (err ? reject(new Error(String(errOut || err.message).trim())) : resolve()));
  });
}
const WEBMAILS = /^https:\/\/(mail\.google\.com|outlook\.live\.com|outlook\.office\.com|compose\.mail\.yahoo\.com)\//;
// m = { client, a, objet, corps, chemins, lien } ; rien n'est envoyé : le message s'ouvre, prêt à relire.
ipcMain.handle('ce:ouvrir-mail', async (_e, m) => {
  m = m || {};
  const a = String(m.a || '').trim();
  if (a && !/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(a)) return { ok: false, erreur: 'Adresse du destinataire invalide.' };
  const base = TEST ? path.join(TEST, 'envois') : path.join(app.getPath('documents'), 'Candidature Express', 'Envois');
  const chemins = (Array.isArray(m.chemins) ? m.chemins : []).map(String).filter((c) => path.resolve(c).startsWith(path.resolve(base) + path.sep) && fs.existsSync(c));
  const lien = String(m.lien || '');
  const client = String(m.client || 'defaut');
  if (TEST) { fs.writeFileSync(path.join(TEST, 'dernier-mail.json'), JSON.stringify({ client, a, objet: m.objet, corps: m.corps, chemins, lien })); return { ok: true, methode: client === 'apple-mail' || client === 'outlook-mac' ? 'application' : 'lien', piecesJointes: client === 'apple-mail' || client === 'outlook-mac', dossier: chemins[0] ? path.dirname(chemins[0]) : '' }; }
  if (process.platform === 'darwin' && (client === 'apple-mail' || client === 'outlook-mac')) {
    try {
      await lancerAppleScript(client === 'apple-mail' ? SCRIPT_MAIL_APPLE : SCRIPT_MAIL_OUTLOOK, [a, String(m.objet || ''), String(m.corps || '')].concat(chemins));
      return { ok: true, methode: 'application', piecesJointes: true, dossier: chemins[0] ? path.dirname(chemins[0]) : '' };
    } catch (err) {
      // Repli : application mail par défaut + dossier des pièces jointes ouvert.
      if (/^mailto:/.test(lien)) await shell.openExternal(lien);
      if (chemins[0]) shell.showItemInFolder(chemins[0]);
      return { ok: true, methode: 'lien', piecesJointes: false, dossier: chemins[0] ? path.dirname(chemins[0]) : '', avertissement: String(err.message || err).slice(0, 300) };
    }
  }
  if (!/^mailto:/.test(lien) && !WEBMAILS.test(lien)) return { ok: false, erreur: 'Adresse de messagerie non reconnue.' };
  await shell.openExternal(lien);
  if (chemins[0]) shell.showItemInFolder(chemins[0]);
  return { ok: true, methode: 'lien', piecesJointes: false, dossier: chemins[0] ? path.dirname(chemins[0]) : '' };
});

ipcMain.handle('ce:copier', (_e, texte) => { clipboard.writeText(String(texte || '')); return true; });
ipcMain.handle('ce:coller', () => clipboard.readText());

ipcMain.handle('ce:ouvrir-lien', (_e, url) => { if (estLienWeb(url)) shell.openExternal(url); });

// Appels aux API officielles d'offres (liste fermée d'adresses autorisées).
const HOTES_API = ['api.adzuna.com', 'entreprise.francetravail.fr', 'api.francetravail.io', 'api.openai.com', 'api.mistral.ai', 'generativelanguage.googleapis.com'];
ipcMain.handle('ce:http', async (_e, req) => {
  try {
    const u = new URL(String(req && req.url || ''));
    // IA perso compatible OpenAI : seulement les adresses …/models et …/chat/completions,
    // en https, ou en http sur l'ordinateur lui-même / le réseau local.
    const iaPerso = /\/(models|chat\/completions)$/.test(u.pathname) && (u.protocol === 'https:' || (u.protocol === 'http:' && /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|[a-z0-9-]+\.local)$/i.test(u.hostname)));
    if (!iaPerso && (u.protocol !== 'https:' || !HOTES_API.includes(u.hostname))) return { status: 0, body: '', erreur: 'Adresse non autorisée.' };
    const methode = req.method === 'POST' ? 'POST' : 'GET';
    const entetes = {};
    for (const [k, v] of Object.entries(req.headers || {})) if (/^(authorization|accept|content-type)$/i.test(k)) entetes[k] = String(v);
    const rep = await fetch(u.toString(), { method: methode, headers: entetes, body: methode === 'POST' ? String(req.body || '') : undefined, signal: AbortSignal.timeout(30000) });
    return { status: rep.status, body: (await rep.text()).slice(0, 5000000) };
  } catch (e) { return { status: 0, body: '', erreur: String(e && e.message || e) }; }
});

ipcMain.handle('ce:capturer-page', (_e, url) => capturerPage(url, fenetreVivante()));
ipcMain.handle('ce:debloquer-site', (_e, url) => ouvrirSiteVisible(url, fenetreVivante()));

ipcMain.handle('ce:chercher-offres', async (_e, url) => {
  try { return await chercherOffres(url); } catch (e) { return { liens: [], erreur: String(e && e.message || e) }; }
});

// Lancer le logiciel à l'ouverture de la session (pour la veille quotidienne).
ipcMain.handle('ce:demarrage-auto', (_e, valeur) => {
  if (TEST) return !!valeur;
  if (typeof valeur === 'boolean') app.setLoginItemSettings({ openAtLogin: valeur });
  return app.getLoginItemSettings().openAtLogin;
});

// Téléchargements (Word, CSV, sauvegarde) : boîte « Enregistrer sous » dans Documents.
app.on('session-created', (s) => {
  s.on('will-download', (_e, item) => {
    if (TEST) item.setSavePath(path.join(TEST, item.getFilename()));
    else item.setSaveDialogOptions({ defaultPath: path.join(app.getPath('documents'), item.getFilename()) });
  });
});

const verrou = app.requestSingleInstanceLock();
if (!verrou) app.quit();
else {
  app.on('second-instance', () => { if (app.isReady()) montrerFenetre(); });
  app.whenReady().then(() => {
    // Menu « Édition » explicite : Cmd+C / Cmd+V (Mac) et Ctrl+C / Ctrl+V (Windows) partout.
    const edition = { label: 'Édition', submenu: [
      { label: 'Annuler', role: 'undo' }, { label: 'Rétablir', role: 'redo' }, { type: 'separator' },
      { label: 'Couper', role: 'cut' }, { label: 'Copier', role: 'copy' }, { label: 'Coller', role: 'paste' },
      { label: 'Coller sans mise en forme', role: 'pasteAndMatchStyle' }, { label: 'Tout sélectionner', role: 'selectAll' }
    ] };
    const presentation = { label: 'Présentation', submenu: [
      { label: 'Recharger', role: 'reload' }, { type: 'separator' },
      { label: 'Taille réelle', role: 'resetZoom' }, { label: 'Zoom avant', role: 'zoomIn' }, { label: 'Zoom arrière', role: 'zoomOut' }, { type: 'separator' },
      { label: 'Plein écran', role: 'togglefullscreen' }
    ] };
    if (process.platform === 'darwin') {
      Menu.setApplicationMenu(Menu.buildFromTemplate([
        { label: 'Candidature Express', submenu: [{ label: 'À propos', role: 'about' }, { type: 'separator' }, { label: 'Masquer', role: 'hide' }, { label: 'Masquer les autres', role: 'hideOthers' }, { type: 'separator' }, { label: 'Quitter', role: 'quit' }] },
        edition, presentation, { label: 'Fenêtre', role: 'windowMenu' }
      ]));
    } else {
      Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: 'Fichier', submenu: [{ label: 'Quitter', role: 'quit' }] }, edition, presentation]));
    }
    creerFenetre();
    // Clic sur l'icône du Dock : la fenêtre principale revient (les fenêtres invisibles de lecture des sites ne comptent pas).
    app.on('activate', () => montrerFenetre());
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
