// Code injecté dans les pages par le logiciel : écrit dans des gabarits `…`, où « \s » devient « s ».
// Une barre oblique seule y casserait les expressions régulières (ex. lettres « s » supprimées).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const source = fs.readFileSync(path.join(__dirname, '..', 'desktop', 'lecteur-offre.js'), 'utf8');

test('code injecté : aucune barre oblique simple dans les gabarits', () => {
  for (const nom of ['EXTRAIRE', 'EXTRAIRE_LIENS']) {
    const m = new RegExp('const ' + nom + ' = `([\\s\\S]*?)`;').exec(source);
    assert.ok(m, nom + ' trouvé');
    const fautives = m[1].split('\n').filter(l => /(^|[^\\])\\[^\\`$]/.test(l));
    assert.deepEqual(fautives, [], nom + ' : ' + fautives.join(' | '));
    // Le code obtenu doit être valide et garder les « s ».
    const code = Function('return `' + m[1] + '`')();
    assert.doesNotThrow(() => new Function(code), nom + ' : code valide');
    assert.ok(!/replace\(\/s\+\//.test(code), nom + ' : « \\s » conservé');
  }
});
