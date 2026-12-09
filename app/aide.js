/*
 * Candidature Express — aide : explications des champs (bulles « ? » ajoutées automatiquement),
 * des onglets de navigation, et la FAQ (onglet « Aide »). Textes en français, traduits à l'affichage.
 */
(function (root) {
  'use strict';

  // Explication de chaque champ, liste ou case, repérés par leur libellé (sans « (facultatif) »).
  var CHAMPS = {
    // Profil — identité
    'Prénom': "Ton prénom, tel qu'il doit apparaître en haut du CV et dans la signature de la lettre.",
    'Titre / métier': "Le métier que tu exerces ou que tu vises (ex. « Cariste », « Assistante commerciale »). Il s'affiche sous ton nom ; pour chaque offre, il est adapté au poste.",
    'E-mail': "L'adresse où les employeurs te répondent. Choisis une adresse sérieuse (prénom.nom@…).",
    'Téléphone': "Ton numéro, au format 06 12 34 56 78. Les recruteurs appellent souvent avant d'écrire.",
    'Ville': "Ta ville (et ton département si tu veux, ex. « Limoges (87) »). Elle apparaît sur le CV et sert à proposer des recherches d'offres près de chez toi.",
    'Adresse': "Ton adresse postale complète. Facultative : beaucoup de CV n'indiquent que la ville.",
    'LinkedIn': "L'adresse de ton profil LinkedIn, si tu en as un à jour. Sinon, laisse vide.",
    'Site / portfolio': "Un site qui montre ton travail (photos de réalisations, portfolio). Facultatif.",
    'Permis': "Tes permis (ex. « B », « B, C, CACES »). Indique « véhiculé » si tu as une voiture : c'est souvent demandé.",
    'Mobilité': "Jusqu'où tu peux aller travailler (ex. « Limoges et 30 km », « toute la région »).",
    'Disponibilité': "Quand tu peux commencer (ex. « Immédiate », « 1 mois de préavis »).",
    // Profil — expériences, formations…
    'Poste': "L'intitulé exact du poste que tu occupais (ex. « Préparateur de commandes »).",
    'Entreprise': "Le nom de l'employeur (ou de l'agence d'intérim et de l'entreprise où tu étais en mission).",
    'Lieu': "La ville du poste ou de l'école.",
    'Début': "Mois et année de début, ex. « 03/2021 » ou « mars 2021 ».",
    'Fin': "Mois et année de fin. Coche « Poste actuel » si tu y travailles encore.",
    'Fin / année': "L'année d'obtention du diplôme ou de fin de formation.",
    'Missions': "Ce que tu faisais concrètement, une mission par ligne, en commençant par un verbe (« Préparer 200 commandes par jour »). Les chiffres rendent le CV plus fort.",
    'Diplôme / formation': "Le nom du diplôme ou de la formation (ex. « CAP Opérateur logistique », « BTS NRC »).",
    'Établissement': "L'école, le lycée, le centre de formation ou l'organisme.",
    'Détails (mention, spécialité…)': "Une précision utile : mention, spécialité, options. Facultatif.",
    'Organisme': "Qui a délivré l'habilitation ou la certification (ex. AFPA, INRS).",
    'Date': "La date d'obtention (année suffit).",
    'Langue': "Le nom de la langue (ex. « Anglais »).",
    'Niveau': "Ton niveau réel : notions, intermédiaire (B1), courant (C1)… Ne surestime pas.",
    'Titre': "Le nom du projet ou de l'engagement (ex. « Bénévole aux Restos du cœur »).",
    'Accroche': "Deux ou trois phrases en haut du CV qui te présentent. L'IA l'adapte à chaque offre, sans rien inventer.",
    'Poste actuel': "Coche si tu occupes encore ce poste : la fin s'affiche « aujourd'hui ».",
    // Candidatures
    "Texte de l'annonce": "Le texte de l'offre, copié depuis le site. Utile quand le site bloque la lecture automatique (connexion, LinkedIn…).",
    'Ce que tu veux mettre en avant': "Une consigne pour l'IA, par ex. « mon expérience en magasin ». Elle sera mise en valeur si c'est dans ton profil.",
    'À mettre en avant': "Une consigne pour l'IA, par ex. « mon expérience en magasin ». Elle sera mise en valeur si c'est dans ton profil.",
    'Titre du CV': "La ligne sous ton nom, adaptée au poste visé. Tu peux la modifier librement.",
    'Objet': "L'objet de la lettre ou du mail. Il reprend le numéro de l'annonce quand il est connu.",
    'Texte de la lettre (modifiable)': "Le corps de la lettre, rédigé pour cette offre. Modifie ce que tu veux : l'aperçu se met à jour.",
    'Date de la lettre': "La date affichée en haut de la lettre (aujourd'hui par défaut).",
    'Poste(s) visé(s)': "Le métier que tu vises pour cette candidature spontanée.",
    'Entreprise ou agence': "L'entreprise ou l'agence d'intérim à qui tu écris. Laisse vide pour un CV valable partout.",
    "Adresse de l'entreprise": "Mise en haut de la lettre, sous le nom de l'entreprise.",
    "À l'attention de": "La personne à qui tu écris, si tu la connais (ex. « Mme Dupont, RH »).",
    'Secteur': "Le domaine d'activité (ex. logistique, BTP, commerce). Facultatif.",
    'Pourquoi cette entreprise ou ce poste ?': "Tes vraies raisons, en quelques mots : l'IA s'en sert pour la lettre.",
    'Style et consignes pour le CV': "Comment tu veux ton CV : court, moderne, sobre, quoi mettre en avant…",
    'Type de contrat': "Le contrat recherché (intérim, CDI…). Il oriente le CV et la lettre.",
    'Écrire aussi une lettre de candidature spontanée': "Une lettre adressée à l'entreprise ou à l'agence indiquée ; sans nom, valable pour plusieurs employeurs.",
    'Nom à écrire': "Le nom tel qu'il doit apparaître dans ta signature manuscrite.",
    'Signer mes lettres': "Ajoute ta signature en bas de chaque lettre (PDF et Word). Décoche pour l'enlever.",
    // Offres
    'Recherche active': "Décoche pour mettre la recherche en pause sans la supprimer.",
    'Département': "Facultatif. Utile si plusieurs villes portent le même nom.",
    'Publiées depuis': "Ne garde que les offres publiées depuis ce nombre de jours.",
    'Temps de travail': "Temps plein, temps partiel ou indifférent.",
    'Par': "La période du salaire minimum : par mois, par an ou par heure.",
    'Trier par': "L'ordre des offres trouvées : pertinence (note) ou date.",
    'Entreprises à ne jamais montrer (séparées par des virgules)': "Les offres de ces entreprises sont toujours écartées.",
    'Entreprises favorites (remontées en tête)': "Les offres de ces entreprises sont mises en avant.",
    'Chercher automatiquement une fois par jour': "Lance la recherche seule une fois par jour quand l'application est ouverte.",
    'Cacher les annonces sans vraie description': "Écarte les annonces presque vides, souvent peu sérieuses.",
    'Offres accessibles aux travailleurs handicapés (France Travail)': "Ne garde que les offres signalées comme accessibles (source France Travail).",
    "Tes propres recherches : fais une recherche sur n'importe quel site avec tous ses filtres, copie l'adresse de la page de résultats et colle-la ici (une par ligne)": "Ta recherche faite sur un site avec ses propres filtres : le logiciel relit cette page et toutes les suivantes à chaque recherche.",
    // Réglages
    'Fournisseur': "Le service d'IA qui rédige tes CV et lettres. Claude est le plus complet.",
    'Modèle': "La version de l'IA. La plus puissante est plus précise mais un peu plus chère.",
    'Longueur de la lettre': "Courte, standard ou longue : nombre de mots visé pour tes lettres.",
    'Couleur du CV': "La couleur par défaut de tes CV. Chaque CV peut ensuite avoir la sienne.",
    'Thème': "Clair, sombre, ou comme l'ordinateur. Change seulement l'apparence de l'application.",
    "S'ouvre dans": "Où le mail s'ouvre pour cette adresse : Mail ou Outlook du Mac (pièces jointes automatiques), un webmail, ou l'application par défaut.",
    'Ajouter une adresse': "Une adresse mail avec laquelle tu écris aux employeurs.",
    'Application ID': "L'identifiant de ton application Adzuna (sur developer.adzuna.com).",
    'Application Key': "La clé de ton application Adzuna. Elle reste sur cet appareil.",
    'Identifiant client': "L'identifiant client de ton application France Travail (francetravail.io).",
    'Clé secrète': "La clé secrète France Travail. Elle reste sur cet appareil.",
    'Adresse de ton IA (URL de base)': "L'adresse de ton IA compatible OpenAI, ex. http://localhost:11434/v1 pour Ollama.",
    'Ta clé': "Ta clé API, copiée depuis le site du fournisseur. Elle reste sur cet appareil.",
    'Langue de l\'application': "La langue des menus et des explications. Tes données ne changent pas.",
    'Langue du CV et de la lettre': "La langue dans laquelle l'IA écrit tes CV et lettres, et des titres du CV."
  };

  // Info-bulles des onglets de navigation.
  var NAV = {
    accueil: "Vue d'ensemble : ton profil, les nouvelles offres, ce qui est prêt à envoyer et les relances.",
    profil: "Ton CV complet : identité, expériences, diplômes, compétences, photo, signature. Tout part de là.",
    veille: "Les nouvelles offres trouvées pour toi, tes recherches, tes filtres et tes sites à surveiller.",
    candidatures: "Tes candidatures : avec une annonce (lien, texte, capture) ou sans annonce, CV, lettre et envoi.",
    suivi: "Où en est chaque candidature : envoyée, relancée, entretien… et qui relancer.",
    reglages: "L'IA, les clés, les sources d'offres, tes adresses mail, la langue, l'apparence et la sauvegarde.",
    aide: "Questions fréquentes : à quoi sert chaque onglet et chaque fonction."
  };

  // FAQ : rubriques et questions.
  var FAQ = [
    { titre: 'Pour bien démarrer', questions: [
      ['Par où commencer ?', "1) Onglet Profil : importe ton CV (PDF, Word, photo) ou remplis-le. 2) Réglages : choisis comment l'IA travaille (avec une clé API, ou gratuit en copier-coller). 3) Candidatures : ajoute une offre ou crée un CV sans annonce. 4) Relis, télécharge, postule, puis suis tes candidatures dans Suivi."],
      ["L'application envoie-t-elle des candidatures à ma place ?", "Non, jamais. Elle prépare le CV, la lettre et le mail ; c'est toi qui relis et qui envoies."],
      ["L'IA peut-elle inventer des choses sur mon CV ?", "Non. Postes, employeurs et dates viennent toujours de ton profil. Ce qui manque est proposé à part, en suggestions, sans être ajouté au CV."],
      ['Où sont mes données ?', "Sur cet appareil uniquement (dans l'application). Rien n'est envoyé ailleurs, sauf le texte nécessaire à l'IA quand tu génères. Exporte une sauvegarde de temps en temps (Réglages)."]
    ] },
    { titre: 'Accueil', questions: [
      ['À quoi sert l\'accueil ?', "À voir d'un coup d'œil : le remplissage de ton profil, les nouvelles offres pertinentes, les candidatures prêtes à envoyer, les relances à faire et ton activité de la semaine."]
    ] },
    { titre: 'Mon profil', questions: [
      ['Comment importer mon CV ?', "Profil → « Choisis ou glisse ton CV ici » : PDF, Word (.docx), photo ou scan, en un ou plusieurs fichiers. L'application lit le texte et remplit le profil. Vérifie ensuite chaque rubrique."],
      ['Pourquoi remplir un profil aussi complet ?', "Pour chaque offre, l'application choisit ce qui compte dans ton profil pour faire un CV d'une page. Plus le profil est riche, meilleur est le choix."],
      ['Comment ajouter ma signature ?', "Profil → « Ma signature » : dessine-la à la main, choisis ton nom dans une écriture manuscrite, ou prends en photo ta vraie signature. Elle s'ajoute en bas de tes lettres."],
      ['À quoi sert « Corriger les fautes » ?', "L'IA relit l'orthographe de ton profil et te montre chaque correction avant de l'appliquer. Les abréviations (févr., resp.) sont écrites en entier automatiquement."]
    ] },
    { titre: 'Nouvelles offres', questions: [
      ['Comment trouver des offres ?', "Crée une recherche (intitulés, ville, rayon, contrat, salaire…) puis « Chercher maintenant ». Le logiciel lit les sites (Indeed, LinkedIn, France Travail, HelloWork…) page par page, plus les sources officielles si tu as leurs clés."],
      ['Pourquoi des offres trop loin sont écartées ?', "Chaque offre est placée grâce à la liste des communes de France : celles hors de ton rayon sont écartées, la distance est affichée. « Lieu à vérifier » signale une ville pas claire."],
      ['Comment me débarrasser des offres qui ne m\'intéressent pas ?', "Coche-les et clique « Ignorer » ou « Supprimer » : elles ne reviendront plus. « Nettoyer avec mes critères actuels » retire celles qui ne respectent plus tes filtres."],
      ['À quoi sert « Tester les sites » ?', "À vérifier, site par site, que la recherche marche : page lue, nombre d'offres, villes reconnues, offres dans ton rayon."],
      ['Un site est « bloqué », que faire ?', "Clique « Débloquer » : le site s'ouvre, accepte les cookies ou connecte-toi, ferme la fenêtre, puis relance la recherche."],
      ['Que sont les profils de recherche ?', "Des recherches mises de côté avec tous leurs filtres, à réutiliser plus tard en un clic."]
    ] },
    { titre: 'Candidatures', questions: [
      ['Comment ajouter une offre ?', "Colle le lien de l'annonce, ou son texte, ou une capture d'écran. L'application lit l'annonce, adapte ton CV (une page) et écrit la lettre."],
      ['Et sans annonce ?', "Onglet « ✨ Sans annonce » : pour une candidature spontanée, une agence d'intérim ou un CV général. Indique le poste visé, l'entreprise si tu la connais, et tes consignes de style."],
      ['Comment changer le style du CV ?', "Onglet CV → « Modèle du CV » : 100 modèles du plus sobre au plus fun. « 🎨 Personnaliser » règle la police, les couleurs, la disposition, le décor… « ✨ Refaire ce CV » demande à l'IA de le refaire selon tes consignes."],
      ['Le CV dépasse une page, que faire ?', "Décoche une expérience ancienne, raccourcis des missions, ou choisis le modèle « Compact ». L'indicateur en haut dit quand ça tient."],
      ['Comment télécharger mes documents ?', "Boutons « CV en PDF », « Lettre en PDF », « … en Word », ou « 📁 Tout dans un dossier » : un dossier au nom de la candidature avec le CV, la lettre et l'annonce."],
      ['Comment postuler ?', "Onglet « Postuler et envoyer » : l'application indique comment postuler d'après l'annonce, ouvre l'annonce, ou prépare un mail à l'employeur avec ton CV et ta lettre."]
    ] },
    { titre: 'Suivi', questions: [
      ['À quoi sert le suivi ?', "À voir où en est chaque candidature (envoyée, relancée, entretien, refusée, acceptée), noter tes échanges et savoir qui relancer. Exporte le tableau pour Excel si besoin."],
      ['Quand relancer ?', "Par défaut 7 jours après l'envoi (réglable). Un court mail poli suffit, puis passe le statut à « Relancée »."]
    ] },
    { titre: 'Réglages', questions: [
      ['Faut-il payer une IA ?', "Non : le mode « Sans clé » est gratuit (tu colles la demande dans ChatGPT ou Claude). Avec une clé API, tout est automatique, pour quelques centimes par candidature."],
      ['Comment changer de langue ?', "Réglages → « Langue de l'application » (français, anglais, espagnol). Tes données ne bougent pas. La langue du CV et de la lettre se choisit à part."],
      ['Comment passer mes données sur un autre appareil ?', "Réglages → « Exporter mes données » puis, sur l'autre appareil, « Restaurer une sauvegarde ». Les clés API ne sont jamais dans la sauvegarde."]
    ] },
    { titre: 'Problèmes fréquents', questions: [
      ['Le logiciel ne s\'ouvre pas sur Mac', "La première fois : Applications → clic droit sur Candidature Express → Ouvrir → Ouvrir. Si la fenêtre ne s'affiche pas, clique sur l'icône dans le Dock."],
      ["« Ouvrir l'annonce » mène à une page de recherche", "L'annonce a peut-être été retirée du site, ou le lien enregistré n'était pas celui de l'annonce. Utilise « Chercher l'annonce »."],
      ['Le mail ne joint pas les fichiers', "Avec Mail ou Outlook du Mac, ils sont joints automatiquement (accepte l'autorisation la première fois). Avec Gmail ou un webmail, le dossier s'ouvre : glisse les fichiers dans le mail."]
    ] }
  ];

  function normaliser(t) { return String(t || '').replace(/\s*\((facultatif|optional|opcional)\)\s*$/i, '').replace(/\s*[:*]\s*$/, '').trim(); }
  function champ(libelle) { return CHAMPS[normaliser(libelle)] || ''; }
  root.CEAide = { CHAMPS: CHAMPS, NAV: NAV, FAQ: FAQ, champ: champ, normaliser: normaliser };
})(typeof window !== 'undefined' ? window : globalThis);
