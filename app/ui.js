/*
 * Candidature Express — interface.
 * Toutes les données restent dans le navigateur de cet ordinateur (localStorage).
 */
(function (root) {
  'use strict';
  const Core = root.CECore, AI = root.CEAI, Docs = root.CEDocs, V = root.CEVeille, h = root.CEDom.h;
  const CLE_STOCKAGE = 'candidature-express-v1';

  // ---------- Données ----------
  let D = charger();
  D.veille = V.migrerVeille(D.veille);
  const etat = { vue: D.profil.experiences.length || D.profil.identite.nom ? 'candidatures' : 'profil', candId: null, onglet: 'cv', occupe: {} };
  let minuteurSauvegarde = null;

  function charger() {
    try {
      const brut = localStorage.getItem(CLE_STOCKAGE);
      return Core.migrate(brut ? JSON.parse(brut) : null);
    } catch (e) {
      return Core.migrate(null);
    }
  }
  function sauver(immediat) {
    clearTimeout(minuteurSauvegarde);
    const ecrire = () => {
      try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(D)); }
      catch (e) { notifier("Impossible d'enregistrer (mémoire du navigateur pleine ?). Retire la photo ou exporte une sauvegarde dans Réglages.", 'erreur'); }
    };
    if (immediat) ecrire(); else minuteurSauvegarde = setTimeout(ecrire, 250);
  }
  window.addEventListener('beforeunload', () => sauver(true));

  // ---------- Petits outils d'interface ----------
  function notifier(msg, type) {
    const zone = document.getElementById('notifs');
    const n = h('div', { class: 'notif ' + (type || ''), role: 'status' }, msg);
    zone.appendChild(n);
    setTimeout(() => n.remove(), type === 'erreur' ? 9000 : 4000);
  }
  function aller(vue, candId) {
    if (vue === 'detail' && candId !== undefined && candId !== etat.candId) etat.onglet = 'cv';
    etat.vue = vue;
    if (candId !== undefined) etat.candId = candId;
    rendre();
    window.scrollTo(0, 0);
  }
  function champ(label, objet, cle, opts) {
    opts = opts || {};
    const id = opts.id || ('f-' + cle + '-' + Math.random().toString(36).slice(2, 7));
    const el = opts.zone ? h('textarea', { id, rows: opts.rows || 3, placeholder: opts.placeholder || '' }) : h('input', { id, type: opts.type || 'text', placeholder: opts.placeholder || '', autocomplete: opts.autocomplete || 'off' });
    el.value = objet[cle] == null ? '' : objet[cle];
    el.addEventListener('input', () => { objet[cle] = el.value; sauver(); if (opts.apres) opts.apres(el.value); });
    return h('label', { class: 'champ' + (opts.large ? ' large' : ''), for: id }, h('span', null, label), el);
  }
  function lignes(label, objet, cle, opts) {
    opts = opts || {};
    const id = opts.id || ('l-' + cle + '-' + Math.random().toString(36).slice(2, 7));
    const el = h('textarea', { id, rows: opts.rows || 4, placeholder: opts.placeholder || 'Une par ligne' });
    el.value = (objet[cle] || []).join('\n');
    el.addEventListener('input', () => { objet[cle] = el.value.split('\n').map(s => s.trim()).filter(Boolean); sauver(); if (opts.apres) opts.apres(); });
    return h('label', { class: 'champ large', for: id }, h('span', null, label), el);
  }
  function bouton(texte, action, opts) {
    opts = opts || {};
    const b = h('button', { type: 'button', class: 'btn ' + (opts.classe || ''), id: opts.id || null, title: opts.titre || null }, texte);
    b.onclick = async (ev) => {
      if (b.disabled) return;
      if (opts.confirmer && b.dataset.confirme !== 'oui') {
        b.dataset.confirme = 'oui';
        const texteAvant = b.textContent;
        b.textContent = opts.confirmer;
        setTimeout(() => { b.dataset.confirme = ''; b.textContent = texteAvant; }, 3500);
        return;
      }
      try { await action(ev); } catch (e) { notifier(e.message || String(e), 'erreur'); }
    };
    return b;
  }
  function carte(titre, ...contenu) {
    return h('section', { class: 'carte' }, titre ? h('h2', null, titre) : null, ...contenu);
  }
  function deplacer(liste, i, d) {
    const j = i + d;
    if (j < 0 || j >= liste.length) return;
    const t = liste[i]; liste[i] = liste[j]; liste[j] = t;
  }

  // ---------- Rendu général ----------
  function rendre() {
    const app = document.getElementById('app');
    app.textContent = '';
    if (!D.veille || !Array.isArray(D.veille.recherches)) D.veille = V.migrerVeille(D.veille);
    const nav = [['profil', 'Mon profil'], ['veille', 'Nouvelles offres'], ['candidatures', 'Candidatures'], ['suivi', 'Suivi'], ['reglages', 'Réglages']];
    const nbNouvelles = D.veille.offres.filter(o => o.statut === 'nouvelle').length;
    const aRelancer = D.candidatures.filter(c => Core.relanceAFaire(c)).length;
    app.appendChild(h('header', { class: 'barre' },
      h('div', { class: 'marque' }, h('span', { class: 'logo' }, 'CE'), 'Candidature Express',
        etat.installation ? bouton('Installer', async () => { const ev = etat.installation; etat.installation = null; ev.prompt(); try { await ev.userChoice; } catch (e) { /* rien */ } rendre(); }, { classe: 'petit-btn installer', id: 'btn-installer' }) : null),
      h('nav', null, nav.map(([v, t]) => {
        const b = h('button', { type: 'button', class: 'onglet-nav' + ((etat.vue === v || (v === 'candidatures' && etat.vue === 'detail')) ? ' actif' : ''), id: 'nav-' + v }, t, v === 'suivi' && aRelancer ? h('span', { class: 'pastille' }, String(aRelancer)) : null, v === 'veille' && nbNouvelles ? h('span', { class: 'pastille', id: 'pastille-veille' }, String(nbNouvelles)) : null);
        b.onclick = () => aller(v);
        return b;
      }))));
    if (D.reglages.mode === 'api' && !D.reglages.cleApi) {
      app.appendChild(h('div', { class: 'bandeau' }, 'Aucune clé API : ajoute-la dans ', lien('Réglages', () => aller('reglages')), ', ou choisis le mode « sans clé » (copier-coller dans ChatGPT ou Claude).'));
    }
    const main = h('main', { class: 'contenu' });
    app.appendChild(main);
    ({ profil: vueProfil, veille: vueVeille, candidatures: vueCandidatures, detail: vueDetail, suivi: vueSuivi, reglages: vueReglages }[etat.vue] || vueProfil)(main);
  }
  function lien(texte, action) {
    const a = h('a', { href: '#' }, texte);
    a.onclick = (e) => { e.preventDefault(); action(); };
    return a;
  }

  // ---------- Vue : profil ----------
  function vueProfil(main) {
    const p = D.profil, idt = p.identite;
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Mon profil'), h('p', null, "Ton CV complet, avec tout ce que tu as fait. Pour chaque offre, l'application choisit et met en avant ce qui compte. Plus ton profil est détaillé, meilleurs sont les résultats.")));

    // Import
    const entree = h('input', { type: 'file', id: 'import-fichier', accept: '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain' });
    const etatImport = h('p', { class: 'petit', id: 'etat-import' });
    const btnImport = bouton('Analyser mon CV', async () => {
      const f = entree.files && entree.files[0];
      if (!f) { etatImport.textContent = "Choisis d'abord un fichier."; return; }
      btnImport.disabled = true;
      try {
        etatImport.textContent = 'Lecture du fichier…';
        const texte = await AI.lireFichier(f);
        etatImport.textContent = 'Analyse du CV par l\'IA… (environ 30 secondes)';
        const brut = await AI.tache(D.reglages, Core.buildImportPrompt(texte), Core.SCHEMA_IMPORT, { titre: 'Analyser mon CV', maxTokens: 16000 });
        const nouveau = Core.normalizeProfil(brut, false);
        nouveau.photo = p.photo;
        const vide = !p.experiences.length && !p.formations.length && !idt.nom;
        const appliquer = () => {
          D.profil = nouveau;
          sauver(true);
          notifier('CV importé : ' + nouveau.experiences.length + ' expérience(s), ' + nouveau.formations.length + ' formation(s). Vérifie et complète ci-dessous.', 'ok');
          rendre();
        };
        if (vide) appliquer();
        else {
          etatImport.textContent = '';
          etatImport.appendChild(h('span', null, 'Ton profil contient déjà des informations. '));
          etatImport.appendChild(bouton('Remplacer par ce CV', appliquer, { classe: 'principal petit-btn', id: 'import-remplacer' }));
        }
      } catch (e) {
        etatImport.textContent = e.message;
      } finally { btnImport.disabled = false; }
    }, { classe: 'principal', id: 'btn-import' });
    main.appendChild(carte('Importer mon CV (Word ou PDF)', h('p', { class: 'petit' }, "Ton CV est lu sur cet ordinateur, puis analysé par l'IA pour remplir automatiquement le profil. Tu pourras tout corriger ensuite."), h('div', { class: 'ligne' }, entree, btnImport), etatImport));

    // Identité
    main.appendChild(carte('Identité et coordonnées', h('div', { class: 'grille' },
      champ('Prénom', idt, 'prenom', { id: 'p-prenom' }), champ('Nom', idt, 'nom', { id: 'p-nom' }),
      champ('Titre / métier', idt, 'titre', { id: 'p-titre', placeholder: 'ex. Assistante commerciale' }),
      champ('E-mail', idt, 'email', { type: 'email', id: 'p-email' }), champ('Téléphone', idt, 'telephone', { type: 'tel', id: 'p-tel' }),
      champ('Ville', idt, 'ville', { id: 'p-ville', placeholder: 'ex. Lyon (69)' }), champ('Adresse (facultatif)', idt, 'adresse', { id: 'p-adresse' }),
      champ('LinkedIn (facultatif)', idt, 'linkedin'), champ('Site / portfolio (facultatif)', idt, 'site'),
      champ('Permis', idt, 'permis', { placeholder: 'ex. B, véhiculé' }), champ('Mobilité', idt, 'mobilite', { placeholder: 'ex. Lyon et 30 km' }),
      champ('Disponibilité', idt, 'disponibilite', { placeholder: 'ex. Immédiate' })),
      blocPhoto(p)));

    main.appendChild(carte('Accroche générale', h('p', { class: 'petit' }, 'Quelques phrases qui te présentent. Elle sera réécrite pour chaque offre.'), champ('Accroche', p, 'accroche', { zone: true, rows: 3, large: true, id: 'p-accroche' })));

    // Expériences
    main.appendChild(carte('Expériences professionnelles',
      h('p', { class: 'petit' }, "Mets TOUTES tes expériences, même anciennes ou courtes (stages, intérim, saisonnier). Le CV adapté ne gardera que les plus utiles pour chaque offre."),
      p.experiences.map((x, i) => h('div', { class: 'element' },
        h('div', { class: 'element-tete' }, h('b', null, (x.poste || 'Nouvelle expérience') + (x.entreprise ? ' – ' + x.entreprise : '')),
          h('div', { class: 'outils' }, bouton('↑', () => { deplacer(p.experiences, i, -1); sauver(); rendre(); }, { titre: 'Monter' }), bouton('↓', () => { deplacer(p.experiences, i, 1); sauver(); rendre(); }, { titre: 'Descendre' }), bouton('Supprimer', () => { p.experiences.splice(i, 1); sauver(); rendre(); }, { confirmer: 'Confirmer ?' }))),
        h('div', { class: 'grille' },
          champ('Poste', x, 'poste', { id: 'exp-poste-' + i }), champ('Entreprise', x, 'entreprise', { id: 'exp-entreprise-' + i }), champ('Lieu', x, 'lieu'),
          champ('Début', x, 'debut', { placeholder: 'ex. 03/2021', id: 'exp-debut-' + i }), champ('Fin', x, 'fin', { placeholder: 'ex. 06/2024', id: 'exp-fin-' + i }),
          caseACocher('Poste actuel', x, 'enCours')),
        lignes('Missions et réalisations (une par ligne)', x, 'missions', { rows: 4, id: 'exp-missions-' + i, placeholder: 'Gestion de 120 comptes clients\nMise à jour du fichier clients sous Excel' }))),
      bouton('+ Ajouter une expérience', () => { p.experiences.push({ id: Core.uid('exp'), poste: '', entreprise: '', lieu: '', debut: '', fin: '', enCours: false, missions: [] }); sauver(); rendre(); }, { id: 'ajout-exp' })));

    // Formations
    main.appendChild(carte('Diplômes et formations',
      p.formations.map((x, i) => h('div', { class: 'element' },
        h('div', { class: 'element-tete' }, h('b', null, x.diplome || 'Nouvelle formation'),
          h('div', { class: 'outils' }, bouton('↑', () => { deplacer(p.formations, i, -1); sauver(); rendre(); }), bouton('Supprimer', () => { p.formations.splice(i, 1); sauver(); rendre(); }, { confirmer: 'Confirmer ?' }))),
        h('div', { class: 'grille' },
          champ('Diplôme / formation', x, 'diplome', { id: 'for-diplome-' + i }), champ('Établissement', x, 'etablissement', { id: 'for-etab-' + i }), champ('Lieu', x, 'lieu'),
          champ('Début', x, 'debut'), champ('Fin / année', x, 'fin', { id: 'for-fin-' + i }),
          champ('Détails (mention, spécialité…)', x, 'details', { large: true })))),
      bouton('+ Ajouter une formation', () => { p.formations.push({ id: Core.uid('for'), diplome: '', etablissement: '', lieu: '', debut: '', fin: '', details: '' }); sauver(); rendre(); }, { id: 'ajout-for' })));

    // Compétences
    main.appendChild(carte('Compétences', h('p', { class: 'petit' }, 'Une compétence par ligne.'), h('div', { class: 'grille trois' },
      zoneCompetences('Compétences métier', 'technique', 'comp-technique'),
      zoneCompetences('Logiciels et outils', 'logiciel', 'comp-logiciel'),
      zoneCompetences('Qualités (savoir-être)', 'savoir-etre', 'comp-savoir'))));

    // Langues
    main.appendChild(carte('Langues',
      p.langues.map((x, i) => {
        const sel = h('select', { id: 'lang-niveau-' + i });
        const niveaux = Core.NIVEAUX_LANGUE.indexOf(x.niveau) >= 0 || !x.niveau ? Core.NIVEAUX_LANGUE : [x.niveau].concat(Core.NIVEAUX_LANGUE);
        [''].concat(niveaux).forEach(n => sel.appendChild(h('option', { value: n }, n || 'Niveau…')));
        sel.value = x.niveau;
        sel.onchange = () => { x.niveau = sel.value; sauver(); };
        return h('div', { class: 'ligne' }, champ('Langue', x, 'langue', { id: 'lang-nom-' + i }), h('label', { class: 'champ' }, h('span', null, 'Niveau'), sel), bouton('Supprimer', () => { p.langues.splice(i, 1); sauver(); rendre(); }));
      }),
      bouton('+ Ajouter une langue', () => { p.langues.push({ id: Core.uid('lang'), langue: '', niveau: '' }); sauver(); rendre(); }, { id: 'ajout-lang' })));

    // Certifications, projets, intérêts
    main.appendChild(carte('Certifications et habilitations',
      p.certifications.map((x, i) => h('div', { class: 'ligne' }, champ('Nom', x, 'nom'), champ('Organisme', x, 'organisme'), champ('Date', x, 'date'), bouton('Supprimer', () => { p.certifications.splice(i, 1); sauver(); rendre(); }))),
      bouton('+ Ajouter (CACES, SST, TOEIC…)', () => { p.certifications.push({ id: Core.uid('cert'), nom: '', organisme: '', date: '' }); sauver(); rendre(); })));
    main.appendChild(carte('Projets, bénévolat, engagements',
      p.projets.map((x, i) => h('div', { class: 'element' }, h('div', { class: 'grille' }, champ('Titre', x, 'titre'), champ('Date', x, 'date'), champ('Description', x, 'description', { large: true })), bouton('Supprimer', () => { p.projets.splice(i, 1); sauver(); rendre(); }))),
      bouton('+ Ajouter', () => { p.projets.push({ id: Core.uid('proj'), titre: '', description: '', date: '' }); sauver(); rendre(); })));
    main.appendChild(carte("Centres d'intérêt", lignes('Un par ligne', p, 'interets', { rows: 3, id: 'p-interets', placeholder: 'Course à pied (semi-marathon)\nPhotographie' })));
    main.appendChild(h('div', { class: 'suite' }, bouton('Mon profil est prêt → Créer des candidatures', () => aller('candidatures'), { classe: 'principal', id: 'vers-candidatures' })));
  }

  function caseACocher(label, objet, cle, apres) {
    const id = 'c-' + Math.random().toString(36).slice(2, 8);
    const el = h('input', { type: 'checkbox', id });
    el.checked = !!objet[cle];
    el.onchange = () => { objet[cle] = el.checked; sauver(); if (apres) apres(); };
    return h('label', { class: 'case', for: id }, el, ' ', label);
  }

  function zoneCompetences(label, categorie, id) {
    const p = D.profil;
    const el = h('textarea', { id, rows: 6, placeholder: 'Une par ligne' });
    el.value = p.competences.filter(c => c.categorie === categorie).map(c => c.nom).join('\n');
    el.addEventListener('input', () => {
      const existantes = {};
      p.competences.forEach(c => { if (c.categorie === categorie) existantes[c.nom.toLowerCase()] = c; });
      const nouvelles = el.value.split('\n').map(s => s.trim()).filter(Boolean).map(nom => existantes[nom.toLowerCase()] ? Object.assign(existantes[nom.toLowerCase()], { nom }) : { id: Core.uid('comp'), nom, categorie });
      p.competences = p.competences.filter(c => c.categorie !== categorie).concat(nouvelles);
      sauver();
    });
    return h('label', { class: 'champ large', for: id }, h('span', null, label), el);
  }

  function blocPhoto(p) {
    const entree = h('input', { type: 'file', accept: 'image/*', id: 'p-photo' });
    entree.onchange = () => {
      const f = entree.files && entree.files[0];
      if (!f) return;
      const img = new Image();
      const url = URL.createObjectURL(f);
      img.onload = () => {
        const max = 320, r = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        p.photo = c.toDataURL('image/jpeg', 0.85);
        URL.revokeObjectURL(url);
        sauver(true); rendre();
      };
      img.onerror = () => notifier('Image illisible.', 'erreur');
      img.src = url;
    };
    return h('div', { class: 'photo-bloc' },
      p.photo ? h('img', { src: p.photo, alt: 'Photo', class: 'photo-mini' }) : h('div', { class: 'photo-mini vide' }, 'Pas de photo'),
      h('label', { class: 'champ' }, h('span', null, 'Photo (facultatif)'), entree),
      p.photo ? bouton('Retirer la photo', () => { p.photo = ''; sauver(true); rendre(); }) : null);
  }

  // ---------- Vue : candidatures ----------
  function profilVide() { return !D.profil.experiences.length && !D.profil.formations.length; }

  async function generer(c) {
    if (etat.occupe[c.id]) return;
    if (profilVide()) throw new Error("Ton profil est vide : remplis-le d'abord (onglet Mon profil).");
    const api = D.reglages.mode === 'api';
    if (!api && !String(c.texteOffre || '').trim() && !c.url) throw new Error("Colle le texte de l'annonce.");
    etat.occupe[c.id] = true;
    c.erreur = '';
    rendre();
    try {
      if (root.CEDesktop && c.url && !String(c.texteOffre || '').trim()) {
        // Version ordinateur : l'application ouvre elle-même la page de l'offre.
        c.etape = "Lecture de l'offre sur le site…"; rendre();
        const lu = await root.CEDesktop.lireOffre(Core.analyserUrl(c.url).url);
        if (lu && lu.texte && lu.texte.length >= 200) { c.texteOffre = lu.texte; c.offreLueParAppli = true; }
        c.etape = 'Rédaction du CV et de la lettre…'; rendre();
      }
      const lireUrl = api && !String(c.texteOffre || '').trim() && !!c.url;
      const prompt = Core.buildGenerationPrompt(D.profil, c, { peutLireUrl: lireUrl, ton: D.reglages.ton, longueurLettre: D.reglages.longueurLettre, pointsForts: c.pointsForts });
      const brut = await AI.tache(D.reglages, prompt, Core.SCHEMA_GENERATION, { lireUrl, titre: 'Générer la candidature' + (c.url ? ' : ' + c.url.slice(0, 60) : ''), maxTokens: 20000 });
      const res = Core.applyGeneration(D.profil, brut);
      if (!res.offreLue) {
        c.erreur = (res.erreurOffre || "L'offre n'a pas pu être lue.") + " Ouvre l'offre, copie son texte et colle-le dans la candidature, puis relance.";
        c.statut = 'brouillon';
      } else {
        if (!res.cv.experiences.length && D.profil.experiences.length) res.cv = Object.assign(Core.cvComplet(D.profil), { titre: res.cv.titre, accroche: res.cv.accroche });
        c.resultat = res;
        c.entreprise = res.entreprise || c.entreprise;
        c.poste = res.poste || c.poste;
        c.lieu = res.lieu || c.lieu;
        if (c.statut === 'brouillon') c.statut = 'prete';
      }
    } catch (e) {
      c.erreur = e.message || String(e);
    } finally {
      delete c.etape;
      delete etat.occupe[c.id];
      sauver(true);
      rendre();
    }
  }

  function vueCandidatures(main) {
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Candidatures'), h('p', null, "Ajoute une ou plusieurs offres. Pour chacune : un CV d'une page adapté et une lettre de motivation, à relire avant envoi.")));
    if (profilVide()) main.appendChild(h('div', { class: 'bandeau' }, 'Ton profil est vide. ', lien('Remplis ton profil', () => aller('profil')), " avant de générer des candidatures."));
    const api = D.reglages.mode === 'api';
    const form = { urls: etat.partage || '', texte: '', points: '' };
    etat.partage = null;
    const zUrls = h('textarea', { id: 'nouvelles-urls', rows: 3, placeholder: 'Colle ici le lien copié dans Indeed, France Travail, LinkedIn…\n(un lien par ligne)' });
    zUrls.value = form.urls;
    const sitesDetectes = h('div', { id: 'sites-detectes', class: 'sites-detectes' });
    const detecter = () => {
      sitesDetectes.textContent = '';
      Core.extraireUrls(form.urls).forEach(u => {
        const info = Core.analyserUrl(u);
        sitesDetectes.appendChild(h('div', { class: 'site-detecte lecture-' + info.lecture },
          h('b', null, info.nom), ' — ',
          { bonne: 'lecture automatique en général possible', variable: 'lecture automatique parfois bloquée', difficile: 'souvent bloqué : colle aussi le texte de l\'annonce' }[info.lecture],
          info.url !== u ? h('div', { class: 'petit' }, 'Lien simplifié vers l\'offre : ' + info.url) : null));
      });
    };
    zUrls.oninput = () => { form.urls = zUrls.value; detecter(); };
    detecter();
    const zTexte = h('textarea', { id: 'nouveau-texte', rows: 5, placeholder: "Intitulé, entreprise, missions, profil recherché…" });
    zTexte.oninput = () => { form.texte = zTexte.value; };
    const zPoints = h('input', { id: 'nouveaux-points', placeholder: 'ex. mon expérience en relation client, ma maîtrise d\'Excel' });
    zPoints.oninput = () => { form.points = zPoints.value; };
    const btn = bouton(api ? 'Créer et générer' : 'Créer la candidature', async () => {
      const urls = Core.extraireUrls(form.urls);
      const texte = form.texte.trim();
      if (!urls.length && !texte) { notifier("Ajoute l'adresse d'une offre ou colle son texte.", 'erreur'); return; }
      if (texte && urls.length > 1) { notifier("Le texte collé ne peut aller qu'avec une seule offre. Laisse une seule adresse, ou vide le texte.", 'erreur'); return; }
      if (!api && !texte) notifier("Mode sans clé : si ChatGPT ou Claude n'arrive pas à ouvrir le lien, colle le texte de l'annonce dans la candidature.");
      const liste = (urls.length ? urls : ['']).map(u => ({ id: Core.uid('cand'), url: u, texteOffre: texte, pointsForts: form.points.trim(), entreprise: '', poste: '', lieu: '', creeLe: Core.todayISO(), statut: 'brouillon', dateEnvoi: '', dateRelance: '', notes: '', resultat: null, erreur: '' }));
      D.candidatures = liste.concat(D.candidatures);
      sauver(true);
      rendre();
      if (profilVide()) return;
      for (const c of liste) { await generer(c); }
      if (liste.length === 1) aller('detail', liste[0].id);
    }, { classe: 'principal', id: 'btn-creer' });
    main.appendChild(carte('Nouvelle(s) offre(s)',
      h('label', { class: 'champ large', for: 'nouvelles-urls' }, h('span', null, 'Lien(s) des offres — un par ligne'), zUrls),
      sitesDetectes,
      h('label', { class: 'champ large', for: 'nouveau-texte' }, h('span', null, api ? "Texte de l'annonce (facultatif, pour une seule offre — utile si le site demande une connexion, comme LinkedIn)" : "Texte de l'annonce (obligatoire en mode sans clé)"), zTexte),
      h('label', { class: 'champ large', for: 'nouveaux-points' }, h('span', null, 'Ce que tu veux mettre en avant (facultatif)'), zPoints),
      h('div', { class: 'ligne' }, btn, api ? h('span', { class: 'petit' }, 'Coût estimé : environ ' + Core.estimerCout(D.reglages.modele, 1).toFixed(2).replace('.', ',') + ' $ par offre. Compte 1 à 2 minutes par offre.') : h('span', { class: 'petit' }, 'Une fenêtre te guidera pour le copier-coller.'))));

    const liste = h('div', { class: 'liste-cand', id: 'liste-cand' });
    if (!D.candidatures.length) liste.appendChild(h('p', { class: 'vide' }, 'Aucune candidature pour le moment.'));
    D.candidatures.forEach(c => liste.appendChild(carteCandidature(c)));
    main.appendChild(carte('Mes candidatures (' + D.candidatures.length + ')', liste));
    main.appendChild(aideSites());
  }

  function aideSites() {
    const libelle = { bonne: 'Lecture auto en général', variable: 'Lecture auto parfois bloquée', difficile: 'Coller le texte conseillé' };
    return h('details', { class: 'carte aide-sites', id: 'aide-sites' },
      h('summary', null, h('b', null, 'Sites d\'offres reconnus et comment copier le lien')),
      h('p', { class: 'petit' }, "Tous les sites marchent si tu colles le texte de l'annonce. Avec la clé API, l'application essaie de lire le lien, puis de retrouver la même offre ailleurs si le site la bloque. Ces indications sont à confirmer à l'usage."),
      h('div', { class: 'tableau-scroll' }, h('table', { class: 'suivi' },
        h('thead', null, h('tr', null, ['Site', 'Lecture du lien', 'Copier le lien'].map(t => h('th', null, t)))),
        h('tbody', null, Core.SITES_EMPLOI.map(s => h('tr', null, h('td', { 'data-l': 'Site' }, h('b', null, s.nom)), h('td', { 'data-l': 'Lecture' }, h('span', { class: 'statut lecture-' + s.lecture }, libelle[s.lecture])), h('td', { 'data-l': 'Copier' }, s.copier)))))),
      h('p', { class: 'petit' }, 'Sur téléphone Android, une fois l\'application installée, tu peux aussi utiliser « Partager » dans l\'appli d\'emploi et choisir Candidature Express.'));
  }

  function carteCandidature(c) {
    const occupe = !!etat.occupe[c.id];
    const titre = c.poste || c.entreprise ? [c.poste, c.entreprise].filter(Boolean).join(' — ') : (c.url || 'Offre sans adresse');
    return h('div', { class: 'cand', 'data-id': c.id },
      h('div', { class: 'cand-info' },
        h('b', null, titre),
        h('div', { class: 'petit' }, h('span', { class: 'statut s-' + c.statut }, Core.nomStatut(c.statut)), ' Créée le ' + Core.dateCourte(c.creeLe), c.lieu ? ' · ' + c.lieu : ''),
        occupe ? h('div', { class: 'petit occupe' }, c.etape || 'Génération en cours… (1 à 2 minutes)') : null,
        c.erreur ? h('div', { class: 'petit erreur-texte' }, c.erreur) : null),
      h('div', { class: 'outils' },
        c.resultat ? bouton('Ouvrir', () => aller('detail', c.id), { classe: 'principal' }) : null,
        !occupe ? bouton(c.resultat ? 'Régénérer' : 'Générer', () => generer(c), { confirmer: c.resultat ? 'Écraser mes modifications ?' : null }) : null,
        !c.resultat ? bouton('Modifier', () => aller('detail', c.id)) : null,
        bouton('Supprimer', () => { D.candidatures = D.candidatures.filter(x => x !== c); sauver(true); rendre(); }, { confirmer: 'Confirmer ?' })));
  }

  // ---------- Vue : détail d'une candidature ----------
  function vueDetail(main) {
    const c = D.candidatures.find(x => x.id === etat.candId);
    if (!c) { aller('candidatures'); return; }
    const r = c.resultat;
    main.appendChild(h('div', { class: 'titre-vue' },
      lien('← Toutes les candidatures', () => aller('candidatures')),
      h('h1', null, [c.poste, c.entreprise].filter(Boolean).join(' — ') || 'Candidature'),
      h('p', null, h('span', { class: 'statut s-' + c.statut }, Core.nomStatut(c.statut)), ' ', /^https?:\/\//.test(c.url) ? h('a', { href: c.url, target: '_blank', rel: 'noopener' }, "Voir l'offre") : null)));
    if (c.erreur) main.appendChild(h('div', { class: 'bandeau erreur' }, c.erreur));
    if (etat.occupe[c.id]) main.appendChild(h('div', { class: 'bandeau', id: 'etape-en-cours' }, c.etape || 'Génération en cours… (1 à 2 minutes)'));

    if (!r) {
      main.appendChild(carte("Texte de l'offre",
        champ('Adresse', c, 'url', { id: 'd-url' }),
        champ("Texte de l'annonce", c, 'texteOffre', { zone: true, rows: 8, large: true, id: 'd-texte' }),
        champ('À mettre en avant (facultatif)', c, 'pointsForts', { large: true }),
        h('div', { class: 'ligne' },
          etat.occupe[c.id] ? h('span', { class: 'occupe' }, 'Génération en cours…') : bouton('Générer le CV et la lettre', () => generer(c), { classe: 'principal', id: 'd-generer' }),
          bouton('Partir de mon CV complet, sans IA', () => {
            c.resultat = { offreLue: true, erreurOffre: '', entreprise: c.entreprise, poste: c.poste, lieu: c.lieu, cv: Core.cvComplet(D.profil), lettre: { objet: '', corps: '' }, motsCles: [], competencesManquantes: [], suggestions: [], genereLe: Core.todayISO() };
            c.statut = 'prete'; sauver(true); rendre();
          }))));
      return;
    }

    const onglets = [['cv', 'CV'], ['lettre', 'Lettre de motivation'], ['envoi', 'Vérifier et envoyer']];
    main.appendChild(h('div', { class: 'onglets' }, onglets.map(([o, t]) => {
      const b = h('button', { type: 'button', class: 'onglet' + (etat.onglet === o ? ' actif' : ''), id: 'onglet-' + o }, t);
      b.onclick = () => { etat.onglet = o; rendre(); };
      return b;
    })));

    if (etat.onglet === 'envoi') { vueEnvoi(main, c); return; }

    const apercu = h('div', { class: 'apercu', id: 'apercu' });
    const indicateur = h('div', { class: 'indicateur', id: 'indicateur-page' });
    const panneau = h('div', { class: 'panneau' });
    const zoneApercu = h('div', { class: 'zone-apercu' }, indicateur, apercu);
    main.appendChild(h('div', { class: 'detail' }, panneau, zoneApercu));

    let minuteur = null;
    const maj = () => {
      clearTimeout(minuteur);
      minuteur = setTimeout(() => {
        apercu.textContent = '';
        const page = etat.onglet === 'cv' ? Docs.pageCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur) : Docs.pageLettre(D.profil, c, D.reglages.couleur);
        const cadre = h('div', { class: 'cadre-page' }, page);
        apercu.appendChild(cadre);
        const k = Math.min(1, (apercu.clientWidth || 600) / 794);
        page.style.transform = 'scale(' + k + ')';
        cadre.style.height = Math.ceil(1123 * k) + 'px';
        const tient = Docs.ajuster(page);
        indicateur.className = 'indicateur ' + (tient ? 'bon' : 'mauvais');
        indicateur.textContent = tient ? '✓ Tient sur une page A4' : (etat.onglet === 'cv' ? "⚠ Dépasse d'une page : décoche une expérience ou raccourcis des missions." : "⚠ La lettre dépasse une page : raccourcis-la.");
      }, 120);
    };
    const changer = () => { sauver(); maj(); };
    if (etat.onglet === 'cv') panneauCV(panneau, c, changer); else panneauLettre(panneau, c, changer);
    maj();
    if (root.ResizeObserver) new ResizeObserver(() => maj()).observe(apercu);
  }

  function nomDoc(c, type) {
    const p = D.profil.identite;
    return Core.nomFichier([type, p.prenom, p.nom, c.entreprise].filter(Boolean).join(' '));
  }

  function panneauCV(panneau, c, changer) {
    const r = c.resultat, cv = r.cv, p = D.profil;
    if (r.motsCles.length || r.competencesManquantes.length || r.suggestions.length) {
      panneau.appendChild(carte("Analyse de l'offre",
        r.motsCles.length ? h('div', null, h('div', { class: 'petit-titre' }, 'Mots-clés repris dans ton CV'), h('div', { class: 'etiquettes' }, r.motsCles.map(m => h('span', { class: 'etiquette' }, m)))) : null,
        r.competencesManquantes.length ? h('div', null, h('div', { class: 'petit-titre' }, "Demandé par l'offre, absent de ton profil (non ajouté)"), h('div', { class: 'etiquettes' }, r.competencesManquantes.map(m => h('span', { class: 'etiquette manque' }, m)))) : null,
        r.suggestions.length ? h('div', { id: 'suggestions' }, h('div', { class: 'petit-titre' }, 'Suggestions (à ajouter seulement si c\'est vrai)'), h('ul', { class: 'suggestions' }, r.suggestions.map(s => h('li', null, s))), h('p', { class: 'petit' }, 'Pour ajouter une information, complète ', lien('ton profil', () => aller('profil')), ' puis régénère.')) : null));
    }
    panneau.appendChild(carte('En-tête', champ('Titre du CV', cv, 'titre', { id: 'cv-titre', apres: changer }), champ('Accroche', cv, 'accroche', { zone: true, rows: 4, large: true, id: 'cv-accroche', apres: changer })));

    // Expériences : celles choisies par l'IA d'abord, puis les autres (décochées).
    const choisies = cv.experiences.map(x => x.id);
    const autres = p.experiences.filter(e => choisies.indexOf(e.id) < 0);
    const blocExp = h('div', null);
    const dessinerExp = () => {
      blocExp.textContent = '';
      cv.experiences.forEach((x, i) => {
        const e = p.experiences.find(y => y.id === x.id);
        if (!e) return;
        const z = h('textarea', { rows: 4, id: 'cv-missions-' + i });
        z.value = x.missions.join('\n');
        z.oninput = () => { x.missions = z.value.split('\n').map(s => s.trim()).filter(Boolean); changer(); };
        blocExp.appendChild(h('div', { class: 'element' + (x.inclus === false ? ' eteint' : '') },
          h('div', { class: 'element-tete' }, caseACocher(e.poste + (e.entreprise ? ' – ' + e.entreprise : ''), x, 'inclus', () => { dessinerExp(); changer(); }),
            h('div', { class: 'outils' }, bouton('↑', () => { deplacer(cv.experiences, i, -1); dessinerExp(); changer(); }), bouton('↓', () => { deplacer(cv.experiences, i, 1); dessinerExp(); changer(); }))),
          x.inclus !== false ? h('label', { class: 'champ large' }, h('span', null, 'Missions affichées (une par ligne)'), z) : null));
      });
      autres.forEach(e => {
        blocExp.appendChild(h('div', { class: 'element eteint' }, bouton('+ Ajouter « ' + (e.poste || 'expérience') + (e.entreprise ? ' – ' + e.entreprise : '') + ' »', () => {
          cv.experiences.push({ id: e.id, inclus: true, missions: e.missions.slice(0, 2) });
          autres.splice(autres.indexOf(e), 1);
          dessinerExp(); changer();
        })));
      });
    };
    dessinerExp();
    panneau.appendChild(carte('Expériences affichées', h('p', { class: 'petit' }, "Choisies et triées par pertinence pour cette offre. Les postes, employeurs et dates viennent toujours de ton profil."), blocExp));

    const cases = (titre, liste, cle, libelle) => liste.length ? h('div', { class: 'groupe-cases' }, h('div', { class: 'petit-titre' }, titre), liste.map(x => {
      const id = 'cvc-' + cle + '-' + x.id;
      const el = h('input', { type: 'checkbox', id });
      el.checked = cv[cle].indexOf(x.id) >= 0;
      el.onchange = () => { if (el.checked) cv[cle].push(x.id); else cv[cle] = cv[cle].filter(y => y !== x.id); changer(); };
      return h('label', { class: 'case', for: id }, el, ' ', libelle(x));
    })) : null;
    const casesInterets = p.interets.length ? h('div', { class: 'groupe-cases' }, h('div', { class: 'petit-titre' }, "Centres d'intérêt"), p.interets.map((it, i) => {
      const el = h('input', { type: 'checkbox', id: 'cvi-' + i });
      el.checked = cv.interets.indexOf(it) >= 0;
      el.onchange = () => { if (el.checked) cv.interets.push(it); else cv.interets = cv.interets.filter(y => y !== it); changer(); };
      return h('label', { class: 'case', for: 'cvi-' + i }, el, ' ', it);
    })) : null;
    panneau.appendChild(carte('Autres rubriques',
      cases('Formations', p.formations, 'formations', x => x.diplome),
      cases('Compétences', p.competences, 'competences', x => x.nom),
      cases('Langues', p.langues, 'langues', x => x.langue),
      cases('Certifications', p.certifications, 'certifications', x => x.nom),
      cases('Projets', p.projets, 'projets', x => x.titre),
      casesInterets));

    panneau.appendChild(carte('Télécharger',
      h('div', { class: 'ligne' },
        bouton('Enregistrer en PDF', async () => { const ch = await Docs.imprimer(Docs.pageCV(Core.resolveCV(D.profil, cv), D.reglages.couleur), nomDoc(c, 'CV')); if (ch) notifier('PDF enregistré : ' + ch, 'ok'); }, { classe: 'principal', id: 'cv-pdf' }),
        bouton('Télécharger en Word', async () => { Docs.telecharger(await Docs.wordCV(Core.resolveCV(D.profil, cv), D.reglages.couleur), nomDoc(c, 'CV') + '.docx'); }, { id: 'cv-word' })),
      h('p', { class: 'petit' }, (root.CEDesktop ? 'Le PDF est enregistré directement (dossier Documents par défaut).' : "PDF : dans la fenêtre d'impression, choisis « Enregistrer au format PDF ».") + " Le PDF est la version exacte d'une page ; la version Word est plus simple, pour retoucher.")));
  }

  function panneauLettre(panneau, c, changer) {
    const r = c.resultat, l = r.lettre;
    if (!c.dateLettre) c.dateLettre = Core.todayISO();
    const compte = h('span', { class: 'petit', id: 'nb-mots' });
    const compter = () => { const n = (l.corps.match(/\S+/g) || []).length; compte.textContent = n + ' mots'; };
    compter();
    if (!String(l.corps || '').trim()) {
      const etatGen = h('p', { class: 'petit' });
      panneau.appendChild(carte('Lettre de motivation',
        h('p', null, "La lettre n'est pas encore rédigée. L'application l'écrit pour toi à partir de l'offre et de ton profil."),
        h('div', { class: 'ligne' }, bouton('Rédiger la lettre', async () => {
          etatGen.textContent = 'Rédaction en cours… (environ 30 secondes)';
          try {
            const res = await AI.tache(D.reglages, Core.buildLettrePrompt(D.profil, c, '', { longueurLettre: D.reglages.longueurLettre, ton: D.reglages.ton }), Core.SCHEMA_LETTRE, { titre: 'Rédiger la lettre', maxTokens: 8000 });
            if (res && typeof res.corps === 'string' && res.corps.trim()) { r.lettre = { objet: String(res.objet || ''), corps: res.corps.trim() }; sauver(true); rendre(); notifier('Lettre rédigée. Relis-la.', 'ok'); }
            else etatGen.textContent = 'Réponse inutilisable, réessaie.';
          } catch (e) { etatGen.textContent = e.message; }
        }, { classe: 'principal', id: 'l-rediger' })), etatGen));
      return;
    }
    panneau.appendChild(carte('Lettre rédigée par l\'application', h('p', { class: 'petit' }, "Écrite à partir de l'offre et de ton profil. Tu n'as rien à écrire : modifie seulement si tu le souhaites, ou utilise « Améliorer avec l'IA » plus bas."),
      champ('Objet', l, 'objet', { id: 'l-objet', large: true, apres: changer }),
      champ('Texte de la lettre (modifiable)', l, 'corps', { zone: true, rows: 18, large: true, id: 'l-corps', apres: () => { compter(); changer(); } }),
      h('div', { class: 'ligne' }, champ('Date de la lettre', c, 'dateLettre', { type: 'date', apres: changer }), compte)));
    const consigne = { texte: '' };
    const zc = h('input', { id: 'l-consigne', placeholder: 'ex. plus courte, insiste sur mon expérience en logistique' });
    zc.oninput = () => { consigne.texte = zc.value; };
    const etatIA = h('p', { class: 'petit' });
    const ameliorer = async (texte) => {
      etatIA.textContent = 'Réécriture en cours… (environ 30 secondes)';
      try {
        const res = await AI.tache(D.reglages, Core.buildLettrePrompt(D.profil, c, texte, { longueurLettre: D.reglages.longueurLettre, ton: D.reglages.ton }), Core.SCHEMA_LETTRE, { titre: 'Améliorer la lettre', maxTokens: 8000 });
        if (res && typeof res.corps === 'string' && res.corps.trim()) {
          r.lettre = { objet: String(res.objet || l.objet), corps: res.corps.trim() };
          sauver(true); rendre();
          notifier('Lettre réécrite. Relis-la.', 'ok');
        } else etatIA.textContent = 'Réponse inutilisable, réessaie.';
      } catch (e) { etatIA.textContent = e.message; }
    };
    panneau.appendChild(carte("Améliorer avec l'IA",
      h('div', { class: 'etiquettes' }, ['Plus courte', 'Plus dynamique', 'Plus formelle', 'Plus personnelle', 'Corrige les fautes'].map(t => bouton(t, () => ameliorer(t), { classe: 'petit-btn' }))),
      h('div', { class: 'ligne' }, h('label', { class: 'champ large', for: 'l-consigne' }, h('span', null, 'Ta consigne'), zc), bouton('Réécrire', () => ameliorer(consigne.texte), { id: 'l-reecrire' })),
      etatIA));
    panneau.appendChild(carte('Télécharger', h('div', { class: 'ligne' },
      bouton('Enregistrer en PDF', async () => { const ch = await Docs.imprimer(Docs.pageLettre(D.profil, c, D.reglages.couleur), nomDoc(c, 'Lettre')); if (ch) notifier('PDF enregistré : ' + ch, 'ok'); }, { classe: 'principal', id: 'l-pdf' }),
      bouton('Télécharger en Word', async () => { Docs.telecharger(await Docs.wordLettre(D.profil, c), nomDoc(c, 'Lettre') + '.docx'); }, { id: 'l-word' }))));
  }

  function vueEnvoi(main, c) {
    c.verifs = c.verifs || {};
    const items = [['cv', "J'ai relu mon CV (noms, dates, fautes)"], ['lettre', "J'ai relu ma lettre et le nom de l'entreprise est juste"], ['pdf', "J'ai enregistré le CV et la lettre (PDF ou Word)"]];
    const btnEnvoye = bouton("J'ai envoyé ma candidature", () => {
      Core.marquerEnvoyee(c, Core.todayISO(), Number(D.reglages.delaiRelance) || 7);
      sauver(true);
      notifier('Candidature notée comme envoyée. Relance prévue le ' + Core.dateCourte(c.dateRelance) + '.', 'ok');
      aller('suivi');
    }, { classe: 'principal', id: 'btn-envoye' });
    const majBouton = () => { btnEnvoye.disabled = !items.every(([k]) => c.verifs[k]); };
    majBouton();
    main.appendChild(carte('Avant d\'envoyer',
      h('p', null, "L'application n'envoie jamais rien à ta place : c'est toi qui postules, sur le site de l'offre ou par e-mail."),
      h('div', { class: 'groupe-cases' }, items.map(([k, t]) => caseACocher(t, c.verifs, k, majBouton))),
      /^https?:\/\//.test(c.url) ? h('p', null, h('a', { class: 'btn', href: c.url, target: '_blank', rel: 'noopener', id: 'ouvrir-offre' }, "Ouvrir l'offre pour postuler")) : h('p', { class: 'petit' }, "Pas d'adresse d'offre enregistrée : postule là où tu as trouvé l'annonce."),
      h('div', { class: 'ligne' }, btnEnvoye, c.statut !== 'prete' && c.statut !== 'brouillon' ? h('span', { class: 'petit' }, 'Statut actuel : ' + Core.nomStatut(c.statut)) : null)));
  }

  // ---------- Vue : suivi ----------
  function vueSuivi(main) {
    const liste = D.candidatures;
    const compter = s => liste.filter(c => c.statut === s).length;
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Suivi des candidatures'), h('p', null, 'Où en est chaque candidature, et qui relancer.')));
    main.appendChild(h('div', { class: 'compteurs' }, [['envoyee', 'Envoyées'], ['relancee', 'Relancées'], ['entretien', 'Entretiens'], ['refusee', 'Refus'], ['acceptee', 'Acceptées']].map(([s, t]) => h('div', { class: 'compteur s-' + s }, h('b', null, String(compter(s))), t))));
    const relances = liste.filter(c => Core.relanceAFaire(c));
    if (relances.length) main.appendChild(h('div', { class: 'bandeau', id: 'relances' }, h('b', null, relances.length + ' relance(s) à faire : '), relances.map(c => [c.poste, c.entreprise].filter(Boolean).join(' — ')).join(', '), ". Un e-mail court et poli suffit. Puis passe le statut à « Relancée »."));
    if (!liste.length) { main.appendChild(carte(null, h('p', { class: 'vide' }, 'Aucune candidature pour le moment.'))); return; }
    const tbody = h('tbody', null, liste.map(c => {
      const sel = h('select', { class: 'statut-select', 'aria-label': 'Statut' });
      Core.STATUTS.forEach(s => sel.appendChild(h('option', { value: s.id }, s.nom)));
      sel.value = c.statut;
      sel.onchange = () => {
        if (sel.value === 'envoyee' && !c.dateEnvoi) Core.marquerEnvoyee(c, Core.todayISO(), Number(D.reglages.delaiRelance) || 7);
        else c.statut = sel.value;
        sauver(true); rendre();
      };
      const relance = h('input', { type: 'date', 'aria-label': 'Relance prévue' });
      relance.value = c.dateRelance || '';
      relance.onchange = () => { c.dateRelance = relance.value; sauver(true); rendre(); };
      const notes = h('input', { 'aria-label': 'Notes', placeholder: 'Contact, date d\'entretien…' });
      notes.value = c.notes || '';
      notes.oninput = () => { c.notes = notes.value; sauver(); };
      return h('tr', { class: Core.relanceAFaire(c) ? 'a-relancer' : '' },
        h('td', { 'data-l': 'Offre' }, lien([c.poste, c.entreprise].filter(Boolean).join(' — ') || c.url || 'Offre', () => { etat.onglet = 'cv'; aller('detail', c.id); })),
        h('td', { 'data-l': 'Statut' }, sel),
        h('td', { 'data-l': 'Envoyée le' }, Core.dateCourte(c.dateEnvoi) || '—'),
        h('td', { 'data-l': 'Relance' }, relance),
        h('td', { 'data-l': 'Notes' }, notes));
    }));
    main.appendChild(carte(null, h('div', { class: 'tableau-scroll' }, h('table', { class: 'suivi' }, h('thead', null, h('tr', null, ['Offre', 'Statut', 'Envoyée le', 'Relance', 'Notes'].map(t => h('th', null, t)))), tbody)),
      h('div', { class: 'ligne' }, bouton('Exporter pour Excel (.csv)', () => Docs.telecharger(new Blob([Core.toCSV(liste)], { type: 'text/csv;charset=utf-8' }), 'suivi-candidatures-' + Core.todayISO() + '.csv'), { id: 'export-csv' }))));
  }

  // ---------- Vue : veille des nouvelles offres ----------
  function creerCandidatureDepuis(url, texte) {
    const c = { id: Core.uid('cand'), url: url || '', texteOffre: texte || '', pointsForts: '', entreprise: '', poste: '', lieu: '', creeLe: Core.todayISO(), statut: 'brouillon', dateEnvoi: '', dateRelance: '', notes: '', resultat: null, erreur: '' };
    D.candidatures = [c].concat(D.candidatures);
    sauver(true);
    return c;
  }

  function peutChercher() {
    const desktop = !!root.CEDesktop, cle = D.reglages.mode === 'api' && !!D.reglages.cleApi;
    return { desktop, cle, possible: desktop || cle, ia: cle && (!desktop || D.veille.ia) };
  }

  async function lancerVeille(manuel) {
    if (etat.veilleEnCours) return;
    const veille = D.veille, moyens = peutChercher();
    const actives = veille.recherches.filter(r => r.active && (String(r.motsCles).trim() || (r.urlsPerso || []).length));
    if (!actives.length) { if (manuel) notifier("Ajoute d'abord une recherche (au moins des mots-clés).", 'erreur'); return; }
    if (!moyens.possible) { if (manuel) notifier("Sur la version web, la recherche automatique demande la clé API (Réglages). Sinon, utilise « Ouvrir sur les sites ».", 'erreur'); return; }
    etat.veilleEnCours = { texte: 'Démarrage…' };
    if (etat.vue === 'veille') rendre();
    const progression = (t) => { etat.veilleEnCours.texte = t; const el = document.getElementById('veille-progression'); if (el) el.textContent = t; };
    let nouvelles = [];
    const journal = [];
    try {
      for (const r of actives) {
        const nomR = r.nom || r.motsCles || 'recherche';
        if (moyens.desktop) {
          for (const a of V.adressesRecherche(r)) {
            progression('« ' + nomR + ' » : lecture de ' + a.nom + '…');
            let res;
            try { res = await root.CEDesktop.chercherOffres(a.url); } catch (e) { res = { liens: [], erreur: String(e.message || e) }; }
            const n = V.fusionnerOffres(veille, (res.liens || []).map(l => ({ url: l.url, titre: l.titre, extrait: l.extrait, source: 'site' })), r);
            nouvelles = nouvelles.concat(n);
            journal.push(a.nom + ' : ' + (res.erreur ? 'erreur' : res.bloque ? 'site bloqué ou connexion demandée' : n.length + ' nouvelle(s)'));
          }
        }
        if (moyens.ia) {
          progression('« ' + nomR + " » : recherche avec l'IA… (1 à 2 minutes)");
          try {
            const res = await AI.tache(Object.assign({}, D.reglages, { mode: 'api' }), V.buildPromptRecherche(r), V.SCHEMA_OFFRES, { lireUrl: true, domaines: V.domainesRecherche(r), maxTokens: 12000 });
            const n = V.fusionnerOffres(veille, (res && Array.isArray(res.offres) ? res.offres : []).map(o => Object.assign({ source: 'ia' }, o)), r);
            nouvelles = nouvelles.concat(n);
            journal.push('IA : ' + n.length + ' nouvelle(s)');
          } catch (e) { journal.push('IA : ' + (e.message || e)); }
        }
      }
      veille.derniereRecherche = Core.todayISO();
      veille.dernierBilan = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ' — ' + nouvelles.length + ' nouvelle(s) offre(s). ' + journal.join(' · ');
    } finally {
      etat.veilleEnCours = null;
      sauver(true);
      rendre();
    }
    if (nouvelles.length) {
      notifier(nouvelles.length + ' nouvelle(s) offre(s) trouvée(s).', 'ok');
      try {
        if (root.Notification && (document.hidden || root.CEDesktop)) {
          const montrer = () => new Notification('Candidature Express', { body: nouvelles.length + ' nouvelle(s) offre(s) d\'emploi à regarder.' });
          if (Notification.permission === 'granted') montrer();
          else if (Notification.permission !== 'denied') Notification.requestPermission().then(p => { if (p === 'granted') montrer(); });
        }
      } catch (e) { /* notifications indisponibles */ }
    } else if (manuel) notifier('Aucune nouvelle offre pour le moment.');
  }

  function vueVeille(main) {
    const veille = D.veille, moyens = peutChercher();
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Nouvelles offres'), h('p', null, "Enregistre tes recherches (poste, lieu, filtres, sites). L'application cherche les nouvelles offres chaque jour, ou quand tu appuies sur « Chercher maintenant », et ne te montre jamais deux fois la même.")));

    // Lancement
    const zoneEtat = h('div', null);
    if (etat.veilleEnCours) zoneEtat.appendChild(h('div', { class: 'bandeau', id: 'veille-progression' }, etat.veilleEnCours.texte));
    else if (veille.dernierBilan) zoneEtat.appendChild(h('p', { class: 'petit', id: 'veille-bilan' }, 'Dernière recherche : ' + Core.dateCourte(veille.derniereRecherche) + ' à ' + veille.dernierBilan));
    const options = [caseACocher('Chercher automatiquement une fois par jour', veille, 'auto')];
    if (moyens.desktop) {
      const demarrage = { valeur: false };
      const c = caseACocher("Ouvrir le logiciel au démarrage de l'ordinateur (pour la recherche du jour)", demarrage, 'valeur', () => root.CEDesktop.demarrageAuto(demarrage.valeur).catch(() => {}));
      root.CEDesktop.demarrageAuto().then(v => { demarrage.valeur = !!v; const el = c.querySelector('input'); if (el) el.checked = !!v; }).catch(() => {});
      options.push(c);
      if (D.reglages.mode === 'api' && D.reglages.cleApi) options.push(caseACocher("Compléter avec une recherche par l'IA (clé API, quelques centimes par recherche)", veille, 'ia'));
    }
    main.appendChild(carte('Recherche des nouvelles offres',
      h('div', { class: 'ligne' }, etat.veilleEnCours ? h('span', { class: 'occupe' }, 'Recherche en cours…') : bouton('Chercher maintenant', () => lancerVeille(true), { classe: 'principal', id: 'veille-lancer' })),
      zoneEtat,
      h('div', { class: 'groupe-cases' }, options),
      h('p', { class: 'petit' }, moyens.desktop
        ? "Le logiciel ouvre lui-même les pages de résultats des sites choisis (même sans clé). Certains sites peuvent bloquer la lecture automatique : utilise alors « Ouvrir sur les sites »."
        : moyens.cle
          ? "Version web : la recherche passe par l'IA (clé API), qui cherche les offres publiées sur les sites choisis. Elle se lance chaque jour à l'ouverture de l'application. Pour une recherche vraiment automatique même application fermée, utilise le logiciel pour ordinateur."
          : "Version web sans clé : la recherche automatique n'est pas possible ici. Utilise « Ouvrir sur les sites » sur chaque recherche, ajoute ta clé API, ou utilise le logiciel pour ordinateur (qui cherche tout seul, sans clé).")));

    // Offres trouvées
    const filtre = etat.filtreVeille || 'nouvelle';
    const listeOffres = veille.offres.filter(o => filtre === 'toutes' ? o.statut !== 'ignoree' : o.statut === filtre);
    const nb = (s) => veille.offres.filter(o => o.statut === s).length;
    const onglets = h('div', { class: 'onglets' }, [['nouvelle', 'Nouvelles (' + nb('nouvelle') + ')'], ['toutes', 'Toutes'], ['ignoree', 'Ignorées (' + nb('ignoree') + ')']].map(([f, t]) => {
      const b = h('button', { type: 'button', class: 'onglet' + (filtre === f ? ' actif' : ''), id: 'filtre-' + f }, t);
      b.onclick = () => { etat.filtreVeille = f; rendre(); };
      return b;
    }));
    const liste = h('div', { class: 'liste-cand', id: 'liste-offres' });
    if (!listeOffres.length) liste.appendChild(h('p', { class: 'vide' }, filtre === 'nouvelle' ? 'Aucune nouvelle offre. Lance une recherche ou attends la prochaine recherche automatique.' : 'Rien ici.'));
    listeOffres.slice(0, 150).forEach(o => {
      const lienOffre = /^https?:\/\//.test(o.url) ? h('a', { href: o.url, target: '_blank', rel: 'noopener' }, o.titre) : h('span', null, o.titre);
      liste.appendChild(h('div', { class: 'cand offre-trouvee' + (o.statut === 'nouvelle' ? ' nouvelle' : ''), 'data-cle': o.cle },
        h('div', { class: 'cand-info' },
          h('b', null, lienOffre),
          h('div', { class: 'petit' }, [o.site, o.entreprise, o.lieu, 'trouvée le ' + Core.dateCourte(o.trouveeLe), o.source === 'ia' ? "via l'IA" : ''].filter(Boolean).join(' · ')),
          o.extrait ? h('div', { class: 'petit extrait' }, o.extrait) : null),
        h('div', { class: 'outils' },
          o.statut === 'candidature' ? h('span', { class: 'statut s-prete' }, 'Candidature créée') : bouton('Préparer la candidature', async () => {
            o.statut = 'candidature'; sauver(true);
            const c = creerCandidatureDepuis(o.url, '');
            if (!profilVide()) { aller('detail', c.id); await generer(c); } else aller('candidatures');
          }, { classe: 'principal' }),
          o.statut === 'nouvelle' ? bouton('Vue', () => { o.statut = 'vue'; sauver(true); rendre(); }) : null,
          o.statut !== 'ignoree' && o.statut !== 'candidature' ? bouton('Ignorer', () => { o.statut = 'ignoree'; sauver(true); rendre(); }) : null,
          o.statut === 'ignoree' ? bouton('Remettre', () => { o.statut = 'vue'; sauver(true); rendre(); }) : null)));
    });
    main.appendChild(carte('Offres trouvées', onglets, liste,
      nb('nouvelle') ? h('div', { class: 'ligne' }, bouton('Tout marquer comme vu', () => { veille.offres.forEach(o => { if (o.statut === 'nouvelle') o.statut = 'vue'; }); sauver(true); rendre(); })) : null));

    // Recherches enregistrées
    const blocs = veille.recherches.map((r, i) => {
      const adresses = V.adressesRecherche(r);
      const sites = h('div', { class: 'groupe-cases' }, h('div', { class: 'petit-titre' }, 'Sites'), V.SITES_RECHERCHE.map(s => {
        const id = 'r' + i + '-site-' + s.id;
        const el = h('input', { type: 'checkbox', id });
        el.checked = r.sites.indexOf(s.id) >= 0;
        el.onchange = () => { r.sites = el.checked ? r.sites.concat(s.id) : r.sites.filter(x => x !== s.id); sauver(); rendre(); };
        return h('label', { class: 'case', for: id }, el, ' ', s.nom, s.sure ? '' : h('span', { class: 'petit' }, ' (adresse à confirmer)'));
      }));
      const contrats = h('div', { class: 'groupe-cases' }, h('div', { class: 'petit-titre' }, 'Contrat'), V.CONTRATS.map(ct => {
        const id = 'r' + i + '-ct-' + ct.id;
        const el = h('input', { type: 'checkbox', id });
        el.checked = r.contrats.indexOf(ct.id) >= 0;
        el.onchange = () => { r.contrats = el.checked ? r.contrats.concat(ct.id) : r.contrats.filter(x => x !== ct.id); sauver(); };
        return h('label', { class: 'case', for: id }, el, ' ', ct.nom);
      }));
      const periode = h('select', { id: 'r' + i + '-jours' });
      V.PERIODES.forEach(p => periode.appendChild(h('option', { value: String(p.jours) }, p.nom)));
      periode.value = String(r.jours);
      periode.onchange = () => { r.jours = Number(periode.value); sauver(); };
      return h('div', { class: 'element' },
        h('div', { class: 'element-tete' }, caseACocher(h('b', null, r.nom || r.motsCles || 'Nouvelle recherche'), r, 'active'),
          h('div', { class: 'outils' }, bouton('Supprimer', () => { veille.recherches.splice(i, 1); sauver(true); rendre(); }, { confirmer: 'Confirmer ?' }))),
        h('div', { class: 'grille' },
          champ('Poste ou mots-clés', r, 'motsCles', { id: 'r' + i + '-mots', placeholder: 'ex. assistante commerciale' }),
          champ('Ville', r, 'lieu', { id: 'r' + i + '-lieu', placeholder: 'ex. Lyon' }),
          champ('Département (pour France Travail)', r, 'departement', { placeholder: 'ex. 69' }),
          champ('Rayon (km)', r, 'rayon', { type: 'number' }),
          h('label', { class: 'champ', for: 'r' + i + '-jours' }, h('span', null, 'Publiées depuis'), periode),
          champ('Mots à exclure (séparés par des virgules)', r, 'exclure', { id: 'r' + i + '-exclure', placeholder: 'ex. stage, alternance, nuit' }),
          champ('Nom de la recherche (facultatif)', r, 'nom')),
        contrats, sites,
        lignes("Tes propres adresses de recherche (facultatif) : fais une recherche sur n'importe quel site avec tous les filtres voulus, copie l'adresse de la page de résultats et colle-la ici (une par ligne)", r, 'urlsPerso', { rows: 2, id: 'r' + i + '-perso', placeholder: 'https://…' }),
        adresses.length ? h('details', null, h('summary', null, 'Ouvrir sur les sites (' + adresses.length + ')'),
          h('ul', { class: 'liens-recherche' }, adresses.map(a => h('li', null, h('a', { href: a.url, target: '_blank', rel: 'noopener' }, a.nom), a.sure ? '' : h('span', { class: 'petit' }, ' — adresse à confirmer, vérifie que la page affiche bien tes résultats'))))) : null);
    });
    main.appendChild(carte('Mes recherches', h('div', { id: 'liste-recherches' }, blocs.length ? blocs : h('p', { class: 'vide' }, 'Aucune recherche enregistrée.')),
      bouton('+ Ajouter une recherche', () => {
        const r = V.nouvelleRecherche();
        if (D.profil.identite.titre) r.motsCles = D.profil.identite.titre;
        if (D.profil.identite.ville) r.lieu = D.profil.identite.ville.replace(/\s*\(.*\)$/, '');
        veille.recherches.push(r); sauver(true); rendre();
      }, { id: 'ajout-recherche' })));
  }

  // Recherche automatique : au démarrage puis toutes les 30 minutes (une seule fois par jour).
  function veilleAutomatique() {
    try { if (V.rechercheDue(D.veille) && peutChercher().possible) lancerVeille(false); } catch (e) { /* on réessaiera */ }
  }
  setTimeout(veilleAutomatique, 4000);
  setInterval(veilleAutomatique, 30 * 60 * 1000);

  // ---------- Vue : réglages ----------
  function vueReglages(main) {
    const R = D.reglages;
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Réglages')));
    const radio = (val, texte, detail) => {
      const el = h('input', { type: 'radio', name: 'mode', id: 'mode-' + val, value: val });
      el.checked = R.mode === val;
      el.onchange = () => { R.mode = val; sauver(true); rendre(); };
      return h('label', { class: 'case bloc', for: 'mode-' + val }, el, ' ', h('b', null, texte), h('div', { class: 'petit' }, detail));
    };
    main.appendChild(carte("Comment l'IA travaille",
      radio('api', 'Avec ma clé API Claude (automatique)', "Tout se fait en un clic, et l'application lit elle-même les adresses des offres. Payant à l'usage, quelques centimes par candidature."),
      radio('manuel', 'Sans clé (copier-coller)', "Gratuit : l'application prépare la demande, tu la colles dans ChatGPT ou Claude, puis tu recolles la réponse.")));
    if (R.mode === 'api') {
      const cle = h('input', { type: 'password', id: 'cle-api', autocomplete: 'off', placeholder: 'sk-ant-…' });
      cle.value = R.cleApi;
      cle.oninput = () => { R.cleApi = cle.value.trim(); sauver(); };
      const voir = bouton('Afficher', () => { cle.type = cle.type === 'password' ? 'text' : 'password'; });
      const etatTest = h('span', { class: 'petit', id: 'etat-test' });
      const sel = h('select', { id: 'modele' });
      Core.MODELES.forEach(m => sel.appendChild(h('option', { value: m.id }, m.nom + ' — environ ' + Core.estimerCout(m.id, 100).toFixed(2).replace('.', ',') + ' $ pour 100 candidatures')));
      sel.value = R.modele;
      sel.onchange = () => { R.modele = sel.value; sauver(true); };
      main.appendChild(carte('Clé API Claude',
        h('ol', { class: 'etapes' },
          h('li', null, 'Va sur ', h('a', { href: 'https://console.anthropic.com', target: '_blank', rel: 'noopener' }, 'console.anthropic.com'), ' et crée un compte.'),
          h('li', null, 'Dans « Billing », ajoute un petit crédit (par exemple 5 $).'),
          h('li', null, 'Dans « API Keys », crée une clé, copie-la et colle-la ici.')),
        h('div', { class: 'ligne' }, h('label', { class: 'champ large', for: 'cle-api' }, h('span', null, 'Ta clé'), cle), voir,
          bouton('Tester la clé', async () => { etatTest.textContent = 'Test en cours…'; try { await AI.testerCle(R); etatTest.textContent = '✓ La clé fonctionne.'; } catch (e) { etatTest.textContent = e.message; } }, { id: 'tester-cle' }), etatTest),
        h('p', { class: 'petit' }, "La clé reste uniquement dans ce navigateur, sur cet ordinateur. Ne la donne à personne et ne l'envoie jamais par message."),
        h('label', { class: 'champ large', for: 'modele' }, h('span', null, 'Modèle (estimation, pas une mesure)'), sel)));
    }
    const ton = h('select', { id: 'ton' });
    ['professionnel et chaleureux', 'formel et sobre', 'dynamique et enthousiaste', 'simple et direct'].forEach(t => ton.appendChild(h('option', { value: t }, t)));
    ton.value = R.ton;
    ton.onchange = () => { R.ton = ton.value; sauver(true); };
    const longueur = h('select', { id: 'longueur' });
    [[200, 'Courte (≈ 200 mots)'], [300, 'Standard (≈ 300 mots)'], [400, 'Longue (≈ 400 mots)']].forEach(([v, t]) => longueur.appendChild(h('option', { value: String(v) }, t)));
    longueur.value = String(R.longueurLettre);
    longueur.onchange = () => { R.longueurLettre = Number(longueur.value); sauver(true); };
    const couleur = h('input', { type: 'color', id: 'couleur' });
    couleur.value = R.couleur;
    couleur.oninput = () => { R.couleur = couleur.value; sauver(); };
    const delai = h('input', { type: 'number', id: 'delai-relance', min: '1', max: '60' });
    delai.value = String(R.delaiRelance || 7);
    delai.oninput = () => { R.delaiRelance = Math.max(1, Number(delai.value) || 7); sauver(); };
    main.appendChild(carte('Lettre et CV', h('div', { class: 'grille' },
      h('label', { class: 'champ', for: 'ton' }, h('span', null, 'Ton de la lettre'), ton),
      h('label', { class: 'champ', for: 'longueur' }, h('span', null, 'Longueur de la lettre'), longueur),
      h('label', { class: 'champ', for: 'couleur' }, h('span', null, 'Couleur du CV'), couleur),
      h('label', { class: 'champ', for: 'delai-relance' }, h('span', null, 'Relance après (jours)'), delai))));

    if (root.CEDesktop) main.appendChild(carte('Version ordinateur',
      h('p', { class: 'petit' }, "Tu utilises le logiciel Candidature Express pour " + (root.CEDesktop.plateforme === 'darwin' ? 'Mac' : 'Windows') + ". Il lit lui-même les pages des offres et enregistre les PDF directement."),
      h('p', { class: 'petit' }, "Nouvelle version : télécharge-la sur la page « Releases » du dépôt GitHub et installe-la par-dessus. Tes données sont conservées. Pense quand même à exporter une sauvegarde avant.")));
    if (!root.CEDesktop) main.appendChild(carte("Installer l'application (facultatif)",
      h('p', { class: 'petit' }, "L'application marche directement dans le navigateur. Pour l'avoir comme une appli, avec une icône :"),
      h('ul', { class: 'etapes' },
        h('li', null, h('b', null, 'Android (Chrome) : '), "menu ⋮ → « Installer l'application ». Ensuite, dans Indeed, France Travail ou LinkedIn : Partager → Candidature Express."),
        h('li', null, h('b', null, 'iPhone (Safari) : '), "bouton Partager → « Sur l'écran d'accueil »."),
        h('li', null, h('b', null, 'Mac (Chrome) : '), "icône d'installation à droite de la barre d'adresse. Safari : menu Fichier → « Ajouter au Dock » (si disponible).")),
      h('p', { class: 'petit' }, "Chaque appareil garde ses propres données. Pour passer du téléphone au Mac : « Exporter mes données » sur l'un, « Restaurer une sauvegarde » sur l'autre.")));
    const entreeSauvegarde = h('input', { type: 'file', accept: '.json,application/json', id: 'import-sauvegarde' });
    entreeSauvegarde.onchange = async () => {
      const f = entreeSauvegarde.files && entreeSauvegarde.files[0];
      if (!f) return;
      try {
        const data = Core.migrate(JSON.parse(await f.text()));
        data.reglages.cleApi = D.reglages.cleApi; // la clé n'est jamais dans les sauvegardes
        data.veille = V.migrerVeille(data.veille);
        D = data; sauver(true); notifier('Sauvegarde restaurée.', 'ok'); rendre();
      } catch (e) { notifier("Ce fichier n'est pas une sauvegarde valide.", 'erreur'); }
    };
    main.appendChild(carte('Sauvegarde',
      h('p', { class: 'petit' }, "Tes données sont dans ce navigateur. Exporte régulièrement une sauvegarde (elle ne contient pas ta clé API), par exemple avant de vider l'historique ou de changer d'ordinateur."),
      h('div', { class: 'ligne' },
        bouton('Exporter mes données', () => { const copie = JSON.parse(JSON.stringify(D)); copie.reglages.cleApi = ''; Docs.telecharger(new Blob([JSON.stringify(copie, null, 2)], { type: 'application/json' }), 'candidature-express-sauvegarde-' + Core.todayISO() + '.json'); }, { id: 'export-json' }),
        h('label', { class: 'champ' }, h('span', null, 'Restaurer une sauvegarde'), entreeSauvegarde)),
      h('div', { class: 'ligne' }, bouton('Tout effacer', () => { const cle = D.reglages.cleApi; D = Core.defaultData(); D.veille = V.defautVeille(); D.reglages.cleApi = cle; sauver(true); notifier('Données effacées.', 'ok'); aller('profil'); }, { classe: 'danger', confirmer: 'Sûr ? Tout sera perdu' }))));
    main.appendChild(h('p', { class: 'petit version' }, 'Candidature Express ' + Core.VERSION));
  }

  // Lien reçu par « Partager » (Android) ou par ?lien=… dans l'adresse.
  function lirePartage() {
    try {
      const q = new URLSearchParams(location.search);
      const brut = [q.get('lien'), q.get('texte'), q.get('titre'), q.get('url')].filter(Boolean).join(' ');
      if (!brut) return;
      const lien = Core.lienDansTexte(brut);
      if (lien) { etat.partage = lien; etat.vue = 'candidatures'; }
      history.replaceState(null, '', location.pathname);
    } catch (e) { /* adresse illisible : on ignore */ }
  }
  lirePartage();

  window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); etat.installation = ev; rendre(); });
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { /* hors ligne indisponible */ }); });
  }

  root.CEApp = { rendre, donnees: () => D };
  document.addEventListener('DOMContentLoaded', rendre);
})(this);
