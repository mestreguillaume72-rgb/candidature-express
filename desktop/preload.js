// Pont minimal et sûr entre l'interface et le programme (aucun accès direct au disque).
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('CEDesktop', {
  plateforme: process.platform,
  lireOffre: (url) => ipcRenderer.invoke('ce:lire-offre', String(url || '')),
  enregistrerPDF: (nom) => ipcRenderer.invoke('ce:enregistrer-pdf', String(nom || '')),
  copier: (texte) => ipcRenderer.invoke('ce:copier', String(texte || '')),
  coller: () => ipcRenderer.invoke('ce:coller'),
  ouvrirLien: (url) => ipcRenderer.invoke('ce:ouvrir-lien', String(url || '')),
  http: (req) => ipcRenderer.invoke('ce:http', req).then((r) => { if (r && r.status === 0) throw new Error(r.erreur || 'réseau'); return r; }),
  pdfEnvoi: (nom, dossier, racine) => ipcRenderer.invoke('ce:pdf-envoi', String(nom || ''), String(dossier || ''), String(racine || '')),
  fichierEnvoi: (nom, octets, dossier, racine) => ipcRenderer.invoke('ce:fichier-envoi', String(nom || ''), octets instanceof Uint8Array ? octets : new Uint8Array(octets || []), String(dossier || ''), String(racine || '')),
  choisirDossier: () => ipcRenderer.invoke('ce:choisir-dossier'),
  dossierDefaut: () => ipcRenderer.invoke('ce:dossier-defaut'),
  ouvrirDossier: (chemin) => ipcRenderer.invoke('ce:ouvrir-dossier', String(chemin || '')),
  ouvrirMail: (m) => ipcRenderer.invoke('ce:ouvrir-mail', m && typeof m === 'object' ? { client: String(m.client || ''), a: String(m.a || ''), objet: String(m.objet || ''), corps: String(m.corps || ''), lien: String(m.lien || ''), chemins: Array.isArray(m.chemins) ? m.chemins.map(String) : [] } : {}),
  capturerPage: (url) => ipcRenderer.invoke('ce:capturer-page', String(url || '')),
  debloquerSite: (url) => ipcRenderer.invoke('ce:debloquer-site', String(url || '')),
  chercherOffres: (url) => ipcRenderer.invoke('ce:chercher-offres', String(url || '')),
  demarrageAuto: (valeur) => ipcRenderer.invoke('ce:demarrage-auto', typeof valeur === 'boolean' ? valeur : null)
});
