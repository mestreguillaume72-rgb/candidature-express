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
  capturerPage: (url) => ipcRenderer.invoke('ce:capturer-page', String(url || '')),
  debloquerSite: (url) => ipcRenderer.invoke('ce:debloquer-site', String(url || '')),
  chercherOffres: (url) => ipcRenderer.invoke('ce:chercher-offres', String(url || '')),
  demarrageAuto: (valeur) => ipcRenderer.invoke('ce:demarrage-auto', typeof valeur === 'boolean' ? valeur : null)
});
