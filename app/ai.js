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
        try { await navigator.clipboard.writeText(prompt); etat.textContent = 'Demande copiée. Colle-la dans ChatGPT ou Claude.'; }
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
    if (reglages.mode === 'manuel') return fenetreManuelle(prompt, options.titre);
    var texte = await appelerClaude(reglages, prompt, schema, options);
    return Core.parseJSONLenient(texte);
  }

  async function testerCle(reglages) {
    var t = await appelerClaude(reglages, 'Réponds uniquement par le mot OK.', null, { maxTokens: 2000 });
    return t;
  }

  // ---------- Lecture des fichiers CV ----------
  async function lireFichier(fichier) {
    var nom = (fichier.name || '').toLowerCase();
    var buf = await fichier.arrayBuffer();
    if (nom.endsWith('.pdf')) {
      var pdfjs = root.pdfjsLib;
      if (!pdfjs) throw new Error('Le lecteur PDF est introuvable (dossier app/vendor).');
      // Le « worker » est déjà chargé dans la page (pdf.worker.min.js) : pas besoin de fichier séparé.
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
      if (texte.length < 30) throw new Error("Ce PDF ne contient pas de texte lisible (c'est sans doute une image scannée). Essaie la version Word, ou remplis le profil à la main.");
      return texte;
    }
    if (nom.endsWith('.docx')) {
      if (!root.mammoth) throw new Error('Le lecteur Word est introuvable (dossier app/vendor).');
      var r = await root.mammoth.extractRawText({ arrayBuffer: buf });
      var t = String(r.value || '').replace(/\n{3,}/g, '\n\n').trim();
      if (t.length < 30) throw new Error('Ce fichier Word semble vide.');
      return t;
    }
    if (nom.endsWith('.doc')) throw new Error("Ancien format Word (.doc) non pris en charge : ouvre-le dans Word ou Pages et enregistre-le en .docx ou PDF.");
    if (nom.endsWith('.txt')) return new TextDecoder().decode(buf);
    throw new Error('Format non pris en charge. Utilise un fichier PDF, Word (.docx) ou texte (.txt).');
  }

  root.CEAI = { tache: tache, testerCle: testerCle, lireFichier: lireFichier, messageErreurApi: messageErreurApi };
})(this);
