// Copie l'application web (index.html + app/) dans desktop/web pour l'emballer.
const fs = require('fs');
const path = require('path');
const racine = path.resolve(__dirname, '..');
const cible = path.join(__dirname, 'web');
fs.rmSync(cible, { recursive: true, force: true });
fs.mkdirSync(cible, { recursive: true });
fs.copyFileSync(path.join(racine, 'index.html'), path.join(cible, 'index.html'));
fs.cpSync(path.join(racine, 'app'), path.join(cible, 'app'), { recursive: true });
console.log('Application web copiée dans', cible);
