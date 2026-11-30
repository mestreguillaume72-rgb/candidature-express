# CLAUDE.md — Règles du projet Candidature Express

## Contexte
- L'utilisateur, débutant, travaille depuis son téléphone (Claude, onglet Code) et utilise
  l'application sur un iMac ancien (macOS Monterey, Safari / Chrome) et sur téléphone.
  Ne jamais lui demander d'installer quoi que ce soit (ni Node, ni Python, ni Claude Code).
- Langue : **français** pour les réponses, la documentation, les commits et l'interface.

## Architecture
- Application web **en ligne** (GitHub Pages) : on ouvre un lien, rien à télécharger.
  Installable (manifest + `sw.js`), partage Android (`share_target` → `?lien=&texte=`).
  Fonctionne aussi en ouvrant `index.html` en local. Pas de serveur à nous, pas d'étape de
  construction, scripts classiques (pas de modules ES).
- Logiciel Mac/Windows : `desktop/` (Electron **43.x figé** : dernière version compatible
  macOS 12 ; ne pas passer à 44+). `preparer.js` copie l'appli web dans `desktop/web`.
  `lecteur-offre.js` lit l'offre dans une fenêtre invisible (JobPosting puis texte), `main.js`
  enregistre les PDF (`printToPDF`). Pont `window.CEDesktop` (preload, isolé, sandbox).
  Installeurs fabriqués par `.github/workflows/logiciel.yml` (Release sur `main`).
- Sites d'offres français : `SITES_EMPLOI` et `analyserUrl` dans `core.js` (lien simplifié,
  conseils). Avec clé API : `web_fetch` puis `web_search` de secours pour retrouver la même offre.
- Veille des offres : `app/veille.js` (logique pure : adresses de recherche, `estLienOffre`,
  `cleOffre`, `fusionnerOffres`, `rechercheDue`), vue « Nouvelles offres » dans `ui.js`,
  `chercherOffres` dans `desktop/lecteur-offre.js`. Adresses « à confirmer » = non vérifiées.
  Filtres `raisonsExclusion`, note `notePertinence`, doublons `empreinteOffre`, apprentissage
  `suggestionsFiltres`. API Adzuna / France Travail : `app/sources.js` (dans le logiciel, appels
  via `ce:http` limité à une liste d'hôtes). Indeed et LinkedIn n'ont pas d'API publique.
- Import CV : `lireFichiers` / `analyserCV` dans `ai.js` (PDF texte, PDF scanné → images,
  photos → images ; avec clé : images envoyées à Claude ; sans clé : OCR Tesseract local,
  `app/vendor/ocr/`, français `best_int`). `completerProfil` dans `core.js`.
- IA au choix : `FOURNISSEURS` dans `ai.js` (Claude via SDK ; ChatGPT/Mistral/Gemini/IA perso via
  l'interface compatible OpenAI `appelerAutre`, JSON `response_format`). Les liens d'offres et la
  recherche web ne marchent qu'avec Claude. Dans le logiciel, `ce:http` accepte aussi …/models et
  …/chat/completions en https ou en http local (IA perso).
- Assistant : `contexteAssistant`, `buildPromptAssistant`, `appliquerActionAssistant` (liste
  fermée d'actions, appliquées seulement sur clic) dans `core.js` ; panneau dans `ui.js`.
  Corrections : `developperAbreviations` (automatique, sans IA), `buildCorrectionPrompt` /
  `comparerCorrections` (refus si le texte change trop ou si un chiffre change).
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
5. Honnêteté : ne jamais écrire « testé sur Mac / Safari / téléphone » sans retour de l'utilisateur.
   Ne jamais affirmer qu'un site d'offres est lisible sans l'avoir constaté.
   Les coûts affichés sont des estimations.

## Méthode
- Une étape = une branche `etape-NN-description` ; PR vers `main` seulement si l'utilisateur la demande.
- Avant chaque commit : `bash scripts/verifier.sh`. Après un changement de fichiers servis,
  monter la version de cache dans `sw.js` et `VERSION` dans `core.js`.
- Format de réponse : résumé court, fichiers modifiés, vérifications réellement faites,
  ce qui n'a pas été vérifié, prochaine action simple (téléphone ou Mac).
