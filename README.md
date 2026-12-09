# Candidature Express

Application disponible **en ligne** (rien à télécharger) et en **logiciel pour Mac et Windows**. Elle prépare, pour chaque offre d'emploi :
- un **CV d'une page adapté** à l'offre (les expériences utiles mises en avant, le reste retiré) ;
- une **lettre de motivation** que tu peux retoucher ou faire réécrire ;
- les **compétences demandées qui te manquent** et des **suggestions** (à ajouter seulement si c'est vrai) ;
- un **suivi** des candidatures, avec rappel de relance.

Elle **n'invente rien** : postes, employeurs et dates viennent toujours de ton profil.
Elle **n'envoie rien à ta place** : tu relis, puis tu postules toi-même.

## Ouvrir l'application
Adresse (une fois GitHub Pages activé, voir plus bas) :
**https://mestreguillaume72-rgb.github.io/candidature-express/**

Elle marche dans Safari ou Chrome, sur ordinateur et sur téléphone. Pour l'avoir comme une appli :
- **Android (Chrome)** : menu ⋮ → « Installer l'application ». Ensuite, dans Indeed, France Travail, LinkedIn… : **Partager → Candidature Express** envoie directement l'offre.
- **iPhone (Safari)** : Partager → « Sur l'écran d'accueil ».
- **Mac (Chrome)** : icône d'installation à droite de la barre d'adresse.

Chaque appareil garde ses propres données (dans le navigateur). Pour passer de l'un à l'autre : Réglages → Exporter mes données, puis Restaurer une sauvegarde sur l'autre appareil.

## Logiciel pour Mac et Windows
- **Mac** : macOS 12 Monterey ou plus récent, Mac Intel (`…-mac-x64.dmg`) ou Mac Apple M1/M2… (`…-mac-arm64.dmg`).
- **Windows** : Windows 10 ou 11 (`…-windows-installation.exe`).

Téléchargement : page **Releases** du dépôt GitHub (colonne de droite), dernière version.
- Mac : ouvre le `.dmg`, glisse « Candidature Express » dans Applications. Premier lancement : **clic droit → Ouvrir → Ouvrir** (le logiciel n'est pas signé par Apple, la signature est payante).
- Windows : lance le `.exe`. Si Windows affiche « Windows a protégé votre ordinateur » : **Informations complémentaires → Exécuter quand même**.

En plus de la version en ligne, le logiciel **ouvre lui-même la page de l'offre** (même les sites qui s'affichent avec JavaScript), y compris en mode sans clé, et **enregistre les PDF directement**.
Les données du logiciel sont séparées de celles du navigateur : utilise Exporter / Restaurer pour passer de l'un à l'autre.

## Nouvelles offres (veille quotidienne)
Onglet **Nouvelles offres**. Trois façons de chercher, combinables :
1. **Selon mes filtres** : un formulaire avec plusieurs intitulés et une grande liste de filtres.
2. **Selon mes recherches** : colle l'adresse d'une recherche faite sur n'importe quel site, avec tous ses filtres.
3. **Selon mon profil** : une recherche créée à partir de ton CV (postes, ville, mobilité), que tu ajustes.

**Filtres** :
- Poste : intitulés, mots obligatoires et mots exclus, niveau cadre ou non, expérience maximum.
- Lieu : ville, département, rayon, villes exclues, télétravail, permis.
- Contrat : CDI, CDD, intérim, alternance, stage, saisonnier, indépendant ; durée minimum d'un CDD ; temps plein ou partiel ; horaires exclus (nuit, week-end, 3×8, grands déplacements).
- Salaire : minimum par mois, an ou heure ; option pour cacher les offres sans salaire.
- Entreprise : exclure les agences d'intérim et les cabinets, liste noire, favorites.
- Annonce : date de publication, annonces sans description, accessibilité aux travailleurs handicapés.

**Pour éviter les annonces inutiles** :
- une **note de pertinence** de 0 à 100 par rapport à ton CV, gratuite, ou plus fine avec l'IA ;
- un seuil réglable, qui sépare les onglets « Pertinentes » et « Peu pertinentes » ;
- les doublons regroupés, même entre sites différents ;
- un signal « Déjà postulé dans cette entreprise » ;
- « Ignorer » avec une raison, puis des **filtres proposés** (jamais ajoutés sans ton accord) ;
- un **résumé du jour** et une notification.

**Sources** :

| Source | Fonctionnement |
|---|---|
| Adzuna (API officielle) | Clé gratuite sur developer.adzuna.com, à coller dans Réglages. |
| France Travail (API officielle) | Accès à demander sur francetravail.io (d'après des informations récentes, l'accès se fait sur demande). |
| Sites (Indeed, LinkedIn, HelloWork…) | Lus par le logiciel pour ordinateur. Ni Indeed ni LinkedIn n'ont d'API publique de recherche d'offres. Sur le web : bouton « Ouvrir sur les sites ». |
| IA (clé API Claude) | Recherche limitée aux sites choisis, et note fine des offres en option. |

**Toutes les pages** : le logiciel lit les pages de résultats une par une jusqu'à la dernière (arrêt automatique), jusqu'à 100 pages par site. Sans intitulé, il cherche quand même, sur tes critères seuls (lieu, contrat, date…).

**Lieu vérifié** : la ville de chaque offre est retrouvée dans la liste des communes de France (sur l'appareil) ; les offres hors de ton rayon sont écartées et la distance est affichée.

**Postuler** : l'onglet « Postuler et envoyer » indique comment postuler d'après l'annonce et prépare un mail à l'employeur avec ton CV et ta lettre (pièces jointes automatiques avec Mail ou Outlook sur Mac).

**Automatique** : le logiciel peut s'ouvrir au démarrage de l'ordinateur et chercher une fois par jour. La version web cherche quand tu l'ouvres.

## Sites d'offres pris en charge
Il suffit de **copier le lien de l'offre** (bouton Partager → Copier le lien) et de le coller. L'application reconnaît notamment :
France Travail (ex-Pôle emploi), Indeed, LinkedIn, Welcome to the Jungle, HelloWork (ex-RegionsJob), Apec, Cadremploi, Monster, Meteojob, JobTeaser, leboncoin Emploi, Glassdoor, Choisir le service public, Jobijoba / Jooble / Optioncarrière / Talent.com / Keljob, et les agences d'intérim (Adecco, Randstad, Manpower, Qapa, StaffMe…). Tout autre site marche aussi.

Avec la clé API, l'application lit l'offre elle-même ; si le site la bloque, elle cherche **la même offre** ailleurs. Si elle n'y arrive pas, elle te le dit et te demande de coller le texte de l'annonce. Certains sites (Indeed, LinkedIn, JobTeaser, leboncoin, Glassdoor) bloquent souvent la lecture automatique : ce sont des indications, à confirmer à l'usage.

## Quelle IA ? (onglet Réglages)
Au choix : **Claude** (recommandé, le plus complet), **ChatGPT**, **Mistral**, **Gemini**, ou **ta propre IA** si elle accepte le format OpenAI (Ollama, LM Studio, vLLM, OpenRouter…), installée sur ton ordinateur ou en ligne. Les coûts dépendent du fournisseur.

## Les deux façons d'utiliser l'IA (onglet Réglages)
| Mode | Coût | Comment ça marche |
|---|---|---|
| **Avec clé API Claude** | quelques centimes par candidature (estimation : ≈ 8 $ pour 100 avec Opus 5.5, ≈ 4 $ avec Sonnet 5.5) | Tout est automatique, lecture des liens incluse. |
| **Sans clé** | gratuit | L'application prépare une demande, tu la colles dans ChatGPT ou Claude, puis tu recolles la réponse. |

### Obtenir une clé API Claude
1. [console.anthropic.com](https://console.anthropic.com) : crée un compte.
2. **Billing** : ajoute un petit crédit (ex. 5 $). Quand il est épuisé, rien n'est débité en plus.
3. **API Keys** : crée une clé, colle-la dans **Réglages**, puis **Tester la clé**.

La clé reste dans ton navigateur. Elle n'est jamais dans les sauvegardes ni dans ce dépôt.

## Langues, aide et dossiers (1.7)
- **Langues** : français, anglais ou espagnol (Réglages → Langue). Tout l'écran change de langue ; tes données ne bougent pas. À part, la **langue du CV et de la lettre** : l'IA écrit dans cette langue, et les titres du CV et la date de la lettre suivent (les intitulés de postes, d'entreprises et de diplômes restent ceux de ton profil).
- **Aide** : onglet « Aide » (questions fréquentes avec recherche) et une bulle « ? » à côté de chaque champ, liste ou case, qui dit à quoi il sert et quoi y écrire.
- **📁 Tout dans un dossier** : le CV et la lettre (PDF et Word) et le texte de l'annonce, rangés dans un dossier au nom de la candidature (logiciel : dossier « Documents/Candidature Express/Candidatures », modifiable dans Réglages ; site : un fichier .zip).

## Utilisation
1. **Profil** : importe ton CV — **PDF, Word, photo (JPG, PNG) ou scan**, en un ou plusieurs fichiers. L'application reconnaît ce qui est écrit et remplit tout ton profil (identité, expériences, diplômes, compétences, langues). Avec la clé API, Claude lit directement le document ; sans clé, le texte des photos est reconnu sur ton appareil (sans Internet) puis analysé par copier-coller. Si ton profil existe déjà, tu peux le **compléter** sans doublon.
2. **Candidatures** : avec une annonce, ou **sans annonce** (candidature spontanée, agence d'intérim, CV général) ; galerie de 100 modèles de CV (du plus sobre au plus fun), éditeur pour tout personnaliser (police, couleurs, disposition…) et consignes de style libres.
   Avec une annonce : colle un ou plusieurs liens d'offres (un par ligne), le texte de l'annonce, ou **une capture d'écran de l'annonce** (choisie, glissée ou collée avec Cmd+V) : l'application en lit le texte.
3. Relis le **CV** (l'indicateur dit s'il tient sur une page) et la **lettre**, puis **Enregistrer en PDF** (fenêtre d'impression → « Enregistrer au format PDF ») ou **Télécharger en Word**.
4. **Vérifier et envoyer** : coche les vérifications, postule sur le site, puis « J'ai envoyé ma candidature ».
5. **Suivi** : statut, relance (7 jours par défaut), notes, export Excel.

## Mise en ligne (une seule fois, depuis le téléphone)
GitHub Pages est gratuit pour un dépôt **public** (pour un dépôt privé, il faut GitHub Pro).
Le dépôt ne contient aucune donnée personnelle ni clé : tes CV et ta clé restent dans ton navigateur.
1. github.com → ton dépôt → **Settings** → **General** → tout en bas « Change visibility » → **Public**.
2. **Settings** → **Pages** → Source : **Deploy from a branch** → branche **main**, dossier **/ (root)** → **Save**.
3. Attends 1 à 2 minutes, puis ouvre l'adresse indiquée en haut de la page Pages.

## Limites connues
- Un PDF scanné (image) ne contient pas de texte : utilise la version Word ou remplis à la main.
- Ancien format Word `.doc` : réenregistre-le en `.docx`.
- La version Word du CV est plus simple que le PDF et peut dépasser légèrement une page.

## Pour les développeurs
- Villes : `app/vendor/communes.js`, généré par `scripts/construire-communes.py` à partir du découpage administratif Etalab (Licence Ouverte) et des coordonnées [GeoNames](https://www.geonames.org) (CC-BY 4.0). Les petites communes sans coordonnées sont placées de façon approchée (code postal voisin, puis intercommunalité).
- HTML + JavaScript sans étape de construction ; bibliothèques dans `app/vendor/` (SDK Anthropic Apache-2.0, pdf.js Apache-2.0, mammoth BSD-2, docx MIT, Tesseract.js et données françaises Apache-2.0 dans `app/vendor/ocr/`, police Inter OFL-1.1 dans `app/vendor/polices/`, polices manuscrites des signatures et polices Lora / Montserrat des CV, OFL-1.1, dans `app/vendor/polices/signature/` et `app/vendor/polices/cv/`).
- Vérifications : `bash scripts/verifier.sh` (tests unitaires, contrôle de secrets, test navigateur si Playwright est présent, test du logiciel si Electron est installé dans `desktop/`).
- Logiciel : `desktop/` (Electron **43**, dernière version compatible macOS 12 — ne pas monter à 44+ sans abandonner Monterey). Fabriqué par GitHub Actions (`.github/workflows/logiciel.yml`) sur macOS et Windows ; publication d'une Release à chaque mise à jour de `main`.
