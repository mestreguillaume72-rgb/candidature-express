# Journal des versions

## 1.6.0 — CV sans annonce, modèles de CV, refaire le CV (étape 12)
- Candidatures → « Sans annonce » : CV pour une candidature spontanée, une inscription en agence
  d'intérim ou un CV général (poste visé, contrat, entreprise ou agence, adresse, destinataire,
  secteur, ville, raisons), avec une lettre de candidature spontanée en option. L'en-tête de la
  lettre reprend le destinataire et l'adresse de l'entreprise.
- Galerie de 100 modèles de CV, créés pour l'application (libres de droits), du plus sobre au plus
  fun : 6 dispositions, 8 styles de titres, 3 affichages des compétences, 5 polices (Inter, Montserrat,
  Lora, Georgia, Arial), 14 couleurs, décors (cadre, dégradé, diagonales, pois, cercles, coins,
  vagues, confettis), photo ronde, carrée ou hexagonale. Filtres par style (Fun, Classiques,
  Modernes, Créatifs, Minimalistes, Élégants, Cadres, Intérim, Premier emploi, Parcours long),
  curseur « sobre ↔ fun », recherche, aperçus réels avec ton CV. Modèle « Lisible par les robots (ATS) ».
- Éditeur « Personnaliser » : police, couleur (palette ou libre), taille du texte, disposition,
  titres, compétences, décor, forme de la photo, formation en premier, frise, encadrés, en-tête centré.
- Les 100 modèles sont vérifiés : une page A4 et un texte jamais sous 8,5 pt.
- Vérification complète avant publication : exploration automatique de tous les écrans (ordinateur et
  téléphone, clair et sombre), relecture indépendante du code. Corrigé : infos du modèle « Pratique »
  perdues en disposition à gauche ; titre trop grand des certifications (modèle Duo) ; photo dans le
  Word du modèle ATS ; lettre vide jointe au mail d'une candidature sans lettre ; « Refaire » et
  « Régénérer » qui perdaient la mise en page personnalisée ; petits textes sous 8,5 pt ;
  candidature sans annonce : consignes contradictoires retirées et écran de reprise si la génération échoue.
- Consignes de style en texte libre (« CV court et moderne, mets en avant mes CACES »), suivies par
  l'IA pour le contenu et, en « Automatique », pour le modèle.
- « Refaire ce CV avec mes consignes » : CV refait sans toucher à la lettre, avec Annuler.
- Note : le fichier Word du CV garde une mise en page simple, quel que soit le modèle.

## 1.5.0 — signature, sélection multiple, liste propre, corrections, effets vivants (étape 11)
- Signature des lettres (Profil → Ma signature) : dessinée à la main (souris, trackpad, doigt),
  nom écrit dans une écriture manuscrite au choix (4 styles), ou photo d'une signature sur papier
  (fond retiré). Ajoutée en bas de la lettre, PDF et Word ; case « Signer mes lettres » ;
  jamais envoyée à l'IA.
- Correction : les offres lues sur Indeed perdaient leurs « s » (« Con eiller », « Limoge »).
- Correction : « Lyon 01 - 69 » (Apec) était lu comme le département de l'Ain ; arrondissement
  puis département désormais reconnus, offres hors rayon écartées.
