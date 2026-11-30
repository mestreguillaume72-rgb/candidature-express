// Pont minimal et sûr entre l'interface et le programme (aucun accès direct au disque).
'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('CEDesktop', {
  plateforme: process.platform,
  lireOffre: (url) => ipcRenderer.invoke('ce:lire-offre', String(url || '')),
  enregistrerPDF: (nom) => ipcRenderer.invoke('ce:enregistrer-pdf', String(nom || '')),
  ouvrirLien: (url) => ipcRenderer.invoke('ce:ouvrir-lien', String(url || '')),
  chercherOffres: (url) => ipcRenderer.invoke('ce:chercher-offres', String(url || '')),
  demarrageAuto: (valeur) => ipcRenderer.invoke('ce:demarrage-auto', typeof valeur === 'boolean' ? valeur : null)
});
