# CLAUDE.md — Règles du projet Candidature Express

## Contexte
- Guillaume, débutant, travaille depuis son téléphone (Claude, onglet Code). Utilisation sur
  **iMac Intel fin 2015, macOS Monterey 12.7.6** (Safari / Chrome). Ne jamais lui demander
  d'installer Claude Code, Node ou Python sur le Mac.
- Langue : **français** pour les réponses, la documentation, les commits et l'interface.

## Architecture
- Application 100 % locale : on double-clique `Candidature-Express.html` (ouvert en `file://`).
  Pas de serveur, pas d'étape de construction, scripts classiques (pas de modules ES).
- `app/core.js` : logique pure (testée par `node --test tests/*.test.js`). `app/ai.js` : IA et lecture
  des fichiers. `app/documents.js` : CV/lettre A4, PDF, Word. `app/ui.js` : interface.
- Bibliothèques figées dans `app/vendor/` (SDK Anthropic regroupé avec esbuild en IIFE,
  pdf.js 3.11 « legacy », mammoth, docx). Code compatible Safari 15+.
- Données : `localStorage` du navigateur ; sauvegarde/restauration JSON sans la clé API.

## Règles absolues
1. **Aucun fait inventé** dans le CV ou la lettre. Postes, employeurs et dates viennent du
   profil (`resolveCV`) ; les ids renvoyés par l'IA sont filtrés (`applyGeneration`).
   Ce qui manque va dans « compétences manquantes » / « suggestions », jamais dans le CV.
2. **Aucun envoi automatique** de candidature. La personne relit et postule elle-même.
3. **Aucun secret dans le dépôt** (clé API, vrai CV, données personnelles). `scripts/verifier.sh`
   doit rester vert.
4. CV limité à **une page A4** ; texte jamais réduit sous ~8,5 pt (au-delà : alerte).
5. Honnêteté : ne jamais écrire « testé sur Mac / Safari » sans retour de Guillaume.
   Les coûts affichés sont des estimations.

## Méthode
- Une étape = une branche `etape-NN-description` ; PR vers `main` seulement si Guillaume la demande.
- Avant chaque commit : `bash scripts/verifier.sh`.
- Format de réponse : résumé court, fichiers modifiés, vérifications réellement faites,
  ce qui n'a pas été vérifié, prochaine action simple (téléphone ou Mac).
