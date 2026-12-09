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
  const etat = { vue: 'accueil', candId: null, onglet: 'cv', occupe: {}, selection: new Set() };

  // Petites icônes (traits simples, couleur du texte).
  const ICONES = {
    accueil: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10',
    profil: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
    veille: 'M11 4a7 7 0 100 14 7 7 0 000-14zM21 21l-5-5',
    candidatures: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
    suivi: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    reglages: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12a7 7 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 00-2-1.2L14 3h-4l-.5 2.6a7 7 0 00-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 005 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 002 1.2L10 21h4l.5-2.6a7 7 0 002-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
    fichier: 'M7 3h7l5 5v13H7zM14 3v5h5',
    cloche: 'M6 16V11a6 6 0 1112 0v5l2 2H4zM10 20a2 2 0 004 0',
    coche: 'M5 12l5 5 9-10',
    aide: 'M12 21a9 9 0 100-18 9 9 0 000 18zM9.5 9a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01'
  };
  function icone(nom) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('class', 'ico'); svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', ICONES[nom] || ICONES.fichier);
    svg.appendChild(path);
    return svg;
  }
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
  function notifier(msg, type, action) {
    const zone = document.getElementById('notifs');
    const n = h('div', { class: 'notif ' + (type || ''), role: 'status' }, h('span', null, msg));
    if (action) {
      const b = h('button', { type: 'button', class: 'notif-action' }, action.texte);
      b.onclick = () => { n.remove(); action.faire(); };
      n.appendChild(b);
    }
    zone.appendChild(n);
    setTimeout(() => n.remove(), action ? 8000 : type === 'erreur' ? 9000 : 4000);
  }

  // Suppression immédiate, avec « Annuler » pendant quelques secondes.
  function supprimer(description, action) {
    const avant = JSON.stringify(D);
    action();
    sauver(true);
    rendre();
    notifier(description + ' supprimé(e).', '', { texte: 'Annuler', faire: () => { D = JSON.parse(avant); D.veille = V.migrerVeille(D.veille); sauver(true); rendre(); notifier('Suppression annulée.', 'ok'); } });
  }
  // Petite croix « supprimer ».
  function croix(action, titre, id) {
    const b = h('button', { type: 'button', class: 'btn-croix', title: titre || 'Supprimer', 'aria-label': titre || 'Supprimer', id: id || null }, '×');
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); action(); };
    return b;
  }
  // Liste de petits éléments (missions, compétences, intérêts…) : chacun modifiable, avec une croix, et un champ pour ajouter.
  function listeEditable(label, tableau, opts) {
    opts = opts || {};
    const base = opts.id || ('le-' + Math.random().toString(36).slice(2, 7));
    const conteneur = h('div', { class: 'liste-editable' + (opts.large === false ? '' : ' large'), id: base });
    const dessiner = (focusFin) => {
      conteneur.textContent = '';
      conteneur.appendChild(h('div', { class: 'champ-titre' }, label));
      const lignes = h('div', { class: 'lignes-editables' });
      tableau().forEach((valeur, i) => {
        const inp = h('input', { id: base + '-' + i, value: valeur, 'aria-label': label + ' ' + (i + 1) });
        inp.addEventListener('input', () => { opts.modifier(i, inp.value); sauver(); });
        inp.addEventListener('change', () => { if (!inp.value.trim()) { opts.supprimer(i); sauver(); dessiner(); } });
        lignes.appendChild(h('div', { class: 'ligne-editable' }, inp, croix(() => { const ancien = tableau()[i]; opts.supprimer(i); sauver(true); dessiner(); notifier('« ' + String(ancien).slice(0, 40) + ' » supprimé.', '', { texte: 'Annuler', faire: () => { opts.ajouter(ancien, i); sauver(true); dessiner(); } }); }, 'Supprimer « ' + valeur + ' »', base + '-x-' + i)));
      });
      conteneur.appendChild(lignes);
      const nouveau = h('input', { id: base + '-nouveau', placeholder: opts.placeholder || 'Ajouter…' });
      const ajouter = () => { const v = nouveau.value.trim(); if (!v) { nouveau.focus(); return; } opts.ajouter(v); sauver(true); dessiner(true); };
      nouveau.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ajouter(); } });
      const bAjout = h('button', { type: 'button', class: 'btn petit-btn', id: base + '-ajouter' }, '+ Ajouter');
      bAjout.onclick = ajouter;
      conteneur.appendChild(h('div', { class: 'ligne-editable ajout' }, nouveau, bAjout));
      if (focusFin) setTimeout(() => { const el = document.getElementById(base + '-nouveau'); if (el) el.focus(); }, 0);
    };
    dessiner();
    return conteneur;
  }
  // Liste de chaînes dans objet[cle].
  function listeTextes(label, objet, cle, opts) {
    return listeEditable(label, () => objet[cle] = objet[cle] || [], Object.assign({
      modifier: (i, v) => { objet[cle][i] = v.trim(); },
      supprimer: (i) => { objet[cle].splice(i, 1); },
      ajouter: (v, i) => { if (i === undefined) objet[cle].push(v); else objet[cle].splice(i, 0, v); }
    }, opts || {}));
  }
  function aller(vue, candId) {
    if (vue === 'detail' && candId !== undefined && candId !== etat.candId) etat.onglet = 'cv';
    etat.vue = vue;
    if (candId !== undefined) etat.candId = candId;
    rendre();
    window.scrollTo(0, 0);
  }
  // Bouton « ? » qui affiche une explication (pour tout ce qui n'est pas évident).
  function aide(texte) {
    if (!texte) return null;
    const bulle = h('span', { class: 'aide-texte', role: 'note', hidden: true }, texte);
    const b = h('button', { type: 'button', class: 'aide-btn', title: 'Explication', 'aria-label': 'Explication', 'aria-expanded': 'false' }, '?');
    b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); bulle.hidden = !bulle.hidden; b.setAttribute('aria-expanded', String(!bulle.hidden)); b.classList.toggle('ouvert', !bulle.hidden); };
    return h('span', { class: 'aide' }, b, bulle);
  }
  function etiquette(texte, explication) { return h('span', null, texte, explication ? aide(explication) : null); }
  function champ(label, objet, cle, opts) {
    opts = opts || {};
    const id = opts.id || ('f-' + cle + '-' + Math.random().toString(36).slice(2, 7));
    const el = opts.zone ? h('textarea', { id, rows: opts.rows || 3, placeholder: opts.placeholder || '' }) : h('input', { id, type: opts.type || 'text', placeholder: opts.placeholder || '', autocomplete: opts.autocomplete || 'off' });
    el.value = objet[cle] == null ? '' : objet[cle];
    el.addEventListener('input', () => { objet[cle] = el.value; sauver(); if (opts.apres) opts.apres(el.value); if (vider) vider.hidden = !el.value; });
    const vider = opts.effacable ? croix(() => { const ancien = el.value; el.value = ''; objet[cle] = ''; sauver(true); vider.hidden = true; if (opts.apres) opts.apres(''); notifier(label + ' vidé.', '', { texte: 'Annuler', faire: () => { objet[cle] = ancien; el.value = ancien; vider.hidden = !ancien; sauver(true); if (opts.apres) opts.apres(ancien); } }); }, 'Vider « ' + label + ' »') : null;
    if (vider) vider.hidden = !el.value;
    return h('label', { class: 'champ' + (opts.large ? ' large' : '') + (vider ? ' avec-croix' : ''), for: id }, etiquette(label, opts.aide), vider ? h('div', { class: 'saisie-croix' }, el, vider) : el, opts.sous || null);
  }
  function lignes(label, objet, cle, opts) {
    opts = opts || {};
    const id = opts.id || ('l-' + cle + '-' + Math.random().toString(36).slice(2, 7));
    const el = h('textarea', { id, rows: opts.rows || 4, placeholder: opts.placeholder || 'Une par ligne' });
    el.value = (objet[cle] || []).join('\n');
    el.addEventListener('input', () => { objet[cle] = el.value.split('\n').map(s => s.trim()).filter(Boolean); sauver(); if (opts.apres) opts.apres(); });
    return h('label', { class: 'champ large', for: id }, etiquette(label, opts.aide), el);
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
  // Bouton « Coller » : colle le presse-papiers dans un champ (utile si le clic droit ou Cmd+V manque).
  function boutonColler(champCible, apres) {
    return bouton('Coller', async () => {
      let t = '';
      try { t = root.CEDesktop && root.CEDesktop.coller ? await root.CEDesktop.coller() : await navigator.clipboard.readText(); }
      catch (e) { notifier('Collage impossible ici : utilise Cmd+V (Mac) ou Ctrl+V (Windows) dans la case.', 'erreur'); return; }
      t = String(t || '').trim();
      if (!t) { notifier('Le presse-papiers est vide : copie d\'abord le lien.', 'erreur'); return; }
      champCible.value = champCible.tagName === 'TEXTAREA' && champCible.value.trim() ? champCible.value.replace(/\s*$/, '') + '\n' + t : t;
      champCible.dispatchEvent(new Event('input', { bubbles: true }));
      champCible.focus();
      if (apres) apres(t);
    }, { classe: 'petit-btn coller' });
  }

  // titre : texte, ou [texte, explication].
  function carte(titre, ...contenu) {
    const t = Array.isArray(titre) ? h('h2', null, titre[0], aide(titre[1])) : titre ? h('h2', null, titre) : null;
    return h('section', { class: 'carte' }, t, ...contenu);
  }
  function deplacer(liste, i, d) {
    const j = i + d;
    if (j < 0 || j >= liste.length) return;
    const t = liste[i]; liste[i] = liste[j]; liste[j] = t;
  }

  // ---------- Rendu général ----------
  function appliquerTheme() {
    const t = D.reglages.theme || 'clair';
    const sombre = t === 'sombre' || (t === 'auto' && root.matchMedia && root.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = sombre ? 'sombre' : 'clair';
  }
  // Pastille ronde avec initiales (entreprise, personne), couleur stable selon le nom.
  function pastilleNom(nom, classe) {
    const n = String(nom || '?').trim();
    const ini = (n.match(/[A-Za-zÀ-ÿ0-9]+/g) || ['?']).slice(0, 2).map(m => m[0].toUpperCase()).join('');
    let x = 0; for (let i = 0; i < n.length; i++) x = (x * 31 + n.charCodeAt(i)) >>> 0;
    return h('span', { class: 'pastille-nom ne-pas-traduire ' + (classe || ''), style: '--teinte:' + (x % 360), 'aria-hidden': 'true' }, ini);
  }
  function animerChiffres(racine) {
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    racine.querySelectorAll('[data-compte]').forEach(el => {
      const fin = Number(el.dataset.compte) || 0, suffixe = el.dataset.suffixe || '';
      if (!fin) return;
      const t0 = performance.now(), duree = 700;
      const pas = (t) => { const p = Math.min(1, (t - t0) / duree); el.textContent = Math.round(fin * (1 - Math.pow(1 - p, 3))) + suffixe; if (p < 1) requestAnimationFrame(pas); };
      requestAnimationFrame(pas);
    });
  }

  // Bulles « ? » ajoutées aux champs, listes et cases qui n'ont pas encore d'explication.
  function ajouterAidesAuto(zone) {
    const A = root.CEAide;
    if (!A || !zone) return;
    zone.querySelectorAll('label.champ > span:first-child, label.case').forEach(el => {
      if (el.querySelector('.aide')) return;
      const brut = el.classList.contains('case') ? Array.prototype.filter.call(el.childNodes, n => n.nodeType === 3).map(n => n.nodeValue).join('') : (el.querySelector('span') && el.classList.contains('titre-champ') ? el.querySelector('span').textContent : el.textContent);
      const ex = A.champ(brut);
      if (ex) el.appendChild(aide(ex));
    });
  }

  // ---------- Aide : questions fréquentes ----------
  function vueAide(main) {
    const A = root.CEAide;
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Aide et questions fréquentes')));
    main.appendChild(h('p', { class: 'intro' }, "À quoi sert chaque onglet, comment utiliser chaque fonction, et les solutions aux problèmes courants. Les « ? » à côté des champs expliquent aussi quoi y écrire."));
    const recherche = h('input', { type: 'search', id: 'faq-recherche', placeholder: 'Chercher dans l’aide (ex. signature, PDF, langue)…', autocomplete: 'off' });
    const vide = h('p', { class: 'petit', id: 'faq-vide', hidden: true }, 'Aucune réponse ne correspond. Essaie un autre mot.');
    main.appendChild(h('div', { class: 'carte faq-recherche' }, recherche));
    main.appendChild(carte('Les onglets', h('div', { class: 'faq-onglets' }, ['accueil', 'profil', 'veille', 'candidatures', 'suivi', 'reglages'].map(v => {
      const b = h('button', { type: 'button', class: 'faq-onglet', id: 'faq-onglet-' + v }, icone(v), h('b', null, { accueil: 'Accueil', profil: 'Profil', veille: 'Offres', candidatures: 'Candidatures', suivi: 'Suivi', reglages: 'Réglages' }[v]), h('span', null, A ? A.NAV[v] : ''));
      b.onclick = () => aller(v);
      return b;
    }))));
    const blocs = [];
    (A ? A.FAQ : []).forEach((r, i) => {
      const qs = r.questions.map(([q, rep], j) => {
        const d = h('details', { class: 'faq-q', id: 'faq-' + i + '-' + j }, h('summary', null, q), h('p', null, rep));
        return d;
      });
      const bloc = h('section', { class: 'carte faq-rubrique' }, h('h2', null, r.titre), qs);
      blocs.push({ bloc, qs });
      main.appendChild(bloc);
    });
    main.appendChild(vide);
    recherche.addEventListener('input', () => {
      const mots = recherche.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/\s+/).filter(Boolean);
      let total = 0;
      blocs.forEach(({ bloc, qs }) => {
        let n = 0;
        qs.forEach(d => {
          const txt = d.textContent.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
          const ok = mots.every(m => txt.includes(m));
          d.hidden = !ok; d.open = !!mots.length && ok;
          if (ok) n++;
        });
        bloc.hidden = !n; total += n;
      });
      vide.hidden = total > 0;
    });
  }

  function rendre() {
    const app = document.getElementById('app');
    app.textContent = '';
    appliquerTheme();
    Core.reglerLangueDocs(D.reglages.langueDocs);
    if (!D.veille || !Array.isArray(D.veille.recherches)) D.veille = V.migrerVeille(D.veille);
    const nav = [['accueil', 'Accueil'], ['profil', 'Profil'], ['veille', 'Offres'], ['candidatures', 'Candidatures'], ['suivi', 'Suivi'], ['reglages', 'Réglages'], ['aide', 'Aide']];
    const nbNouvelles = D.veille.offres.filter(o => o.statut === 'nouvelle').length;
    const aRelancer = D.candidatures.filter(c => Core.relanceAFaire(c)).length;
    app.appendChild(h('header', { class: 'barre' },
      h('div', { class: 'marque' }, h('span', { class: 'logo' }, icone('coche')), h('span', { class: 'marque-nom ne-pas-traduire' }, 'Candidature', h('em', null, 'Express')),
        etat.installation ? bouton('Installer', async () => { const ev = etat.installation; etat.installation = null; ev.prompt(); try { await ev.userChoice; } catch (e) { /* rien */ } rendre(); }, { classe: 'petit-btn installer', id: 'btn-installer' }) : null),
      h('nav', null, nav.map(([v, t]) => {
        const b = h('button', { type: 'button', class: 'onglet-nav' + ((etat.vue === v || (v === 'candidatures' && etat.vue === 'detail')) ? ' actif' : ''), id: 'nav-' + v, title: (root.CEAide && root.CEAide.NAV[v]) || null }, icone(v), h('span', null, t), v === 'suivi' && aRelancer ? h('span', { class: 'pastille' }, String(aRelancer)) : null, v === 'veille' && nbNouvelles ? h('span', { class: 'pastille', id: 'pastille-veille' }, String(nbNouvelles)) : null);
        b.onclick = () => aller(v);
        return b;
      })),
      (() => {
        const c = Core.completude(D.profil), idt = D.profil.identite;
        const nom = [idt.prenom, idt.nom].filter(Boolean).join(' ') || 'Mon profil';
        const carteP = h('button', { type: 'button', class: 'carte-profil', id: 'carte-profil' },
          D.profil.photo ? h('img', { src: D.profil.photo, alt: '', class: 'pastille-nom photo' }) : pastilleNom(nom, 'grande'),
          h('span', { class: 'carte-profil-texte' }, h('b', null, nom), h('span', null, (idt.titre || 'Complète ton profil') + ' · ' + c.pourcent + ' %'), h('span', { class: 'jauge mini' }, h('span', { style: 'width:' + c.pourcent + '%' }))));
        carteP.onclick = () => aller('profil');
        return carteP;
      })()));
    if (D.reglages.mode === 'api' && !AI.cleIA(D.reglages)) {
      app.appendChild(h('div', { class: 'bandeau' }, 'Aucune clé API : ajoute-la dans ', lien('Réglages', () => aller('reglages')), ', ou choisis le mode « sans clé » (copier-coller dans ChatGPT ou Claude).'));
    }
    const arrivee = etat.derniereVue !== etat.vue; etat.derniereVue = etat.vue;
    const main = h('main', { class: 'contenu' + (arrivee ? ' arrivee' : ''), 'data-vue': etat.vue });
    app.appendChild(main);
    ({ accueil: vueAccueil, profil: vueProfil, veille: vueVeille, candidatures: vueCandidatures, detail: vueDetail, suivi: vueSuivi, reglages: vueReglages, aide: vueAide }[etat.vue] || vueProfil)(main);
    ajouterAidesAuto(main);
    majAssistant();
    animerChiffres(main);
  }

  // ---------- Assistant : discuter avec l'IA ----------
  function cleDiscussion() { return etat.vue === 'detail' && etat.candId ? 'cand:' + etat.candId : 'general'; }
  function discussion() {
    D.discussions = D.discussions && typeof D.discussions === 'object' ? D.discussions : {};
    const k = cleDiscussion();
    if (!Array.isArray(D.discussions[k])) D.discussions[k] = [];
    return D.discussions[k];
  }
  function nomIA() { return D.reglages.mode === 'manuel' ? 'ChatGPT ou Claude (copier-coller)' : AI.FOURNISSEURS[AI.fournisseur(D.reglages)].nom.replace(/ —.*$/, ''); }
  function majAssistant() {
    let bulle = document.getElementById('btn-assistant');
    if (!bulle) {
      bulle = h('button', { type: 'button', id: 'btn-assistant', class: 'bulle-assistant', 'aria-label': "Ouvrir l'assistant" }, h('span', { 'aria-hidden': 'true' }, '💬'), h('span', { class: 'bulle-texte' }, 'Assistant'));
      bulle.onclick = () => { etat.assistantOuvert = !etat.assistantOuvert; majAssistant(); };
      document.body.appendChild(bulle);
    }
    let panneau = document.getElementById('panneau-assistant');
    if (!etat.assistantOuvert) { if (panneau) panneau.remove(); bulle.hidden = false; return; }
    bulle.hidden = true;
    if (panneau) panneau.remove();
    const c = etat.vue === 'detail' ? D.candidatures.find(x => x.id === etat.candId) : null;
    const contexte = c && c.resultat ? 'Candidature : ' + ([c.poste, c.entreprise].filter(Boolean).join(' — ') || 'offre') + ' (CV, lettre et profil)' : 'Ton profil (ouvre une candidature pour travailler sa lettre et son CV)';
    const liste = h('div', { class: 'messages', id: 'messages-assistant' });
    const msgs = discussion();
    if (!msgs.length) liste.appendChild(h('div', { class: 'message ia' }, "Bonjour ! Je peux modifier ta lettre, ton CV adapté ou ton profil, et répondre à tes questions. Dis-moi ce que tu veux changer : je te propose les modifications, et tu choisis de les appliquer ou non."));
    msgs.forEach((m, i) => {
      const bloc = h('div', { class: 'message ne-pas-traduire ' + (m.role === 'ia' ? 'ia' : 'moi') }, m.texte);
      if (m.role === 'ia' && (m.actions || []).length) {
        const zone = h('div', { class: 'actions-ia' });
        m.actions.forEach((a, j) => {
          const fait = (m.appliquees || []).indexOf(j) >= 0;
          zone.appendChild(h('div', { class: 'action-ia' + (fait ? ' faite' : '') }, h('span', null, Core.decrireAction(a)),
            fait ? h('span', { class: 'petit' }, '✓ Appliquée') : bouton('Appliquer', () => appliquerAction(m, j), { classe: 'principal petit-btn', id: 'appliquer-' + i + '-' + j })));
        });
        const restantes = m.actions.map((_, j) => j).filter(j => (m.appliquees || []).indexOf(j) < 0);
        if (restantes.length > 1) zone.appendChild(bouton('Tout appliquer', () => restantes.forEach(j => appliquerAction(m, j, true)) || finAppliquer(), { classe: 'petit-btn' }));
        bloc.appendChild(zone);
      }
      liste.appendChild(bloc);
    });
    if (etat.assistantOccupe) liste.appendChild(h('div', { class: 'message ia occupe', id: 'assistant-attente' }, 'Je réfléchis…'));
    const champ = h('textarea', { id: 'message-assistant', rows: 2, placeholder: 'Ex. raccourcis ma lettre, insiste sur mon expérience client…' });
    champ.value = etat.brouillonAssistant || '';
    champ.oninput = () => { etat.brouillonAssistant = champ.value; };
    const envoyer = () => envoyerAssistant(champ.value);
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyer(); } });
    const idees = c && c.resultat ? ['Raccourcis ma lettre', 'Rends la lettre plus percutante', "Améliore l'accroche du CV", 'Quels points forts mettre en avant ?'] : ['Améliore mon accroche', 'Quelles compétences ajouter à mon profil ?', 'Corrige les fautes de mon profil'];
    panneau = h('aside', { id: 'panneau-assistant', class: 'panneau-assistant', role: 'dialog', 'aria-label': 'Assistant' },
      h('div', { class: 'assistant-tete' }, h('div', null, h('b', null, 'Assistant'), h('div', { class: 'petit' }, nomIA())),
        h('div', { class: 'outils' }, msgs.length ? bouton('Effacer', () => { D.discussions[cleDiscussion()] = []; sauver(true); majAssistant(); }, { classe: 'petit-btn' }) : null,
          bouton('✕', () => { etat.assistantOuvert = false; majAssistant(); }, { classe: 'petit-btn', titre: 'Fermer' }))),
      h('div', { class: 'assistant-contexte petit' }, contexte),
      liste,
      h('div', { class: 'etiquettes idees' }, idees.map(t => bouton(t, () => envoyerAssistant(t), { classe: 'petit-btn' }))),
      h('div', { class: 'assistant-saisie' }, champ, bouton('Envoyer', envoyer, { classe: 'principal', id: 'envoyer-assistant' })));
    document.body.appendChild(panneau);
    liste.scrollTop = liste.scrollHeight;
  }
  async function envoyerAssistant(texte) {
    texte = String(texte || '').trim();
    if (!texte || etat.assistantOccupe) return;
    if (D.reglages.mode === 'api' && !AI.cleIA(D.reglages)) { notifier("Ajoute ta clé d'IA dans Réglages, ou choisis le mode « sans clé ».", 'erreur'); return; }
    const msgs = discussion();
    const candId = etat.vue === 'detail' ? etat.candId : null;
    const ctx = Core.contexteAssistant(D, candId);
    const prompt = Core.buildPromptAssistant(ctx, msgs, texte);
    msgs.push({ role: 'moi', texte });
    etat.brouillonAssistant = '';
    etat.assistantOccupe = true;
    majAssistant();
    try {
      const rep = await AI.tache(D.reglages, prompt, Core.SCHEMA_ASSISTANT, { titre: 'Assistant', maxTokens: 12000 });
      msgs.push({ role: 'ia', texte: String(rep && rep.reponse || '(pas de réponse)'), actions: Array.isArray(rep && rep.actions) ? rep.actions.filter(a => a && a.type) : [], appliquees: [], candId });
    } catch (e) {
      msgs.push({ role: 'ia', texte: 'Désolé : ' + (e.message || e) });
    } finally {
      if (msgs.length > 40) msgs.splice(0, msgs.length - 40);
      etat.assistantOccupe = false;
      sauver(true);
      majAssistant();
    }
  }
  function appliquerAction(m, j, groupe) {
    const ok = Core.appliquerActionAssistant(D, m.candId, m.actions[j]);
    m.appliquees = (m.appliquees || []).concat(j);
    if (!ok) notifier("Cette modification n'a pas pu être appliquée (élément introuvable ou déjà présent).", 'erreur');
    if (!groupe) finAppliquer();
  }
  function finAppliquer() { sauver(true); rendre(); notifier('Modification appliquée.', 'ok'); }
  function lien(texte, action) {
    const a = h('a', { href: '#' }, texte);
    a.onclick = (e) => { e.preventDefault(); action(); };
    return a;
  }

  // ---------- Vue : accueil ----------
  function vueAccueil(main) {
    const p = D.profil, c = Core.completude(p), V2 = V;
    const pertinentes = D.veille.offres.filter(o => o.statut === 'nouvelle' && V2.estPertinente(o, D.veille)).length;
    const pretes = D.candidatures.filter(x => x.statut === 'prete').length;
    const relances = D.candidatures.filter(x => Core.relanceAFaire(x)).length;
    const envoyees = D.candidatures.filter(x => ['envoyee', 'relancee', 'entretien', 'acceptee', 'refusee'].indexOf(x.statut) >= 0).length;
    const pert0 = D.veille.offres.filter(o => o.statut === 'nouvelle' && V.estPertinente(o, D.veille)).length;
    main.appendChild(h('section', { class: 'hero' },
      h('div', { class: 'etoiles', 'aria-hidden': 'true' }, Array.from({ length: 14 }, (_, i) => h('i', { style: 'left:' + ((i * 37) % 100) + '%;top:' + ((i * 53) % 90 + 5) + '%;animation-delay:' + ((i * 0.37) % 3).toFixed(2) + 's' }))),
      h('div', { class: 'hero-texte' },
        h('div', { class: 'hero-sur ne-pas-traduire' }, new Date().toLocaleDateString(root.CEI18n ? root.CEI18n.locale() : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })),
        h('h1', { class: 'bonjour' }, 'Bonjour', p.identite.prenom ? h('span', { class: 'ne-pas-traduire' }, ' ' + p.identite.prenom) : null, ' 👋'),
        h('p', null, pert0 ? pert0 + " nouvelle(s) offre(s) pertinente(s) t'attendent. On s'y met ?" : "Voici où en est ta recherche d'emploi."),
        h('div', { class: 'ligne' },
          bouton('Voir les nouvelles offres', () => aller('veille'), { classe: 'principal' }),
          bouton('Nouvelle candidature', () => aller('candidatures'), { classe: 'verre' }))),
      h('div', { class: 'anneau', style: '--p:' + c.pourcent, title: 'Profil rempli à ' + c.pourcent + ' %' },
        h('div', { class: 'anneau-centre' }, h('b', null, c.pourcent + ' %'), h('span', null, 'profil')))));
    const tuile = (cls, ic, titre, chiffre, detail, vue, id) => {
      const m = /^(\d+)(.*)$/.exec(String(chiffre));
      const b = h('button', { type: 'button', class: 'tuile ' + cls, id }, h('span', { class: 'tuile-titre' }, h('span', { class: 'tuile-icone' }, icone(ic)), titre), h('span', { class: 'chiffre', 'data-compte': m ? m[1] : null, 'data-suffixe': m ? m[2] : null }, chiffre), detail);
      b.onclick = () => aller(vue);
      return b;
    };
    main.appendChild(h('div', { class: 'tuiles' },
      tuile('bleue', 'profil', 'Mon profil', c.pourcent + ' %', h('div', { class: 'jauge' }, h('span', { style: 'width:' + c.pourcent + '%' })), 'profil', 'tuile-profil'),
      tuile('verte', 'veille', 'Offres pertinentes', String(pertinentes), h('span', { class: 'petit' }, 'nouvelles, à regarder'), 'veille', 'tuile-offres'),
      tuile('bleue', 'candidatures', 'Prêtes à envoyer', String(pretes), h('span', { class: 'petit' }, envoyees + ' déjà envoyée(s)'), 'candidatures', 'tuile-pretes'),
      tuile(relances ? 'orange' : '', 'suivi', 'Relances à faire', String(relances), h('span', { class: 'petit' }, relances ? "aujourd'hui" : 'rien à relancer'), 'suivi', 'tuile-relances')));
    const etapes = [
      [p.experiences.length > 0, 'Importer mon CV (PDF, Word ou photo)', 'profil'],
      [c.pourcent >= 80, 'Vérifier et compléter mon profil' + (c.manque.length ? ' (manque : « ' + c.manque.slice(0, 2).map(m => root.CEI18n ? root.CEI18n.t(m) : m).join(', ').toLowerCase() + ' »)' : ''), 'profil'],
      [D.veille.recherches.length > 0, 'Créer ma recherche de nouvelles offres', 'veille'],
      [D.candidatures.some(x => x.resultat), 'Préparer ma première candidature (CV + lettre)', D.veille.offres.length ? 'veille' : 'candidatures'],
      [envoyees > 0, 'Envoyer ma première candidature', 'candidatures']
    ];
    const prochaine = etapes.findIndex(e => !e[0]);
    main.appendChild(carte(prochaine < 0 ? 'Tout est en place 🎉' : 'Pour bien démarrer',
      h('ol', { class: 'etapes-accueil' }, etapes.map(([fait, texte, vue], i) => h('li', { class: fait ? 'fait' : '' },
        h('span', { class: 'puce' }, fait ? '✓' : String(i + 1)), h('span', null, texte),
        !fait && i === prochaine ? bouton('Y aller', () => aller(vue), { classe: 'principal petit-btn' }) : null)))));
    // Activité des 7 derniers jours (candidatures préparées et envoyées)
    const jours = [];
    for (let i = 6; i >= 0; i--) jours.push(Core.addDays(Core.todayISO(), -i));
    const prep = jours.map(j => D.candidatures.filter(x => x.creeLe === j).length);
    const env = jours.map(j => D.candidatures.filter(x => x.dateEnvoi === j).length);
    const max = Math.max(1, ...prep, ...env);
    const nomsJ = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
    main.appendChild(carte('Ton activité cette semaine',
      h('div', { class: 'legende' }, h('span', { class: 'puce-leg prep' }), ' préparées ', h('span', { class: 'puce-leg env' }), ' envoyées', h('span', { class: 'petit total-sem' }, prep.reduce((a, b) => a + b, 0) + ' préparée(s), ' + env.reduce((a, b) => a + b, 0) + ' envoyée(s) en 7 jours')),
      h('div', { class: 'graphe-semaine', id: 'graphe-semaine' }, jours.map((j, i) => {
        const d = new Date(j + 'T12:00:00');
        return h('div', { class: 'colonne-jour' + (i === 6 ? ' aujourdhui' : ''), title: Core.dateCourte(j) + ' : ' + prep[i] + ' préparée(s), ' + env[i] + ' envoyée(s)' },
          h('div', { class: 'barres' }, h('span', { class: 'barre-jour prep', style: 'height:' + Math.round(prep[i] / max * 100) + '%' }), h('span', { class: 'barre-jour env', style: 'height:' + Math.round(env[i] / max * 100) + '%' })),
          h('span', { class: 'nom-jour' }, i === 6 ? "auj." : nomsJ[d.getDay()]));
      }))));
    const recentes = D.candidatures.slice(0, 3);
    if (recentes.length) main.appendChild(carte('Dernières candidatures', h('div', { class: 'liste-cand' }, recentes.map(carteCandidature))));
  }

  // ---------- Vue : profil ----------
  // ---------- Signature manuscrite ----------
  // Recadre un dessin (pixels non transparents) avec une petite marge et le réduit si besoin.
  function rognerSignature(src, marge) {
    marge = marge == null ? 10 : marge;
    const g = src.getContext('2d');
    const { width: W, height: H } = src;
    const d = g.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    x0 = Math.max(0, x0 - marge); y0 = Math.max(0, y0 - marge); x1 = Math.min(W - 1, x1 + marge); y1 = Math.min(H - 1, y1 + marge);
    const w = x1 - x0 + 1, hh = y1 - y0 + 1;
    const k = Math.min(1, 900 / w, 320 / hh);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k));
    c.getContext('2d').drawImage(src, x0, y0, w, hh, 0, 0, c.width, c.height);
    return { image: c.toDataURL('image/png'), largeur: c.width, hauteur: c.height };
  }
  function enregistrerSignature(res, source, extra) {
    if (!res) { notifier('Signature vide : dessine ou écris-la d\'abord.', 'erreur'); return false; }
    D.profil.signature = Core.normaliserSignature(Object.assign({}, D.profil.signature || {}, extra || {}, res, { source, active: true }));
    if (!D.profil.signature.image) { notifier('Signature trop grande, réessaie plus simple.', 'erreur'); return false; }
    sauver(true); rendre();
    notifier('Signature enregistrée : elle sera ajoutée en bas de tes lettres.', 'ok');
    return true;
  }
  function carteSignature(p) {
    const sg = p.signature || Core.normaliserSignature(null);
    const mode = etat.modeSignature || 'dessin';
    const choixMode = h('div', { class: 'onglets petits' }, [['dessin', '✍ À la main'], ['texte', 'Aa Écriture prête'], ['photo', '📷 Photo de ma signature']].map(([m, t]) => {
      const b = h('button', { type: 'button', class: 'onglet' + (mode === m ? ' actif' : ''), id: 'sig-mode-' + m }, t);
      b.onclick = () => { etat.modeSignature = m; rendre(); setTimeout(() => { const el = document.getElementById('carte-signature'); if (el) el.scrollIntoView({ block: 'nearest' }); }, 30); };
      return b;
    }));
    const encre = { couleur: etat.encreSignature || '#1b2a6b' };
    const choixEncre = h('div', { class: 'ligne encres' }, h('span', { class: 'petit' }, 'Encre :'), [['#1b2a6b', 'Bleu'], ['#111111', 'Noir']].map(([c, t]) => {
      const b = h('button', { type: 'button', class: 'pastille-encre' + (encre.couleur === c ? ' actif' : ''), title: t, 'aria-label': 'Encre ' + t, style: 'background:' + c });
      b.onclick = () => { etat.encreSignature = c; rendre(); };
      return b;
    }));
    let zone;
    if (mode === 'dessin') {
      const cv = h('canvas', { class: 'pad-signature', id: 'pad-signature', width: 1200, height: 400, 'aria-label': 'Zone pour signer' });
      const g = cv.getContext('2d');
      const traits = []; let trait = null;
      const redessiner = () => {
        g.clearRect(0, 0, cv.width, cv.height);
        g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = encre.couleur;
        traits.forEach(t => {
          if (t.length === 1) { g.beginPath(); g.fillStyle = encre.couleur; g.arc(t[0].x, t[0].y, t[0].l / 2, 0, Math.PI * 2); g.fill(); return; }
          for (let i = 1; i < t.length; i++) {
            const a = t[i - 1], b = t[i], m0 = i > 1 ? { x: (t[i - 2].x + a.x) / 2, y: (t[i - 2].y + a.y) / 2 } : a, m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            g.lineWidth = b.l; g.beginPath(); g.moveTo(m0.x, m0.y); g.quadraticCurveTo(a.x, a.y, m1.x, m1.y); g.stroke();
          }
        });
      };
      const point = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height, t: Date.now() }; };
      cv.addEventListener('pointerdown', (e) => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ancien navigateur */ } const pt = point(e); pt.l = 6; trait = [pt]; traits.push(trait); redessiner(); });
      cv.addEventListener('pointermove', (e) => {
        if (!trait) return;
        const pt = point(e), prev = trait[trait.length - 1];
        const v = Math.hypot(pt.x - prev.x, pt.y - prev.y) / Math.max(1, pt.t - prev.t);
        pt.l = Math.max(3, Math.min(8, 8 - v * 1.6)) * 0.7 + prev.l * 0.3; // trait plus fin quand on va vite, comme un vrai stylo
        trait.push(pt); redessiner();
      });
      const fin = () => { trait = null; };
      cv.addEventListener('pointerup', fin); cv.addEventListener('pointercancel', fin); cv.addEventListener('pointerleave', fin);
      zone = h('div', null,
        h('p', { class: 'petit' }, 'Signe dans le cadre avec la souris, le trackpad ou le doigt (téléphone).'),
        h('div', { class: 'cadre-pad' }, cv, h('span', { class: 'ligne-pad', 'aria-hidden': 'true' }), h('span', { class: 'croix-pad', 'aria-hidden': 'true' }, '✕')),
        choixEncre,
        h('div', { class: 'ligne' },
          bouton('Utiliser cette signature', () => enregistrerSignature(rognerSignature(cv), 'dessin'), { classe: 'principal', id: 'sig-enregistrer' }),
          bouton('Annuler le dernier trait', () => { traits.pop(); redessiner(); }, { id: 'sig-annuler' }),
          bouton('Effacer', () => { traits.length = 0; redessiner(); }, { id: 'sig-effacer' })));
    } else if (mode === 'texte') {
      const idt = p.identite;
      const saisie = { texte: sg.texte || [idt.prenom, idt.nom].filter(Boolean).join(' ') || 'Ton nom' };
      const apercus = h('div', { class: 'choix-polices', id: 'sig-polices' });
      const dessinerApercus = () => {
        apercus.textContent = '';
        Core.POLICES_SIGNATURE.forEach(pol => {
          const b = h('button', { type: 'button', class: 'police-signature' + (sg.source === 'texte' && sg.police === pol.id ? ' actif' : ''), id: 'sig-police-' + pol.id, style: "font-family:'" + pol.famille + "',cursive;color:" + encre.couleur },
            h('span', { class: 'police-apercu' }, saisie.texte), h('small', null, pol.nom));
          b.onclick = async () => {
            const taille = 150, font = taille + "px '" + pol.famille + "'";
            try { if (document.fonts && document.fonts.load) await document.fonts.load(font, saisie.texte); } catch (e) { /* police déjà là */ }
            const cv = document.createElement('canvas'); cv.width = 1800; cv.height = 420;
            const g = cv.getContext('2d'); g.font = font; g.fillStyle = encre.couleur; g.textBaseline = 'middle';
            g.fillText(saisie.texte, 40, cv.height / 2);
            enregistrerSignature(rognerSignature(cv, 14), 'texte', { texte: saisie.texte, police: pol.id });
          };
          apercus.appendChild(b);
        });
      };
      dessinerApercus();
      zone = h('div', null,
        champ('Nom à écrire', saisie, 'texte', { id: 'sig-texte', apres: () => apercus.querySelectorAll('.police-apercu').forEach(x => { x.textContent = saisie.texte; }) }),
        choixEncre,
        h('p', { class: 'petit' }, 'Clique sur le style qui te plaît : il devient ta signature.'),
        apercus);
    } else {
      const entree = h('input', { type: 'file', accept: 'image/*,.jpg,.jpeg,.png,.heic', id: 'sig-photo' });
      const etatP = h('p', { class: 'petit', id: 'sig-photo-etat' }, "Signe sur une feuille blanche, prends-la en photo bien à plat et éclairée, puis choisis la photo : le fond blanc est retiré automatiquement.");
      entree.onchange = async () => {
        const f = entree.files && entree.files[0];
        if (!f) return;
        etatP.textContent = 'Traitement de la photo…';
        try {
          const url = URL.createObjectURL(f);
          const img = await new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error("Image illisible (pour une photo d'iPhone, fais une capture d'écran ou exporte-la en JPG).")); i.src = url; });
          URL.revokeObjectURL(url);
          const k = Math.min(1, 1600 / img.width);
          const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          const g = cv.getContext('2d'); g.drawImage(img, 0, 0, cv.width, cv.height);
          const im = g.getImageData(0, 0, cv.width, cv.height), d = im.data;
          // Seuil d'après la luminosité moyenne du papier : le papier devient transparent, l'encre est gardée.
          let somme = 0; for (let i = 0; i < d.length; i += 16) somme += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const papier = somme / (d.length / 16), seuil = papier * 0.78;
          const rgb = [parseInt(encre.couleur.slice(1, 3), 16), parseInt(encre.couleur.slice(3, 5), 16), parseInt(encre.couleur.slice(5, 7), 16)];
          for (let i = 0; i < d.length; i += 4) {
            const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const a = l >= seuil ? 0 : Math.min(255, Math.round((seuil - l) / Math.max(30, seuil * 0.45) * 255));
            d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = a;
          }
          g.putImageData(im, 0, 0);
          if (!enregistrerSignature(rognerSignature(cv, 12), 'photo')) etatP.textContent = "Aucune signature trouvée sur la photo : prends-la sur une feuille blanche, bien éclairée.";
        } catch (e) { etatP.textContent = e.message || String(e); }
      };
      zone = h('div', null, etatP, choixEncre, h('label', { class: 'btn principal', for: 'sig-photo' }, 'Choisir la photo'), entree);
    }
    return h('section', { class: 'carte', id: 'carte-signature' },
      h('h2', null, 'Ma signature', aide("Ta signature est ajoutée en bas de tes lettres de motivation (PDF et Word), au-dessus de ton nom. Elle reste sur cet appareil et n'est jamais envoyée à l'IA. Trois façons : la dessiner, choisir ton nom dans une écriture manuscrite, ou prendre en photo ta vraie signature.")),
      sg.image ? h('div', { class: 'signature-actuelle' },
        h('div', { class: 'signature-cadre' }, h('img', { src: sg.image, alt: 'Ma signature', id: 'signature-actuelle' })),
        h('div', null, caseACocher('Signer mes lettres', sg, 'active', () => sauver(true), null, 'sig-active'),
          bouton('Supprimer ma signature', () => supprimer('Signature', () => { D.profil.signature = Core.normaliserSignature(null); }), { classe: 'danger petit-btn', id: 'sig-supprimer' }))) : null,
      h('p', { class: 'petit' }, sg.image ? 'Pour la changer :' : 'Crée ta signature :'),
      choixMode, zone);
  }

  function vueProfil(main) {
    const p = D.profil, idt = p.identite;
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Mon profil'), h('p', null, "Ton CV complet, avec tout ce que tu as fait. Pour chaque offre, l'application choisit et met en avant ce qui compte. Plus ton profil est détaillé, meilleurs sont les résultats.")));

    // Import du CV : PDF, Word, photo (JPG, PNG), scan — plusieurs fichiers possibles.
    const entree = h('input', { type: 'file', id: 'import-fichier', multiple: true, accept: '.pdf,.docx,.txt,.jpg,.jpeg,.png,.webp,image/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain' });
    const etatImport = h('div', { class: 'etat-import', id: 'etat-import' });
    const nomFichiers = h('div', { class: 'petit', id: 'noms-fichiers' }, 'Aucun fichier choisi');
    const zone = h('label', { class: 'depot', for: 'import-fichier', id: 'zone-depot' },
      h('div', { class: 'depot-icone', 'aria-hidden': 'true' }, '⇪'),
      h('div', null, h('b', null, 'Choisis ou glisse ton CV ici')),
      h('div', { class: 'petit' }, 'PDF, Word, photo (JPG, PNG) ou scan — plusieurs fichiers si ton CV a plusieurs pages'),
      nomFichiers, entree);
    let fichiers = [];
    const choisir = (liste) => { fichiers = Array.from(liste || []); nomFichiers.textContent = fichiers.length ? fichiers.map(f => f.name).join(', ') : 'Aucun fichier choisi'; zone.classList.toggle('rempli', fichiers.length > 0); };
    entree.onchange = () => choisir(entree.files);
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('survol'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('survol'));
    zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('survol'); choisir(e.dataTransfer && e.dataTransfer.files); });
    const etape = (t, type) => { etatImport.textContent = ''; etatImport.className = 'etat-import ' + (type || 'en-cours'); etatImport.appendChild(h('span', null, t)); };
    const btnImport = bouton('Lire mon CV et remplir mon profil', async () => {
      if (!fichiers.length) { etape("Choisis d'abord un fichier.", 'erreur'); return; }
      btnImport.disabled = true;
      try {
        etape('Lecture du fichier…');
        const lu = await AI.lireFichiers(fichiers);
        const brut = await AI.analyserCV(D.reglages, lu, (t) => etape(t));
        const nouveau = Core.normalizeProfil(brut, false);
        if (!nouveau.experiences.length && !nouveau.formations.length && !nouveau.identite.nom) throw new Error("Aucune information n'a été trouvée dans ce CV. Essaie un autre fichier ou une photo plus nette.");
        nouveau.photo = p.photo;
        nouveau.signature = p.signature; // la signature n'est jamais dans un CV importé
        const resume = nouveau.experiences.length + ' expérience(s), ' + nouveau.formations.length + ' formation(s), ' + nouveau.competences.length + ' compétence(s)';
        const appliquer = (mode) => {
          D.profil = mode === 'completer' ? Core.completerProfil(D.profil, nouveau) : nouveau;
          sauver(true);
          notifier('Profil ' + (mode === 'completer' ? 'complété' : 'rempli') + ' : ' + resume + '. Vérifie et corrige si besoin.', 'ok');
          rendre();
        };
        const vide = !p.experiences.length && !p.formations.length && !idt.nom;
        if (vide) { appliquer('remplacer'); return; }
        etape('CV lu : ' + resume + '. Ton profil contient déjà des informations :', 'ok');
        etatImport.appendChild(h('div', { class: 'ligne' },
          bouton('Compléter mon profil (garder ce qui existe)', () => appliquer('completer'), { classe: 'principal', id: 'import-completer' }),
          bouton('Tout remplacer par ce CV', () => appliquer('remplacer'), { id: 'import-remplacer' })));
      } catch (e) {
        etape(e.message || String(e), 'erreur');
      } finally { btnImport.disabled = false; }
    }, { classe: 'principal grand', id: 'btn-import' });
    main.appendChild(h('section', { class: 'carte import-cv' },
      h('div', { class: 'import-texte' },
        h('h2', null, 'Importe ton CV, on remplit tout pour toi'),
        h('p', null, "L'application lit ton CV (même une photo ou un scan), reconnaît ce qui est écrit et remplit ton profil : identité, expériences, diplômes, compétences, langues. Tu n'as plus qu'à vérifier."),
        h('p', { class: 'petit' }, D.reglages.mode === 'api' ? "Avec ta clé API, Claude lit directement le document." : "Sans clé : le texte des photos est reconnu sur cet appareil, puis une fenêtre te guide pour l'analyse dans ChatGPT ou Claude.")),
      h('div', { class: 'import-action' }, zone, btnImport, etatImport)));

    // Identité
    main.appendChild(carte('Identité et coordonnées', h('div', { class: 'grille' },
      champ('Prénom', idt, 'prenom', { id: 'p-prenom', effacable: true }), champ('Nom', idt, 'nom', { id: 'p-nom', effacable: true, aide: "Ton nom de famille. Il apparaît en haut du CV, dans la lettre et dans le nom des fichiers." }),
      champ('Titre / métier', idt, 'titre', { id: 'p-titre', effacable: true, placeholder: 'ex. Assistante commerciale' }),
      champ('E-mail', idt, 'email', { type: 'email', id: 'p-email', effacable: true }), champ('Téléphone', idt, 'telephone', { type: 'tel', id: 'p-tel', effacable: true }),
      champ('Ville', idt, 'ville', { id: 'p-ville', effacable: true, placeholder: 'ex. Lyon (69)' }), champ('Adresse (facultatif)', idt, 'adresse', { id: 'p-adresse', effacable: true }),
      champ('LinkedIn (facultatif)', idt, 'linkedin', { effacable: true }), champ('Site / portfolio (facultatif)', idt, 'site', { effacable: true }),
      champ('Permis', idt, 'permis', { placeholder: 'ex. B, véhiculé', effacable: true }), champ('Mobilité', idt, 'mobilite', { placeholder: 'ex. Lyon et 30 km', effacable: true }),
      champ('Disponibilité', idt, 'disponibilite', { placeholder: 'ex. Immédiate', effacable: true })),
      blocPhoto(p)));
    main.appendChild(carteSignature(p));

    const etatCorr = h('div', { class: 'etat-import', id: 'etat-correction' });
    main.appendChild(carte(['Orthographe et abréviations', "Les abréviations (févr., resp., dév.) sont écrites en entier automatiquement. « Vérifier l'orthographe » demande à l'IA de corriger les fautes : chaque correction t'est montrée, et refusée si elle change un chiffre ou trop de mots."],
      h('p', { class: 'petit' }, "Les abréviations de dates (« févr. » → « février »…) sont développées automatiquement. Pour corriger aussi les fautes d'orthographe de tout ton profil, demande une relecture par l'IA : chaque correction t'est montrée avant d'être appliquée."),
      h('div', { class: 'ligne' }, bouton('Corriger les fautes de mon profil', async () => {
        etatCorr.className = 'etat-import en-cours'; etatCorr.textContent = 'Relecture en cours… (environ 30 secondes)';
        try {
          const rep = await AI.tache(D.reglages, Core.buildCorrectionPrompt(D.profil), Core.SCHEMA_CORRECTION, { titre: 'Corriger les fautes', maxTokens: 12000 });
          const corr = Core.comparerCorrections(D.profil, rep);
          const sures = corr.filter(x => x.sur), douteuses = corr.filter(x => !x.sur);
          etatCorr.textContent = '';
          if (!corr.length) { etatCorr.className = 'etat-import ok'; etatCorr.textContent = 'Aucune faute trouvée.'; return; }
          etatCorr.className = 'etat-import ok';
          const choix = new Set(sures.map((_, i) => i));
          etatCorr.appendChild(h('div', null, h('b', null, sures.length + ' correction(s) proposée(s)'), douteuses.length ? h('span', { class: 'petit' }, ' — ' + douteuses.length + ' écartée(s) car elles changeaient trop le texte') : null));
          etatCorr.appendChild(h('ul', { class: 'liste-corrections' }, sures.map((x, i) => {
            const cb = h('input', { type: 'checkbox', id: 'corr-' + i }); cb.checked = true;
            cb.onchange = () => { if (cb.checked) choix.add(i); else choix.delete(i); };
            return h('li', null, h('label', { class: 'case', for: 'corr-' + i }, cb, h('span', null, h('del', null, x.avant), ' → ', h('ins', null, x.apres))));
          })));
          etatCorr.appendChild(h('div', { class: 'ligne' }, bouton('Appliquer les corrections cochées', () => {
            D.profil = Core.appliquerCorrections(D.profil, sures.filter((_, i) => choix.has(i)));
            sauver(true); notifier(choix.size + ' correction(s) appliquée(s).', 'ok'); rendre();
          }, { classe: 'principal', id: 'appliquer-corrections' })));
        } catch (e) { etatCorr.className = 'etat-import erreur'; etatCorr.textContent = e.message || String(e); }
      }, { id: 'btn-corriger' })), etatCorr));
    main.appendChild(carte(['Accroche générale', "Deux ou trois phrases en haut du CV qui te présentent. Pour chaque offre, l'IA l'adapte au poste, sans inventer."], h('p', { class: 'petit' }, 'Quelques phrases qui te présentent. Elle sera réécrite pour chaque offre.'), champ('Accroche', p, 'accroche', { zone: true, rows: 3, large: true, id: 'p-accroche', effacable: true })));

    // Expériences
    main.appendChild(carte(['Expériences professionnelles', "Toutes tes expériences, même anciennes. Pour chaque offre, l'application garde les plus utiles pour que le CV tienne sur une page. Les dates et employeurs ne sont jamais modifiés par l'IA."],
      h('p', { class: 'petit' }, "Mets TOUTES tes expériences, même anciennes ou courtes (stages, intérim, saisonnier). Le CV adapté ne gardera que les plus utiles pour chaque offre."),
      p.experiences.map((x, i) => h('div', { class: 'element' },
        h('div', { class: 'element-tete' }, x.poste || x.entreprise ? h('b', { class: 'ne-pas-traduire' }, (x.poste || '') + (x.entreprise ? ' – ' + x.entreprise : '')) : h('b', null, 'Nouvelle expérience'),
          h('div', { class: 'outils' }, bouton('↑', () => { deplacer(p.experiences, i, -1); sauver(); rendre(); }, { titre: 'Monter' }), bouton('↓', () => { deplacer(p.experiences, i, 1); sauver(); rendre(); }, { titre: 'Descendre' }), croix(() => supprimer('Expérience « ' + (x.poste || 'sans titre') + ' »', () => p.experiences.splice(i, 1)), 'Supprimer cette expérience', 'exp-x-' + i))),
        h('div', { class: 'grille' },
          champ('Poste', x, 'poste', { id: 'exp-poste-' + i }), champ('Entreprise', x, 'entreprise', { id: 'exp-entreprise-' + i }), champ('Lieu', x, 'lieu'),
          champ('Début', x, 'debut', { placeholder: 'ex. 03/2021', id: 'exp-debut-' + i }), champ('Fin', x, 'fin', { placeholder: 'ex. 06/2024', id: 'exp-fin-' + i }),
          caseACocher('Poste actuel', x, 'enCours')),
        listeTextes('Missions et réalisations', x, 'missions', { id: 'exp-missions-' + i, placeholder: 'Ajouter une mission (ex. Gestion de 120 comptes clients)' }))),
      bouton('+ Ajouter une expérience', () => { p.experiences.push({ id: Core.uid('exp'), poste: '', entreprise: '', lieu: '', debut: '', fin: '', enCours: false, missions: [] }); sauver(); rendre(); }, { id: 'ajout-exp' })));

    // Formations
    main.appendChild(carte('Diplômes et formations',
      p.formations.map((x, i) => h('div', { class: 'element' },
        h('div', { class: 'element-tete' }, x.diplome ? h('b', { class: 'ne-pas-traduire' }, x.diplome) : h('b', null, 'Nouvelle formation'),
          h('div', { class: 'outils' }, bouton('↑', () => { deplacer(p.formations, i, -1); sauver(); rendre(); }), croix(() => supprimer('Formation « ' + (x.diplome || 'sans titre') + ' »', () => p.formations.splice(i, 1)), 'Supprimer cette formation', 'for-x-' + i))),
        h('div', { class: 'grille' },
          champ('Diplôme / formation', x, 'diplome', { id: 'for-diplome-' + i }), champ('Établissement', x, 'etablissement', { id: 'for-etab-' + i }), champ('Lieu', x, 'lieu'),
          champ('Début', x, 'debut'), champ('Fin / année', x, 'fin', { id: 'for-fin-' + i }),
          champ('Détails (mention, spécialité…)', x, 'details', { large: true })))),
      bouton('+ Ajouter une formation', () => { p.formations.push({ id: Core.uid('for'), diplome: '', etablissement: '', lieu: '', debut: '', fin: '', details: '' }); sauver(); rendre(); }, { id: 'ajout-for' })));

    // Compétences
    main.appendChild(carte(['Compétences', "Techniques (métier), logiciels et savoir-être. L'application met en avant celles que l'offre demande."], h('p', { class: 'petit' }, 'Clique sur × pour supprimer, ou écris une nouvelle compétence puis « + Ajouter » (ou Entrée).'), h('div', { class: 'grille trois' },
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
        return h('div', { class: 'ligne' }, champ('Langue', x, 'langue', { id: 'lang-nom-' + i }), h('label', { class: 'champ' }, h('span', null, 'Niveau'), sel), croix(() => supprimer('Langue « ' + (x.langue || '') + ' »', () => p.langues.splice(i, 1)), 'Supprimer cette langue', 'lang-x-' + i));
      }),
      bouton('+ Ajouter une langue', () => { p.langues.push({ id: Core.uid('lang'), langue: '', niveau: '' }); sauver(); rendre(); }, { id: 'ajout-lang' })));

    // Certifications, projets, intérêts
    main.appendChild(carte('Certifications et habilitations',
      p.certifications.map((x, i) => h('div', { class: 'ligne' }, champ('Nom', x, 'nom', { aide: "Le nom exact du certificat ou de l'habilitation (ex. « CACES R489 cat. 3 », « SST »)." }), champ('Organisme', x, 'organisme'), champ('Date', x, 'date'), croix(() => supprimer('Certification « ' + (x.nom || '') + ' »', () => p.certifications.splice(i, 1)), 'Supprimer', 'cert-x-' + i))),
      bouton('+ Ajouter (CACES, SST, TOEIC…)', () => { p.certifications.push({ id: Core.uid('cert'), nom: '', organisme: '', date: '' }); sauver(); rendre(); })));
    main.appendChild(carte('Projets, bénévolat, engagements',
      p.projets.map((x, i) => h('div', { class: 'element' }, h('div', { class: 'element-tete' }, x.titre ? h('b', { class: 'ne-pas-traduire' }, x.titre) : h('b', null, 'Nouveau projet'), croix(() => supprimer('Projet « ' + (x.titre || '') + ' »', () => p.projets.splice(i, 1)), 'Supprimer ce projet', 'proj-x-' + i)), h('div', { class: 'grille' }, champ('Titre', x, 'titre'), champ('Date', x, 'date'), champ('Description', x, 'description', { large: true })))),
      bouton('+ Ajouter', () => { p.projets.push({ id: Core.uid('proj'), titre: '', description: '', date: '' }); sauver(); rendre(); })));
    main.appendChild(carte("Centres d'intérêt", listeTextes("Centres d'intérêt", p, 'interets', { id: 'p-interets', placeholder: 'Ajouter (ex. Course à pied, Photographie)' })));
    main.appendChild(h('div', { class: 'suite' }, bouton('Mon profil est prêt → Créer des candidatures', () => aller('candidatures'), { classe: 'principal', id: 'vers-candidatures' })));
  }

  function caseACocher(label, objet, cle, apres, explication, idCase) {
    const id = idCase || 'c-' + Math.random().toString(36).slice(2, 8);
    const el = h('input', { type: 'checkbox', id });
    el.checked = !!objet[cle];
    el.onchange = () => { objet[cle] = el.checked; sauver(); if (apres) apres(); };
    return h('label', { class: 'case', for: id }, el, ' ', label, explication ? aide(explication) : null);
  }

  function zoneCompetences(label, categorie, id) {
    const p = D.profil;
    const dela = () => p.competences.filter(c => c.categorie === categorie);
    return listeEditable(label, () => dela().map(c => c.nom), {
      id, placeholder: 'Ajouter…', large: false,
      modifier: (i, v) => { dela()[i].nom = v.trim(); },
      supprimer: (i) => { const c = dela()[i]; p.competences = p.competences.filter(x => x !== c); },
      ajouter: (v) => { if (!p.competences.some(c => c.categorie === categorie && c.nom.toLowerCase() === v.toLowerCase())) p.competences.push({ id: Core.uid('comp'), nom: v, categorie }); }
    });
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

  // Met à jour le texte d'avancement sans redessiner toute la page.
  function majEtape(c, t) {
    c.etape = t;
    document.querySelectorAll('[data-etape]').forEach(el => { if (el.getAttribute('data-etape') === c.id) el.textContent = t; });
  }

  // Capture(s) d'écran de l'annonce → texte de l'annonce de la candidature.
  async function lireCapturesPour(c, fichiers) {
    if (etat.occupe[c.id] || !fichiers.length) return false;
    etat.occupe[c.id] = true;
    c.erreur = '';
    c.etape = "Lecture de la capture d'écran…";
    rendre();
    try {
      const res = await AI.lireCapturesOffre(D.reglages, fichiers, (t) => majEtape(c, t));
      c.texteOffre = Core.fusionnerTexteOffre(c.texteOffre, res.texte);
      c.offreDepuisCapture = true;
      return true;
    } catch (e) {
      c.erreur = e.message || String(e);
      return false;
    } finally {
      delete c.etape;
      delete etat.occupe[c.id];
      sauver(true);
      rendre();
    }
  }

  // Zone « capture(s) d'écran de l'annonce » : choisir, glisser-déposer ou coller (Cmd/Ctrl+V).
  function zoneCaptures(id, cibleCollage) {
    let fichiers = [];
    const entree = h('input', { type: 'file', id: id + '-fichier', multiple: true, accept: 'image/*,.jpg,.jpeg,.png,.webp,.pdf,application/pdf,.docx,.txt' });
    const apercus = h('div', { class: 'captures-apercus', id: id + '-apercus' });
    const zone = h('label', { class: 'depot depot-compact', for: id + '-fichier', id },
      h('div', { class: 'depot-icone', 'aria-hidden': 'true' }, '⧉'),
      h('div', null, h('b', null, "Capture(s) d'écran de l'annonce"), aide("Fais une capture d'écran de l'annonce (Mac : Cmd+Maj+4 ; téléphone : boutons volume bas + marche). Si l'annonce est longue, fais plusieurs captures en descendant. L'application lit le texte des images, sans rien inventer.")),
      h('div', { class: 'petit' }, "Choisis, glisse ou colle (Cmd+V / Ctrl+V) une ou plusieurs captures : l'application lit le texte et fait le reste. PDF accepté aussi."),
      entree);
    const dessiner = () => {
      apercus.textContent = '';
      fichiers.forEach((f, i) => {
        const vignette = h('div', { class: 'capture-vignette' });
        if (/^image\//.test(f.type)) { const img = h('img', { alt: f.name || 'capture' }); const u = URL.createObjectURL(f); img.onload = () => URL.revokeObjectURL(u); img.src = u; vignette.appendChild(img); }
        else vignette.appendChild(h('span', { class: 'petit' }, f.name || 'fichier'));
        vignette.appendChild(croix(() => { fichiers.splice(i, 1); dessiner(); }, 'Retirer cette capture'));
        apercus.appendChild(vignette);
      });
      zone.classList.toggle('rempli', fichiers.length > 0);
    };
    const ajouter = (liste) => {
      Array.from(liste || []).forEach(f => { if (fichiers.length < 6) fichiers.push(f); });
      if ((liste || []).length && fichiers.length >= 6) notifier('6 captures au plus par annonce.', '');
      dessiner();
    };
    entree.onchange = () => { ajouter(entree.files); entree.value = ''; };
    zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('survol'); });
    zone.addEventListener('dragleave', () => zone.classList.remove('survol'));
    zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('survol'); ajouter(e.dataTransfer && e.dataTransfer.files); });
    const surCollage = (e) => {
      const items = Array.from((e.clipboardData && e.clipboardData.items) || []).filter(it => it.kind === 'file' && /^image\//.test(it.type));
      if (!items.length) return;
      e.preventDefault();
      ajouter(items.map((it, i) => { const f = it.getAsFile(); try { return new File([f], 'capture-collee-' + (fichiers.length + i + 1) + '.png', { type: f.type || 'image/png' }); } catch (err) { return f; } }).filter(Boolean));
      notifier("Capture collée : elle sera lue à la création.", 'ok');
    };
    zone.tabIndex = 0;
    zone.addEventListener('paste', surCollage);
    (cibleCollage || []).forEach(el => el && el.addEventListener('paste', surCollage));
    return { element: h('div', { class: 'champ large' }, zone, apercus), fichiers: () => fichiers.slice(), vider: () => { fichiers = []; dessiner(); } };
  }

  async function generer(c) {
    if (etat.occupe[c.id]) return;
    if (profilVide()) throw new Error("Ton profil est vide : remplis-le d'abord (onglet Mon profil).");
    const api = D.reglages.mode === 'api';
    if (!api && !String(c.texteOffre || '').trim() && !c.url && c.type !== 'spontanee') throw new Error("Colle le texte de l'annonce ou ajoute une capture d'écran.");
    etat.occupe[c.id] = true;
    c.erreur = '';
    rendre();
    try {
      if (root.CEDesktop && c.url && !String(c.texteOffre || '').trim()) {
        // Version ordinateur : l'application ouvre elle-même la page de l'offre.
        c.etape = "Lecture de l'offre sur le site…"; rendre();
        let lu = await root.CEDesktop.lireOffre(Core.analyserUrl(c.url).url);
        if ((!lu || !lu.texte || lu.texte.length < 200) && root.CEDesktop.capturerPage) {
          // Capture de secours : la page s'ouvre, la personne la ferme quand l'offre est affichée.
          c.etape = "Le site n'a pas laissé lire l'offre automatiquement : elle s'ouvre dans une fenêtre. Attends qu'elle s'affiche (connecte-toi si besoin), puis ferme la fenêtre."; rendre();
          notifier("Ferme la fenêtre de l'offre quand elle est affichée : son texte sera capturé.", '');
          lu = await root.CEDesktop.capturerPage(c.url);
        }
        if (lu && lu.texte && lu.texte.length >= 200) { c.texteOffre = lu.texte; c.offreLueParAppli = true; }
        c.etape = 'Rédaction du CV et de la lettre…'; rendre();
      }
      if (api && !AI.estClaude(D.reglages) && c.url && !String(c.texteOffre || '').trim()) {
        throw new Error(AI.FOURNISSEURS[AI.fournisseur(D.reglages)].nom + " ne peut pas ouvrir les liens d'offres" + (root.CEDesktop ? ' et la page n\'a pas pu être lue (site bloqué ?)' : '') + " : colle le texte de l'annonce dans la candidature, puis relance.");
      }
      const lireUrl = api && AI.estClaude(D.reglages) && !String(c.texteOffre || '').trim() && !!c.url;
      const prompt = Core.buildGenerationPrompt(D.profil, c, { peutLireUrl: lireUrl, ton: D.reglages.ton, longueurLettre: D.reglages.longueurLettre, pointsForts: c.pointsForts, consignesStyle: c.consignes });
      const brut = await AI.tache(D.reglages, prompt, Core.SCHEMA_GENERATION, { lireUrl, titre: 'Générer la candidature' + (c.url ? ' : ' + c.url.slice(0, 60) : ''), maxTokens: 20000 });
      const res = Core.applyGeneration(D.profil, brut, c);
      if (!res.offreLue) {
        c.erreur = (res.erreurOffre || "L'offre n'a pas pu être lue.") + " Ouvre l'offre, copie son texte (ou fais une capture d'écran) et ajoute-le à la candidature, puis relance.";
        c.statut = 'brouillon';
      } else {
        if (!res.cv.experiences.length && D.profil.experiences.length) res.cv = Object.assign(Core.cvComplet(D.profil), { titre: res.cv.titre, accroche: res.cv.accroche, modele: res.cv.modele, couleur: res.cv.couleur, langue: res.cv.langue });
        // Régénération : la mise en page choisie (modèle, couleur, police, réglages) est gardée.
        const ancien = c.resultat && c.resultat.cv;
        if (ancien && (!res.cv.modele || res.cv.modele === ancien.modele)) {
          ['modele', 'couleur', 'police'].forEach(k => { if (ancien[k] && (k !== 'couleur' || !res.cv.couleur)) res.cv[k] = ancien[k]; });
          if (ancien.perso) res.cv.perso = JSON.parse(JSON.stringify(ancien.perso));
        }
        c.resultat = res;
        delete c.mail; // le message sera refait à partir de la nouvelle lettre
        if (c.type === 'spontanee' && c.objectif && c.objectif.lettre === false && !c.lettreDemandee) res.lettre = { objet: res.lettre.objet, corps: '' };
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

  // Candidature sans annonce : CV (et lettre de candidature spontanée) pour un poste visé.
  function carteSpontanee() {
    const f = etat.formSpontanee = etat.formSpontanee || { poste: '', contrat: '', entreprise: '', adresse: '', destinataire: '', secteur: '', lieu: '', motivation: '', consignes: '', modele: 'auto', lettre: true };
    const exemples = ['CV court', 'Style moderne et coloré', 'Sobre et classique', 'Mettre en avant mes permis et habilitations', 'Insister sur ma disponibilité et ma mobilité'];
    const zc = h('textarea', { id: 'sp-consignes', rows: 2, placeholder: 'ex. CV court et moderne, mets en avant mes CACES et ma disponibilité' });
    zc.value = f.consignes;
    zc.oninput = () => { f.consignes = zc.value; };
    const btn = bouton('Créer mon CV' + (f.lettre ? ' et ma lettre' : ''), async () => {
      if (!f.poste.trim()) { notifier('Indique au moins le poste visé (ex. « Cariste », « Agent de production »).', 'erreur'); document.getElementById('sp-poste').focus(); return; }
      const objectif = { poste: f.poste.trim(), contrat: f.contrat, entreprise: f.entreprise.trim(), adresse: f.adresse.trim(), destinataire: f.destinataire.trim(), secteur: f.secteur.trim(), lieu: f.lieu.trim(), motivation: f.motivation.trim(), lettre: !!f.lettre };
      const c = { id: Core.uid('cand'), type: 'spontanee', objectif, url: '', texteOffre: '', pointsForts: '', consignes: f.consignes.trim(), modele: f.modele, entreprise: objectif.entreprise, poste: objectif.poste, lieu: objectif.lieu, creeLe: Core.todayISO(), statut: 'brouillon', dateEnvoi: '', dateRelance: '', notes: '', resultat: null, erreur: '' };
      D.candidatures = [c].concat(D.candidatures);
      etat.formSpontanee = null;
      sauver(true);
      if (profilVide()) { rendre(); notifier("Remplis d'abord ton profil, puis clique « Générer ».", 'erreur'); return; }
      aller('detail', c.id);
      await generer(c);
    }, { classe: 'principal', id: 'sp-creer' });
    return carte(['Créer un CV sans annonce', "Pour une candidature spontanée, une inscription en agence d'intérim ou un CV général plus court que ton CV complet. L'application choisit dans ton profil ce qui sert le poste visé (une page A4), sans rien inventer, et peut écrire une lettre de candidature spontanée."],
      h('div', { class: 'grille' },
        champ('Poste(s) visé(s) *', f, 'poste', { id: 'sp-poste', placeholder: 'ex. Cariste, préparateur de commandes', aide: "Le métier que tu vises. Tu peux en mettre plusieurs proches, séparés par des virgules." }),
        h('label', { class: 'champ', for: 'sp-contrat' }, h('span', null, 'Type de contrat'), choix('sp-contrat', [['', 'Indifférent'], ['CDI', 'CDI'], ['CDD', 'CDD'], ['Intérim', 'Intérim'], ['Alternance', 'Alternance'], ['Saisonnier', 'Saisonnier'], ['Stage', 'Stage']], f, 'contrat')),
        champ('Entreprise ou agence (facultatif)', f, 'entreprise', { id: 'sp-entreprise', placeholder: 'ex. Adecco Limoges, Legrand', aide: "Sans nom, le CV et la lettre sont valables pour plusieurs employeurs ou agences." }),
        champ('Adresse de l\'entreprise (facultatif)', f, 'adresse', { id: 'sp-adresse', placeholder: 'ex. 12 rue de la Gare, 87000 Limoges', aide: "Mise en haut de la lettre, sous le nom de l'entreprise." }),
        champ('À l\'attention de (facultatif)', f, 'destinataire', { id: 'sp-destinataire', placeholder: 'ex. Mme Dupont, responsable du recrutement', aide: "Si tu connais la personne : la lettre commence alors par son nom au lieu de « Madame, Monsieur »." }),
        champ('Secteur (facultatif)', f, 'secteur', { id: 'sp-secteur', placeholder: 'ex. logistique, BTP, commerce' }),
        champ('Ville (facultatif)', f, 'lieu', { id: 'sp-lieu', placeholder: 'ex. Limoges' })),
      champ('Pourquoi cette entreprise ou ce poste ? (facultatif)', f, 'motivation', { zone: true, rows: 2, large: true, id: 'sp-motivation', placeholder: "ex. entreprise proche de chez moi, j'aime le travail en équipe, je connais leurs produits", aide: "Tes vraies raisons, en quelques mots : l'IA s'en sert pour la lettre, sans rien ajouter d'inventé." }),
      h('label', { class: 'champ large', for: 'sp-consignes' }, etiquette('Style et consignes pour le CV (facultatif)', "Dis comment tu veux ton CV : court, moderne, sobre, ce qu'il faut mettre en avant… L'IA en tient compte pour le contenu et, si tu laisses « Automatique », pour le modèle."), zc),
      h('div', { class: 'etiquettes' }, exemples.map(e => { const b = h('button', { type: 'button', class: 'etiquette cliquable' }, '+ ' + e); b.onclick = () => { zc.value = (zc.value ? zc.value.replace(/\s*$/, '') + ' ; ' : '') + e.toLowerCase(); f.consignes = zc.value; }; return b; })),
      h('div', { class: 'petit-titre' }, 'Modèle de CV'),
      choixModeles(f.modele, (id) => { f.modele = id; rendre(); }, true, 'sp-modele'),
      caseACocher('Écrire aussi une lettre de candidature spontanée', f, 'lettre', () => { btn.textContent = 'Créer mon CV' + (f.lettre ? ' et ma lettre' : ''); }, "La lettre est adressée à l'entreprise ou à l'agence indiquée ; sans nom, elle est valable pour plusieurs employeurs. Tu pourras aussi la faire écrire plus tard.", 'sp-lettre'),
      h('div', { class: 'ligne' }, btn, D.reglages.mode === 'api' ? h('span', { class: 'petit' }, 'Coût estimé : environ ' + Core.estimerCout(D.reglages.modele, 1).toFixed(2).replace('.', ',') + ' $. Compte environ 1 minute.') : h('span', { class: 'petit' }, 'Une fenêtre te guidera pour le copier-coller.')));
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
    const captures = zoneCaptures('nouvelles-captures', [zTexte, zUrls]);
    const zPoints = h('input', { id: 'nouveaux-points', placeholder: 'ex. mon expérience en relation client, ma maîtrise d\'Excel' });
    zPoints.oninput = () => { form.points = zPoints.value; };
    const btn = bouton(api ? 'Créer et générer' : 'Créer la candidature', async () => {
      const urls = Core.extraireUrls(form.urls);
      const texte = form.texte.trim();
      const caps = captures.fichiers();
      if (!urls.length && !texte && !caps.length) { notifier("Ajoute l'adresse d'une offre, colle son texte ou ajoute une capture d'écran.", 'erreur'); return; }
      if ((texte || caps.length) && urls.length > 1) { notifier("Le texte collé ou la capture ne peuvent aller qu'avec une seule offre. Laisse une seule adresse.", 'erreur'); return; }
      if (!api && !texte && !caps.length) notifier("Mode sans clé : si ChatGPT ou Claude n'arrive pas à ouvrir le lien, colle le texte de l'annonce dans la candidature.");
      const liste = (urls.length ? urls : ['']).map(u => ({ id: Core.uid('cand'), url: u, texteOffre: texte, pointsForts: form.points.trim(), entreprise: '', poste: '', lieu: '', creeLe: Core.todayISO(), statut: 'brouillon', dateEnvoi: '', dateRelance: '', notes: '', resultat: null, erreur: '' }));
      D.candidatures = liste.concat(D.candidatures);
      captures.vider();
      sauver(true);
      rendre();
      if (caps.length && !(await lireCapturesPour(liste[0], caps))) { aller('detail', liste[0].id); return; }
      if (profilVide()) return;
      for (const c of liste) { await generer(c); }
      if (liste.length === 1) aller('detail', liste[0].id);
    }, { classe: 'principal', id: 'btn-creer' });
    const modeN = etat.modeNouvelle || 'annonce';
    main.appendChild(h('div', { class: 'onglets', id: 'modes-nouvelle' }, [['annonce', '📄 Avec une annonce'], ['spontanee', '✨ Sans annonce (candidature spontanée, intérim, CV général)']].map(([m, t]) => {
      const b = h('button', { type: 'button', class: 'onglet' + (modeN === m ? ' actif' : ''), id: 'mode-' + m }, t);
      b.onclick = () => { etat.modeNouvelle = m; rendre(); };
      return b;
    })));
    if (modeN === 'spontanee') main.appendChild(carteSpontanee());
    else main.appendChild(carte(['Nouvelle(s) offre(s)', "Ajoute une offre par son lien, par son texte copié, ou par une capture d'écran. L'application lit l'annonce, adapte ton CV (une page) et écrit ta lettre. Tu relis tout avant d'envoyer."],
      h('label', { class: 'champ large', for: 'nouvelles-urls' }, h('span', { class: 'titre-champ' }, h('span', null, 'Lien(s) des offres — un par ligne', aide("Sur le site de l'offre (Indeed, France Travail, LinkedIn…), copie l'adresse de la page de l'annonce (bouton Partager → Copier le lien) et colle-la ici. Plusieurs liens = plusieurs candidatures d'un coup.")), boutonColler(zUrls)), zUrls),
      sitesDetectes,
      captures.element,
      h('label', { class: 'champ large', for: 'nouveau-texte' }, h('span', null, api ? "Texte de l'annonce (facultatif, pour une seule offre — utile si le site demande une connexion, comme LinkedIn)" : "Texte de l'annonce (obligatoire en mode sans clé)"), zTexte),
      h('label', { class: 'champ large', for: 'nouveaux-points' }, etiquette('Ce que tu veux mettre en avant (facultatif)', "Une consigne pour l'IA, par ex. « mon expérience en magasin » ou « ma mobilité ». Elle sera mise en valeur dans le CV et la lettre, si c'est dans ton profil."), zPoints),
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

  function infoReference(c) {
    if (c.type === 'spontanee') return h('span', { class: 'reference-offre' }, 'Candidature spontanée, sans annonce');
    const ref = (c.resultat && c.resultat.reference) || Core.referenceOffre(c.url, c.texteOffre).reference;
    if (!ref && !c.url) return null;
    const site = c.url ? Core.referenceOffre(c.url).nomSite : '';
    return h('span', { class: 'reference-offre' }, ref ? 'Offre n° ' + ref + (site ? ' vue sur ' + site : '') : 'Offre vue sur ' + site);
  }

  function carteCandidature(c) {
    const occupe = !!etat.occupe[c.id];
    const titre = c.poste || c.entreprise ? [c.poste, c.entreprise].filter(Boolean).join(' — ') : (c.url || 'Offre sans adresse');
    return h('div', { class: 'cand', 'data-id': c.id },
      pastilleNom(c.entreprise || c.poste || 'Offre'),
      h('div', { class: 'cand-info' },
        h('b', { class: 'ne-pas-traduire' }, titre),
        h('div', { class: 'petit' }, h('span', { class: 'statut s-' + c.statut }, Core.nomStatut(c.statut)), ' Créée le ' + Core.dateCourte(c.creeLe), c.lieu ? ' · ' + c.lieu : '', ' · ', infoReference(c)),
        occupe ? h('div', { class: 'petit occupe', 'data-etape': c.id }, c.etape || 'Génération en cours… (1 à 2 minutes)') : null,
        c.erreur ? h('div', { class: 'petit erreur-texte' }, c.erreur) : null),
      h('div', { class: 'outils' },
        c.resultat ? bouton('Ouvrir', () => { etat.onglet = 'cv'; aller('detail', c.id); }, { classe: 'principal ouvrir-cand' }) : null,
        c.resultat ? bouton('Postuler', () => { etat.candId = c.id; etat.onglet = 'envoi'; aller('detail', c.id); }, { titre: "Comment postuler, mail à l'employeur, téléchargement du CV et de la lettre" }) : null,
        !occupe ? bouton(c.resultat ? 'Régénérer' : 'Générer', () => generer(c), { confirmer: c.resultat ? 'Écraser mes modifications ?' : null }) : null,
        !c.resultat ? bouton('Modifier', () => aller('detail', c.id), { classe: 'ouvrir-cand' }) : null,
        croix(() => supprimer('Candidature « ' + ([c.poste, c.entreprise].filter(Boolean).join(' — ') || 'offre') + ' »', () => { D.candidatures = D.candidatures.filter(x => x.id !== c.id); }), 'Supprimer cette candidature')));
  }

  // ---------- Vue : détail d'une candidature ----------
  function vueDetail(main) {
    const c = D.candidatures.find(x => x.id === etat.candId);
    if (!c) { aller('candidatures'); return; }
    const r = c.resultat;
    main.appendChild(h('div', { class: 'titre-vue' },
      lien('← Toutes les candidatures', () => aller('candidatures')),
      h('h1', null, [c.poste, c.entreprise].filter(Boolean).join(' — ') || 'Candidature'),
      h('p', null, h('span', { class: 'statut s-' + c.statut }, Core.nomStatut(c.statut)), ' ', infoReference(c), ' ', (() => { const an = lienAnnonce(c); return an.url ? h('a', { href: an.douteux ? an.recherche : an.url, target: '_blank', rel: 'noopener', id: 'voir-offre' }, an.douteux ? "Chercher l'annonce" : "Voir l'offre") : null; })())));
    if (c.erreur) main.appendChild(h('div', { class: 'bandeau erreur' }, c.erreur));
    if (etat.occupe[c.id]) main.appendChild(h('div', { class: 'bandeau', id: 'etape-en-cours', 'data-etape': c.id }, c.etape || 'Génération en cours… (1 à 2 minutes)'));

    if (!r && c.type === 'spontanee') {
      // Candidature sans annonce pas encore générée (ou génération échouée) : on modifie l'objectif.
      const o = c.objectif = c.objectif || {};
      main.appendChild(carte(['Objectif (sans annonce)', "Ce qui sert à préparer ton CV et ta lettre de candidature spontanée. Modifie si besoin, puis génère."],
        h('div', { class: 'grille' },
          champ('Poste(s) visé(s)', o, 'poste', { id: 'd-sp-poste', apres: (v) => { c.poste = v; } }),
          champ('Entreprise ou agence', o, 'entreprise', { id: 'd-sp-entreprise', apres: (v) => { c.entreprise = v; } }),
          champ('Adresse de l\'entreprise', o, 'adresse', { id: 'd-sp-adresse' }),
          champ('À l\'attention de', o, 'destinataire', { id: 'd-sp-destinataire' })),
        champ('Pourquoi cette entreprise ou ce poste ?', o, 'motivation', { zone: true, rows: 2, large: true }),
        champ('Style et consignes pour le CV', c, 'consignes', { zone: true, rows: 2, large: true, id: 'd-sp-consignes' }),
        h('div', { class: 'ligne' },
          etat.occupe[c.id] ? h('span', { class: 'occupe' }, 'Génération en cours…') : bouton('Générer le CV' + (o.lettre !== false ? ' et la lettre' : ''), () => { if (!String(o.poste || '').trim()) { notifier('Indique le poste visé.', 'erreur'); return; } generer(c); }, { classe: 'principal', id: 'd-generer' }))));
      return;
    }
    if (!r) {
      main.appendChild(carte("Texte de l'offre",
        champ('Adresse', c, 'url', { id: 'd-url' }),
        champ("Texte de l'annonce", c, 'texteOffre', { zone: true, rows: 8, large: true, id: 'd-texte' }),
        (() => {
          const z = zoneCaptures('d-captures');
          return h('div', null, z.element, h('div', { class: 'ligne' }, bouton("Lire la capture et ajouter son texte", async () => {
            if (!z.fichiers().length) { notifier("Choisis ou colle d'abord une capture d'écran.", 'erreur'); return; }
            if (await lireCapturesPour(c, z.fichiers())) notifier("Texte de la capture ajouté à l'annonce : vérifie-le, puis génère.", 'ok');
          }, { id: 'd-lire-captures' })));
        })(),
        champ('À mettre en avant (facultatif)', c, 'pointsForts', { large: true }),
        h('div', { class: 'ligne' },
          etat.occupe[c.id] ? h('span', { class: 'occupe' }, 'Génération en cours…') : bouton('Générer le CV et la lettre', () => generer(c), { classe: 'principal', id: 'd-generer' }),
          bouton('Partir de mon CV complet, sans IA', () => {
            c.resultat = { offreLue: true, erreurOffre: '', langue: Core.langueDocs(), entreprise: c.entreprise, poste: c.poste, lieu: c.lieu, cv: Object.assign(Core.cvComplet(D.profil), { langue: Core.langueDocs() }), lettre: { objet: '', corps: '' }, motsCles: [], competencesManquantes: [], suggestions: [], genereLe: Core.todayISO() };
            c.statut = 'prete'; sauver(true); rendre();
          }))));
      return;
    }

    const onglets = [['cv', 'CV'], ['lettre', 'Lettre de motivation'], ['envoi', 'Postuler et envoyer']];
    main.appendChild(h('div', { class: 'onglets' }, onglets.map(([o, t]) => {
      const b = h('button', { type: 'button', class: 'onglet' + (etat.onglet === o ? ' actif' : ''), id: 'onglet-' + o }, t);
      b.onclick = () => { etat.onglet = o; rendre(); };
      return b;
    })));
    if (etat.onglet !== 'envoi') main.appendChild(blocTelechargements(c, 'haut'));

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

  // ---------- Galerie de modèles de CV (aperçus réels, filtres, sobre → fun) ----------
  const PROFIL_EXEMPLE = { identite: { prenom: 'Camille', nom: 'Martin', titre: 'Assistante commerciale', telephone: '06 00 00 00 00', email: 'camille@exemple.fr', ville: 'Lyon', permis: 'B', disponibilite: 'Immédiate' },
    accroche: "Six ans d'expérience en relation client, rigoureuse et organisée.",
    experiences: [{ poste: 'Assistante commerciale', entreprise: 'Rhône Distribution', debut: '2021', enCours: true, missions: ['Suivi de 120 comptes clients', 'Devis et relances'] }, { poste: 'Vendeuse conseil', entreprise: 'Maison & Déco', debut: '2018', fin: '2021', missions: ['Accueil et conseil'] }],
    formations: [{ diplome: 'BTS NRC', etablissement: 'Lycée La Martinière', debut: '2016', fin: '2018' }],
    competences: [{ nom: 'Négociation', categorie: 'technique' }, { nom: 'Excel', categorie: 'logiciel' }, { nom: 'Rigueur', categorie: 'savoir-etre' }], langues: [{ langue: 'Anglais', niveau: 'B1' }] };
  function apercuModele(m, cvBase) {
    const profil = cvBase ? D.profil : Core.normalizeProfil(PROFIL_EXEMPLE, false);
    const cv = Object.assign({}, cvBase || Core.cvComplet(profil), { modele: m.id, couleur: '', police: '', perso: {} });
    const page = Docs.pageCV(Core.resolveCV(profil, cv), D.reglages.couleur);
    return h('div', { class: 'mini-page' }, page);
  }
  function choixModeles(valeur, choisir, avecAuto, prefixe, cvBase) {
    const g = etat.galerie = etat.galerie || { cat: 'tous', humeur: 0, recherche: '', nb: 24, tri: 'galerie' };
    let liste = Core.MODELES_CV.filter(m => (g.cat === 'tous' || m.categories.indexOf(g.cat) >= 0) && (!g.humeur || m.humeur === g.humeur) && (!g.recherche || (m.nom + ' ' + m.description).toLowerCase().indexOf(g.recherche.toLowerCase()) >= 0));
    if (g.tri === 'sobre') liste = liste.slice().sort((a, b) => a.humeur - b.humeur);
    if (g.tri === 'fun') liste = liste.slice().sort((a, b) => b.humeur - a.humeur);
    // Le modèle choisi reste toujours visible en tête.
    const choisi = Core.MODELES_CV.find(m => m.id === valeur);
    if (choisi && liste.indexOf(choisi) < 0) liste = [choisi].concat(liste);
    const avecProfil = cvBase || !profilVide();
    const grille = h('div', { class: 'choix-modeles galerie' },
      avecAuto ? (() => { const b = h('button', { type: 'button', class: 'vignette-modele' + (valeur === 'auto' ? ' actif' : ''), id: (prefixe || 'modele') + '-auto' }, h('div', { class: 'mini-page auto' }, h('span', null, '✨')), h('b', null, 'Automatique'), h('small', null, "L'IA choisit d'après tes consignes de style.")); b.onclick = () => choisir('auto'); return b; })() : null,
      liste.slice(0, g.nb).map(m => {
        const b = h('button', { type: 'button', class: 'vignette-modele' + (valeur === m.id ? ' actif' : ''), id: (prefixe || 'modele') + '-' + m.id, title: m.description },
          apercuModele(m, avecProfil ? (cvBase || Core.cvComplet(D.profil)) : null),
          h('b', null, m.nom), h('small', null, '●'.repeat(m.humeur) + '○'.repeat(5 - m.humeur) + ' ' + (m.humeur <= 2 ? 'sobre' : m.humeur >= 4 ? 'fun' : 'moderne')));
        b.onclick = () => choisir(m.id);
        return b;
      }));
    const majFiltre = (k, v) => { g[k] = v; g.nb = 24; rendre(); };
    const humeurSel = h('input', { type: 'range', min: '0', max: '5', step: '1', id: (prefixe || 'modele') + '-humeur', 'aria-label': 'Du plus sobre au plus fun' });
    humeurSel.value = String(g.humeur);
    humeurSel.onchange = () => majFiltre('humeur', Number(humeurSel.value));
    const recherche = h('input', { type: 'search', placeholder: 'Chercher un modèle…', id: (prefixe || 'modele') + '-recherche' });
    recherche.value = g.recherche;
    recherche.onchange = () => majFiltre('recherche', recherche.value.trim());
    return h('div', { class: 'galerie-modeles' },
      h('div', { class: 'filtres-galerie' },
        h('div', { class: 'etiquettes' }, Core.CATEGORIES_CV.map(c => { const b = h('button', { type: 'button', class: 'etiquette cliquable' + (g.cat === c.id ? ' actif' : ''), id: (prefixe || 'modele') + '-cat-' + c.id }, c.nom); b.onclick = () => majFiltre('cat', c.id); return b; })),
        h('div', { class: 'ligne' },
          h('label', { class: 'champ curseur-humeur', for: (prefixe || 'modele') + '-humeur' }, h('span', null, 'Sobre ', h('b', null, g.humeur ? '●'.repeat(g.humeur) + ' (' + ['', 'très sobre', 'sobre', 'moderne', 'fun', 'très fun'][g.humeur] + ')' : 'tous'), ' Fun'), humeurSel),
          recherche,
          choix((prefixe || 'modele') + '-tri', [['galerie', 'Ordre de la galerie'], ['sobre', 'Du plus sobre au plus fun'], ['fun', 'Du plus fun au plus sobre']], g, 'tri', rendre))),
      h('p', { class: 'petit' }, liste.length + ' modèle(s)' + (avecProfil ? ' — aperçus avec ton CV' : ' — aperçus avec un CV d’exemple') + '.'),
      grille,
      liste.length > g.nb ? h('div', { class: 'ligne' }, bouton('Afficher ' + Math.min(24, liste.length - g.nb) + ' modèles de plus', () => { g.nb += 24; rendre(); }, { id: (prefixe || 'modele') + '-plus' })) : null);
  }
  function carteModeleCV(cv, changer, c) {
    const nom = (Core.MODELES_CV.find(m => m.id === (cv.modele || 'classique')) || {}).nom || 'Classique';
    const carteM = h('details', { class: 'carte', id: 'carte-modele-cv', open: !!etat.modeleOuvert },
      h('summary', null, h('b', null, 'Modèle du CV (' + Core.MODELES_CV.length + ' au choix)'), ' ', h('span', { class: 'petit' }, '— ' + nom), aide("Change la mise en page de ce CV en un clic, sans IA et sans rien perdre : le contenu reste le même. Filtre par style, ou du plus sobre au plus fun. Ensuite, « Personnaliser » permet de tout régler toi-même.")),
      choixModeles(cv.modele || 'classique', (id) => { cv.modele = id; if (c) c.modele = id; cv.perso = {}; delete cv.couleur; delete cv.police; etat.modeleOuvert = true; sauver(true); rendre(); }, false, 'cv-modele', cv));
    carteM.addEventListener('toggle', () => { etat.modeleOuvert = carteM.open; });
    return carteM;
  }
  // Éditeur : police, couleur, taille, disposition, titres, compétences, décor, photo…
  function carteEditeurCV(cv, changer) {
    const M = Object.assign({}, Core.modeleCV(cv.modele || 'classique'), Core.persoValide(cv.perso));
    cv.perso = cv.perso || {};
    const regler = (k, v) => { cv.perso[k] = v; etat.editeurOuvert = true; sauver(true); rendre(); };
    const sel = (id, label, cle, options, valeur, explication) => {
      const el = h('select', { id: 'ed-' + id });
      options.forEach(([v, t]) => el.appendChild(h('option', { value: v }, t)));
      el.value = valeur;
      el.onchange = () => regler(cle, el.value);
      return h('label', { class: 'champ', for: 'ed-' + id }, etiquette(label, explication), el);
    };
    const couleurLibre = h('input', { type: 'color', id: 'ed-couleur' });
    couleurLibre.value = cv.couleur || M.couleur || D.reglages.couleur || '#1f4e79';
    couleurLibre.onchange = () => { cv.couleur = couleurLibre.value; etat.editeurOuvert = true; sauver(true); rendre(); };
    const taille = h('input', { type: 'range', min: '0.95', max: '1.15', step: '0.05', id: 'ed-taille' });
    taille.value = String(M.taille || 1);
    taille.onchange = () => regler('taille', Number(taille.value));
    const caseP = (cle, texte, explication) => { const o = { v: !!M[cle] }; return caseACocher(texte, o, 'v', () => regler(cle, o.v), explication, 'ed-' + cle); };
    const carteEd = h('details', { class: 'carte', id: 'carte-editeur-cv', open: !!etat.editeurOuvert },
      h('summary', null, h('b', null, '🎨 Personnaliser le CV'), aide("Règle toi-même la police, les couleurs, la taille du texte, la disposition, le style des titres, le décor… L'aperçu change tout de suite. « Revenir au modèle » efface tes réglages.")),
      h('div', { class: 'petit-titre' }, 'Couleur'),
      h('div', { class: 'ligne palette-cv' }, Core.PALETTES_CV.map(p => { const b = h('button', { type: 'button', class: 'pastille-encre' + ((cv.couleur || M.couleur) === p.id ? ' actif' : ''), title: p.nom, 'aria-label': p.nom, style: 'background:' + p.id, id: 'ed-couleur-' + p.id.slice(1) }); b.onclick = () => { cv.couleur = p.id; etat.editeurOuvert = true; sauver(true); rendre(); }; return b; }),
        h('label', { class: 'case', for: 'ed-couleur' }, couleurLibre, ' Couleur libre')),
      h('div', { class: 'grille' },
        h('label', { class: 'champ', for: 'ed-police' }, etiquette('Police', "La police de tout le CV. Inter et Montserrat : modernes ; Lora et Georgia : classiques, à empattements ; Arial : sobre et très lisible."), (() => { const el = h('select', { id: 'ed-police' }); Core.POLICES_CV.forEach(p => el.appendChild(h('option', { value: p.id }, p.nom))); el.value = cv.police || M.police || 'inter'; el.onchange = () => { cv.police = el.value; etat.editeurOuvert = true; sauver(true); rendre(); }; return el; })()),
        h('label', { class: 'champ', for: 'ed-taille' }, etiquette('Taille du texte', "Un peu plus petit ou plus grand. Le CV reste sur une page et le texte ne descend jamais sous une taille lisible."), taille),
        sel('disposition', 'Disposition', 'disposition', [['gauche', 'Colonne colorée à gauche'], ['gauche-sombre', 'Colonne foncée à gauche'], ['bandeau', 'Bandeau en haut'], ['bandeau-degrade', 'Bandeau en dégradé'], ['colonne', 'Une seule colonne'], ['duo', 'Deux colonnes égales']], M.disposition),
        sel('titres', 'Style des titres', 'titres', [['ligne', 'Soulignés'], ['simple', 'Simples'], ['fin', 'Fins'], ['barre', 'Barre à gauche'], ['espace', 'Espacés'], ['double', 'Double filet'], ['pastille', 'Pastilles'], ['souligne', 'Surlignés']], M.titres),
        sel('competences', 'Compétences', 'competences', [['puces', 'Liste à puces'], ['etiquettes', 'Étiquettes'], ['ligne', 'Sur une ligne']], M.competences),
        sel('motif', 'Décor', 'motif', [['', 'Aucun (sobre)'], ['cadre', 'Cadre fin'], ['degrade', 'Fond en dégradé'], ['diagonale', 'Bandes diagonales'], ['points', 'Pois'], ['formes', 'Grands cercles'], ['coins', 'Coins colorés'], ['vagues', 'Vagues'], ['confettis', 'Confettis']], M.motif || '', "Un décor discret ou fun en fond de page. Pour un poste très sérieux, choisis « Aucun »."),
        sel('photo', 'Forme de la photo', 'photo', [['rond', 'Ronde'], ['carre', 'Carrée'], ['hexa', 'Hexagone']], M.photo || 'rond')),
      h('div', { class: 'groupe-cases ligne-cases' },
        caseP('formationDabord', 'Formation avant les expériences', "Utile pour un premier emploi ou une reconversion."),
        caseP('dense', 'Plus serré (parcours long)'),
        caseP('chrono', 'Frise chronologique'),
        caseP('cartes', 'Rubriques en encadrés'),
        caseP('centre', 'En-tête centré (une colonne)')),
      h('div', { class: 'ligne' }, bouton('Revenir au modèle', () => { cv.perso = {}; delete cv.couleur; delete cv.police; sauver(true); rendre(); notifier('Réglages personnels effacés.', 'ok'); }, { id: 'ed-reinitialiser' })));
    carteEd.addEventListener('toggle', () => { etat.editeurOuvert = carteEd.open; });
    return carteEd;
  }
  // Refaire le CV avec une consigne (plus court, plus moderne, pour un autre poste…) en gardant la lettre.
  function carteRefaireCV(c) {
    const f = { consigne: '' };
    const zone = h('textarea', { id: 'cv-consigne', rows: 2, placeholder: 'ex. plus court, une seule page aérée ; mets en avant mes CACES et ma disponibilité ; style moderne' });
    zone.oninput = () => { f.consigne = zone.value; };
    const etatR = h('p', { class: 'petit', id: 'cv-refaire-etat' });
    const exemples = ['CV plus court', 'Style moderne et coloré', 'Sobre et classique', 'Mettre en avant mes permis et habilitations', 'Insister sur ma polyvalence'];
    return h('details', { class: 'carte', id: 'carte-refaire-cv' },
      h('summary', null, h('b', null, '✨ Refaire ce CV avec mes consignes'), aide("L'IA refait le CV (titre, accroche, expériences choisies, missions, mise en page) selon ta consigne, sans rien inventer. Ta lettre n'est pas modifiée. Si le résultat ne te plaît pas, « Annuler » remet l'ancien CV.")),
      h('div', { class: 'etiquettes' }, exemples.map(e => { const b = h('button', { type: 'button', class: 'etiquette cliquable' }, '+ ' + e); b.onclick = () => { zone.value = (zone.value ? zone.value.replace(/\s*$/, '') + ' ; ' : '') + e.toLowerCase(); f.consigne = zone.value; }; return b; })),
      h('label', { class: 'champ large', for: 'cv-consigne' }, h('span', null, 'Ce que tu veux changer'), zone),
      h('div', { class: 'ligne' }, bouton('Refaire le CV', async () => {
        if (!f.consigne.trim()) { notifier('Écris ce que tu veux changer (ou clique sur un exemple).', 'erreur'); return; }
        etatR.textContent = 'Le CV est refait selon ta consigne… (environ 30 secondes)';
        const avant = JSON.stringify(c.resultat.cv);
        try {
          const copie = Object.assign({}, c, { modele: 'auto', consignes: [c.consignes, f.consigne].filter(Boolean).join(' ; ') });
          const lireUrl = D.reglages.mode === 'api' && AI.estClaude(D.reglages) && !String(c.texteOffre || '').trim() && !!c.url && c.type !== 'spontanee';
          const brut = await AI.tache(D.reglages, Core.buildGenerationPrompt(D.profil, copie, { peutLireUrl: lireUrl, ton: D.reglages.ton, longueurLettre: D.reglages.longueurLettre, pointsForts: c.pointsForts, consignesStyle: copie.consignes }), Core.SCHEMA_GENERATION, { lireUrl, titre: 'Refaire le CV', maxTokens: 20000 });
          const res = Core.applyGeneration(D.profil, brut, copie);
          if (!res.cv.experiences.length && D.profil.experiences.length) throw new Error("La réponse ne contient aucune expérience : réessaie.");
          // Pas de nouveau modèle demandé : la mise en page et les réglages personnels sont gardés.
          if (!res.cv.modele) {
            res.cv.modele = c.resultat.cv.modele;
            if (c.resultat.cv.police) res.cv.police = c.resultat.cv.police;
            if (c.resultat.cv.perso) res.cv.perso = JSON.parse(JSON.stringify(c.resultat.cv.perso));
          }
          if (!res.cv.couleur && c.resultat.cv.couleur) res.cv.couleur = c.resultat.cv.couleur;
          c.resultat.cv = res.cv;
          sauver(true); rendre();
          notifier('CV refait selon ta consigne. Ta lettre n\'a pas changé.', 'ok', { texte: 'Annuler', faire: () => { c.resultat.cv = JSON.parse(avant); sauver(true); rendre(); } });
        } catch (e) { etatR.textContent = e.message || String(e); }
      }, { classe: 'principal', id: 'cv-refaire' })), etatR);
  }

  function panneauCV(panneau, c, changer) {
    const r = c.resultat, cv = r.cv, p = D.profil;
    if (r.motsCles.length || r.competencesManquantes.length || r.suggestions.length) {
      panneau.appendChild(carte(["Analyse de l'offre", "Ce que l'IA a repéré dans l'annonce : mots-clés repris dans ton CV, compétences demandées que tu n'as pas (à ajouter seulement si c'est vrai), conseils."],
        r.motsCles.length ? h('div', null, h('div', { class: 'petit-titre' }, 'Mots-clés repris dans ton CV'), h('div', { class: 'etiquettes' }, r.motsCles.map(m => h('span', { class: 'etiquette' }, m)))) : null,
        r.competencesManquantes.length ? h('div', null, h('div', { class: 'petit-titre' }, "Demandé par l'offre, absent de ton profil (non ajouté)"), h('div', { class: 'etiquettes' }, r.competencesManquantes.map(m => h('span', { class: 'etiquette manque' }, m)))) : null,
        r.suggestions.length ? h('div', { id: 'suggestions' }, h('div', { class: 'petit-titre' }, 'Suggestions (à ajouter seulement si c\'est vrai)'), h('ul', { class: 'suggestions' }, r.suggestions.map(s => h('li', null, s))), h('p', { class: 'petit' }, 'Pour ajouter une information, complète ', lien('ton profil', () => aller('profil')), ' puis régénère.')) : null));
    }
    panneau.appendChild(carteModeleCV(cv, changer, c));
    panneau.appendChild(carteEditeurCV(cv, changer));
    panneau.appendChild(carteRefaireCV(c));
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
          h('div', { class: 'element-tete' }, (() => { const cc = caseACocher(e.poste + (e.entreprise ? ' – ' + e.entreprise : ''), x, 'inclus', () => { dessinerExp(); changer(); }); cc.classList.add('ne-pas-traduire'); return cc; })(),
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
    panneau.appendChild(carte(['Expériences affichées', "Coche ou décoche les expériences à montrer sur ce CV. L'indicateur en haut dit si le CV tient sur une page A4."], h('p', { class: 'petit' }, "Choisies et triées par pertinence pour cette offre. Les postes, employeurs et dates viennent toujours de ton profil."), blocExp));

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
      panneau.appendChild(carte(['Lettre de motivation', "Tu peux tout modifier. L'objet reprend le numéro de l'annonce quand il est connu. L'en-tête (tes coordonnées, la date) et la signature sont ajoutés automatiquement."],
        h('p', null, "La lettre n'est pas encore rédigée. L'application l'écrit pour toi à partir de l'offre et de ton profil."),
        h('div', { class: 'ligne' }, bouton('Rédiger la lettre', async () => {
          etatGen.textContent = 'Rédaction en cours… (environ 30 secondes)';
          try {
            const res = await AI.tache(D.reglages, Core.buildLettrePrompt(D.profil, c, '', { longueurLettre: D.reglages.longueurLettre, ton: D.reglages.ton }), Core.SCHEMA_LETTRE, { titre: 'Rédiger la lettre', maxTokens: 8000 });
            if (res && typeof res.corps === 'string' && res.corps.trim()) { r.lettre = { objet: String(res.objet || r.lettre.objet || ''), corps: res.corps.trim() }; c.lettreDemandee = true; if (c.objectif) c.objectif.lettre = true; delete c.mail; sauver(true); rendre(); notifier('Lettre rédigée. Relis-la.', 'ok'); }
            else etatGen.textContent = 'Réponse inutilisable, réessaie.';
          } catch (e) { etatGen.textContent = e.message; }
        }, { classe: 'principal', id: 'l-rediger' })), etatGen));
      return;
    }
    panneau.appendChild(carte('Lettre rédigée par l\'application', h('p', { class: 'petit' }, "Écrite à partir de l'offre et de ton profil. Tu n'as rien à écrire : modifie seulement si tu le souhaites, ou utilise « Améliorer avec l'IA » plus bas."),
      champ('Objet', l, 'objet', { id: 'l-objet', large: true, apres: changer }),
      champ('Texte de la lettre (modifiable)', l, 'corps', { zone: true, rows: 18, large: true, id: 'l-corps', apres: () => { compter(); changer(); } }),
      h('div', { class: 'ligne' }, champ('Date de la lettre', c, 'dateLettre', { type: 'date', apres: changer }), compte),
      h('div', { class: 'ligne ligne-signature', id: 'l-signature' },
        D.profil.signature && D.profil.signature.image
          ? [h('img', { src: D.profil.signature.image, alt: 'Ma signature', class: 'signature-mini' }), caseACocher('Signer mes lettres', D.profil.signature, 'active', () => { sauver(true); changer(); }, "Ta signature est ajoutée en bas de la lettre, au-dessus de ton nom (PDF et Word). Décoche pour l'enlever."), lien('Modifier ma signature', () => { aller('profil'); setTimeout(() => { const el = document.getElementById('carte-signature'); if (el) el.scrollIntoView({ block: 'start' }); }, 50); })]
          : [h('span', { class: 'petit' }, 'Pas encore de signature. '), bouton('✍ Ajouter ma signature', () => { aller('profil'); setTimeout(() => { const el = document.getElementById('carte-signature'); if (el) el.scrollIntoView({ block: 'start' }); }, 50); }, { classe: 'petit-btn', id: 'l-ajouter-signature' })])));
    const consigne = { texte: '' };
    const zc = h('input', { id: 'l-consigne', placeholder: 'ex. plus courte, insiste sur mon expérience en logistique' });
    zc.oninput = () => { consigne.texte = zc.value; };
    const etatIA = h('p', { class: 'petit' });
    const ameliorer = async (texte) => {
      etatIA.textContent = 'Réécriture en cours… (environ 30 secondes)';
      try {
        const res = await AI.tache(D.reglages, Core.buildLettrePrompt(D.profil, c, texte, { longueurLettre: D.reglages.longueurLettre, ton: D.reglages.ton }), Core.SCHEMA_LETTRE, { titre: 'Améliorer la lettre', maxTokens: 8000 });
        if (res && typeof res.corps === 'string' && res.corps.trim()) {
          r.lettre = { objet: Core.developperAbreviations(String(res.objet || l.objet)), corps: Core.developperAbreviations(res.corps.trim()) };
          sauver(true); rendre();
          notifier('Lettre réécrite. Relis-la.', 'ok');
        } else etatIA.textContent = 'Réponse inutilisable, réessaie.';
      } catch (e) { etatIA.textContent = e.message; }
    };
    panneau.appendChild(carte(["Améliorer avec l'IA", "Demande une nouvelle version de la lettre avec une consigne (plus courte, plus dynamique…). La lettre actuelle est remplacée : tu peux annuler."],
      h('div', { class: 'etiquettes' }, ['Plus courte', 'Plus dynamique', 'Plus formelle', 'Plus personnelle', 'Corrige les fautes'].map(t => bouton(t, () => ameliorer(t), { classe: 'petit-btn' }))),
      h('div', { class: 'ligne' }, h('label', { class: 'champ large', for: 'l-consigne' }, h('span', null, 'Ta consigne'), zc), bouton('Réécrire', () => ameliorer(consigne.texte), { id: 'l-reecrire' })),
      etatIA));
    panneau.appendChild(carte('Télécharger', h('div', { class: 'ligne' },
      bouton('Enregistrer en PDF', async () => { const ch = await Docs.imprimer(Docs.pageLettre(D.profil, c, D.reglages.couleur), nomDoc(c, 'Lettre')); if (ch) notifier('PDF enregistré : ' + ch, 'ok'); }, { classe: 'principal', id: 'l-pdf' }),
      bouton('Télécharger en Word', async () => { Docs.telecharger(await Docs.wordLettre(D.profil, c), nomDoc(c, 'Lettre') + '.docx'); }, { id: 'l-word' }))));
  }

  // ---------- Téléchargements (CV et lettre, PDF ou Word) ----------
  async function telechargerDoc(c, type, format) {
    const r = c.resultat;
    if (!r) return;
    const nom = nomDoc(c, type === 'cv' ? 'CV' : 'Lettre');
    if (format === 'pdf') {
      const page = type === 'cv' ? Docs.pageCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur) : Docs.pageLettre(D.profil, c, D.reglages.couleur);
      const ch = await Docs.imprimer(page, nom);
      if (ch) notifier('PDF enregistré : ' + ch, 'ok');
      else if (!root.CEDesktop) notifier("Dans la fenêtre qui s'ouvre, choisis « Enregistrer au format PDF » (ou « PDF » en bas à gauche sur Mac).", '');
    } else {
      Docs.telecharger(type === 'cv' ? await Docs.wordCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur) : await Docs.wordLettre(D.profil, c), nom + '.docx');
      notifier('Fichier Word téléchargé : ' + nom + '.docx (dossier Téléchargements).', 'ok');
    }
  }
  // Dossier de candidature : CV + lettre (PDF et Word) + annonce, rangés ensemble.
  function nomDossierCandidature(c) {
    const r = c.resultat || {};
    const poste = c.poste || r.poste || '', ent = c.entreprise || r.entreprise || '';
    const base = c.type === 'spontanee' ? ['Candidature spontanée', poste, ent] : [ent, poste];
    return base.filter(Boolean).join(' - ').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80) + ' - ' + Core.todayISO();
  }
  function texteAnnonce(c) {
    const r = c.resultat || {}, o = c.objectif || {};
    if (c.type === 'spontanee') return ['Candidature spontanée', 'Poste visé : ' + (o.poste || ''), o.contrat ? 'Contrat : ' + o.contrat : '', o.entreprise ? 'Entreprise : ' + o.entreprise : '', o.adresse ? 'Adresse : ' + o.adresse : '', o.destinataire ? 'À l\'attention de : ' + o.destinataire : '', o.motivation ? 'Mes raisons : ' + o.motivation : '', '', 'Préparée le ' + Core.dateCourte(c.creeLe)].filter(x => x !== '').join('\n');
    return [[r.poste || c.poste, r.entreprise || c.entreprise].filter(Boolean).join(' — '), r.reference ? 'Offre n° ' + r.reference : '', c.url ? 'Adresse : ' + c.url : '', r.contact && r.contact.email ? 'Contact : ' + r.contact.email : '', '', c.texteOffre || ''].filter((x, i) => x !== '' || i === 4).join('\n');
  }
  async function enregistrerDossier(c) {
    const r = c.resultat;
    if (!r) return;
    const nom = nomDossierCandidature(c);
    const aLettre = !!String((r.lettre && r.lettre.corps) || '').trim();
    const enc = new TextEncoder();
    try {
      if (root.CEDesktop && root.CEDesktop.pdfEnvoi && root.CEDesktop.ouvrirDossier) {
        notifier('Création du dossier « ' + nom + ' »…', '');
        const racine = D.reglages.dossierCandidatures || 'candidatures';
        const chemins = [];
        chemins.push(await Docs.pdfPourEnvoi(Docs.pageCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur), nomDoc(c, 'CV'), nom, racine));
        if (aLettre) chemins.push(await Docs.pdfPourEnvoi(Docs.pageLettre(D.profil, c, D.reglages.couleur), nomDoc(c, 'Lettre'), nom, racine));
        chemins.push(await root.CEDesktop.fichierEnvoi(nomDoc(c, 'CV') + '.docx', new Uint8Array(await (await Docs.wordCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur)).arrayBuffer()), nom, racine));
        if (aLettre) chemins.push(await root.CEDesktop.fichierEnvoi(nomDoc(c, 'Lettre') + '.docx', new Uint8Array(await (await Docs.wordLettre(D.profil, c)).arrayBuffer()), nom, racine));
        chemins.push(await root.CEDesktop.fichierEnvoi(c.type === 'spontanee' ? 'Objectif.txt' : 'Annonce.txt', enc.encode(texteAnnonce(c)), nom, racine));
        const dossier = chemins[0].replace(/[\\/][^\\/]+$/, '');
        c.dossier = dossier; sauver(true);
        await root.CEDesktop.ouvrirDossier(dossier);
        notifier('Dossier enregistré (' + chemins.length + ' fichiers) : ' + dossier, 'ok');
        return chemins;
      }
      // Version en ligne : un seul fichier .zip qui contient le dossier.
      const fichiers = [
        { nom: nomDoc(c, 'CV') + '.docx', octets: new Uint8Array(await (await Docs.wordCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur)).arrayBuffer()) },
        aLettre ? { nom: nomDoc(c, 'Lettre') + '.docx', octets: new Uint8Array(await (await Docs.wordLettre(D.profil, c)).arrayBuffer()) } : null,
        { nom: c.type === 'spontanee' ? 'Objectif.txt' : 'Annonce.txt', octets: enc.encode(texteAnnonce(c)) }
      ].filter(Boolean);
      Docs.telecharger(Docs.creerZip(fichiers, nom), nom + '.zip');
      notifier('Dossier téléchargé : « ' + nom + '.zip » (dans Téléchargements). Ouvre-le pour retrouver le CV et la lettre en Word. Pour les PDF, utilise « CV en PDF » et « Lettre en PDF ».', 'ok');
      return fichiers.map(f => f.nom);
    } catch (e) { notifier("Le dossier n'a pas pu être créé : " + (e.message || e), 'erreur'); }
  }
  function blocTelechargements(c, prefixe) {
    const p = prefixe || 'tel';
    return h('div', { class: 'ligne telechargements' },
      h('span', { class: 'petit-titre' }, 'Télécharger :', aide(root.CEDesktop
        ? "PDF : enregistré directement (choisis le dossier). Word : modifiable dans Word ou Pages, enregistré dans Téléchargements. Pour un envoi, le PDF est conseillé : la mise en page ne bouge pas."
        : "PDF : une fenêtre d'impression s'ouvre, choisis « Enregistrer au format PDF ». Word : fichier modifiable, enregistré dans Téléchargements. Pour un envoi, le PDF est conseillé : la mise en page ne bouge pas.")),
      bouton('CV en PDF', () => telechargerDoc(c, 'cv', 'pdf'), { classe: 'petit-btn', id: p + '-cv-pdf' }),
      bouton('CV en Word', () => telechargerDoc(c, 'cv', 'word'), { classe: 'petit-btn', id: p + '-cv-word' }),
      bouton('Lettre en PDF', () => telechargerDoc(c, 'lettre', 'pdf'), { classe: 'petit-btn', id: p + '-l-pdf' }),
      bouton('Lettre en Word', () => telechargerDoc(c, 'lettre', 'word'), { classe: 'petit-btn', id: p + '-l-word' }),
      bouton('📁 Tout dans un dossier', () => enregistrerDossier(c), { classe: 'principal petit-btn', id: p + '-dossier', titre: root.CEDesktop ? 'CV et lettre (PDF et Word) + annonce, rangés dans un dossier au nom de la candidature' : 'Un fichier .zip avec le CV, la lettre et l’annonce' }),
      aide(root.CEDesktop
        ? "« Tout dans un dossier » crée un dossier au nom de la candidature (entreprise, poste, date) avec ton CV et ta lettre en PDF et en Word, et le texte de l'annonce. Le dossier s'ouvre ensuite. Tu choisis où sont rangés ces dossiers dans Réglages."
        : "« Tout dans un dossier » télécharge un fichier .zip au nom de la candidature, avec ton CV et ta lettre en Word et le texte de l'annonce."));
  }

  // ---------- Contacter par mail ----------
  function brouillonMail(c) {
    const r = c.resultat || {};
    const contact = r.contact || {};
    const comptes = D.reglages.mails || [];
    const compte = comptes.find(m => m.id === D.reglages.mailParDefaut) || comptes[0] || null;
    if (!c.mail) {
      const aLettre = !!String((r.lettre && r.lettre.corps) || '').trim();
      c.mail = { a: contact.email || '', compteId: compte ? compte.id : '', mode: 'court', pieces: { cvPdf: true, lettrePdf: aLettre, cvWord: false, lettreWord: false } };
      const msg = Core.messageMail(D.profil, c, { signature: compte && compte.signature, sansLettre: !aLettre });
      c.mail.objet = msg.objet; c.mail.corps = msg.corps;
    }
    if (!c.mail.a && contact.email) c.mail.a = contact.email;
    return c.mail;
  }
  function clientDuCompte(compte) {
    if (compte && compte.client) return compte.client;
    return root.CEDesktop && root.CEDesktop.plateforme === 'darwin' ? 'apple-mail' : 'defaut';
  }
  async function ouvrirMail(c) {
    const mail = brouillonMail(c);
    const compte = (D.reglages.mails || []).find(m => m.id === mail.compteId) || null;
    let client = clientDuCompte(compte);
    const mac = root.CEDesktop && root.CEDesktop.plateforme === 'darwin';
    if ((client === 'apple-mail' || client === 'outlook-mac') && !mac) client = 'defaut';
    const a = String(mail.a || '').trim();
    if (a && !/^[^\s@,;]+@[^\s@,;]+\.[a-z]{2,}$/i.test(a)) { notifier("L'adresse du destinataire n'est pas valide.", 'erreur'); return; }
    const r = c.resultat;
    const dossier = [c.entreprise || r.entreprise, c.poste || r.poste, Core.todayISO()].filter(Boolean).join(' - ');
    const pieces = mail.pieces || {};
    const chemins = [];
    const fichiersWeb = [];
    try {
      if (root.CEDesktop && root.CEDesktop.ouvrirMail) {
        notifier('Préparation des pièces jointes…', '');
        if (pieces.cvPdf) chemins.push(await Docs.pdfPourEnvoi(Docs.pageCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur), nomDoc(c, 'CV'), dossier));
        if (pieces.lettrePdf) chemins.push(await Docs.pdfPourEnvoi(Docs.pageLettre(D.profil, c, D.reglages.couleur), nomDoc(c, 'Lettre'), dossier));
        if (pieces.cvWord) chemins.push(await root.CEDesktop.fichierEnvoi(nomDoc(c, 'CV') + '.docx', new Uint8Array(await (await Docs.wordCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur)).arrayBuffer()), dossier));
        if (pieces.lettreWord) chemins.push(await root.CEDesktop.fichierEnvoi(nomDoc(c, 'Lettre') + '.docx', new Uint8Array(await (await Docs.wordLettre(D.profil, c)).arrayBuffer()), dossier));
        let corpsLien = mail.corps, copie = false;
        // Certaines messageries (Windows notamment) coupent les liens trop longs : le message est alors copié.
        if (client === 'defaut' && encodeURIComponent(mail.corps).length > 1800) {
          if (root.CEDesktop.copier) await root.CEDesktop.copier(mail.corps);
          corpsLien = '(Ton message a été copié : colle-le ici avec Ctrl+V ou Cmd+V.)'; copie = true;
        }
        const lien = Core.lienComposition(client === 'apple-mail' || client === 'outlook-mac' ? 'defaut' : client, { a, objet: mail.objet, corps: corpsLien, compte: compte && compte.adresse });
        const res = await root.CEDesktop.ouvrirMail({ client, a, objet: mail.objet, corps: mail.corps, chemins, lien });
        if (!res || !res.ok) { notifier((res && res.erreur) || "Le mail n'a pas pu être ouvert.", 'erreur'); return; }
        c.mailOuvertLe = Core.todayISO(); sauver(true);
        if (res.piecesJointes) notifier('Ton mail est prêt dans ' + (client === 'apple-mail' ? 'Mail' : 'Outlook') + ', avec ' + chemins.length + ' pièce(s) jointe(s). Relis-le, puis clique « Envoyer » dans ta messagerie.', 'ok');
        else notifier('Ta messagerie s\'ouvre ' + (copie ? 'avec l\'objet ; ton message, trop long pour le lien, est copié : colle-le (Ctrl+V / Cmd+V). ' : 'avec le message prêt. ') + (chemins.length ? "Le dossier des pièces jointes s'est ouvert : glisse les fichiers dans le mail. " : '') + (res.avertissement ? '(Mail / Outlook indisponible : ' + res.avertissement.slice(0, 120) + ')' : ''), res.avertissement ? '' : 'ok');
        return;
      }
      // Version en ligne : fichiers Word téléchargés (le PDF passe par la fenêtre d'impression), puis la messagerie s'ouvre.
      if (pieces.cvWord || pieces.cvPdf) fichiersWeb.push(new File([await Docs.wordCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur)], nomDoc(c, 'CV') + '.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
      if (pieces.lettreWord || pieces.lettrePdf) fichiersWeb.push(new File([await Docs.wordLettre(D.profil, c)], nomDoc(c, 'Lettre') + '.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
      fichiersWeb.forEach(f => Docs.telecharger(f, f.name));
      const lien = Core.lienComposition(client, { a, objet: mail.objet, corps: mail.corps, compte: compte && compte.adresse });
      if (/^mailto:/.test(lien)) location.href = lien; else window.open(lien, '_blank', 'noopener');
      c.mailOuvertLe = Core.todayISO(); sauver(true);
      notifier('Ta messagerie s\'ouvre avec le message prêt.' + (fichiersWeb.length ? ' Ton CV et ta lettre ont été téléchargés (Word) : ajoute-les en pièces jointes. Pour du PDF, utilise d\'abord « CV en PDF » et « Lettre en PDF ».' : ''), 'ok');
    } catch (e) { notifier("Le mail n'a pas pu être préparé : " + (e.message || e), 'erreur'); }
  }
  // Téléphone : partage direct des fichiers (Gmail, Outlook…) quand le navigateur le permet.
  // Les fichiers sont préparés dès l'affichage : au clic, le partage part tout de suite
  // (Safari sur iPhone refuse un partage lancé après une attente).
  async function preparerPartage(c) {
    const r = c.resultat, type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    etat.partagePret = null;
    try {
      const fichiers = [
        new File([await Docs.wordCV(Core.resolveCV(D.profil, r.cv), D.reglages.couleur)], nomDoc(c, 'CV') + '.docx', { type }),
        new File([await Docs.wordLettre(D.profil, c)], nomDoc(c, 'Lettre') + '.docx', { type })
      ];
      etat.partagePret = { id: c.id, fichiers };
    } catch (e) { /* le bouton dira de réessayer */ }
  }
  function partagerMail(c) {
    const mail = brouillonMail(c);
    if (!etat.partagePret || etat.partagePret.id !== c.id) { notifier('Préparation des fichiers… réessaie dans une seconde.', ''); preparerPartage(c); return; }
    navigator.share({ title: mail.objet, text: (mail.a ? 'À : ' + mail.a + '\n\n' : '') + mail.corps, files: etat.partagePret.fichiers })
      .catch((e) => { if (e && e.name !== 'AbortError') notifier('Partage impossible : ' + (e.message || e), 'erreur'); });
  }

  // Adresse de l'annonce : si c'est une page de recherche, on reconstruit le lien direct quand
  // le numéro de l'offre est connu ; sinon on le signale.
  function lienAnnonce(c) {
    const url = /^https?:\/\//.test(c.url || '') ? c.url : '';
    if (!url || !V.pageDeRecherche(url)) return { url, douteux: false };
    const info = Core.analyserUrl(url);
    const ref = String((c.resultat && c.resultat.reference) || Core.referenceOffre(url, c.texteOffre).reference || '').trim();
    if (info.site === 'francetravail' && /^\d{3}[A-Z0-9]{3,5}$/i.test(ref)) return { url: 'https://candidat.francetravail.fr/offres/recherche/detail/' + ref.toUpperCase(), douteux: false, corrige: true };
    if (info.site === 'indeed' && /^[a-f0-9]{16}$/i.test(ref)) return { url: 'https://fr.indeed.com/viewjob?jk=' + ref, douteux: false, corrige: true };
    const quoi = [c.poste || (c.resultat && c.resultat.poste), c.entreprise || (c.resultat && c.resultat.entreprise), ref].filter(Boolean).join(' ');
    const domaine = (/^https?:\/\/([^\/]+)/.exec(url) || [])[1] || '';
    return { url, douteux: true, recherche: 'https://www.google.com/search?q=' + encodeURIComponent(quoi + (domaine ? ' site:' + domaine : '')) };
  }

  function vueEnvoi(main, c) {
    c.verifs = c.verifs || {};
    const r = c.resultat || {};
    const contact = r.contact || {};
    const annonce = lienAnnonce(c);
    const lienOffre = annonce.url;
    const items = [['cv', "J'ai relu mon CV (noms, dates, fautes)"], ['lettre', "J'ai relu ma lettre et le nom de l'entreprise est juste"], ['pdf', "J'ai enregistré le CV et la lettre (PDF ou Word) ou préparé le mail"]];
    const btnEnvoye = bouton("J'ai envoyé ma candidature", () => {
      Core.marquerEnvoyee(c, Core.todayISO(), Number(D.reglages.delaiRelance) || 7);
      sauver(true);
      confettis();
      notifier('Candidature notée comme envoyée. Relance prévue le ' + Core.dateCourte(c.dateRelance) + '.', 'ok');
      aller('suivi');
    }, { classe: 'principal', id: 'btn-envoye' });
    const majBouton = () => { btnEnvoye.disabled = !items.every(([k]) => c.verifs[k]); };
    majBouton();

    // 1) Comment postuler (d'après l'annonce)
    const etapes = [];
    if ((contact.email || contact.nom || contact.telephone) && contact.verifie === false) etapes.push(h('li', { class: 'a-verifier' }, "⚠ Ces coordonnées ont été lues par l'IA directement sur le site de l'annonce : vérifie-les sur l'annonce avant d'écrire."));
    if (contact.email) etapes.push(h('li', null, "L'annonce donne une adresse mail : ", h('b', null, contact.email), '. Envoie ton CV et ta lettre par mail avec « Contacter par mail » ci-dessous.'));
    if (contact.commentPostuler) etapes.push(h('li', null, "Ce que dit l'annonce : « ", h('i', null, contact.commentPostuler), ' »'));
    if (contact.nom) etapes.push(h('li', null, 'Personne à contacter : ', h('b', null, contact.nom), ' (son nom est repris dans le message).'));
    if (contact.telephone) etapes.push(h('li', null, 'Téléphone indiqué : ', h('a', { href: 'tel:' + contact.telephone.replace(/[^\d+]/g, '') }, contact.telephone), ' — utile pour te présenter ou relancer.'));
    if (contact.lienCandidature) etapes.push(h('li', null, 'Formulaire de candidature : ', h('a', { href: contact.lienCandidature, target: '_blank', rel: 'noopener' }, contact.lienCandidature)));
    if (c.type === 'spontanee') etapes.push(h('li', null, "Candidature spontanée : envoie ton CV et ta lettre par mail à " + (c.entreprise ? "l'entreprise (« " + c.entreprise + " »)" : "l'entreprise ou l'agence") + " avec « Contacter par mail » ci-dessous, ou dépose-les sur place. Pour une agence d'intérim, tu peux aussi t'inscrire sur son site et y joindre ton CV."));
    else if (!contact.email) etapes.push(h('li', null, lienOffre ? "Pas d'adresse mail dans l'annonce : postule sur le site. Ouvre l'annonce, clique « Postuler » (ou « Candidater ») et joins ton CV et ta lettre en PDF." : "Pas d'adresse mail ni de lien d'annonce enregistré : postule là où tu as trouvé l'offre.", lienOffre ? ' Tu peux aussi écrire directement à l\'entreprise si tu connais son adresse.' : ''));
    if (contact.email && lienOffre) etapes.push(h('li', null, "Tu peux aussi postuler directement sur le site de l'annonce."));
    if (annonce.douteux) etapes.push(h('li', { class: 'a-verifier', id: 'lien-douteux' }, "⚠ Le lien enregistré mène à une page de recherche du site, pas à l'annonce elle-même. Utilise « Chercher l'annonce » (titre et entreprise), ou retrouve-la sur le site. Si l'annonce a été retirée, le site affiche aussi une page de recherche."));
    main.appendChild(carte(['Comment postuler', "Ce que l'application a trouvé dans l'annonce pour contacter l'employeur (adresse mail, téléphone, consignes). Rien n'est inventé : quand le texte de l'annonce est connu, une adresse, un nom ou un téléphone n'apparaît que s'il y est écrit. Si l'IA a lu l'annonce directement sur le site, c'est signalé « à vérifier »."],
      h('ol', { class: 'etapes', id: 'comment-postuler' }, etapes),
      h('div', { class: 'ligne' },
        lienOffre ? h('a', { class: 'btn' + (annonce.douteux ? '' : ' principal'), href: lienOffre, target: '_blank', rel: 'noopener', id: 'ouvrir-offre' }, annonce.douteux ? 'Ouvrir le lien enregistré ↗' : "Ouvrir l'annonce ↗") : h('span', { class: 'petit' }, "Aucun lien d'annonce enregistré."),
        annonce.douteux ? h('a', { class: 'btn principal', href: annonce.recherche, target: '_blank', rel: 'noopener', id: 'chercher-annonce' }, "Chercher l'annonce ↗") : null,
        contact.lienCandidature && contact.lienCandidature !== lienOffre ? h('a', { class: 'btn', href: contact.lienCandidature, target: '_blank', rel: 'noopener' }, 'Formulaire de candidature ↗') : null)));

    // 2) Contacter par mail
    const mail = brouillonMail(c);
    const comptes = D.reglages.mails || [];
    const selCompte = h('select', { id: 'mail-compte' });
    comptes.forEach(m => selCompte.appendChild(h('option', { value: m.id }, m.adresse + ' — ' + (Core.CLIENTS_MAIL.find(x => x.id === m.client) || {}).nom)));
    selCompte.appendChild(h('option', { value: '' }, root.CEDesktop && root.CEDesktop.plateforme === 'darwin' ? 'Mail (Apple), sans adresse choisie' : 'Application mail par défaut'));
    selCompte.value = mail.compteId || '';
    selCompte.onchange = () => { mail.compteId = selCompte.value; sauver(); rendre(); };
    const compte = comptes.find(m => m.id === mail.compteId) || null;
    const client = clientDuCompte(compte);
    const avecPj = !!(root.CEDesktop && root.CEDesktop.plateforme === 'darwin' && (client === 'apple-mail' || client === 'outlook-mac'));
    const zoneCorps = h('textarea', { id: 'mail-corps', rows: 10 });
    zoneCorps.value = mail.corps || '';
    zoneCorps.oninput = () => { mail.corps = zoneCorps.value; sauver(); };
    const refaire = (mode) => { mail.mode = mode; const m = Core.messageMail(D.profil, c, { mode, signature: compte && compte.signature, sansLettre: !String((r.lettre && r.lettre.corps) || '').trim() }); mail.objet = m.objet; mail.corps = m.corps; sauver(true); rendre(); };
    const pj = (cle, texte) => caseACocher(texte, mail.pieces, cle, () => sauver(), null, 'mail-pj-' + cle);
    let peutPartager = false;
    try { peutPartager = !root.CEDesktop && !!navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })] }); } catch (e) { peutPartager = false; }
    if (peutPartager && (!etat.partagePret || etat.partagePret.id !== c.id)) preparerPartage(c);
    main.appendChild(carte(['Contacter par mail', "Prépare un mail à l'employeur avec ton CV et ta lettre. L'application ouvre ta messagerie avec tout rempli ; c'est toi qui relis et qui cliques « Envoyer ». Ajoute tes adresses mail dans Réglages → Mes adresses mail pour choisir l'expéditeur."],
      h('div', { class: 'grille' },
        h('label', { class: 'champ', for: 'mail-compte' }, etiquette('Envoyer depuis', "L'adresse et la messagerie avec lesquelles le mail s'ouvre. Sur Mac, avec « Mail (Apple) » ou « Outlook (application Mac) », le CV et la lettre sont joints automatiquement. Avec Gmail, Outlook.com, Yahoo ou l'application par défaut, le dossier des fichiers s'ouvre et tu les glisses dans le mail."), selCompte),
        champ('Destinataire', mail, 'a', { id: 'mail-a', placeholder: 'adresse de l\'employeur', aide: contact.email ? "Adresse trouvée dans l'annonce. Tu peux la modifier." : "Aucune adresse dans l'annonce : écris celle de l'entreprise si tu la connais, ou laisse vide et choisis le destinataire dans ta messagerie." }),
        champ('Objet', mail, 'objet', { id: 'mail-objet', large: true })),
      h('label', { class: 'champ large', for: 'mail-corps' }, etiquette('Message', "Message court par défaut, le CV et la lettre étant en pièces jointes. « Lettre dans le message » met toute ta lettre dans le mail (utile si tu ne peux pas joindre de fichier)."), zoneCorps),
      h('div', { class: 'ligne' }, bouton('Message court', () => refaire('court'), { classe: 'petit-btn' + (mail.mode !== 'lettre' ? ' actif' : ''), id: 'mail-court' }), bouton('Lettre dans le message', () => refaire('lettre'), { classe: 'petit-btn' + (mail.mode === 'lettre' ? ' actif' : ''), id: 'mail-lettre' })),
      h('div', { class: 'groupe-cases ligne-cases' }, h('span', { class: 'petit-titre' }, 'Pièces jointes : '), pj('cvPdf', 'CV (PDF)'), pj('lettrePdf', 'Lettre (PDF)'), pj('cvWord', 'CV (Word)'), pj('lettreWord', 'Lettre (Word)')),
      h('p', { class: 'petit', id: 'mail-explication' }, root.CEDesktop
        ? (avecPj ? '✓ Les fichiers cochés seront joints automatiquement au mail.' : "Les fichiers cochés sont préparés dans Documents › Candidature Express › Envois ; le dossier s'ouvre pour que tu les glisses dans le mail.")
        : "Version en ligne : ta messagerie s'ouvre avec le message ; ton CV et ta lettre sont téléchargés (Word) pour que tu les ajoutes en pièces jointes."),
      h('div', { class: 'ligne' },
        bouton('Contacter par mail', () => ouvrirMail(c), { classe: 'principal', id: 'mail-ouvrir' }),
        peutPartager ? bouton('Partager (téléphone)', () => partagerMail(c), { id: 'mail-partager', titre: 'Ouvre le menu de partage : Gmail, Outlook… avec le CV et la lettre joints' }) : null,
        c.mailOuvertLe ? h('span', { class: 'petit' }, 'Mail préparé le ' + Core.dateCourte(c.mailOuvertLe)) : null)));

    // 3) Télécharger
    main.appendChild(carte(['Mes documents', "Ton CV et ta lettre adaptés à cette offre, à joindre sur le site ou dans un mail."], blocTelechargements(c, 'envoi')));

    // 4) Avant d'envoyer
    main.appendChild(carte(['Avant d\'envoyer', "Une dernière vérification. Le bouton « J'ai envoyé ma candidature » se débloque quand tout est coché : la candidature passe dans le Suivi, avec une date de relance."],
      h('p', null, "L'application n'envoie jamais rien à ta place : c'est toi qui postules, sur le site de l'offre ou par e-mail."),
      h('div', { class: 'groupe-cases' }, items.map(([k, t]) => caseACocher(t, c.verifs, k, majBouton))),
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
        h('td', { 'data-l': 'Offre' }, lien([c.poste, c.entreprise].filter(Boolean).join(' — ') || c.url || 'Offre', () => { etat.onglet = 'cv'; aller('detail', c.id); }), h('div', null, infoReference(c))),
        h('td', { 'data-l': 'Statut' }, sel),
        h('td', { 'data-l': 'Envoyée le' }, Core.dateCourte(c.dateEnvoi) || '—'),
        h('td', { 'data-l': 'Relance' }, relance),
        h('td', { 'data-l': 'Notes' }, notes),
        h('td', { 'data-l': '' }, croix(() => supprimer('Candidature « ' + ([c.poste, c.entreprise].filter(Boolean).join(' — ') || 'offre') + ' »', () => { D.candidatures = D.candidatures.filter(x => x.id !== c.id); }), 'Supprimer cette candidature du suivi')));
    }));
    main.appendChild(carte(null, h('div', { class: 'tableau-scroll' }, h('table', { class: 'suivi' }, h('thead', null, h('tr', null, ['Offre', 'Statut', 'Envoyée le', 'Relance', 'Notes', ''].map(t => h('th', null, t)))), tbody)),
      h('div', { class: 'ligne' }, bouton('Exporter pour Excel (.csv)', () => Docs.telecharger(new Blob([Core.toCSV(liste)], { type: 'text/csv;charset=utf-8' }), 'suivi-candidatures-' + Core.todayISO() + '.csv'), { id: 'export-csv' }))));
  }

  // ---------- Vue : veille des nouvelles offres ----------
  function creerCandidatureDepuis(url, texte) {
    const c = { id: Core.uid('cand'), url: url || '', texteOffre: texte || '', pointsForts: '', entreprise: '', poste: '', lieu: '', creeLe: Core.todayISO(), statut: 'brouillon', dateEnvoi: '', dateRelance: '', notes: '', resultat: null, erreur: '' };
    D.candidatures = [c].concat(D.candidatures);
    sauver(true);
    return c;
  }

  function moyensVeille() {
    const desktop = !!root.CEDesktop, cle = AI.cleIA(D.reglages), claude = cle && AI.estClaude(D.reglages);
    const adzuna = !!(D.reglages.adzunaId && D.reglages.adzunaCle), ft = !!(D.reglages.ftId && D.reglages.ftSecret);
    // La recherche d'offres par l'IA demande la recherche web de Claude ; les notes marchent avec toutes les IA.
    return { desktop, cle, claude, adzuna, ft, ia: claude && (!desktop || D.veille.ia), possible: desktop || claude || adzuna || ft };
  }

  function texteOffrePourCandidature(o) {
    const lignes = [o.titre && 'Intitulé : ' + o.titre, o.entreprise && 'Entreprise : ' + o.entreprise, o.lieu && 'Lieu : ' + o.lieu, o.contrat && 'Contrat : ' + o.contrat, o.salaire && 'Salaire : ' + o.salaire, o.experience && 'Expérience : ' + o.experience].filter(Boolean);
    return o.description && o.description.length > 300 ? lignes.join('\n') + '\n\n' + o.description : '';
  }

  async function lancerVeille(manuel) {
    if (etat.veilleEnCours) return;
    const veille = D.veille, m = moyensVeille(), moyens = m;
    // Sans intitulé, la recherche porte sur les critères seuls (lieu, contrat, date…).
    const actives = veille.recherches.filter(r => r.active);
    if (!actives.length && !(m.desktop && veille.sitesPerso.length)) { if (manuel) notifier("Ajoute d'abord une recherche ou un site à surveiller.", 'erreur'); return; }
    if (!m.possible) { if (manuel) notifier("Aucune source disponible ici : ajoute la clé Adzuna ou la clé API Claude (Réglages), ou utilise le logiciel pour ordinateur. Sinon, « Ouvrir sur les sites ».", 'erreur'); return; }
    etat.veilleEnCours = { texte: 'Démarrage…' };
    etat.veilleArret = false;
    const arretee = () => etat.veilleArret;
    etat.dernierPassage = null;
    if (etat.vue === 'veille') rendre();
    const progression = (t) => { etat.veilleEnCours.texte = t; const el = document.getElementById('veille-progression'); if (el) el.textContent = t; };
    const contexte = { profil: D.profil, candidatures: D.candidatures };
    let nouvelles = [], ecartees = 0, doublons = 0;
    const journal = [];
    const rapport = [];
    // « entree » : ligne du rapport à compléter (pages suivantes d'un même site).
    const ajouter = (offres, r, etiquette, info, entree) => {
      const vues = offres.filter(o => o.valide || V.estLienOffre(o.url)).length;
      const res = V.fusionnerOffres(veille, offres, r, Core.todayISO(), contexte);
      nouvelles = nouvelles.concat(res.nouvelles); ecartees += res.ecartees; doublons += res.doublons;
      const chiffres = { vues, nouvelles: res.nouvelles.length, pertinentes: res.nouvelles.filter(o => V.estPertinente(o, veille)).length, ecartees: res.ecartees, doublons: res.doublons, deja: Math.max(0, vues - res.nouvelles.length - res.ecartees - res.doublons) };
      if (entree) {
        Object.keys(chiffres).forEach(k => { entree[k] = (entree[k] || 0) + chiffres[k]; });
        if (entree.vues) entree.statut = 'ok';
        return entree;
      }
      journal.push(etiquette + ' : ' + res.nouvelles.length + ' nouvelle(s)');
      const e = Object.assign({ nom: etiquette, statut: vues ? 'ok' : 'vide' }, chiffres, info || {});
      rapport.push(e);
      return e;
    };
    // Lit une page de résultats. suite = { vus, entree, page } pour les pages suivantes.
    // Renvoie le nombre d'offres jamais vues pendant cette lecture du site (0 = dernière page atteinte).
    const lireSite = async (nom, url, r, perso, suite) => {
      suite = suite || { vus: new Set(), page: 1 };
      let res;
      try { res = await root.CEDesktop.chercherOffres(url); } catch (e) { res = { liens: [], erreur: String(e.message || e) }; }
      if (suite.entree && (res.erreur || res.bloque)) { suite.entree.arret = 'page ' + suite.page + (res.bloque ? ' bloquée' : ' illisible'); return 0; }
      if (res.erreur) { journal.push(nom + ' : erreur'); rapport.push({ nom, url, statut: 'erreur', detail: res.erreur, perso }); return 0; }
      if (res.bloque) { journal.push(nom + ' : site bloqué ou connexion demandée'); rapport.push({ nom, url, statut: 'bloque', titrePage: res.titrePage, perso }); return 0; }
      let liens = (res.liens || []).map(l => ({ url: l.url, titre: l.titre, extrait: l.extrait, source: 'site' }));
      let methode = '';
      if (!liens.some(l => V.estLienOffre(l.url)) && liens.length) {
        // Rien de reconnu : l'IA trie les liens de la page (si une IA est branchée), sinon reconnaissance « large ».
        if (moyens.cle) {
          progression(nom + " : tri des liens de la page par l'IA…");
          try { const tri = V.offresDepuisTriIA(await AI.tache(Object.assign({}, D.reglages, { mode: 'api' }), V.buildPromptTriLiens(liens, url), V.SCHEMA_TRI_LIENS, { maxTokens: 12000 }), liens); if (tri.length) { liens = tri; methode = 'ia'; } } catch (e) { journal.push(nom + ' (tri IA) : ' + (e.message || e)); }
        }
        if (!methode) { const larges = V.liensOffresLarges(liens, res.adresse || url); if (larges.length) { liens = larges; methode = 'large'; } }
      }
      const offres = liens.filter(l => l.valide || V.estLienOffre(l.url));
      const inedites = offres.filter(l => { const k = V.cleOffre(l.url); if (suite.vus.has(k)) return false; suite.vus.add(k); return true; });
      if (suite.entree) { if (inedites.length) { ajouter(liens, r, nom, null, suite.entree); suite.entree.pages = suite.page; } }
      else suite.entree = ajouter(liens, r, nom, { url, titrePage: res.titrePage, perso, sure: true, methode, pages: 1 });
      return inedites.length;
    };
    // Lit la 1re page, puis les suivantes tant qu'elles apportent des offres (jusqu'à pagesMax).
    const lireToutesPages = async (a, r, nomR) => {
      const suite = { vus: new Set(), page: 1 };
      const max = a.paginable ? Math.max(1, Number(veille.pagesMax) || V.PAGES_MAX) : 1;
      for (let n = 1; n <= max; n++) {
        if (arretee()) break;
        const url = V.pageSuivante(a.site, a.url, n);
        if (!url) break;
        suite.page = n;
        progression((nomR ? '« ' + nomR + ' » : ' : '') + 'lecture de ' + a.nom + (n > 1 ? ' — page ' + n : '') + '…');
        const inedites = await lireSite(a.nom, url, r, !!a.perso, suite);
        if (!inedites) break;
      }
      return suite.entree;
    };
    try {
      for (const r of actives) {
        if (arretee()) break;
        const nomR = r.nom || V.liste(r.intitules)[0] || 'critères seuls';
        if ((r.api || []).indexOf('api-adzuna') >= 0 && m.adzuna) {
          progression('« ' + nomR + ' » : Adzuna…');
          try { ajouter(await root.CESources.chercherAdzuna(r, D.reglages), r, 'Adzuna'); } catch (e) { journal.push(e.message); rapport.push({ nom: 'Adzuna', statut: 'erreur', detail: e.message }); }
        }
        if ((r.api || []).indexOf('api-francetravail') >= 0 && m.ft && !arretee()) {
          progression('« ' + nomR + ' » : France Travail…');
          try { ajouter(await root.CESources.chercherFranceTravail(r, D.reglages), r, 'France Travail (API)'); } catch (e) { journal.push(e.message); rapport.push({ nom: 'France Travail (API)', statut: 'erreur', detail: e.message }); }
        }
        if (m.desktop) {
          // Jusqu'à 3 sites lus en même temps (les pages d'un même site restent dans l'ordre).
          const file = V.adressesRecherche(r).slice();
          const travailleur = async () => {
            while (file.length && !arretee()) {
              const a = file.shift();
              await lireToutesPages(a, r, nomR);
              if (!a.perso) rapport.filter(x => x.url === a.url).forEach(x => { x.aConfirmer = !a.sure; });
            }
          };
          await Promise.all([travailleur(), travailleur(), travailleur()]);
        }
        if (m.ia && !arretee()) {
          progression('« ' + nomR + " » : recherche avec l'IA… (1 à 2 minutes)");
          try {
            const res = await AI.tache(Object.assign({}, D.reglages, { mode: 'api' }), V.buildPromptRecherche(r), V.SCHEMA_OFFRES, { lireUrl: true, domaines: V.domainesRecherche(r), maxTokens: 12000 });
            ajouter((res && Array.isArray(res.offres) ? res.offres : []).map(o => Object.assign({ source: 'ia' }, o)), r, 'IA');
          } catch (e) { journal.push('IA : ' + (e.message || e)); rapport.push({ nom: 'IA', statut: 'erreur', detail: e.message }); }
        }
      }
      // Mes sites à surveiller : visités une fois, avec les filtres de la première recherche active.
      if (m.desktop && veille.sitesPerso.length && !arretee()) {
        const rRef = actives[0] || V.nouvelleRecherche();
        for (const x of veille.sitesPerso) {
          if (arretee()) break;
          const info = Core.analyserUrl(x.url);
          await lireToutesPages({ site: info.site, nom: x.nom + ' (mes sites)', url: x.url, perso: true, paginable: !!(V.pageSuivante(info.site, x.url, 2)) }, rRef, 'Mes sites');
        }
      }
      // Notes par l'IA (facultatif) pour les nouvelles offres.
      if (veille.iaNotes && m.cle && nouvelles.length && !arretee()) {
        progression("Notation des offres par l'IA…");
        for (let i = 0; i < nouvelles.length && i < 60; i += 15) {
          try {
            const res = await AI.tache(Object.assign({}, D.reglages, { mode: 'api' }), V.buildPromptNotes(D.profil, nouvelles.slice(i, i + 15)), V.SCHEMA_NOTES, { maxTokens: 6000 });
            V.appliquerNotesIA(veille, res);
          } catch (e) { journal.push('Notes IA : ' + (e.message || e)); break; }
        }
      }
      veille.derniereRecherche = Core.todayISO();
      veille.resumeDuJour = V.resumeDuJour(veille);
      const pert = nouvelles.filter(o => V.estPertinente(o, veille)).length;
      if (arretee()) journal.unshift('Recherche arrêtée avant la fin : offres déjà trouvées gardées');
      veille.dernierBilan = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) + ' — ' + nouvelles.length + ' nouvelle(s) offre(s), dont ' + pert + ' pertinente(s) ; ' + ecartees + ' écartée(s) par tes filtres, ' + doublons + ' doublon(s). ' + journal.join(' · ');
      etat.dernierPassage = { nouvelles: nouvelles.length, pertinentes: pert, arretee: arretee() };
      veille.rapport = rapport.slice(0, 60);
    } finally {
      const arret = etat.veilleArret;
      etat.veilleEnCours = null;
      etat.veilleArret = false;
      sauver(true);
      rendre();
      if (arret) notifier('Recherche arrêtée. ' + nouvelles.length + ' nouvelle(s) offre(s) gardée(s).', 'ok');
    }
    if (etat.dernierPassage && etat.dernierPassage.arretee) return;
    const pert = etat.dernierPassage ? etat.dernierPassage.pertinentes : 0;
    if (nouvelles.length) {
      notifier(pert + ' offre(s) pertinente(s) sur ' + nouvelles.length + ' nouvelle(s).', 'ok');
      try {
        if (pert && root.Notification && (document.hidden || root.CEDesktop)) {
          const montrer = () => new Notification('Candidature Express', { body: pert + ' nouvelle(s) offre(s) pertinente(s) aujourd\'hui.' });
          if (Notification.permission === 'granted') montrer();
          else if (Notification.permission !== 'denied') Notification.requestPermission().then(p => { if (p === 'granted') montrer(); });
        }
      } catch (e) { /* notifications indisponibles */ }
    } else if (manuel) notifier('Aucune nouvelle offre pour le moment.');
  }

  async function diagnosticSites() {
    if (etat.veilleEnCours || (etat.diagnostic && etat.diagnostic.enCours)) return;
    const base = D.veille.recherches.find(x => x.active);
    const r = Object.assign(V.nouvelleRecherche(), base ? JSON.parse(JSON.stringify(base)) : { intitules: ['vendeur'] }, { sites: V.SITES_RECHERCHE.map(x => x.id), urlsPerso: [] });
    r.intitules = V.liste(r.intitules).slice(0, 1);
    const adresses = V.adressesRecherche(r);
    etat.diagnostic = { enCours: true, lignes: [], texte: 'Test en cours…' };
    rendre();
    const centre = V.centreRecherche(r);
    for (const a of adresses) {
      etat.diagnostic.texte = 'Test de ' + a.nom + '…';
      const el = document.getElementById('diagnostic-etat'); if (el) el.textContent = etat.diagnostic.texte;
      let res;
      try { res = await root.CEDesktop.chercherOffres(a.url); } catch (e) { res = { liens: [], erreur: String(e.message || e) }; }
      const offres = (res.liens || []).filter(l => V.estLienOffre(l.url));
      const geos = offres.map(l => V.lieuOffre({ lieu: '', extrait: [l.titre, l.extrait].join(' ') }, r));
      etat.diagnostic.lignes.push({
        nom: a.nom, url: a.url, ok: !res.erreur && !res.bloque && offres.length > 0,
        lecture: res.erreur ? '⚠ erreur : ' + res.erreur.slice(0, 80) : res.bloque ? '⚠ bloqué (vérification ou connexion demandée)' : offres.length ? '✓ lue' : '⚠ aucune offre reconnue',
        offres: offres.length, centre: !!centre,
        reconnues: geos.filter(g => g.statut === 'dans' || g.statut === 'hors').length,
        dans: geos.filter(g => g.statut === 'dans').length, hors: geos.filter(g => g.statut === 'hors').length
      });
      if (etat.vue === 'veille') rendre();
    }
    etat.diagnostic.enCours = false;
    etat.diagnostic.fini = new Date().toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    rendre();
  }

  function choix(id, valeurs, objet, cle, apres) {
    const sel = h('select', { id });
    valeurs.forEach(([v, t]) => sel.appendChild(h('option', { value: String(v) }, t)));
    sel.value = String(objet[cle] == null ? '' : objet[cle]);
    sel.onchange = () => { objet[cle] = /^\d+$/.test(sel.value) && typeof valeurs[0][0] === 'number' ? Number(sel.value) : sel.value; sauver(); if (apres) apres(); };
    return sel;
  }
  function casesListe(prefixe, elements, tableau, apres) {
    return elements.map(x => {
      const id = prefixe + '-' + x.id;
      const el = h('input', { type: 'checkbox', id });
      el.checked = tableau().indexOf(x.id) >= 0;
      el.onchange = () => { const t = tableau(); if (el.checked) { if (t.indexOf(x.id) < 0) t.push(x.id); } else t.splice(t.indexOf(x.id), 1); sauver(); if (apres) apres(); };
      return h('label', { class: 'case', for: id }, el, ' ', x.nom, x.sure === false ? h('span', { class: 'petit' }, ' (adresse à confirmer)') : null);
    });
  }

  // Ville de l'offre vérifiée avec la base des communes (distance réelle).
  function badgeLieu(o) {
    // Recalculé avec la recherche actuelle (ville ou rayon modifiés depuis la découverte de l'offre).
    const rech = D.veille.recherches.find(x => x.id === o.rechercheId);
    const g = rech ? V.lieuOffre(o, rech) : o.geo;
    if (!g || g.sansCentre) return null;
    if (g.statut === 'dans') return h('div', { class: 'badge-lieu ok', title: g.approx ? "Distance estimée (petite commune : position approchée)" : 'Distance entre les centres des deux villes' }, '📍 ' + g.ville + (g.km > 1 ? ' — ' + (g.approx ? 'environ ' : '') + g.km + ' km de ta ville' : ' — ta ville'));
    if (g.statut === 'hors') return h('div', { class: 'badge-lieu ko' }, '📍 ' + g.ville + ' — ' + g.km + ' km : hors de ton rayon');
    return h('div', { class: 'badge-lieu doute', title: "La ville n'est pas écrite clairement dans l'annonce" }, '📍 Lieu à vérifier' + (g.statut === 'departement' ? ' (' + g.ville + ')' : ''));
  }
  function carteOffre(o) {
    const veille = D.veille;
    const note = V.noteAffichee(o);
    const lienOffre = /^https?:\/\//.test(o.url) ? h('a', { href: o.url, target: '_blank', rel: 'noopener', class: 'ne-pas-traduire' }, o.titre) : h('span', { class: 'ne-pas-traduire' }, o.titre);
    const zoneRaison = h('div', { class: 'raisons-ignore', hidden: true });
    zoneRaison.appendChild(h('span', { class: 'petit' }, 'Pourquoi ? '));
    V.RAISONS_IGNORE.forEach(x => zoneRaison.appendChild(bouton(x.nom, () => { V.ignorerOffres(veille, [o.id], x.id); etat.selection.delete(o.id); sauver(true); rendre(); }, { classe: 'petit-btn' })));
    const coche = h('input', { type: 'checkbox', class: 'choix-offre', 'aria-label': 'Sélectionner « ' + o.titre + ' »', 'data-id': o.id });
    coche.checked = etat.selection.has(o.id);
    coche.onchange = () => { if (coche.checked) etat.selection.add(o.id); else etat.selection.delete(o.id); majSelection(); };
    return h('div', { class: 'cand offre-trouvee' + (o.statut === 'nouvelle' ? ' nouvelle' : '') + (coche.checked ? ' choisie' : ''), 'data-cle': o.cle },
      coche,
      pastilleNom(o.entreprise || o.site || 'Offre'),
      h('div', { class: 'note-offre ' + (note >= 70 ? 'haute' : note >= (veille.seuil || 0) ? 'moyenne' : 'basse'), style: '--p:' + note, title: 'Pertinence par rapport à ton profil' }, h('span', null, String(note))),
      h('div', { class: 'cand-info' },
        h('b', null, lienOffre),
        h('div', { class: 'petit' }, [o.reference ? 'Offre n° ' + o.reference + ' vue sur ' + o.site : o.site, o.entreprise, o.lieu, o.contrat, o.salaire, o.date ? 'publiée le ' + Core.dateCourte(o.date) : 'trouvée le ' + Core.dateCourte(o.trouveeLe)].filter(Boolean).join(' · ')),
        badgeLieu(o),
        h('div', { class: 'etiquettes' },
          o.dejaPostule ? h('span', { class: 'etiquette manque' }, 'Déjà postulé dans cette entreprise') : null,
          (o.autresSources || []).length ? h('span', { class: 'etiquette' }, 'Aussi sur ' + o.autresSources.join(', ')) : null,
          o.source === 'ia' ? h('span', { class: 'etiquette' }, "Trouvée par l'IA") : null),
        o.raisonIA ? h('div', { class: 'petit raison-note' }, 'IA : ' + o.raisonIA) : (o.raisonsNote || []).length ? h('div', { class: 'petit raison-note' }, (o.raisonsNote || []).join(' · ')) : null,
        o.extrait || o.description ? h('div', { class: 'petit extrait' }, (o.extrait || o.description).slice(0, 300)) : null,
        zoneRaison),
      h('div', { class: 'outils' },
        o.statut === 'candidature' ? h('span', { class: 'statut s-prete' }, 'Candidature créée') : bouton('Préparer la candidature', async () => {
          o.statut = 'candidature'; sauver(true);
          const c = creerCandidatureDepuis(o.url, texteOffrePourCandidature(o));
          if (!profilVide()) { aller('detail', c.id); await generer(c); } else aller('candidatures');
        }, { classe: 'principal' }),
        o.statut === 'nouvelle' ? bouton('Vue', () => { o.statut = 'vue'; sauver(true); rendre(); }) : null,
        o.statut !== 'ignoree' && o.statut !== 'candidature' ? bouton('Ignorer', () => { zoneRaison.hidden = !zoneRaison.hidden; }) : null,
        o.statut === 'ignoree' ? bouton('Remettre', () => { V.remettreOffre(veille, o); sauver(true); rendre(); }) : null));
  }
  // Barre de sélection : nombre choisi et actions groupées (mise à jour sans tout redessiner).
  function majSelection() {
    const n = etat.selection.size;
    document.querySelectorAll('.offre-trouvee').forEach(el => { const c = el.querySelector('.choix-offre'); if (c) el.classList.toggle('choisie', c.checked); });
    const z = document.getElementById('selection-actions');
    if (z) z.hidden = !n;
    const t = document.getElementById('selection-nombre');
    if (t) t.textContent = n + ' offre(s) sélectionnée(s)';
    const tout = document.getElementById('selection-tout');
    if (tout) { const ids = (etat.idsVisibles || []); tout.checked = ids.length > 0 && ids.every(id => etat.selection.has(id)); }
  }

  function vueVeille(main) {
    const veille = D.veille, m = moyensVeille();
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Nouvelles offres'), h('p', null, "Tes recherches et tes filtres, une note de pertinence par rapport à ton CV, et uniquement les nouveautés : chaque jour automatiquement ou quand tu le demandes.")));

    // Résumé du jour
    const rj = veille.resumeDuJour;
    if (rj && rj.date === Core.todayISO()) {
      main.appendChild(h('div', { class: 'carte resume-jour', id: 'resume-jour' },
        h('h2', null, "Aujourd'hui : " + rj.pertinentes + ' offre(s) pertinente(s) sur ' + rj.trouvees + ' trouvée(s)'),
        rj.top.length ? h('ol', { class: 'suggestions' }, rj.top.map(t => h('li', null, t))) : null));
    }

    if (!veille.recherches.length && !veille.sitesPerso.length) {
      main.appendChild(h('section', { class: 'carte premiere-recherche', id: 'premiere-recherche' },
        h('h2', null, 'Crée ta première recherche'),
        h('p', null, "Indique le poste et la ville (ou laisse l'application partir de ton CV). Les sites Indeed, LinkedIn, France Travail et HelloWork sont déjà cochés, et tu peux ajouter n'importe quel autre site plus bas, dans « Mes sites à surveiller »."),
        h('div', { class: 'ligne' },
          bouton('Créer une recherche selon mon CV', () => document.getElementById('ajout-recherche-profil').click(), { classe: 'principal grand' }),
          bouton('Créer une recherche vide', () => document.getElementById('ajout-recherche').click(), { classe: 'grand' }))));
    }

    // Filtres proposés (apprentissage)
    const sugg = V.suggestionsFiltres(veille);
    if (sugg.length) main.appendChild(carte('Filtres proposés', h('p', { class: 'petit' }, "D'après les offres que tu as ignorées. Rien n'est ajouté sans ton accord."),
      h('div', { id: 'filtres-proposes' }, sugg.map(sg => h('div', { class: 'ligne suggestion' }, h('span', null, sg.texte),
        sg.type !== 'salaire' ? bouton('Oui', () => { const n = V.appliquerSuggestion(veille, sg); sauver(true); notifier('Filtre ajouté' + (n ? ' (' + n + ' offre(s) rangée(s))' : '') + '.', 'ok'); rendre(); }, { classe: 'principal petit-btn' }) : null,
        bouton(sg.type === 'salaire' ? "D'accord" : 'Non', () => { veille.filtresRefuses.push(sg.cle); sauver(true); rendre(); }, { classe: 'petit-btn' }))))));

    // Lancement
    const zoneEtat = h('div', null);
    if (etat.veilleEnCours) zoneEtat.appendChild(h('div', { class: 'bandeau', id: 'veille-progression' }, etat.veilleEnCours.texte));
    else if (veille.dernierBilan) zoneEtat.appendChild(h('p', { class: 'petit', id: 'veille-bilan' }, 'Dernière recherche : ' + Core.dateCourte(veille.derniereRecherche) + ' à ' + veille.dernierBilan));
    const options = [caseACocher('Chercher automatiquement une fois par jour', veille, 'auto', null, "Si le logiciel (ou la page) est ouvert, la recherche se lance seule une fois par jour. Tu reçois ensuite le résumé du jour.")];
    if (m.desktop) {
      const demarrage = { valeur: false };
      const c = caseACocher("Ouvrir le logiciel au démarrage de l'ordinateur (pour la recherche du jour)", demarrage, 'valeur', () => root.CEDesktop.demarrageAuto(demarrage.valeur).catch(() => {}));
      root.CEDesktop.demarrageAuto().then(v => { demarrage.valeur = !!v; const el = c.querySelector('input'); if (el) el.checked = !!v; }).catch(() => {});
      options.push(c);
      if (m.claude) options.push(caseACocher("Compléter avec une recherche par l'IA (clé API Claude, quelques centimes)", veille, 'ia'));
    }
    if (m.cle) options.push(caseACocher("Noter les offres avec l'IA (plus précis, quelques centimes par jour)", veille, 'iaNotes'));
    const sources = [m.desktop ? 'sites lus par le logiciel ✓ (Indeed, LinkedIn, France Travail, HelloWork… + tes sites)' : 'sites (lus par le logiciel uniquement)', m.adzuna ? 'Adzuna ✓' : 'Adzuna (clé à ajouter)', m.ft ? 'France Travail API ✓' : 'France Travail API (accès à demander)', m.cle ? 'IA ✓' : 'IA (clé API)'];
    main.appendChild(carte('Recherche des nouvelles offres',
      h('div', { class: 'ligne' }, etat.veilleEnCours
        ? [h('span', { class: 'occupe' }, etat.veilleArret ? 'Arrêt en cours…' : 'Recherche en cours…'), etat.veilleArret ? null : bouton('Arrêter la recherche', () => {
            etat.veilleArret = true;
            const el = document.getElementById('veille-progression'); if (el) el.textContent = "Arrêt en cours : fin de la page en cours de lecture, puis les offres déjà trouvées sont gardées…";
            rendre();
          }, { classe: 'danger', id: 'veille-arreter', titre: 'Arrête la recherche ; les offres déjà trouvées sont gardées' })]
        : bouton('Chercher maintenant', () => lancerVeille(true), { classe: 'principal', id: 'veille-lancer' }),
        aide("Lance la recherche sur toutes tes recherches actives et tes sites. Le logiciel lit les pages de résultats une par une : ça peut prendre plusieurs minutes. « Arrêter la recherche » stoppe proprement : les offres déjà trouvées sont gardées.")),
      zoneEtat,
      h('div', { class: 'groupe-cases' }, options),
      h('p', { class: 'petit', id: 'sources-dispo' }, 'Sources : ' + sources.join(' · ') + '. ', lien('Réglages des sources', () => aller('reglages')))));

    // Diagnostic des sites (logiciel) : chaque site est lu une fois avec ta recherche, sans rien enregistrer.
    if (m.desktop) {
      const diag = etat.diagnostic;
      main.appendChild(h('details', { class: 'carte', id: 'diagnostic-sites', open: !!diag },
        h('summary', null, h('b', null, 'Tester les sites'), aide("Vérifie, site par site, que la recherche marche avec tes critères : la page est-elle lue ? combien d'offres ? les villes sont-elles reconnues et dans ton rayon ? Rien n'est enregistré. Fais une capture de ce tableau si quelque chose ne va pas.")),
        h('div', { class: 'ligne' }, diag && diag.enCours ? h('span', { class: 'occupe', id: 'diagnostic-etat' }, diag.texte || 'Test en cours…') : bouton('Lancer le test des sites', () => diagnosticSites(), { classe: 'principal', id: 'diagnostic-lancer' }),
          h('span', { class: 'petit' }, 'Recherche testée : ' + (() => { const r = veille.recherches.find(x => x.active) || null; return r ? V.resumeRecherche(r) : 'vendeur (exemple), toute la France'; })())),
        diag && diag.lignes && diag.lignes.length ? h('div', { class: 'tableau-scroll' }, h('table', { class: 'suivi', id: 'diagnostic-tableau' },
          h('thead', null, h('tr', null, ['Site', 'Lecture', 'Offres vues', 'Villes reconnues', 'Dans ton rayon', 'Hors rayon'].map(t => h('th', null, t)))),
          h('tbody', null, diag.lignes.map(l => h('tr', { class: l.ok ? 'rap-ok' : 'rap-ko' },
            h('td', { 'data-l': 'Site' }, h('b', null, l.nom), ' ', h('a', { href: l.url, target: '_blank', rel: 'noopener', class: 'petit' }, 'ouvrir ↗')),
            h('td', { 'data-l': 'Lecture' }, l.lecture),
            h('td', { 'data-l': 'Offres vues' }, String(l.offres)),
            h('td', { 'data-l': 'Villes reconnues' }, l.centre ? l.reconnues + ' / ' + l.offres : '—'),
            h('td', { 'data-l': 'Dans ton rayon' }, l.centre ? String(l.dans) : '—'),
            h('td', { 'data-l': 'Hors rayon' }, l.centre ? String(l.hors) + (l.hors ? ' (écartées)' : '') : '—')))))) : null,
        diag && diag.fini ? h('p', { class: 'petit' }, 'Test du ' + diag.fini + '. « Hors rayon » : offres montrées par le site mais trop loin de ta ville ; elles sont écartées automatiquement pendant la recherche.') : null));
    }

    // Rapport site par site de la dernière recherche
    if ((veille.rapport || []).length && !etat.veilleEnCours) {
      const libelle = (x) => {
        if (x.statut === 'bloque') return h('span', { class: 'rap-ko' }, '⚠ Le site a bloqué la lecture automatique' + (root.CEDesktop ? ' : clique « Débloquer », passe la vérification ou connecte-toi, ferme la fenêtre, puis relance la recherche.' : '.'));
        if (x.statut === 'erreur') return h('span', { class: 'rap-ko' }, '⚠ Erreur : ' + (x.detail || 'inconnue'));
        if (x.statut === 'vide') return h('span', { class: 'rap-ko' }, '⚠ Aucune offre reconnue sur la page' + (x.titrePage ? ' « ' + x.titrePage.slice(0, 60) + ' »' : '') + '. ' + (x.aConfirmer ? "L'adresse de recherche de ce site est peut-être incorrecte : ouvre-la, refais ta recherche sur le site, puis colle l'adresse de la page de résultats dans « Tes propres recherches »." : 'Ouvre la page pour vérifier qu\'elle affiche bien des offres.'));
        return h('span', { class: 'rap-ok' }, (x.methode === 'ia' ? "✓ (offres repérées par l'IA) " : x.methode === 'large' ? '✓ (reconnaissance large) ' : '✓ ') + x.vues + ' offre(s) vue(s) : ' + x.nouvelles + ' nouvelle(s)' + (x.nouvelles ? ' (dont ' + x.pertinentes + ' pertinente(s))' : '') + ', ' + x.ecartees + ' écartée(s) par tes filtres, ' + x.deja + ' déjà connue(s)' + (x.doublons ? ', ' + x.doublons + ' doublon(s)' : '') + (x.pages > 1 ? ' — ' + x.pages + ' pages lues' : '') + (x.arret ? ' (arrêt : ' + x.arret + ')' : ''));
      };
      main.appendChild(h('details', { class: 'carte rapport-sites', id: 'rapport-sites', open: veille.rapport.some(x => x.statut !== 'ok') },
        h('summary', null, h('b', null, 'Résultat site par site'), ' ', h('span', { class: 'petit' }, veille.rapport.filter(x => x.statut === 'ok').length + ' site(s) OK, ' + veille.rapport.filter(x => x.statut !== 'ok').length + ' à vérifier')),
        h('div', { class: 'tableau-scroll' }, h('table', { class: 'suivi' }, h('tbody', null, veille.rapport.map((x, i) => h('tr', { class: 'rap-' + x.statut },
          h('td', { 'data-l': 'Site' }, h('b', null, x.nom)),
          h('td', { 'data-l': 'Résultat' }, libelle(x)),
          h('td', { 'data-l': '' }, h('div', { class: 'outils' },
            x.url ? h('a', { class: 'btn petit-btn', href: x.url, target: '_blank', rel: 'noopener' }, 'Ouvrir ↗') : null,
            x.url && root.CEDesktop && root.CEDesktop.debloquerSite && x.statut !== 'ok' ? bouton('Débloquer', async () => { await root.CEDesktop.debloquerSite(x.url); notifier('Fenêtre fermée : relance « Chercher maintenant » pour relire ce site.', 'ok'); }, { classe: 'principal petit-btn', id: 'debloquer-' + i }) : null))))))),
        h('p', { class: 'petit' }, "« Écartée(s) par tes filtres » : offres trouvées mais exclues par tes mots exclus, ton contrat, ton salaire minimum… « Déjà connue(s) » : vues lors d'une recherche précédente. Les offres sous ta note minimum sont dans l'onglet « Peu pertinentes ».")));
    }

    // Tri et pertinence (réglages globaux)
    const seuil = h('input', { type: 'range', min: '0', max: '100', step: '5', id: 'veille-seuil' });
    seuil.value = String(veille.seuil);
    const valSeuil = h('b', null, String(veille.seuil));
    seuil.oninput = () => { veille.seuil = Number(seuil.value); valSeuil.textContent = seuil.value; sauver(); };
    seuil.onchange = () => rendre();
    main.appendChild(h('details', { class: 'carte', id: 'reglages-pertinence' }, h('summary', null, h('b', null, 'Tri, pertinence et entreprises')),
      h('div', { class: 'grille' },
        h('label', { class: 'champ', for: 'veille-seuil' }, h('span', null, 'Note minimum pour « Pertinentes » : ', valSeuil), seuil),
        h('label', { class: 'champ', for: 'veille-tri' }, h('span', null, 'Trier par'), choix('veille-tri', [['note', 'Pertinence'], ['date', 'Date']], veille, 'tri', rendre)),
        champ('Entreprises à ne jamais montrer (séparées par des virgules)', veille, 'entreprisesExclues', { id: 'veille-noire', large: true }),
        champ('Entreprises favorites (remontées en tête)', veille, 'entreprisesFavorites', { id: 'veille-favorites', large: true })),
      caseACocher('Cacher les offres des entreprises où j\'ai déjà postulé', veille, 'cacherDejaPostule', rendre),
      h('p', { class: 'petit' }, "Note gratuite : intitulé proche de tes recherches et de tes postes (45 pts), tes compétences présentes dans l'offre (30), lieu (10), contrat (10), entreprise favorite et salaire (bonus). Avec l'IA : note plus fine et une phrase d'explication.")));

    // Offres trouvées
    const filtre = etat.filtreVeille || 'pertinentes';
    if (!etat.selection) etat.selection = new Set();
    const nouvellesO = veille.offres.filter(o => o.statut === 'nouvelle');
    const groupes = {
      pertinentes: nouvellesO.filter(o => V.estPertinente(o, veille)),
      faibles: nouvellesO.filter(o => !V.estPertinente(o, veille)),
      toutes: veille.offres.filter(o => o.statut !== 'ignoree'),
      ignorees: veille.offres.filter(o => o.statut === 'ignoree')
    };
    const noms = { pertinentes: 'Pertinentes', faibles: 'Peu pertinentes', toutes: 'Toutes', ignorees: 'Ignorées' };
    const onglets = h('div', { class: 'onglets' }, Object.keys(noms).map(f => {
      const b = h('button', { type: 'button', class: 'onglet' + (filtre === f ? ' actif' : ''), id: 'filtre-' + f }, noms[f] + ' (' + groupes[f].length + ')');
      b.onclick = () => { etat.filtreVeille = f; etat.offresAffichees = 150; etat.selection.clear(); rendre(); };
      return b;
    }));
    const listeO = h('div', { class: 'liste-cand', id: 'liste-offres' });
    const aMontrer = V.trierOffres(groupes[filtre], veille.tri);
    // La sélection ne garde que les offres encore présentes dans l'onglet affiché.
    const presentes = new Set(aMontrer.map(o => o.id));
    Array.from(etat.selection).forEach(id => { if (!presentes.has(id)) etat.selection.delete(id); });
    etat.idsVisibles = aMontrer.map(o => o.id);
    if (!aMontrer.length) listeO.appendChild(h('p', { class: 'vide' }, filtre === 'pertinentes' ? 'Aucune nouvelle offre pertinente. Lance une recherche, ou baisse la note minimum.' : 'Rien ici.'));
    const limite = etat.offresAffichees || 150;
    aMontrer.slice(0, limite).forEach(o => listeO.appendChild(carteOffre(o)));
    if (aMontrer.length > limite) listeO.appendChild(h('div', { class: 'ligne' }, bouton('Afficher ' + Math.min(150, aMontrer.length - limite) + ' offres de plus (' + (aMontrer.length - limite) + ' restantes)', () => { etat.offresAffichees = limite + 150; rendre(); }, { id: 'offres-plus' })));
    const choisies = () => Array.from(etat.selection);
    const apres = (msg) => { etat.selection.clear(); sauver(true); rendre(); notifier(msg, 'ok'); };
    const toutCocher = h('input', { type: 'checkbox', id: 'selection-tout' });
    toutCocher.checked = aMontrer.length > 0 && aMontrer.every(o => etat.selection.has(o.id));
    toutCocher.onchange = () => { aMontrer.forEach(o => { if (toutCocher.checked) etat.selection.add(o.id); else etat.selection.delete(o.id); }); document.querySelectorAll('.choix-offre').forEach(c => { c.checked = toutCocher.checked; }); majSelection(); };
    const barreSelection = aMontrer.length ? h('div', { class: 'barre-selection', id: 'barre-selection' },
      h('label', { class: 'case', for: 'selection-tout' }, toutCocher, ' Tout sélectionner (' + aMontrer.length + ')', aide("Coche des offres une par une, ou toutes celles de l'onglet affiché d'un coup, puis choisis une action : Ignorer, Marquer comme vues ou Supprimer. Les offres ignorées ou supprimées ne reviennent plus aux recherches suivantes.")),
      h('div', { class: 'ligne', id: 'selection-actions', hidden: !etat.selection.size },
        h('b', { id: 'selection-nombre' }, etat.selection.size + ' offre(s) sélectionnée(s)'),
        bouton('Ignorer', () => { const n = V.ignorerOffres(veille, choisies(), 'autre'); apres(n + ' offre(s) ignorée(s) : elles ne reviendront plus.'); }, { classe: 'principal petit-btn', id: 'selection-ignorer' }),
        bouton('Marquer comme vues', () => { const n = V.marquerVues(veille, choisies()); apres(n + ' offre(s) marquée(s) comme vues.'); }, { classe: 'petit-btn', id: 'selection-vues' }),
        bouton('Supprimer', () => {
          const avant = JSON.stringify(veille);
          const n = V.supprimerOffres(veille, choisies());
          etat.selection.clear(); sauver(true); rendre();
          notifier(n + ' offre(s) supprimée(s) : elles ne reviendront plus.', '', { texte: 'Annuler', faire: () => { D.veille = V.migrerVeille(JSON.parse(avant)); sauver(true); rendre(); notifier('Suppression annulée.', 'ok'); } });
        }, { classe: 'danger petit-btn', id: 'selection-supprimer' }),
        bouton('Désélectionner', () => { etat.selection.clear(); document.querySelectorAll('.choix-offre').forEach(c => { c.checked = false; }); majSelection(); }, { classe: 'petit-btn' }))) : null;
    const nbMemoire = V.tailleMemoire(veille);
    main.appendChild(carte(['Offres trouvées', "Les offres trouvées par tes recherches. « Pertinentes » : nouvelles offres au-dessus de ta note minimum. Une offre ignorée ou supprimée est gardée en mémoire et ne revient jamais, même si un site la montre encore."], onglets, barreSelection, listeO,
      h('div', { class: 'ligne outils-liste' },
        nouvellesO.length ? bouton('Tout marquer comme vu', () => { veille.offres.forEach(o => { if (o.statut === 'nouvelle') o.statut = 'vue'; }); sauver(true); rendre(); }) : null,
        veille.offres.length ? bouton('Nettoyer avec mes critères actuels', () => {
          const avant = JSON.stringify(veille);
          const n = V.nettoyerOffres(veille);
          sauver(true); rendre();
          notifier(n ? n + ' offre(s) retirée(s) : elles ne respectaient plus tes critères (lieu, rayon, mots exclus…).' : 'Toutes les offres respectent déjà tes critères.', n ? '' : 'ok', n ? { texte: 'Annuler', faire: () => { D.veille = V.migrerVeille(JSON.parse(avant)); sauver(true); rendre(); } } : null);
        }, { id: 'offres-nettoyer', titre: 'Retire les offres qui ne passent plus tes filtres actuels (ex. trop loin)' }) : null,
        veille.offres.length ? bouton('Vider toute la liste', () => {
          const avant = JSON.stringify(veille);
          const n = V.viderOffres(veille);
          etat.selection.clear(); sauver(true); rendre();
          notifier(n + ' offre(s) retirée(s). Elles ne reviendront plus aux prochaines recherches.', '', { texte: 'Annuler', faire: () => { D.veille = V.migrerVeille(JSON.parse(avant)); sauver(true); rendre(); notifier('Liste restaurée.', 'ok'); } });
        }, { classe: 'danger', id: 'offres-vider', confirmer: 'Sûr ? Toutes les offres seront retirées' }) : null,
        nbMemoire ? h('span', { class: 'petit' }, nbMemoire + ' offre(s) en mémoire (ignorées ou retirées) ', aide("Ces offres ne te sont plus proposées. « Oublier » efface cette mémoire : si elles sont encore en ligne et correspondent à tes critères, elles pourront revenir."), ' ', lien('Oublier', () => { const n = V.oublierMemoire(veille); sauver(true); rendre(); notifier(n + ' offre(s) oubliée(s) : elles pourront revenir.', 'ok'); })) : null)));

    // Mes sites à surveiller (n'importe quel site : gojob.com, site d'une entreprise, agence…)
    const zSite = h('input', { id: 'site-perso-url', type: 'url', placeholder: 'https://www.gojob.com/… (adresse de la page de résultats)' });
    const zNom = h('input', { id: 'site-perso-nom', placeholder: 'Nom (facultatif)' });
    const ajouterSite = () => {
      const res = V.ajouterSitePerso(veille, zSite.value, zNom.value);
      if (res.erreur) { notifier(res.erreur, 'erreur'); return; }
      sauver(true); rendre();
      notifier('Site ajouté : ' + res.site.nom + (res.avertissement ? '. ' + res.avertissement : ''), res.avertissement ? '' : 'ok');
    };
    zSite.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ajouterSite(); } });
    main.appendChild(carte(['Mes sites à surveiller', "N'importe quel site d'offres (agence d'intérim, site d'une entreprise…) : colle l'adresse de la page de résultats. Le logiciel la relit à chaque recherche, toutes les pages, et ne garde que les offres nouvelles."],
      h('p', { class: 'petit' }, (root.CEDesktop ? 'Ajoute n\'importe quel site : ' : 'Ajoute n\'importe quel site (lu automatiquement par le logiciel pour ordinateur ; ici, liens à ouvrir) : ') + "fais une recherche sur le site (poste, ville, filtres), copie l'adresse de la page de résultats et colle-la ici. Chaque site est visité à chaque recherche, avec les filtres de ta première recherche active."),
      h('div', { class: 'ligne ajout-site' }, h('label', { class: 'champ large', for: 'site-perso-url' }, h('span', { class: 'titre-champ' }, 'Lien du site', boutonColler(zSite)), zSite), h('label', { class: 'champ', for: 'site-perso-nom' }, etiquette('Nom', "Un nom court pour reconnaître ce site dans la liste (facultatif)."), zNom), bouton('Ajouter ce site', ajouterSite, { classe: 'principal', id: 'site-perso-ajouter' })),
      veille.sitesPerso.length ? h('ul', { class: 'liste-sites', id: 'liste-sites' }, veille.sitesPerso.map((x, i) => h('li', null,
        h('div', { class: 'cand-info' }, h('b', null, x.nom), h('div', { class: 'petit' }, h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.url))),
        croix(() => supprimer('Site « ' + x.nom + ' »', () => veille.sitesPerso.splice(i, 1)), 'Retirer ce site')))) : h('p', { class: 'vide' }, 'Aucun site ajouté pour le moment.')));

    // Recherches enregistrées
    const blocs = veille.recherches.map((r, i) => blocRecherche(r, i));
    main.appendChild(carte(['Mes recherches', "Une recherche = des intitulés + des filtres + des sites. Toutes les recherches actives sont lancées par « Chercher maintenant ». « Enregistrer comme profil » garde une copie que tu peux réutiliser même après avoir supprimé la recherche."],
      h('p', { class: 'petit' }, 'Trois façons de chercher, combinables : selon tes filtres (formulaire), selon tes propres recherches faites sur les sites (adresses collées), ou selon ton profil (créée à partir de ton CV).'),
      h('div', { id: 'liste-recherches' }, blocs.length ? blocs : h('p', { class: 'vide' }, 'Aucune recherche enregistrée.')),
      h('div', { class: 'ligne' },
        bouton('+ Nouvelle recherche (mes filtres)', () => {
          const r = V.nouvelleRecherche();
          if (D.profil.identite.ville) r.lieu = D.profil.identite.ville.replace(/\s*\(.*\)$/, '');
          veille.recherches.push(r); etat.rechercheOuverte = r.id; sauver(true); rendre();
        }, { id: 'ajout-recherche' }),
        bouton('+ Recherche selon mon profil', () => {
          if (profilVide()) { notifier("Remplis d'abord ton profil.", 'erreur'); return; }
          const r = V.rechercheDepuisProfil(D.profil);
          veille.recherches.push(r); etat.rechercheOuverte = r.id; sauver(true); rendre();
          notifier('Recherche créée à partir de ton CV : vérifie les intitulés et les filtres.', 'ok');
        }, { id: 'ajout-recherche-profil' }))));

    // Profils de recherche enregistrés
    const profils = veille.profilsRecherche || [];
    main.appendChild(carte(['Mes profils de recherche (' + profils.length + ')', "Des recherches mises de côté, avec tous leurs filtres. « Utiliser » crée une nouvelle recherche active à partir du profil. Supprimer un profil ne touche pas à tes recherches en cours."],
      profils.length ? h('ul', { class: 'liste-sites', id: 'liste-profils' }, profils.map((x, j) => h('li', null,
        h('div', { class: 'cand-info' }, h('b', null, x.nom), h('div', { class: 'petit' }, V.resumeRecherche(x.recherche) + (x.enregistreLe ? ' — enregistré le ' + Core.dateCourte(x.enregistreLe) : ''))),
        h('div', { class: 'outils' },
          bouton('Utiliser', () => { const r = V.utiliserProfilRecherche(veille, x.id); etat.rechercheOuverte = r && r.id; sauver(true); rendre(); notifier('Recherche « ' + x.nom + ' » ajoutée et activée.', 'ok'); }, { classe: 'principal petit-btn', id: 'profil-utiliser-' + j }),
          croix(() => supprimer('Profil « ' + x.nom + ' »', () => veille.profilsRecherche.splice(j, 1)), 'Supprimer ce profil', 'profil-supprimer-' + j))))) : h('p', { class: 'vide' }, "Aucun profil enregistré. Ouvre une recherche et clique « Enregistrer comme profil ».")));
  }

  function blocRecherche(r, i) {
    const veille = D.veille;
    const adresses = V.adressesRecherche(r);
    const postesCV = V.postesDuProfil(D.profil);
    const douteuses = (r.urlsPerso || []).filter(V.adresseResultatsDouteuse);
    const p = 'r' + i;
    // Ville vérifiée dans la base des communes, mise à jour pendant la saisie.
    const villeVerifiee = h('span', { class: 'petit verif-ville', id: p + '-ville-verif' });
    const majVille = () => {
      villeVerifiee.textContent = '';
      villeVerifiee.className = 'petit verif-ville';
      if (!String(r.lieu || '').trim()) { villeVerifiee.textContent = 'Aucune ville : toute la France' + (String(r.departement || '').trim() ? ' (ou le département indiqué)' : '') + '.'; return; }
      if (!root.CEGeo || !root.CEGeo.disponible()) return;
      const c = V.centreRecherche(r);
      if (c) { villeVerifiee.textContent = '✓ ' + c.nom + ' (' + c.dep + ') reconnue — ' + (V.rayonKm(r) ? 'offres à ' + V.rayonKm(r) + ' km au plus' : 'offres de cette ville uniquement'); villeVerifiee.classList.add('ok'); }
      else { villeVerifiee.textContent = "⚠ Ville non reconnue : vérifie l'orthographe (ex. « Saint-Étienne »), ou indique le département. Sans ville reconnue, le rayon ne peut pas être vérifié."; villeVerifiee.classList.add('ko'); }
    };
    majVille();
    const section = (titre, ...contenu) => h('details', { class: 'section-filtres', open: true }, h('summary', null, titre), ...contenu);
    const bloc = h('details', { class: 'element recherche', open: etat.rechercheOuverte === r.id || veille.recherches.length === 1 },
      h('summary', null, h('b', null, r.nom || V.liste(r.intitules).join(', ') || 'Nouvelle recherche'), r.active ? '' : ' (en pause)'),
      h('div', { class: 'ligne' }, caseACocher('Recherche active', r, 'active', null, "Décoche pour mettre la recherche en pause sans la supprimer : elle n'est plus lancée, mais tout est gardé."), champ('Nom (facultatif)', r, 'nom'),
        bouton('Enregistrer comme profil', () => {
          const res = V.enregistrerProfilRecherche(veille, r, r.nom);
          sauver(true); rendre();
          notifier('Profil de recherche « ' + res.profil.nom + ' » ' + (res.remplace ? 'mis à jour' : 'enregistré') + '. Tu le retrouves dans « Mes profils de recherche ».', 'ok');
        }, { id: p + '-enregistrer-profil', titre: 'Garde une copie de cette recherche pour la réutiliser plus tard' }),
        bouton('Supprimer', () => supprimer('Recherche « ' + (r.nom || V.liste(r.intitules)[0] || 'sans titre') + ' »', () => veille.recherches.splice(i, 1)), { classe: 'danger', id: p + '-supprimer', titre: 'Supprime cette recherche (les offres déjà trouvées restent)' })),
      section('Poste',
        !V.liste(r.intitules).length ? h('div', { class: 'bandeau', id: p + '-alerte-intitules' },
          "Aucun intitulé : la recherche prend toutes les offres qui respectent tes critères (lieu, contrat, date, salaire…), tous métiers confondus. Pour des offres plus ciblées, écris un ou plusieurs intitulés.",
          postesCV.length ? h('div', { class: 'ligne' }, bouton('Utiliser les postes de mon CV (' + postesCV.join(', ') + ')', () => { r.intitules = postesCV.slice(); etat.rechercheOuverte = r.id; sauver(true); rendre(); }, { id: p + '-postes-cv' })) : null) : null,
        lignes('Intitulés recherchés (un par ligne) — ex. assistante commerciale, assistante ADV, chargée de clientèle', r, 'intitules', { id: p + '-intitules', rows: 3, aide: "Les postes que tu cherches. Chaque intitulé est cherché séparément sur chaque site. Mets les variantes (ex. « vendeur » et « conseiller de vente »). Sans intitulé, toutes les offres qui respectent tes autres critères sont prises." }),
        h('div', { class: 'grille' },
          champ("Mots obligatoires dans l'intitulé (au moins un, séparés par des virgules)", r, 'motsObligatoires', { id: p + '-obligatoires', aide: "Une offre est gardée seulement si son intitulé contient au moins un de ces mots. Ex. « commercial, vente » écarte « Préparateur de commandes »." }),
          champ('Mots à exclure (séparés par des virgules)', r, 'exclure', { id: p + '-exclure', placeholder: 'ex. alternance, terrain, nuit', aide: "Une offre est écartée si son intitulé ou son texte contient un de ces mots." }),
          h('label', { class: 'champ' }, etiquette('Niveau', "Cadre ou non cadre, quand l'annonce le précise."), choix(p + '-niveau', [['indifferent', 'Indifférent'], ['non-cadre', 'Non cadre'], ['cadre', 'Cadre']], r, 'niveau')),
          h('label', { class: 'champ' }, etiquette('Expérience demandée au maximum', "Écarte les annonces qui exigent plus d'années d'expérience que le nombre choisi (quand l'annonce l'écrit, ex. « 5 ans d'expérience exigés »)."), choix(p + '-exp', [['', 'Indifférent'], ['0', 'Débutant accepté'], ['1', '1 an'], ['2', '2 ans'], ['3', '3 ans'], ['5', '5 ans']], r, 'experienceMax')))),
      section('Lieu',
        h('div', { class: 'grille' },
          champ('Ville', r, 'lieu', { id: p + '-lieu', placeholder: 'ex. Limoges', apres: () => majVille(), sous: villeVerifiee,
            aide: "La ville autour de laquelle chercher. Elle est vérifiée dans la liste de toutes les communes de France, enregistrée dans l'application (sans Internet). Chaque offre trouvée est ensuite placée sur la carte : celles hors de ton rayon sont écartées, même si le site les a montrées." }),
          champ('Département', r, 'departement', { id: p + '-dep', placeholder: 'ex. 87', apres: () => majVille(), aide: "Facultatif. Utile si plusieurs villes portent le même nom (ex. Saint-Denis 93 ou 974). Sans ville, la recherche se fait sur tout le département." }),
          h('label', { class: 'champ' }, etiquette('Rayon autour de la ville', "Distance maximum, à vol d'oiseau, entre ta ville et celle de l'offre. « Uniquement cette ville » : seules les offres situées dans la ville choisie sont gardées. Pour les très petites communes, la position est estimée à quelques km près : une petite marge est alors ajoutée."),
            choix(p + '-rayon', [0, 5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150].concat([Number(r.rayon)].filter(x => x > 0 && [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150].indexOf(x) < 0)).sort((a, b) => a - b).map(x => [x, x === 0 ? 'Uniquement cette ville' : x + ' km']), r, 'rayon', () => majVille())),
          champ('Villes à exclure', r, 'villesExclues', { placeholder: 'ex. Vénissieux, Villefranche', aide: "Les offres situées dans ces villes sont écartées, même si elles sont dans ton rayon. Sépare les villes par des virgules." }),
          h('label', { class: 'champ' }, etiquette('Télétravail', "« Au moins partiel » : garde en priorité les offres qui mentionnent du télétravail. « Complet » : 100 % à distance."), choix(p + '-tt', [['indifferent', 'Indifférent'], ['partiel', 'Au moins partiel'], ['complet', 'Complet']], r, 'teletravail'))),
        caseACocher("Cacher les offres dont la ville n'est pas reconnue", r, 'lieuStrict', null, "Certaines annonces n'indiquent pas clairement leur ville. Par défaut, elles sont gardées avec la mention « Lieu à vérifier » (et une note plus basse). Coche cette case pour ne voir que les offres dont la ville est sûre et dans ton rayon."),
        caseACocher("Je n'ai pas le permis : écarter les offres qui l'exigent", r, 'sansPermis', null, "Les annonces qui écrivent « permis B exigé » ou « véhicule indispensable » sont écartées.")),
      section('Contrat et horaires',
        h('div', { class: 'groupe-cases ligne-cases' }, casesListe(p + '-ct', V.CONTRATS, () => r.contrats)),
        h('div', { class: 'grille' },
          champ('Durée minimum d\'un CDD (mois)', r, 'dureeMinCDD', { type: 'number', aide: "Écarte les CDD plus courts que ce nombre de mois (quand l'annonce indique la durée)." }),
          h('label', { class: 'champ' }, h('span', null, 'Temps de travail'), choix(p + '-temps', [['indifferent', 'Indifférent'], ['plein', 'Temps plein'], ['partiel', 'Temps partiel']], r, 'tempsTravail'))),
        h('div', { class: 'groupe-cases ligne-cases' }, h('span', { class: 'petit-titre' }, 'Écarter : '), casesListe(p + '-hz', V.HORAIRES, () => r.horairesExclus))),
      section('Salaire',
        h('div', { class: 'grille' },
          champ('Salaire minimum (brut)', r, 'salaireMin', { type: 'number', id: p + '-salaire', aide: "Salaire brut. Les offres qui indiquent un salaire plus bas sont écartées ; celles sans salaire sont gardées, sauf si tu coches la case ci-dessous. La conversion mois / an / heure est automatique (35 h par semaine)." }),
          h('label', { class: 'champ' }, h('span', null, 'Par'), choix(p + '-periode', [['mois', 'mois'], ['an', 'an'], ['heure', 'heure']], r, 'periodeSalaire'))),
        caseACocher("Cacher les offres qui n'indiquent pas de salaire", r, 'masquerSansSalaire')),
      section('Entreprise et annonce',
        caseACocher("Exclure les agences d'intérim", r, 'exclureInterim', null, "Écarte les offres publiées par Adecco, Randstad, Manpower, etc. ou qui parlent de mission d'intérim."),
        caseACocher('Exclure les cabinets de recrutement', r, 'exclureCabinets', null, "Écarte les annonces de cabinets (« pour le compte de notre client… »), où l'entreprise qui recrute n'est pas nommée."),
        caseACocher('Offres accessibles aux travailleurs handicapés (France Travail)', r, 'handicap'),
        caseACocher('Cacher les annonces sans vraie description', r, 'masquerSansDescription'),
        h('label', { class: 'champ' }, h('span', null, 'Publiées depuis'), choix(p + '-jours', V.PERIODES.map(x => [x.jours, x.nom]), r, 'jours'))),
      section('Sources',
        h('div', { class: 'groupe-cases' }, h('div', { class: 'petit-titre' }, 'API officielles', aide("Les API sont des accès officiels aux offres, sans passer par les pages des sites : plus fiables. Adzuna : clé gratuite à créer sur developer.adzuna.com. France Travail : accès à demander sur francetravail.io. Les clés se collent dans Réglages.")), casesListe(p + '-api', V.SOURCES_API, () => r.api)),
        h('div', { class: 'groupe-cases' }, h('div', { class: 'petit-titre' }, root.CEDesktop ? 'Sites lus par le logiciel' : 'Sites (lus par le logiciel ; ici : liens à ouvrir)'), casesListe(p + '-site', V.SITES_RECHERCHE, () => r.sites, () => { etat.rechercheOuverte = r.id; rendre(); })),
        (() => { const l = lignes("Tes propres recherches : fais une recherche sur n'importe quel site avec tous ses filtres, copie l'adresse de la page de résultats et colle-la ici (une par ligne)", r, 'urlsPerso', { rows: 2, id: p + '-perso', placeholder: 'https://…' }); l.querySelector('span').appendChild(boutonColler(l.querySelector('textarea'))); return l; })(),
        douteuses.length ? h('div', { class: 'bandeau erreur' }, '⚠ Ces adresses ressemblent à une page de formulaire, pas à une liste d\'offres : ' + douteuses.join(', ') + ". Fais ta recherche sur le site, attends que la liste d'offres s'affiche, puis copie l'adresse de cette page (elle contient en général un « ? »).") : null,
        h('label', { class: 'champ' }, etiquette('Pages de résultats lues par site (arrêt automatique à la dernière page)', "Le logiciel lit la page 1, puis la 2, la 3… jusqu'à ce qu'une page n'apporte plus d'offre nouvelle. Limite le nombre de pages si la recherche est trop longue."), choix(p + '-pages', [[V.PAGES_MAX, 'Toutes (jusqu\'à ' + V.PAGES_MAX + ')'], [30, '30 pages au plus'], [10, '10 pages au plus'], [3, '3 pages au plus'], [1, '1 page']], veille, 'pagesMax')),
        adresses.length ? h('details', null, h('summary', null, 'Ouvrir sur les sites (' + adresses.length + ')'),
          h('ul', { class: 'liens-recherche' }, adresses.map(a => h('li', null, h('a', { href: a.url, target: '_blank', rel: 'noopener' }, a.nom), a.sure ? '' : h('span', { class: 'petit' }, ' — adresse à confirmer'))))) : null));
    bloc.addEventListener('toggle', () => { if (bloc.open) etat.rechercheOuverte = r.id; else if (etat.rechercheOuverte === r.id) etat.rechercheOuverte = null; });
    return bloc;
  }

  // Confettis (candidature envoyée) : quelques éléments, animés par le navigateur, puis retirés.
  function confettis() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const zone = h('div', { class: 'confettis', 'aria-hidden': 'true' });
    const couleurs = ['#6366f1', '#8b5cf6', '#22d3ee', '#f472b6', '#facc15', '#34d399'];
    for (let i = 0; i < 46; i++) {
      zone.appendChild(h('i', { style: 'left:' + (Math.random() * 100).toFixed(1) + '%;background:' + couleurs[i % couleurs.length] + ';animation-delay:' + (Math.random() * 0.35).toFixed(2) + 's;animation-duration:' + (1.2 + Math.random() * 0.9).toFixed(2) + 's;--dx:' + Math.round(Math.random() * 160 - 80) + 'px;--rot:' + Math.round(Math.random() * 720 - 360) + 'deg' }));
    }
    document.body.appendChild(zone);
    setTimeout(() => zone.remove(), 2600);
  }
  // Onde au clic sur les boutons.
  document.addEventListener('pointerdown', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('.btn, .onglet, .onglet-nav, .bulle-assistant') : null;
    if (!b || b.disabled) return;
    const r = b.getBoundingClientRect(), t = Math.max(r.width, r.height) * 2;
    const o = h('span', { class: 'onde', style: 'width:' + t + 'px;height:' + t + 'px;left:' + (e.clientX - r.left - t / 2) + 'px;top:' + (e.clientY - r.top - t / 2) + 'px' });
    b.appendChild(o);
    setTimeout(() => o.remove(), 650);
  }, { passive: true });

  // Lumière qui suit la souris sur les cartes (effet visuel, une mise à jour par image au plus).
  (() => {
    let cible = null, x = 0, y = 0, prevu = false;
    document.addEventListener('pointermove', (e) => {
      const el = e.target && e.target.closest ? e.target.closest('.carte, .tuile, .cand, .offre-trouvee') : null;
      if (!el) return;
      cible = el; x = e.clientX; y = e.clientY;
      if (prevu) return;
      prevu = true;
      requestAnimationFrame(() => {
        prevu = false;
        if (!cible) return;
        const r = cible.getBoundingClientRect();
        cible.style.setProperty('--mx', Math.round(x - r.left) + 'px');
        cible.style.setProperty('--my', Math.round(y - r.top) + 'px');
        // Tuiles de l'accueil : légère inclinaison 3D vers la souris.
        if (cible.classList.contains('tuile')) {
          cible.style.setProperty('--ry', (((x - r.left) / r.width - 0.5) * 10).toFixed(2) + 'deg');
          cible.style.setProperty('--rx', ((0.5 - (y - r.top) / r.height) * 10).toFixed(2) + 'deg');
        }
      });
    }, { passive: true });
  })();

  // Recherche automatique : au démarrage puis toutes les 30 minutes (une seule fois par jour).
  function veilleAutomatique() {
    try { if (V.rechercheDue(D.veille) && moyensVeille().possible) lancerVeille(false); } catch (e) { /* on réessaiera */ }
  }
  setTimeout(veilleAutomatique, 15000); // après le démarrage, pour que l'écran s'affiche tout de suite
  if (root.CELibs) root.CELibs.precharger();
  setInterval(veilleAutomatique, 30 * 60 * 1000);

  // ---------- Vue : réglages ----------
  function vueReglages(main) {
    const R = D.reglages;
    main.appendChild(h('div', { class: 'titre-vue' }, h('h1', null, 'Réglages')));
    if (root.CEI18n) {
      const options = () => root.CEI18n.LANGUES.map(([v, n]) => h('option', { value: v, class: 'ne-pas-traduire' }, n));
      const selApp = h('select', { id: 'langue-appli' }, options());
      selApp.value = R.langue || 'fr';
      selApp.onchange = async () => { await root.CEApp.changerLangue(selApp.value); notifier('Langue changée. Tes données sont intactes.', 'ok'); };
      const selDocs = h('select', { id: 'langue-docs' }, options());
      selDocs.value = R.langueDocs || 'fr';
      selDocs.onchange = () => { R.langueDocs = selDocs.value; Core.reglerLangueDocs(R.langueDocs); sauver(true); rendre(); notifier('Les prochains CV et lettres seront écrits dans cette langue. Pour une candidature déjà prête, clique « Régénérer ».', 'ok'); };
      main.appendChild(carte(['Langue', "La langue de l'application (menus, boutons, explications) et, à part, la langue dans laquelle l'IA écrit tes CV et lettres. Changer de langue ne modifie aucune donnée."],
        h('div', { class: 'grille' },
          h('label', { class: 'champ', for: 'langue-appli' }, h('span', null, "Langue de l'application"), selApp),
          h('label', { class: 'champ', for: 'langue-docs' }, h('span', null, 'Langue du CV et de la lettre'), selDocs)),
        h('p', { class: 'petit' }, "Pour un CV en anglais ou en espagnol, l'IA traduit l'accroche, les missions et la lettre ; les intitulés de postes, d'entreprises et de diplômes restent tels qu'écrits dans ton profil (traduis-les dans ton profil si tu le souhaites).")));
    }
    const radio = (val, texte, detail) => {
      const el = h('input', { type: 'radio', name: 'mode', id: 'mode-' + val, value: val });
      el.checked = R.mode === val;
      el.onchange = () => { R.mode = val; sauver(true); rendre(); };
      return h('label', { class: 'case bloc', for: 'mode-' + val }, el, ' ', h('b', null, texte), h('div', { class: 'petit' }, detail));
    };
    main.appendChild(carte(["Comment l'IA travaille", "L'IA écrit ton CV adapté et ta lettre à partir de ton profil et de l'offre. « Avec ma clé API » : tout est automatique, payé à l'usage chez le fournisseur. « Sans clé » : gratuit, l'application prépare une demande que tu colles toi-même dans ChatGPT ou Claude."],
      radio('api', 'Avec ma clé API (automatique) — Claude, ChatGPT, Mistral, Gemini…', "Tout se fait en un clic. Avec Claude, l'application lit aussi elle-même les adresses des offres. Payant à l'usage chez le fournisseur choisi, quelques centimes par candidature."),
      radio('manuel', 'Sans clé (copier-coller)', "Gratuit : l'application prépare la demande, tu la colles dans ChatGPT ou Claude, puis tu recolles la réponse.")));
    if (R.mode === 'api') {
      const selF = h('select', { id: 'fournisseur' });
      Object.keys(AI.FOURNISSEURS).forEach(k => selF.appendChild(h('option', { value: k }, AI.FOURNISSEURS[k].nom)));
      selF.value = AI.fournisseur(R);
      selF.onchange = () => { R.fournisseur = selF.value; R.autreModele = ''; sauver(true); rendre(); };
      main.appendChild(carte(['Quelle IA utiliser ?', "Le service d'IA qui rédige. Chacun a sa propre clé et son propre tarif. Claude est le seul qui sait aussi ouvrir lui-même les liens des offres sur le web."], h('label', { class: 'champ large', for: 'fournisseur' }, h('span', null, 'Fournisseur'), selF),
        h('p', { class: 'petit' }, "Claude est le plus complet : il lit aussi les liens des offres et cherche des offres sur le web. Avec les autres IA, l'application lit les offres elle-même dans le logiciel pour ordinateur ; sur la version web, colle le texte de l'annonce.")));
    }
    if (R.mode === 'api' && AI.fournisseur(R) !== 'claude') {
      const F = AI.FOURNISSEURS[AI.fournisseur(R)];
      const cleA = h('input', { type: 'password', id: 'cle-autre', autocomplete: 'off', placeholder: 'Ta clé API' });
      cleA.value = R.autreCle || '';
      cleA.oninput = () => { R.autreCle = cleA.value.trim(); sauver(); };
      const etatA = h('span', { class: 'petit', id: 'etat-autre' });
      const selM = h('select', { id: 'modele-autre' });
      const remplir = (ids) => { selM.textContent = ''; (ids.length ? ids : [R.autreModele || '']).forEach(id => selM.appendChild(h('option', { value: id }, id || '(choisi automatiquement)'))); selM.value = R.autreModele || ''; };
      remplir(R.autreModele ? [R.autreModele] : []);
      selM.onchange = () => { R.autreModele = selM.value; sauver(true); };
      main.appendChild(carte('Clé API ' + F.nom,
        F.console ? h('ol', { class: 'etapes' }, h('li', null, 'Crée une clé sur ', h('a', { href: F.console, target: '_blank', rel: 'noopener' }, F.console.replace(/^https:\/\//, '')), ' (avec un petit crédit si le fournisseur le demande).'), h('li', null, 'Colle-la ici, puis « Charger la liste des modèles ».')) : h('div', null, h('p', { class: 'petit' }, "Pour brancher ton IA à toi : elle doit accepter les requêtes au format OpenAI (adresses …/v1/models et …/v1/chat/completions). C'est le cas d'Ollama, LM Studio, vLLM, LocalAI, OpenRouter et de la plupart des serveurs d'IA."),
          h('ul', { class: 'etapes' }, h('li', null, 'Sur ton ordinateur (logiciel) : par exemple http://localhost:11434/v1 pour Ollama, http://localhost:1234/v1 pour LM Studio.'), h('li', null, "En ligne : l'adresse https://…/v1 de ton service."), h('li', null, 'Clé : seulement si ton IA en demande une.'))),
        AI.fournisseur(R) === 'autre' ? champ("Adresse de ton IA (URL de base)", R, 'autreBase', { id: 'base-autre', large: true, placeholder: 'http://localhost:11434/v1 ou https://…/v1' }) : null,
        h('div', { class: 'ligne' }, h('label', { class: 'champ large', for: 'cle-autre' }, h('span', { class: 'titre-champ' }, AI.fournisseur(R) === 'autre' ? 'Clé (facultative)' : 'Ta clé', boutonColler(cleA)), cleA),
          bouton('Charger la liste des modèles', async () => {
            etatA.textContent = 'Chargement…';
            try { const ids = await AI.listerModeles(R); if (!R.autreModele) R.autreModele = AI.modeleParDefaut(AI.fournisseur(R), ids); sauver(true); remplir(ids); etatA.textContent = '✓ ' + ids.length + ' modèles. Choisi : ' + R.autreModele; }
            catch (e) { etatA.textContent = e.message; }
          }, { id: 'charger-modeles' }),
          bouton('Tester', async () => { etatA.textContent = 'Test en cours…'; try { await AI.testerCle(R); sauver(true); etatA.textContent = '✓ Fonctionne (modèle ' + R.autreModele + ').'; } catch (e) { etatA.textContent = e.message; } }, { id: 'tester-autre' }), etatA),
        h('label', { class: 'champ large', for: 'modele-autre' }, h('span', null, 'Modèle'), selM),
        h('p', { class: 'petit' }, "La clé reste uniquement sur cet appareil. Coût : selon le tarif du fournisseur (non estimé ici).")));
    }
    if (R.mode === 'api' && AI.fournisseur(R) === 'claude') {
      const cle = h('input', { type: 'password', id: 'cle-api', autocomplete: 'off', placeholder: 'sk-ant-…' });
      cle.value = R.cleApi;
      cle.oninput = () => { R.cleApi = cle.value.trim(); sauver(); };
      const voir = bouton('Afficher', () => { cle.type = cle.type === 'password' ? 'text' : 'password'; });
      const etatTest = h('span', { class: 'petit', id: 'etat-test' });
      const sel = h('select', { id: 'modele' });
      Core.MODELES.forEach(m => sel.appendChild(h('option', { value: m.id }, m.nom + ' — environ ' + Core.estimerCout(m.id, 100).toFixed(2).replace('.', ',') + ' $ pour 100 candidatures')));
      sel.value = R.modele;
      sel.onchange = () => { R.modele = sel.value; sauver(true); };
      main.appendChild(carte(['Clé API Claude', "Une clé API est un code secret qui permet à l'application d'utiliser Claude avec ton compte. Elle reste sur cet appareil et n'est jamais dans les sauvegardes. Le crédit ajouté sur la console est consommé à chaque candidature (quelques centimes)."],
        h('ol', { class: 'etapes' },
          h('li', null, 'Va sur ', h('a', { href: 'https://console.anthropic.com', target: '_blank', rel: 'noopener' }, 'console.anthropic.com'), ' et crée un compte.'),
          h('li', null, 'Dans « Billing », ajoute un petit crédit (par exemple 5 $).'),
          h('li', null, 'Dans « API Keys », crée une clé, copie-la et colle-la ici.')),
        h('div', { class: 'ligne' }, h('label', { class: 'champ large', for: 'cle-api' }, h('span', null, 'Ta clé'), cle), voir,
          bouton('Tester la clé', async () => { etatTest.textContent = 'Test en cours…'; try { await AI.testerCle(R); etatTest.textContent = '✓ La clé fonctionne.'; } catch (e) { etatTest.textContent = e.message; } }, { id: 'tester-cle' }), etatTest),
        h('p', { class: 'petit' }, "La clé reste uniquement dans ce navigateur, sur cet ordinateur. Ne la donne à personne et ne l'envoie jamais par message."),
        h('label', { class: 'champ large', for: 'modele' }, etiquette('Modèle (estimation, pas une mesure)', "Opus : meilleure qualité, plus cher. Sonnet : très bon et moins cher. Le coût affiché est une estimation pour 100 candidatures."), sel)));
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
    const etatAz = h('span', { class: 'petit', id: 'etat-adzuna' }), etatFt = h('span', { class: 'petit', id: 'etat-ft' });
    const tester = (source, el) => async () => { el.textContent = 'Test en cours…'; try { const n = await root.CESources.tester(source, R); el.textContent = '✓ Fonctionne (' + n + ' offres de test).'; } catch (e) { el.textContent = e.message; } };
    main.appendChild(carte(["Sources officielles d'offres (pour « Nouvelles offres »)", "Des accès officiels aux offres d'emploi, en plus de la lecture des sites. Ils sont plus fiables (pas de blocage) mais demandent un compte gratuit chez Adzuna ou France Travail."],
      h('p', { class: 'petit' }, "Facultatif. Ces identifiants restent sur cet appareil, ne sont jamais dans les sauvegardes ni sur GitHub." + (root.CEDesktop ? '' : " Dans la version web, le navigateur peut bloquer ces sources : elles fonctionnent à coup sûr dans le logiciel.")),
      h('h3', null, 'Adzuna (gratuit, limité)'),
      h('ol', { class: 'etapes' }, h('li', null, 'Crée un compte sur ', h('a', { href: 'https://developer.adzuna.com/signup', target: '_blank', rel: 'noopener' }, 'developer.adzuna.com'), '.'), h('li', null, 'Dans ton tableau de bord, copie « Application ID » et « Application Key ».')),
      h('div', { class: 'grille' }, champ('Application ID', R, 'adzunaId', { id: 'adzuna-id' }), champ('Application Key', R, 'adzunaCle', { type: 'password', id: 'adzuna-cle' })),
      h('div', { class: 'ligne' }, bouton('Tester Adzuna', tester('api-adzuna', etatAz)), etatAz),
      h('h3', null, "France Travail (API « Offres d'emploi »)"),
      h('ol', { class: 'etapes' },
        h('li', null, 'Crée un compte sur ', h('a', { href: 'https://francetravail.io', target: '_blank', rel: 'noopener' }, 'francetravail.io'), ' et crée une application.'),
        h('li', null, "Demande l'accès à l'API « Offres d'emploi » (d'après des informations récentes, l'accès se fait sur demande)."),
        h('li', null, "Une fois l'accès accordé, copie l'identifiant client et la clé secrète ici.")),
      h('div', { class: 'grille' }, champ('Identifiant client', R, 'ftId', { id: 'ft-id' }), champ('Clé secrète', R, 'ftSecret', { type: 'password', id: 'ft-secret' })),
      h('div', { class: 'ligne' }, bouton('Tester France Travail', tester('api-francetravail', etatFt)), etatFt)));
    const themeSel = h('select', { id: 'theme' });
    [['clair', 'Clair'], ['sombre', 'Sombre'], ['auto', 'Automatique (comme l\'ordinateur)']].forEach(([v, t]) => themeSel.appendChild(h('option', { value: v }, t)));
    themeSel.value = R.theme || 'clair';
    themeSel.onchange = () => { R.theme = themeSel.value; sauver(true); rendre(); };
    main.appendChild(carte('Apparence', h('label', { class: 'champ', for: 'theme' }, h('span', null, 'Thème'), themeSel)));
    main.appendChild(carte('Lettre et CV', h('div', { class: 'grille' },
      h('label', { class: 'champ', for: 'ton' }, etiquette('Ton de la lettre', "Le style d'écriture demandé à l'IA pour toutes tes lettres. Tu peux toujours retoucher chaque lettre ensuite."), ton),
      h('label', { class: 'champ', for: 'longueur' }, h('span', null, 'Longueur de la lettre'), longueur),
      h('label', { class: 'champ', for: 'couleur' }, h('span', null, 'Couleur du CV'), couleur),
      h('label', { class: 'champ', for: 'delai-relance' }, etiquette('Relance après (jours)', "Après l'envoi d'une candidature, le Suivi te rappelle de relancer l'employeur au bout de ce nombre de jours, s'il n'a pas répondu."), delai))));

    // Mes adresses mail (pour « Contacter par mail »)
    R.mails = R.mails || [];
    const zAdresse = h('input', { id: 'mail-nouvelle', type: 'email', placeholder: 'ton.adresse@exemple.fr', autocomplete: 'email' });
    const selClient = h('select', { id: 'mail-nouveau-client' });
    const mac = root.CEDesktop && root.CEDesktop.plateforme === 'darwin';
    Core.CLIENTS_MAIL.filter(x => !x.mac || mac).forEach(x => selClient.appendChild(h('option', { value: x.id }, x.nom + (x.pj && mac ? ' — pièces jointes automatiques' : ''))));
    zAdresse.oninput = () => { selClient.value = Core.clientConseille(zAdresse.value, mac ? 'darwin' : ''); };
    selClient.value = mac ? 'apple-mail' : 'defaut';
    const ajouterMail = () => {
      const l = Core.normaliserMails([{ adresse: zAdresse.value, client: selClient.value }]);
      if (!l.length) { notifier('Adresse mail invalide.', 'erreur'); return; }
      if (R.mails.some(m => m.adresse === l[0].adresse)) { notifier('Cette adresse est déjà enregistrée.', 'erreur'); return; }
      R.mails.push(l[0]);
      if (!R.mailParDefaut) R.mailParDefaut = l[0].id;
      sauver(true); rendre(); notifier('Adresse ajoutée : ' + l[0].adresse, 'ok');
    };
    zAdresse.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ajouterMail(); } });
    // Dossier où sont rangés les dossiers de candidature (logiciel)
    if (root.CEDesktop && root.CEDesktop.choisirDossier) {
      const cheminAff = h('code', { id: 'dossier-candidatures', class: 'chemin' }, R.dossierCandidatures || '…');
      if (!R.dossierCandidatures && root.CEDesktop.dossierDefaut) root.CEDesktop.dossierDefaut().then(c => { cheminAff.textContent = c + ' (par défaut)'; }).catch(() => {});
      main.appendChild(carte(['Mes dossiers de candidature', "Quand tu cliques « 📁 Tout dans un dossier » sur une candidature, un dossier à son nom (entreprise, poste, date) est créé ici, avec le CV et la lettre en PDF et en Word et le texte de l'annonce."],
        h('p', null, 'Dossiers rangés dans : ', cheminAff),
        h('div', { class: 'ligne' },
          bouton('Choisir un autre dossier…', async () => { const c = await root.CEDesktop.choisirDossier(); if (c) { R.dossierCandidatures = c; sauver(true); rendre(); notifier('Les dossiers de candidature seront rangés dans : ' + c, 'ok'); } }, { id: 'dossier-choisir' }),
          R.dossierCandidatures ? bouton('Revenir au dossier par défaut', () => { R.dossierCandidatures = ''; sauver(true); rendre(); }, { classe: 'petit-btn' }) : null)));
    }
    main.appendChild(carte(['Mes adresses mail', "Les adresses avec lesquelles tu écris aux employeurs. Pour chacune, choisis où le mail s'ouvre : l'application Mail ou Outlook du Mac (le CV et la lettre sont alors joints automatiquement), Gmail / Outlook.com / Yahoo dans le navigateur, ou l'application mail par défaut. L'application ne se connecte pas à ta boîte mail et ne connaît pas ton mot de passe : elle prépare le message, c'est toi qui l'envoies."],
      R.mails.length ? h('ul', { class: 'liste-sites', id: 'liste-mails' }, R.mails.map((m, i) => {
        const sel = h('select', { 'aria-label': 'Messagerie pour ' + m.adresse, id: 'mail-client-' + i });
        Core.CLIENTS_MAIL.filter(x => !x.mac || mac || x.id === m.client).forEach(x => sel.appendChild(h('option', { value: x.id }, x.nom)));
        sel.value = m.client;
        sel.onchange = () => { m.client = sel.value; sauver(true); };
        const sig = h('textarea', { rows: 2, placeholder: 'Signature (facultatif) — sinon : ton nom, téléphone et e-mail du profil', 'aria-label': 'Signature pour ' + m.adresse });
        sig.value = m.signature || '';
        sig.oninput = () => { m.signature = sig.value.slice(0, 500); sauver(); };
        return h('li', null,
          h('div', { class: 'cand-info' }, h('b', null, m.adresse, R.mailParDefaut === m.id ? h('span', { class: 'petit' }, ' — par défaut') : null), h('div', { class: 'ligne' }, sel, R.mailParDefaut !== m.id ? bouton('Par défaut', () => { R.mailParDefaut = m.id; sauver(true); rendre(); }, { classe: 'petit-btn' }) : null), sig),
          croix(() => supprimer('Adresse « ' + m.adresse + ' »', () => { R.mails.splice(i, 1); if (R.mailParDefaut === m.id) R.mailParDefaut = R.mails[0] ? R.mails[0].id : ''; }), 'Retirer cette adresse'));
      })) : h('p', { class: 'vide' }, 'Aucune adresse enregistrée.'),
      h('div', { class: 'ligne ajout-site' },
        h('label', { class: 'champ large', for: 'mail-nouvelle' }, h('span', null, 'Ajouter une adresse'), zAdresse),
        h('label', { class: 'champ', for: 'mail-nouveau-client' }, h('span', null, "S'ouvre dans"), selClient),
        bouton('+ Ajouter', ajouterMail, { classe: 'principal', id: 'mail-ajouter' }))));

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
        data.reglages.cleApi = D.reglages.cleApi; // les clés ne sont jamais dans les sauvegardes
        data.reglages.adzunaCle = D.reglages.adzunaCle; data.reglages.ftSecret = D.reglages.ftSecret; data.reglages.autreCle = D.reglages.autreCle;
        data.veille = V.migrerVeille(data.veille);
        D = data; sauver(true); notifier('Sauvegarde restaurée.', 'ok'); rendre();
      } catch (e) { notifier("Ce fichier n'est pas une sauvegarde valide.", 'erreur'); }
    };
    main.appendChild(carte(['Sauvegarde', "Tes données (profil, candidatures, recherches) sont enregistrées sur cet appareil uniquement. La sauvegarde est un fichier à garder ou à ouvrir sur un autre appareil. Elle ne contient jamais tes clés API."],
      h('p', { class: 'petit' }, "Tes données sont dans ce navigateur. Exporte régulièrement une sauvegarde (elle ne contient pas ta clé API), par exemple avant de vider l'historique ou de changer d'ordinateur."),
      h('div', { class: 'ligne' },
        bouton('Exporter mes données', () => { const copie = JSON.parse(JSON.stringify(D)); copie.reglages.cleApi = ''; copie.reglages.adzunaCle = ''; copie.reglages.ftSecret = ''; copie.reglages.autreCle = ''; Docs.telecharger(new Blob([JSON.stringify(copie, null, 2)], { type: 'application/json' }), 'candidature-express-sauvegarde-' + Core.todayISO() + '.json'); }, { id: 'export-json' }),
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

  if (root.matchMedia) { try { root.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if ((D.reglages.theme || 'clair') === 'auto') rendre(); }); } catch (e) { /* ancien Safari */ } }
  root.CEApp = { rendre, donnees: () => D };
  // Langue : chargée avant le premier affichage. Changer de langue ne touche à aucune donnée.
  async function appliquerLangue(l) {
    if (!root.CEI18n) return;
    if (l && l !== 'fr') { try { await root.CELibs.charger('langue-' + l); } catch (e) { l = 'fr'; setTimeout(() => notifier('Langue indisponible pour le moment (connexion ?). Affichage en français ; réessaie plus tard dans Réglages.', 'erreur'), 300); } }
    root.CEI18n.choisir(l || 'fr');
  }
  async function demarrer() {
    // Français par défaut (offres d'emploi en France) ; l'anglais et l'espagnol se choisissent dans Réglages.
    try { await appliquerLangue(D.reglages.langue); } catch (e) { /* reste en français */ }
    rendre();
  }
  root.CEApp.changerLangue = async (l) => {
    D.reglages.langue = l; sauver(true);
    ['btn-assistant', 'panneau-assistant'].forEach(id => { const el = document.getElementById(id); if (el) el.remove(); });
    const zn = document.getElementById('notifs'); if (zn) zn.textContent = '';
    await appliquerLangue(l); rendre();
    if (root.CEI18n) root.CEI18n.manquants.clear(); // textes de l'ancien écran, déjà remplacés
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer); else demarrer();
})(this);
