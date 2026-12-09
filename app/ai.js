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
    if (!root.Anthropic && root.CELibs) await root.CELibs.charger('claude');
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

  // ---------- Autres IA (ChatGPT, Mistral, Gemini… : interface « compatible OpenAI ») ----------
  var FOURNISSEURS = {
    claude: { nom: 'Claude (Anthropic) — recommandé', console: 'https://console.anthropic.com' },
    openai: { nom: 'ChatGPT (OpenAI)', base: 'https://api.openai.com/v1', console: 'https://platform.openai.com/api-keys', motif: /^(gpt|chat|o\d)/i },
    mistral: { nom: 'Mistral (Le Chat)', base: 'https://api.mistral.ai/v1', modele: 'mistral-large-latest', console: 'https://console.mistral.ai/api-keys', motif: /mistral-(large|medium)/i },
    gemini: { nom: 'Gemini (Google)', base: 'https://generativelanguage.googleapis.com/v1beta/openai', console: 'https://aistudio.google.com/apikey', motif: /gemini.*(pro|flash)/i },
    autre: { nom: 'Autre IA (compatible OpenAI)', base: '', console: '' }
  };
  function fournisseur(reglages) { return FOURNISSEURS[reglages.fournisseur] ? reglages.fournisseur : 'claude'; }
  function baseAutre(reglages) {
    var f = fournisseur(reglages);
    return String(f === 'autre' ? reglages.autreBase || '' : FOURNISSEURS[f].base).replace(/\/+$/, '');
  }
  async function httpIA(url, options) {
    if (root.CEDesktop && root.CEDesktop.http) {
      return root.CEDesktop.http({ url: url, method: options.method || 'GET', headers: options.headers || {}, body: options.body || '' });
    }
    var rep = await fetch(url, { method: options.method || 'GET', headers: options.headers || {}, body: options.body || undefined });
    return { status: rep.status, body: await rep.text() };
  }
  function erreurAutre(nom, status, corps) {
    var msg = ''; try { var j = JSON.parse(corps); msg = (j.error && (j.error.message || j.error)) || j.message || ''; } catch (e) { /* texte brut */ }
    if (status === 401 || status === 403) return new Error(nom + ' : clé refusée. Vérifie-la dans Réglages.');
    if (status === 429) return new Error(nom + ' : limite atteinte ou crédit épuisé. Réessaie plus tard ou vérifie ton compte.');
    if (status === 404) return new Error(nom + ' : modèle introuvable. Choisis un autre modèle dans Réglages (« Charger la liste »).');
    return new Error(nom + ' : erreur ' + status + (msg ? ' — ' + String(msg).slice(0, 160) : '') + '.');
  }
  async function listerModeles(reglages) {
    var f = fournisseur(reglages), nom = FOURNISSEURS[f].nom, base = baseAutre(reglages);
    if (!base) throw new Error("Indique l'adresse de l'API (URL de base).");
    var cleL = String(reglages.autreCle || '').trim();
    if (!cleL && f !== 'autre') throw new Error('Ajoute ta clé ' + nom + '.');
    var rep;
    try { rep = await httpIA(base + '/models', { headers: cleL ? { Authorization: 'Bearer ' + cleL } : {} }); }
    catch (e) { throw new Error(nom + ' : connexion impossible' + (root.CEDesktop ? '.' : " (le navigateur bloque peut-être l'appel : essaie le logiciel pour ordinateur).")); }
    if (rep.status >= 400) throw erreurAutre(nom, rep.status, rep.body);
    var j = {}; try { j = JSON.parse(rep.body); } catch (e) { /* vide */ }
    var ids = (j.data || j.models || []).map(function (m) { return String(m.id || m.name || '').replace(/^models\//, ''); }).filter(Boolean);
    return ids.filter(function (id) { return !/(embed|tts|whisper|audio|realtime|image|dall-e|moderation|transcribe|search|computer|ocr|guard)/i.test(id); }).sort();
  }
  function modeleParDefaut(f, ids) {
    var F = FOURNISSEURS[f];
    if (F.modele && ids.indexOf(F.modele) >= 0) return F.modele;
    var candidats = ids.filter(function (id) { return !F.motif || F.motif.test(id); }).filter(function (id) { return !/(mini|nano|lite|small|tiny|\d{4}-\d\d-\d\d|preview|exp)/i.test(id); });
    return candidats[candidats.length - 1] || ids[ids.length - 1] || F.modele || '';
  }
  // prompt : texte, ou blocs au format Claude (texte + images) convertis au format OpenAI.
  async function appelerAutre(reglages, prompt, schema, options) {
    var f = fournisseur(reglages), nom = FOURNISSEURS[f].nom.replace(/ —.*$/, ''), base = baseAutre(reglages);
    var cle = String(reglages.autreCle || '').trim();
    if (!cle && f !== 'autre') throw new Error('Ajoute ta clé ' + nom + ' dans Réglages, ou passe en mode « sans clé ».');
    if (!base) throw new Error("Indique l'adresse de ton IA dans Réglages (URL de base, ex. http://localhost:11434/v1).");
    var modele = String(reglages.autreModele || '').trim();
    if (!modele) { modele = modeleParDefaut(f, await listerModeles(reglages)); reglages.autreModele = modele; }
    if (!modele) throw new Error(nom + ' : aucun modèle disponible pour cette clé.');
    var contenu = Array.isArray(prompt) ? prompt.map(function (b) {
      return b.type === 'image' ? { type: 'image_url', image_url: { url: 'data:' + b.source.media_type + ';base64,' + b.source.data } } : { type: 'text', text: b.text };
    }) : prompt;
    var corps = { model: modele, messages: [{ role: 'user', content: contenu }] };
    if (schema) corps.response_format = { type: 'json_object' };
    var rep;
    var entetes = { 'Content-Type': 'application/json' };
    if (cle) entetes.Authorization = 'Bearer ' + cle;
    try { rep = await httpIA(base + '/chat/completions', { method: 'POST', headers: entetes, body: JSON.stringify(corps) }); }
    catch (e) { throw new Error(nom + ' : connexion impossible' + (root.CEDesktop ? '.' : " (le navigateur bloque peut-être l'appel : essaie le logiciel pour ordinateur).")); }
    if (rep.status >= 400) throw erreurAutre(nom, rep.status, rep.body);
    var j = {}; try { j = JSON.parse(rep.body); } catch (e) { throw new Error(nom + ' : réponse illisible.'); }
    var choix = j.choices && j.choices[0];
    if (choix && choix.finish_reason === 'length') throw new Error(nom + ' : réponse coupée (trop longue). Réessaie ou raccourcis le texte de l\'offre.');
    var t = choix && choix.message && choix.message.content;
    if (Array.isArray(t)) t = t.map(function (x) { return x.text || ''; }).join('');
    if (!t) throw new Error(nom + ' : réponse vide.');
    return String(t);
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
    var texte = fournisseur(reglages) === 'claude' ? await appelerClaude(reglages, prompt, schema, options) : await appelerAutre(reglages, prompt, schema, options);
    return Core.parseJSONLenient(texte);
  }

  async function testerCle(reglages) {
    if (fournisseur(reglages) !== 'claude') return appelerAutre(reglages, 'Réponds uniquement par le mot OK.', null, {});
    return appelerClaude(reglages, 'Réponds uniquement par le mot OK.', null, { maxTokens: 2000 });
  }
  function cleIA(reglages) {
    if (reglages.mode !== 'api') return false;
    var f = fournisseur(reglages);
    if (f === 'autre') return !!String(reglages.autreBase || '').trim();
    return !!String(f === 'claude' ? reglages.cleApi || '' : reglages.autreCle || '').trim();
  }
  function estClaude(reglages) { return fournisseur(reglages) === 'claude'; }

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
      if (!root.pdfjsLib && root.CELibs) await root.CELibs.charger('pdf');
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
      if (!root.mammoth && root.CELibs) await root.CELibs.charger('word');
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
    if (!root.Tesseract && root.CELibs) await root.CELibs.charger('ocr');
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

  // Annonce envoyée en capture d'écran (ou PDF / Word / texte) → texte de l'annonce.
  // Avec une IA branchée : l'IA lit les images (meilleure qualité). Sinon, ou si l'IA échoue
  // (ex. IA perso sans vision) : reconnaissance sur l'appareil, sans Internet.
  async function lireCapturesOffre(reglages, fichiers, etapes) {
    etapes = etapes || function () {};
    var Core = root.CECore;
    etapes("Lecture de la capture d'écran…");
    var lu = await lireFichiers(fichiers);
    var texte = lu.texte, viaIA = false;
    if (lu.images.length) {
      var lue = '';
      if (cleIA(reglages)) {
        etapes("Lecture de la capture par l'IA… (environ 20 secondes)");
        try {
          var contenu = lu.images.map(function (im) { return { type: 'image', source: { type: 'base64', media_type: im.media_type, data: im.data } }; });
          contenu.push({ type: 'text', text: Core.buildTranscriptionOffrePrompt(lu.images.length) });
          var r = await tache(reglages, contenu, Core.SCHEMA_TRANSCRIPTION, { titre: "Lire la capture de l'annonce", maxTokens: 8000 });
          if (r && r.estOffre === false) throw new Error(r.raison ? 'La capture ne semble pas montrer une annonce : ' + r.raison : "La capture ne semble pas montrer une annonce d'emploi.");
          lue = String(r && r.texte || '').trim();
          viaIA = true;
        } catch (e) {
          if (/ne semble pas montrer/.test(e.message || '')) throw e;
          lue = '';
        }
      }
      if (lue.length < 80) {
        etapes('Reconnaissance du texte de la capture sur ton appareil… (30 secondes à 1 minute)');
        lue = await reconnaitreTexte(lu.images, function (p) { etapes('Reconnaissance du texte de la capture… ' + Math.round(p * 100) + ' %'); });
        viaIA = false;
      }
      texte = (texte ? texte + '\n\n' : '') + lue;
    }
    texte = String(texte || '').trim();
    if (texte.length < 80) throw new Error("Le texte de la capture n'a pas pu être lu. Fais une capture plus nette (texte bien visible, sans zoom excessif), ou colle le texte de l'annonce.");
    return { texte: texte, viaIA: viaIA, nbImages: lu.images.length };
  }

  root.CEAI = { FOURNISSEURS: FOURNISSEURS, fournisseur: fournisseur, listerModeles: listerModeles, modeleParDefaut: modeleParDefaut, cleIA: cleIA, estClaude: estClaude, tache: tache, testerCle: testerCle, lireFichier: lireFichier, lireFichiers: lireFichiers, reconnaitreTexte: reconnaitreTexte, analyserCV: analyserCV, lireCapturesOffre: lireCapturesOffre, messageErreurApi: messageErreurApi };
})(this);
