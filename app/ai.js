/*
 * Candidature Express — échanges avec l'IA et lecture des fichiers.
 * Mode « api » : appel direct à l'API Claude avec la clé de la personne.
 * Mode « manuel » : la demande est copiée dans ChatGPT ou Claude, la réponse est recollée ici.
 */
(function (root) {
  'use strict';
  var Core = root.CECore;

  function messageErreurApi(e) {
    var s = e && e.status;
    var msg = String((e && e.message) || '');
    if (s === 401) return 'Clé API refusée. Vérifie-la dans Réglages (elle commence par « sk-ant- »).';
    if (s === 403) return "Accès refusé par l'API pour cette clé.";
    if (/credit balance|billing|crédit/i.test(msg)) return "Crédit API épuisé. Ajoute du crédit sur console.anthropic.com (Billing).";
    if (s === 429) return 'Trop de demandes à la suite. Attends une minute puis réessaie.';
    if (s === 529 || s >= 500) return "Le service Claude est surchargé ou indisponible. Réessaie dans quelques minutes.";
    if (s === 404) return "Modèle introuvable pour cette clé. Choisis un autre modèle dans Réglages.";
    if (!s && /fetch|network|connection|Failed/i.test(msg)) return "Pas de connexion à Internet (ou l'API est inaccessible).";
    return 'Erreur de l\'API' + (s ? ' (' + s + ')' : '') + ' : ' + msg.slice(0, 200);
  }

  function texteDe(message) {
    return (message.content || []).filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n');
  }

  // Appel à Claude. Les erreurs remontent avec un message en français.
  async function appelerClaude(reglages, prompt, schema, options) {
    options = options || {};
    if (!root.Anthropic) throw new Error("Le module Claude n'a pas pu être chargé (dossier app/vendor manquant ?).");
    var cle = String(reglages.cleApi || '').trim();
    if (!cle) throw new Error('Ajoute ta clé API dans Réglages, ou passe en mode « sans clé ».');
    var client = new root.Anthropic({ apiKey: cle, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 10 * 60 * 1000 });
    var modele = reglages.modele || 'claude-opus-5-5';
    var avecSecours = modele === 'claude-opus-5-5' || modele === 'claude-sonnet-5-5';
    var messages = [{ role: 'user', content: prompt }];

    function params(complet) {
      var p = { model: modele, max_tokens: options.maxTokens || 16000, messages: messages, output_config: { effort: 'medium' } };
      if (options.lireUrl) {
        var recherche = { type: 'web_search_20260209', name: 'web_search', max_uses: options.domaines ? 6 : 3 };
        if (options.domaines && options.domaines.length) recherche.allowed_domains = options.domaines;
        p.tools = [{ type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 4 }, recherche];
      }
      if (complet) {
        if (schema) p.output_config.format = { type: 'json_schema', schema: schema };
        if (avecSecours) { p.betas = ['server-side-fallback-2026-07-01']; p.fallbacks = 'default'; }
      }
      return p;
    }

    var complet = true;
    for (var tour = 0; tour < 5; tour++) {
      var rep;
      try {
        rep = await client.beta.messages.create(params(complet));
      } catch (e) {
        // Si une option avancée est refusée (400), on réessaie une fois en version simple.
        if (complet && e && e.status === 400 && !/credit balance|billing/i.test(String(e.message))) {
          complet = false;
          tour--;
          continue;
        }
        throw new Error(messageErreurApi(e));
      }
      if (rep.stop_reason === 'pause_turn') {
        messages = messages.concat([{ role: 'assistant', content: rep.content }]);
        continue;
      }
      if (rep.stop_reason === 'refusal') throw new Error("Claude a refusé cette demande. Vérifie le texte de l'offre ou reformule.");
      if (rep.stop_reason === 'max_tokens') throw new Error('La réponse a été coupée (trop longue). Réessaie ou raccourcis le texte de l\'offre.');
      return texteDe(rep);
    }
    throw new Error("La lecture de l'offre a pris trop de temps. Colle le texte de l'annonce et réessaie.");
  }

  // ---------- Mode sans clé : fenêtre copier / coller ----------
  function fenetreManuelle(prompt, titre) {
    return new Promise(function (resolve, reject) {
      var h = root.CEDom.h;
      var zoneReponse = h('textarea', { id: 'manuel-reponse', rows: 8, placeholder: 'Colle ici toute la réponse de ChatGPT ou Claude…' });
      var zonePrompt = h('textarea', { id: 'manuel-prompt', rows: 6, readonly: true });
      zonePrompt.value = prompt;
      var etat = h('p', { class: 'petit' });
      var btnCopier = h('button', { type: 'button', class: 'btn' }, 'Copier la demande');
      btnCopier.onclick = async function () {
        try { if (root.CEDesktop && root.CEDesktop.copier) await root.CEDesktop.copier(prompt); else await navigator.clipboard.writeText(prompt); etat.textContent = 'Demande copiée. Colle-la dans ChatGPT ou Claude.'; }
        catch (e) { zonePrompt.focus(); zonePrompt.select(); etat.textContent = 'Copie automatique impossible : le texte est sélectionné, fais Cmd+C.'; }
      };
      var fond = h('div', { class: 'modal-fond' });
      var fermer = function () { fond.remove(); };
      var btnValider = h('button', { type: 'button', class: 'btn principal', id: 'manuel-valider' }, 'Valider la réponse');
      btnValider.onclick = function () {
        try { var data = Core.parseJSONLenient(zoneReponse.value); fermer(); resolve(data); }
        catch (e) { etat.textContent = e.message; }
      };
      var btnAnnuler = h('button', { type: 'button', class: 'btn' }, 'Annuler');
      btnAnnuler.onclick = function () { fermer(); reject(new Error('Annulé.')); };
      fond.appendChild(h('div', { class: 'modal', role: 'dialog' },
        h('h2', null, titre || 'Mode sans clé'),
        h('ol', { class: 'etapes' },
          h('li', null, 'Copie la demande ci-dessous.'),
          h('li', null, 'Ouvre ', h('a', { href: 'https://chatgpt.com', target: '_blank', rel: 'noopener' }, 'chatgpt.com'), ' ou ', h('a', { href: 'https://claude.ai', target: '_blank', rel: 'noopener' }, 'claude.ai'), ', colle la demande et envoie-la.'),
          h('li', null, 'Copie toute la réponse et colle-la dans la deuxième case.')),
        zonePrompt, h('div', { class: 'ligne' }, btnCopier),
        zoneReponse, etat,
        h('div', { class: 'ligne' }, btnValider, btnAnnuler)));
      document.body.appendChild(fond);
    });
  }

  // Exécute une tâche IA selon le mode choisi, renvoie l'objet JSON.
  async function tache(reglages, prompt, schema, options) {
    options = options || {};
    if (reglages.mode === 'manuel') return fenetreManuelle(Array.isArray(prompt) ? prompt.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('\n') : prompt, options.titre);
    var texte = await appelerClaude(reglages, prompt, schema, options);
    return Core.parseJSONLenient(texte);
  }

  async function testerCle(reglages) {
    var t = await appelerClaude(reglages, 'Réponds uniquement par le mot OK.', null, { maxTokens: 2000 });
    return t;
  }

  // ---------- Lecture des fichiers CV (texte, PDF, Word, photos) ----------
  // Renvoie { texte, images: [{ media_type, data (base64) }], source }.
  function estImage(nom, type) { return /\.(jpe?g|png|webp|gif|bmp)$/i.test(nom) || /^image\//.test(type || ''); }

  function chargerImage(src) {
    return new Promise(function (ok, ko) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ko(new Error("Image illisible (format non pris en charge : utilise JPG ou PNG ; pour une photo d'iPhone en HEIC, fais une capture d'écran).")); }; i.src = src; });
  }
  // Image redimensionnée (2000 px max) en JPEG base64.
  async function imageEnJpeg(source, max) {
    max = max || 2000;
    var url = typeof source === 'string' ? source : URL.createObjectURL(source);
    try {
      var img = await chargerImage(url);
      var r = Math.min(1, max / Math.max(img.width, img.height));
      var c = document.createElement('canvas');
      c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      var g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      return { media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.9).split(',')[1], canvas: c };
    } finally { if (typeof source !== 'string') URL.revokeObjectURL(url); }
  }

  async function pagesPdfEnImages(doc, n) {
    var images = [];
    for (var i = 1; i <= Math.min(doc.numPages, n || 3); i++) {
      var page = await doc.getPage(i);
      var vue = page.getViewport({ scale: 2 });
      var c = document.createElement('canvas');
      c.width = Math.round(vue.width); c.height = Math.round(vue.height);
      var g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: g, viewport: vue }).promise;
      images.push({ media_type: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.9).split(',')[1], canvas: c });
    }
    return images;
  }

  async function lireUnFichier(fichier) {
    var nom = (fichier.name || '').toLowerCase();
    if (estImage(nom, fichier.type)) return { texte: '', images: [await imageEnJpeg(fichier)], source: 'photo' };
    var buf = await fichier.arrayBuffer();
    if (nom.endsWith('.pdf')) {
      var pdfjs = root.pdfjsLib;
      if (!pdfjs) throw new Error('Le lecteur PDF est introuvable (dossier app/vendor).');
      var doc = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
      var pages = [];
      for (var i = 1; i <= Math.min(doc.numPages, 10); i++) {
        var page = await doc.getPage(i);
        var c = await page.getTextContent();
        var ligne = '', lignes = [], dernierY = null;
        c.items.forEach(function (it) {
          var y = it.transform ? Math.round(it.transform[5]) : null;
          if (dernierY !== null && y !== null && Math.abs(y - dernierY) > 2) { lignes.push(ligne); ligne = ''; }
          ligne += (ligne && !/\s$/.test(ligne) ? ' ' : '') + it.str;
          dernierY = y;
          if (it.hasEOL) { lignes.push(ligne); ligne = ''; dernierY = null; }
        });
        if (ligne) lignes.push(ligne);
        pages.push(lignes.map(function (l) { return l.replace(/\s+/g, ' ').trim(); }).filter(Boolean).join('\n'));
      }
      var texte = pages.join('\n\n').trim();
      if (texte.length >= 80) return { texte: texte, images: [], source: 'pdf' };
      // PDF scanné (image) : on transforme les pages en images à reconnaître.
      return { texte: '', images: await pagesPdfEnImages(doc, 3), source: 'pdf-scanne' };
    }
    if (nom.endsWith('.docx')) {
      if (!root.mammoth) throw new Error('Le lecteur Word est introuvable (dossier app/vendor).');
      var r = await root.mammoth.extractRawText({ arrayBuffer: buf });
      var t = String(r.value || '').replace(/\n{3,}/g, '\n\n').trim();
      if (t.length < 30) throw new Error('Ce fichier Word semble vide.');
      return { texte: t, images: [], source: 'word' };
    }
    if (nom.endsWith('.doc')) throw new Error("Ancien format Word (.doc) non pris en charge : ouvre-le dans Word ou Pages et enregistre-le en .docx ou PDF.");
    if (/\.(heic|heif)$/.test(nom)) throw new Error("Photo iPhone au format HEIC : ouvre-la et fais une capture d'écran, ou exporte-la en JPG.");
    if (nom.endsWith('.txt')) return { texte: new TextDecoder().decode(buf), images: [], source: 'texte' };
    throw new Error('Format non pris en charge. Utilise un PDF, un Word (.docx), une photo (JPG, PNG) ou un texte (.txt).');
  }

  // Plusieurs fichiers possibles (ex. 2 photos pour un CV de 2 pages).
  async function lireFichiers(fichiers) {
    var res = { texte: '', images: [], sources: [] };
    for (var i = 0; i < fichiers.length && i < 6; i++) {
      var r = await lireUnFichier(fichiers[i]);
      if (r.texte) res.texte += (res.texte ? '\n\n' : '') + r.texte;
      res.images = res.images.concat(r.images);
      res.sources.push(r.source);
    }
    res.images = res.images.slice(0, 6);
    return res;
  }
  async function lireFichier(fichier) { var r = await lireFichiers([fichier]); return r.texte; }

  // ---------- Reconnaissance de texte (OCR) sur l'appareil, sans Internet ----------
  var ocrWorker = null;
  function dossierOcr() {
    var s = document.querySelector('script[src*="vendor/ocr/tesseract.min.js"]');
    return s ? s.src.replace(/tesseract\.min\.js.*$/, '') : 'app/vendor/ocr/';
  }
  async function reconnaitreTexte(images, progression) {
    if (!root.Tesseract) throw new Error('Le module de reconnaissance de texte est introuvable (app/vendor/ocr).');
    var dossier = dossierOcr();
    if (!ocrWorker) {
      ocrWorker = await root.Tesseract.createWorker('fra', 1, {
        workerPath: dossier + 'worker.min.js', corePath: dossier, langPath: dossier, gzip: true, cacheMethod: 'none',
        logger: function (m) { if (progression && m && m.status === 'recognizing text') progression(m.progress); }
      });
    }
    var textes = [];
    for (var i = 0; i < images.length; i++) {
      var r = await ocrWorker.recognize(images[i].canvas || 'data:' + images[i].media_type + ';base64,' + images[i].data);
      textes.push(String(r.data && r.data.text || '').trim());
    }
    return textes.join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // Analyse complète d'un CV : texte ou images → profil (JSON).
  // Avec la clé : Claude lit directement les images. Sans clé : reconnaissance sur l'appareil puis copier-coller.
  async function analyserCV(reglages, lu, etapes) {
    etapes = etapes || function () {};
    var Core = root.CECore;
    if (lu.images.length && reglages.mode === 'api') {
      etapes("Lecture de ton CV par l'IA (photo ou scan)… environ 30 secondes");
      var contenu = lu.images.map(function (im) { return { type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } }; });
      contenu.push({ type: 'text', text: Core.buildImportPrompt((lu.texte ? lu.texte + '\n\n' : '') + "[Le CV est dans la ou les images ci-dessus : lis tout ce qui est écrit, y compris les colonnes et les encadrés.]") });
      return tache(reglages, contenu, Core.SCHEMA_IMPORT, { titre: 'Analyser mon CV', maxTokens: 16000 });
    }
    var texte = lu.texte;
    if (lu.images.length) {
      etapes('Reconnaissance du texte sur la photo… (30 secondes à 1 minute)');
      var lu2 = await reconnaitreTexte(lu.images, function (p) { etapes('Reconnaissance du texte sur la photo… ' + Math.round(p * 100) + ' %'); });
      if (lu2.length < 40) throw new Error("Le texte de la photo n'a pas pu être lu. Prends une photo plus nette, bien droite et bien éclairée, ou utilise le PDF / Word.");
      texte = (texte ? texte + '\n\n' : '') + lu2;
    }
    etapes('Analyse du CV… (environ 30 secondes)');
    return tache(reglages, Core.buildImportPrompt(texte), Core.SCHEMA_IMPORT, { titre: 'Analyser mon CV', maxTokens: 16000 });
  }

  root.CEAI = { tache: tache, testerCle: testerCle, lireFichier: lireFichier, lireFichiers: lireFichiers, reconnaitreTexte: reconnaitreTexte, analyserCV: analyserCV, messageErreurApi: messageErreurApi };
})(this);
