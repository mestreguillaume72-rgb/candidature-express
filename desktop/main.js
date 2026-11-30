// Candidature Express — programme pour Mac (macOS 12+) et Windows (10/11).
'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog, Menu, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { lireOffre, chercherOffres, ouvrirSiteVisible, capturerPage } = require('./lecteur-offre');

const TEST = process.env.CE_TEST_DOSSIER || ''; // tests automatiques : enregistre sans boîte de dialogue
let fenetre = null;
if (TEST) app.setPath('userData', path.join(TEST, 'profil')); // tests : profil vierge à chaque fois

function estLienWeb(u) { return typeof u === 'string' && /^https?:\/\//i.test(u); }

function creerFenetre() {
  fenetre = new BrowserWindow({
    width: 1280, height: 860, minWidth: 380, minHeight: 500,
    title: 'Candidature Express',
    backgroundColor: '#eef2f6',
    icon: path.join(__dirname, 'web', 'app', 'icones', 'icone-512.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: true }
  });
  if (process.platform !== 'darwin') { try { fenetre.webContents.session.setSpellCheckerLanguages(['fr']); } catch (e) { /* dictionnaire absent */ } }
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
    const r = await dialog.showSaveDialog(fenetre, { title: 'Enregistrer en PDF', defaultPath: path.join(app.getPath('documents'), nomPropre), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return null;
    chemin = r.filePath;
  }
  fs.writeFileSync(chemin, pdf);
  if (!TEST) shell.showItemInFolder(chemin);
  return chemin;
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

ipcMain.handle('ce:capturer-page', (_e, url) => capturerPage(url, fenetre));
ipcMain.handle('ce:debloquer-site', (_e, url) => ouvrirSiteVisible(url, fenetre));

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
  app.on('second-instance', () => { if (fenetre) { if (fenetre.isMinimized()) fenetre.restore(); fenetre.focus(); } });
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
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) creerFenetre(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