- Correction : un lien vers une page de recherche (et non vers l'annonce) pouvait être gardé
  comme offre. Ces liens sont refusés ; « Ouvrir l'annonce » reconstruit le lien direct grâce
  au numéro de l'offre, sinon avertit et propose « Chercher l'annonce ».
- Offres : cases à cocher, « Tout sélectionner », Ignorer / Marquer comme vues / Supprimer en une fois.
- « Nettoyer avec mes critères actuels » (retire les offres hors critères et les liens douteux),
  « Vider toute la liste » (avec annulation), « Afficher plus ».
- Mémoire permanente des offres ignorées ou retirées : elles ne reviennent plus, même après un
  nettoyage ou quand la liste dépasse sa taille maximale (1 000 offres) ; « Oublier » pour la remettre à zéro.
- Design : barre latérale claire en thème clair ; tuiles inclinées en 3D sous la souris ; onde au
  clic ; confettis quand une candidature est envoyée ; listes en cascade ; étoiles dans l'accueil ;
  reflet sur les jauges ; pastille de nouvelles offres qui pulse.

## 1.4.0 — design « néon vivant » (étape 10)
- Nouvelle palette indigo / violet / cyan, bordures lumineuses en dégradé sur les cartes.
- Lumière qui suit la souris sur les cartes, les candidatures et les offres.
- Fond avec grille « high-tech » qui s'estompe ; titres en dégradé.
- Accueil : bandeau au dégradé mouvant, grille, anneau du profil en orbite.
- Boutons principaux au dégradé qui glisse ; halos néon ; logo qui « respire ».
- Travail en cours : barre de scan lumineuse et voyant clignotant ; nouvelles offres au liseré pulsant.
- Notifications en verre sombre qui glissent ; barre d'onglets du téléphone en verre néon.
- Animations limitées à de petites zones (fluide sur un Mac ancien), coupées si le système
  demande moins d'animations ; aucun effet à l'impression.

## 1.3.0 — lieu vérifié, mails, profils de recherche, explications (étape 09)
- Recherche : bouton « Arrêter la recherche » (arrêt propre, offres déjà trouvées gardées).
- Lieu vérifié sur l'appareil, sans Internet : base de toutes les communes de France
  (app/vendor/communes.js). La ville de la recherche est contrôlée pendant la saisie ; chaque
  offre est placée sur la carte et écartée si elle est hors du rayon (distance affichée).
  Rayon au choix, dont « Uniquement cette ville ». Option pour cacher les offres dont la ville
  n'est pas reconnue. France Travail reçoit le code de la ville (plus précis que le département).
- « Tester les sites » (logiciel) : tableau site par site (lecture, offres, villes, rayon).
- Profils de recherche : « Enregistrer comme profil », réutiliser, supprimer (avec annulation) ;
  bouton « Supprimer » pour chaque recherche.
- Candidature : boutons de téléchargement du CV et de la lettre (PDF ou Word) dans chaque onglet.
- Onglet « Postuler et envoyer » : comment postuler d'après l'annonce (adresse mail, nom,
  téléphone, consigne — jamais inventés), bouton vers l'annonce, « Contacter par mail ».
- Mail : adresses enregistrées dans Réglages (Mail ou Outlook du Mac avec pièces jointes
  automatiques ; Gmail, Outlook.com, Yahoo ou application par défaut). Destinataire prérempli
  si l'annonce donne une adresse. Rien n'est envoyé sans toi.
- Explications « ? » sur les réglages et champs importants.
- Après relecture : un nom de région (« Bretagne », « Pays de la Loire »…) ou une ville citée au
  passage dans l'annonce ne fait jamais écarter une offre (elle passe « à vérifier ») ; communes
  d'outre-mer ajoutées ; nom, téléphone et lien de contact donnés par l'IA vérifiés dans le texte
  de l'annonce ; adresse mail mieux découpée ; partage sur iPhone fiabilisé.

## 1.2.0 — annonce en capture d'écran (étape 08)
- Nouvelle offre : zone « Capture(s) d'écran de l'annonce » (choisir, glisser-déposer ou
  coller avec Cmd+V / Ctrl+V, jusqu'à 6 captures, PDF accepté). L'application lit le texte
  de l'annonce puis génère le CV et la lettre comme d'habitude.
- Avec une IA branchée : l'IA recopie fidèlement l'annonce (sans rien inventer) ; si l'image
  ne montre pas une annonce, message clair. Si l'IA ne sait pas lire les images (ex. IA perso),
  ou en mode sans clé : reconnaissance du texte sur l'appareil, sans Internet.
- Dans une candidature existante : bouton « Lire la capture et ajouter son texte ».

## 1.1.0 — toutes les pages, recherche sans intitulé, lecture des offres (étape 08)
- Recherche : toutes les pages de résultats sont lues, une par une, jusqu'à la dernière
  (arrêt automatique quand une page n'apporte plus d'offre nouvelle, est vide ou bloquée).
  Réglable : toutes (jusqu'à 100), 30, 10, 3 ou 1 page par site. Le rapport indique le nombre
  de pages lues par site. Fonctionne aussi pour les adresses collées des sites connus.
- API Adzuna et France Travail : pages suivantes lues aussi (au plus 500 / 1 500 offres par intitulé).
- Sans intitulé : la recherche se fait quand même, sur les critères seuls (lieu, contrat,
  date, salaire…), tous métiers confondus. Bouton « Utiliser les postes de mon CV ».
- Lien d'une offre (ex. France Travail) : correction d'un faux « site bloqué » causé par le
  lien « Connectez-vous pour postuler » ; attente plus longue des pages lentes ; si la lecture
  automatique échoue, l'offre s'ouvre dans une fenêtre et son texte est capturé quand on la ferme
  (plus besoin de copier-coller).

## 1.0.0 — design « haut de gamme » (étape 08)
- Police Inter intégrée (même rendu sur Mac et Windows, chiffres alignés).
- Mode sombre complet (Réglages → Apparence : clair, sombre ou automatique).
- Cartes en verre dépoli sur fond en dégradés doux ; apparition animée des blocs ; chiffres
  animés sur l'accueil ; reflet sur les boutons principaux ; indicateur lumineux du menu actif.
- Pastilles colorées aux initiales des entreprises (offres, candidatures) ; carte profil
  (photo ou initiales, titre, % rempli) en bas de la barre latérale.
- Accueil : graphique « Ton activité cette semaine » (candidatures préparées et envoyées).

## 0.9.2 — intitulés, pages multiples, adresses collées (étape 08)
- Correction majeure : une recherche sans « Intitulés recherchés » n'interrogeait aucun site
  (Indeed, LinkedIn, France Travail…). Les postes du CV sont désormais utilisés à la place,
  avec une alerte claire ; s'il n'y en a pas non plus, le rapport le dit.
- Plusieurs pages de résultats lues par site (1 à 5, 3 par défaut) : beaucoup plus d'offres.
- Adresse collée qui ressemble à un formulaire vide (sans « ? ») : alerte avec la marche à suivre.

## 0.9.1 — correctif lecture des sites (étape 07)
- Correction : le texte associé à chaque offre lue sur un site pouvait mélanger plusieurs
  offres voisines (ex. listes LinkedIn) ; un mot exclu ou un contrat d'une voisine écartait
  alors toutes les offres. L'extrait est maintenant limité à l'offre elle-même.

## 0.9.0 — nouveau design et lecture des sites de secours (étape 07)
- Design 2027 : barre de navigation latérale sur ordinateur, en-tête d'accueil en dégradé avec
  anneau de progression du profil, cartes arrondies à relief doux, boutons en dégradé, tuiles
  avec pictogrammes, notes de pertinence en anneaux ; deux colonnes de tuiles sur téléphone.
- Pages de résultats non reconnues (ex. site collé à la main) : l'IA trie les liens de la page
  pour garder les offres (adresses inventées refusées), sinon reconnaissance « large » sans IA
  (liens du même site, liste de résultats).

## 0.8.2 — lecture des sites plus fiable et rapport par site (étape 07)
- « Résultat site par site » après chaque recherche : offres vues, nouvelles, pertinentes,
  écartées par les filtres, déjà connues ; site bloqué, aucune offre reconnue (adresse de
  recherche à corriger) ou erreur, avec boutons « Ouvrir » et « Débloquer ».
- « Débloquer » (logiciel) : le site s'ouvre dans une vraie fenêtre pour accepter les cookies,
  passer la vérification anti-robot ou se connecter ; cet accès est gardé pour les recherches
  suivantes (session conservée sur l'ordinateur).
- Lecture plus patiente des sites qui s'affichent en JavaScript (jusqu'à ~15 s, défilement) ;
  offres Indeed reconnues par leur identifiant ; détection de blocage plus juste.

## 0.8.1 — supprimer et ajouter partout (étape 06, suite)
- Croix × pour supprimer sur chaque élément : expériences, missions (une par une), formations,
  compétences, langues, certifications, projets, centres d'intérêt, champs d'identité et
  accroche, candidatures (liste et suivi), recherches, sites surveillés.
- Plus de confirmation à chaque fois : suppression immédiate avec bouton « Annuler » pendant
  8 secondes.
- « + Ajouter » sous chaque liste (missions, compétences, intérêts) ; Entrée pour ajouter vite.

## 0.8.0 — assistant et corrections automatiques (étape 06)
- Assistant intégré (bulle « Assistant ») : discussion avec Claude ou l'IA choisie, qui connaît
  le profil et la candidature ouverte (offre, CV adapté, lettre) ; modifications proposées
  (lettre, objet, accroche, titre, missions, compétences, intérêts) appliquées seulement après
  clic sur « Appliquer » ; rien d'inventé ; historique par candidature.
- Abréviations développées automatiquement, sans IA (« févr. » → « février », « sté » →
  « société »…) dans le profil, à l'import et dans les textes générés.
- « Corriger les fautes de mon profil » : relecture par l'IA, chaque correction montrée avant
  application ; les corrections qui changent trop le texte ou un chiffre sont écartées.

## 0.7.0 — au choix : Claude, ChatGPT, Mistral, Gemini ou ton IA (étape 05)
- Réglages : choix du fournisseur d'IA. Claude (le plus complet : lit les liens et cherche des
  offres sur le web), ChatGPT (OpenAI), Mistral, Gemini, ou « Autre IA compatible OpenAI »
  (Ollama, LM Studio, vLLM, OpenRouter… ou ta propre IA, sur l'ordinateur ou en ligne, clé
  facultative). Liste des modèles chargée depuis le fournisseur, modèle choisi automatiquement.
- Avec une autre IA que Claude : l'offre est lue par le logiciel ; sur le web, message clair
  pour coller le texte de l'annonce.

## 0.6.1 — copier-coller, sites ajoutés, référence des offres (étape 05)
- Logiciel : copier-coller réparé (menu Édition explicite, Cmd/Ctrl+C/V, clic droit Couper /
  Copier / Coller / Tout sélectionner, corrections d'orthographe) ; boutons « Coller » à côté
  des champs de liens.
- « Mes sites à surveiller » : n'importe quel site (ex. gojob.com) ajouté par son lien de page
  de résultats, visité à chaque recherche ; encart « Crée ta première recherche ».
- Référence de l'offre repérée (lien ou texte) et affichée : « Offre n° … vue sur … » (offres,
  candidatures, suivi, export).
- Objet de la lettre : « Réponse à l'annonce n° … de France Travail concernant le poste de … ».

## 0.6.0 — CV en photo ou scanné, nouveau design (étape 04, suite)
- Import du CV en PDF, Word, photo (JPG, PNG) ou PDF scanné, en un ou plusieurs fichiers ;
  reconnaissance du texte : par Claude (clé API) ou sur l'appareil sans Internet (Tesseract,
  français) ; profil rempli automatiquement, ou complété sans doublon.
- Nouveau design : accueil avec tableau de bord (profil, offres pertinentes, candidatures prêtes,
  relances) et étapes guidées ; icônes ; barre d'onglets en bas sur téléphone ; cartes, boutons
  et champs retravaillés ; zone de dépôt du CV.

## 0.5.0 — filtres complets, pertinence et sources officielles (étape 04, suite)
- Plusieurs intitulés par recherche, mots obligatoires, grande liste de filtres (lieu, télétravail,
  permis, contrats, durée de CDD, temps de travail, horaires, salaire, expérience, niveau, intérim,
  cabinets, liste noire, favoris, description, handicap).
- Recherche selon le profil (créée depuis le CV).
- Note de pertinence 0-100 (gratuite, ou par l'IA avec explication), seuil, tri.
- Doublons entre sites regroupés, « déjà postulé », ignorer avec raison et filtres proposés,
  résumé du jour.
- Sources officielles : Adzuna (clé gratuite) et France Travail (accès sur demande).

## 0.4.0 — veille des nouvelles offres (étape 04)
- Onglet « Nouvelles offres » : recherches enregistrées (mots-clés, ville, rayon, département,
  contrat, période, mots exclus, sites, adresses de recherche collées).
- Recherche à la demande ou automatique une fois par jour ; offres dédoublonnées (même offre
  vue par plusieurs liens), mots exclus filtrés ; « Préparer la candidature » en un clic.
- Logiciel : lecture des pages de résultats sans clé, ouverture au démarrage, notification.
- Web : recherche par l'IA limitée aux sites choisis (clé API) ; sans clé, liens directs.

## 0.3.0 — logiciel Mac et Windows (étape 03)
- La lettre est toujours rédigée par l’application (offre + profil) ; si elle manque, bouton
  « Rédiger la lettre ». La modifier reste facultatif.
- Logiciel installable : Mac (macOS 12 minimum, Intel et Apple Silicon) et Windows 10/11.
- Le logiciel lit lui-même la page de l'offre (données JobPosting ou texte affiché, y compris
  sites en JavaScript), aussi en mode sans clé ; repli sur l'IA puis sur le copier-coller.
- PDF du CV et de la lettre enregistrés directement (A4, une page vérifiée).
- Installeurs fabriqués automatiquement par GitHub (Mac et Windows) et publiés en Release.

## 0.2.0 — application en ligne (étape 02)
- Application web à ouvrir par un lien (GitHub Pages) : plus rien à télécharger.
- Installable sur téléphone et ordinateur ; partage direct depuis les applis d'emploi (Android).
- Reconnaissance des sites d'offres français (France Travail, Indeed, LinkedIn, Welcome to the
  Jungle, HelloWork, Apec, Cadremploi, Monster, Meteojob, JobTeaser, leboncoin, Glassdoor,
  Choisir le service public, agrégateurs, intérim) avec lien simplifié et conseils.
- Lecture du lien par l'IA, puis recherche de la même offre ailleurs si le site bloque ;
  sinon, demande claire de coller le texte de l'annonce.
- Fonctionnement hors ligne de l'interface ; en-tête compact sur téléphone.

## 0.1.0 — première version (étape 01)
- Profil complet : identité, photo, accroche, expériences, formations, compétences (métier,
  logiciels, qualités), langues, certifications, projets, centres d'intérêt.
- Import du CV Word (.docx) ou PDF, analysé par l'IA pour remplir le profil.
- Deux modes d'IA : clé API Claude (automatique, lecture des adresses d'offres) ou sans clé
  (copier-coller dans ChatGPT / Claude).
- Génération par offre : CV d'une page adapté (expériences triées, missions reformulées sans
  invention), lettre de motivation (ton, longueur, réécriture guidée), mots-clés, compétences
  manquantes, suggestions.
- Aperçu A4 avec indicateur « tient sur une page », export PDF (impression) et Word.
- Envoi manuel avec liste de vérifications, suivi (statuts, relance, notes, export CSV),
  sauvegarde / restauration.
- Vérifications : 12 tests unitaires, test navigateur de bout en bout (API simulée).
