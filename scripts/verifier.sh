#!/usr/bin/env bash
# Vérifications avant chaque commit.
set -e
cd "$(dirname "$0")/.."
echo "== Tests unitaires (logique pure) =="
node --test tests/*.test.js
echo "== Syntaxe JavaScript =="
for f in app/core.js app/geo.js app/veille.js app/sources.js app/ai.js app/documents.js app/ui.js desktop/main.js desktop/preload.js desktop/lecteur-offre.js; do node --check "$f"; done
echo "== Recherche de secrets =="
if grep -rInE "sk-ant-(api|admin)[0-9]{2}-[A-Za-z0-9_-]{20,}" --exclude-dir=.git --exclude-dir=vendor --exclude-dir=node_modules . ; then
  echo "ÉCHEC : une clé API semble présente dans le dépôt."; exit 1
fi
echo "Aucune clé trouvée."
echo "== Test navigateur =="
if node -e "require('playwright')" 2>/dev/null; then node tests/navigateur.e2e.js && node tests/pages.e2e.js && node tests/fonctions.e2e.js && node tests/exploration.e2e.js; else echo "Playwright absent : test navigateur non lancé."; fi
echo "== Test du logiciel (Electron) =="
if [ -x desktop/node_modules/electron/dist/electron ] && command -v xvfb-run >/dev/null; then xvfb-run -a node tests/ordinateur.e2e.js 2>&1 | grep -E "^•|PASSÉS|ÉCHEC"; test "${PIPESTATUS[0]}" -eq 0; else echo "Electron absent : test du logiciel non lancé."; fi
echo "TOUT EST VERT"
