# Candidature Express

Application pour ordinateur qui prépare, pour chaque offre d'emploi :
- un **CV d'une page adapté** à l'offre (les expériences utiles mises en avant, le reste retiré) ;
- une **lettre de motivation** que tu peux retoucher ou faire réécrire ;
- la liste des **compétences demandées qui te manquent** et des **suggestions** (à ajouter seulement si c'est vrai) ;
- un **suivi** des candidatures, avec rappel de relance.

L'application **n'invente rien** : postes, employeurs et dates viennent toujours de ton profil.
Elle **n'envoie jamais rien à ta place** : tu relis, puis tu postules toi-même.

## Installation sur Mac (aucun logiciel à installer)

1. Sur le Mac, ouvre cette page GitHub dans Safari ou Chrome.
2. Bouton vert **Code** → **Download ZIP**.
3. Ouvre le fichier `.zip` téléchargé : un dossier `candidature-express-…` apparaît. Range-le dans **Documents**.
4. Dans ce dossier, double-clique sur **`Candidature-Express.html`**. L'application s'ouvre dans ton navigateur.
5. Astuce : glisse ce fichier dans le Dock (à droite) pour l'ouvrir plus vite.

> Garde toujours le dossier `app` à côté de `Candidature-Express.html`.
> Utilise toujours le **même navigateur** : tes données sont enregistrées dans celui-ci.

## Les deux façons d'utiliser l'IA (onglet Réglages)

| Mode | Coût | Comment ça marche |
|---|---|---|
| **Avec clé API Claude** | quelques centimes par candidature (estimation : ≈ 8 $ pour 100 avec Opus 5.5, ≈ 4 $ avec Sonnet 5.5) | Tout est automatique, l'application lit elle-même l'adresse des offres. |
| **Sans clé** | gratuit | L'application prépare une demande, tu la colles dans ChatGPT ou Claude, puis tu recolles la réponse. |

Les coûts sont des **estimations**, pas des mesures.

### Obtenir une clé API Claude
1. Va sur [console.anthropic.com](https://console.anthropic.com) et crée un compte.
2. **Billing** : ajoute un petit crédit (ex. 5 $). Quand il est épuisé, rien n'est débité en plus.
3. **API Keys** : crée une clé, copie-la, colle-la dans **Réglages** de l'application, puis **Tester la clé**.

La clé reste dans ton navigateur, sur ton Mac. Elle n'est jamais dans les sauvegardes ni dans ce dépôt.

## Utilisation
1. **Mon profil** : importe ton CV (Word `.docx` ou PDF) ou remplis tout à la main. Mets **toutes** tes expériences.
2. **Candidatures** : colle une ou plusieurs adresses d'offres (une par ligne). Si le site demande une connexion (LinkedIn…), colle plutôt le texte de l'annonce.
3. Relis le **CV** (l'indicateur dit s'il tient sur une page), la **lettre**, puis **Enregistrer en PDF** (dans la fenêtre d'impression : « Enregistrer au format PDF ») ou **Télécharger en Word**.
4. **Vérifier et envoyer** : coche les vérifications, postule sur le site, puis « J'ai envoyé ma candidature ».
5. **Suivi** : statut, relance (7 jours par défaut), notes, export Excel.

## Sauvegarde
Tes données vivent dans le navigateur. **Réglages → Exporter mes données** régulièrement (fichier `.json`), surtout avant de vider l'historique du navigateur.

## Limites connues
- Un PDF scanné (image) ne contient pas de texte : utilise la version Word ou remplis à la main.
- Ancien format Word `.doc` : réenregistre-le en `.docx`.
- Certains sites d'offres bloquent la lecture automatique : colle le texte de l'annonce.
- La version Word du CV est plus simple que le PDF et peut dépasser légèrement une page.

## Pour les développeurs
- Aucune étape de construction : HTML + JavaScript, bibliothèques dans `app/vendor/` (licences : SDK Anthropic Apache-2.0, pdf.js Apache-2.0, mammoth BSD-2, docx MIT).
- Vérifications : `bash scripts/verifier.sh` (tests unitaires Node, contrôle de secrets, test navigateur si Playwright est présent).
