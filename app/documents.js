/*
 * Candidature Express — mise en page du CV et de la lettre (aperçu A4, PDF, Word).
 */
(function (root) {
  'use strict';
  var Core = root.CECore;

  function h(tag, attrs) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.slice(0, 2) === 'on' && typeof v === 'function') el[k] = v;
      else if (k === 'value') el.value = v;
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    });
    for (var i = 2; i < arguments.length; i++) ajouter(el, arguments[i]);
    return el;
  }
  function ajouter(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { ajouter(el, x); }); return; }
    el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  root.CEDom = { h: h };

  // Titres fixes du CV et de la lettre dans la langue des documents (Réglages).
  function W(t) { return Core.motDoc ? Core.motDoc(t) : t; }
  function nomComplet(idt) { return [idt.prenom, idt.nom].filter(Boolean).join(' '); }

  // ---------- CV ----------
  // CV A4 selon le modèle de la galerie (Core.MODELES_CV) : disposition, titres, compétences,
  // police et couleur. cv.couleur / cv.police remplacent ceux du modèle s'ils sont choisis.
  function pageCV(cv, couleur) { return Core.avecLangue(cv.langue || 'fr', function () { return pageCVBrut(cv, couleur); }); }
  function pageCVBrut(cv, couleur) {
    var idt = cv.identite;
    // Modèle de la galerie + réglages personnels de l'éditeur (cv.perso), qui priment.
    var M = Object.assign({}, Core.modeleCV(cv.modele || 'classique'), Core.persoValide(cv.perso));
    couleur = cv.couleur || M.couleur || couleur || '#1f4e79';
    var police = cv.police || M.police || 'inter';
    var contact = [idt.telephone, idt.email, idt.ville || idt.adresse, idt.linkedin, idt.site].filter(Boolean);
    var infos = [idt.permis ? W('Permis ') + idt.permis.replace(/^permis\s*/i, '') : '', idt.mobilite, idt.disponibilite ? W('Disponibilité : ') + idt.disponibilite.replace(/^disponibilit[ée]\s*:?\s*/i, '') : ''].filter(Boolean);
    var parCat = function (c) { return cv.competences.filter(function (x) { return x.categorie === c; }); };
    var noms = function (l) { return l.map(function (x) { return x.nom || x; }); };
    var rendreListe = function (liste, style) {
      if (style === 'etiquettes') return h('div', { class: 'cv-etiquettes' }, noms(liste).map(function (x) { return h('span', null, x); }));
      if (style === 'ligne') return h('p', { class: 'cv-ligne-comp' }, noms(liste).join(' · '));
      return h('ul', { class: 'cv-puces' }, noms(liste).map(function (x) { return h('li', null, x); }));
    };
    var bloc = function (titre, contenu) { return contenu ? h('div', { class: 'cv-bloc' }, h('h3', null, titre), contenu) : null; };
    var blocComp = function (titre, liste) { return liste.length ? bloc(titre, rendreListe(liste, M.competences)) : null; };
    var blocListe = function (titre, liste) { return liste.length ? bloc(titre, h('ul', { class: 'cv-liste' }, liste.map(function (c) { return h('li', null, c); }))) : null; };
    var langues = cv.langues.length ? bloc(W('Langues'), h('ul', { class: 'cv-liste' }, cv.langues.map(function (l) { return h('li', null, h('b', null, l.langue), l.niveau ? ' – ' + l.niveau : ''); }))) : null;
    var interets = blocListe(W("Centres d'intérêt"), cv.interets);
    var photo = cv.photo && !M.sansPhoto ? h('img', { class: 'cv-photo', src: cv.photo, alt: '' }) : null;
    var entete = h('header', { class: 'cv-entete' }, h('h1', null, nomComplet(idt) || 'Prénom Nom'), cv.titre ? h('p', { class: 'cv-titre' }, cv.titre) : null);
    var accroche = cv.accroche ? h('p', { class: 'cv-accroche' }, cv.accroche) : null;
    var section = function (titre, contenu) { return contenu && (!Array.isArray(contenu) || contenu.length) ? h('section', { class: 'cv-section' }, h('h2', null, h('span', null, titre)), contenu) : null; };
    var sExp = cv.experiences.length ? section(W('Expériences professionnelles'), cv.experiences.map(function (e) {
      return h('div', { class: 'cv-exp' },
        h('div', { class: 'cv-exp-tete' }, h('b', null, e.poste), h('span', { class: 'cv-date' }, e.periode)),
        h('div', { class: 'cv-sous' }, [e.entreprise, e.lieu].filter(Boolean).join(' · ')),
        e.missions.length ? h('ul', { class: 'cv-puces' }, e.missions.map(function (m) { return h('li', null, m); })) : null);
    })) : null;
    var sForm = cv.formations.length ? section(W('Formation'), cv.formations.map(function (f) {
      return h('div', { class: 'cv-exp' },
        h('div', { class: 'cv-exp-tete' }, h('b', null, f.diplome), h('span', { class: 'cv-date' }, f.periode)),
        h('div', { class: 'cv-sous' }, [f.etablissement, f.lieu].filter(Boolean).join(' · ')),
        f.details ? h('div', { class: 'cv-detail' }, f.details) : null);
    })) : null;
    var sCert = cv.certifications.length ? section(M.atouts ? W('Habilitations et certifications') : W('Certifications'), h('ul', { class: 'cv-puces' }, cv.certifications.map(function (c) {
      return h('li', null, h('b', null, c.nom), [c.organisme, c.date].filter(Boolean).length ? ' – ' + [c.organisme, c.date].filter(Boolean).join(', ') : '');
    }))) : null;
    var sProj = cv.projets.length ? section(W('Projets et engagements'), cv.projets.map(function (p) {
      return h('div', { class: 'cv-exp' }, h('div', { class: 'cv-exp-tete' }, h('b', null, p.titre), h('span', { class: 'cv-date' }, p.date)), p.description ? h('div', { class: 'cv-detail' }, p.description) : null);
    })) : null;
    var parcours = M.formationDabord ? [sForm, sExp] : [sExp, sForm];
    // Compétences en rubrique (une seule colonne) : une ligne par catégorie.
    var sCompLigne = function () {
      var lignes = [[W('Savoir-faire'), parCat('technique')], [W('Logiciels'), parCat('logiciel')], [W('Qualités'), parCat('savoir-etre')]].filter(function (x) { return x[1].length; });
      var lg = cv.langues.length ? h('p', { class: 'cv-ligne-comp' }, h('b', null, W('Langues : ')), cv.langues.map(function (l) { return l.langue + (l.niveau ? ' (' + l.niveau + ')' : ''); }).join(' · ')) : null;
      if (!lignes.length && !lg) return null;
      return section(W('Compétences'), [].concat(lignes.map(function (x) {
        return M.competences === 'etiquettes' ? h('div', { class: 'cv-comp-groupe' }, h('b', null, x[0]), rendreListe(x[1], 'etiquettes')) : h('p', { class: 'cv-ligne-comp' }, h('b', null, x[0] + (Core.langueDocs && Core.langueDocs() !== 'fr' ? ': ' : ' : ')), noms(x[1]).join(' · '));
      }), [lg]).filter(Boolean));
    };
    var cote = function () {
      return h('aside', { class: 'cv-cote' },
        M.disposition.indexOf('gauche') === 0 ? photo : null,
        M.disposition.indexOf('gauche') === 0 ? bloc(W('Contact'), h('ul', { class: 'cv-liste' }, contact.map(function (c) { return h('li', null, c); }))) : null,
        M.disposition.indexOf('gauche') === 0 || M.disposition === 'bandeau-degrade' ? blocListe(W('Informations'), avecBande ? [] : infos) : null,
        blocComp(M.disposition === 'bandeau' || M.disposition === 'duo' ? W('Compétences') : W('Compétences'), parCat('technique')),
        blocComp(W('Logiciels'), parCat('logiciel')), blocComp(W('Qualités'), parCat('savoir-etre')),
        langues, M.disposition === 'duo' && cv.certifications.length ? bloc(M.atouts ? W('Habilitations') : W('Certifications'), h('ul', { class: 'cv-liste' }, cv.certifications.map(function (c) { return h('li', null, h('b', null, c.nom), [c.organisme, c.date].filter(Boolean).length ? ' – ' + [c.organisme, c.date].filter(Boolean).join(', ') : ''); }))) : null, interets);
    };
    var atouts = M.atouts ? infos.concat(cv.certifications.map(function (c) { return c.nom; })) : [];
    var bandeAtouts = atouts.length ? h('div', { class: 'cv-atouts' }, atouts.map(function (a) { return h('span', null, '✓ ' + a); })) : null;
    // La bande « atouts » existe dans les dispositions à bandeau ; ailleurs, les infos restent dans la colonne.
    var avecBande = !!bandeAtouts && (M.disposition === 'bandeau' || M.disposition === 'bandeau-degrade');
    var contenu;
    if (M.disposition === 'bandeau' || M.disposition === 'bandeau-degrade') {
      var lignesContact = M.disposition === 'bandeau-degrade' ? contact : (avecBande ? contact : contact.concat(infos));
      contenu = h('div', { class: 'page-contenu cv' },
        h('div', { class: 'cv-bandeau' }, photo, h('div', null, entete, h('div', { class: 'cv-contact-ligne' }, lignesContact.join('  ·  ')))),
        bandeAtouts,
        h('div', { class: 'cv-corps' },
          M.disposition === 'bandeau-degrade' ? cote() : null,
          h('main', { class: 'cv-principal' }, accroche, parcours, avecBande ? null : sCert, sProj),
          M.disposition === 'bandeau' ? cote() : null));
    } else if (M.disposition === 'colonne') {
      contenu = h('div', { class: 'page-contenu cv' },
        h('div', { class: 'cv-tete' }, photo, h('div', { class: 'cv-tete-texte' }, entete, h('div', { class: 'cv-contact-ligne' }, contact.join('  |  ')), infos.length ? h('div', { class: 'cv-contact-ligne' }, infos.join('  |  ')) : null)),
        bandeAtouts,
        h('main', { class: 'cv-principal' }, accroche, parcours, sCompLigne(), bandeAtouts ? null : sCert, sProj,
          cv.interets.length ? h('p', { class: 'cv-ligne-comp cv-interets' }, h('b', null, "Centres d'intérêt : "), cv.interets.join(' · ')) : null));
    } else if (M.disposition === 'duo') {
      contenu = h('div', { class: 'page-contenu cv' },
        h('div', { class: 'cv-tete-duo' }, h('div', { class: 'cv-tete-gauche' }, photo, entete), h('ul', { class: 'cv-liste cv-tete-contact' }, contact.concat(infos).map(function (c) { return h('li', null, c); }))),
        accroche ? h('div', { class: 'cv-accroche-duo' }, accroche) : null,
        h('div', { class: 'cv-corps-duo' }, h('main', { class: 'cv-principal' }, parcours, sProj), cote()));
    } else {
      // gauche, gauche-sombre
      contenu = h('div', { class: 'page-contenu cv' }, cote(), h('main', { class: 'cv-principal' }, entete, accroche, parcours, sCert, sProj));
    }
    var classes = ['page', 'modele-' + M.id, 'dispo-' + M.disposition, 'titres-' + (M.titres || 'ligne'), 'police-' + police];
    if (M.dense) classes.push('dense');
    if (M.chrono) classes.push('chrono');
    if (M.cartes) classes.push('cartes');
    if (M.centre) classes.push('centre');
    if (M.clair) classes.push('clair');
    if (M.motif) classes.push('motif-' + M.motif);
    if (M.photo) classes.push('photo-' + M.photo);
    var taille = Number(M.taille) || 1;
    return h('div', { class: classes.join(' '), style: '--couleur:' + couleur + (taille !== 1 ? ';--taille:' + taille : '') }, contenu);
  }

  // ---------- Lettre ----------
  function pageLettre(profil, cand, couleur) { return Core.avecLangue((cand.resultat || {}).langue || 'fr', function () { return pageLettreBrut(profil, cand, couleur); }); }
  function pageLettreBrut(profil, cand, couleur) {
    var idt = profil.identite;
    var r = cand.resultat || {};
    var l = r.lettre || {};
    var paragraphes = String(l.corps || '').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean);
    var ville = idt.ville || '';
    var o = cand.objectif || {}; // candidature spontanée : destinataire et adresse de l'entreprise
    var contenu = h('div', { class: 'page-contenu lettre' },
      h('div', { class: 'l-exp' }, h('b', null, nomComplet(idt)), [idt.adresse, idt.ville !== idt.adresse ? idt.ville : '', idt.telephone, idt.email].filter(Boolean).map(function (x) { return h('div', null, x); })),
      h('div', { class: 'l-dest' }, h('b', null, r.entreprise || cand.entreprise || ''),
        o.destinataire ? h('div', null, W("À l'attention de ") + o.destinataire) : null,
        o.adresse ? h('div', null, o.adresse) : (r.lieu || cand.lieu) ? h('div', null, r.lieu || cand.lieu) : null),
      h('div', { class: 'l-date' }, Core.ligneDateLettre(ville, cand.dateLettre || Core.todayISO())),
      l.objet ? h('div', { class: 'l-objet' }, h('b', null, W('Objet : ')), l.objet.replace(/^(objet|subject|re|asunto)\s*:\s*/i, '')) : null,
      h('div', { class: 'l-corps' }, paragraphes.map(function (p) { return h('p', null, p); })),
      h('div', { class: 'l-signature' }, Core.signatureActive(profil) ? h('img', { class: 'l-signature-img', src: profil.signature.image, alt: 'Signature' }) : null, h('div', null, nomComplet(idt)))
    );
    return h('div', { class: 'page', style: '--couleur:' + (couleur || '#1f4e79') }, contenu);
  }

  // Réduit la taille du texte jusqu'à ce que tout tienne sur la page. Renvoie true si ça tient.
  function ajuster(page) {
    var contenu = page.firstChild;
    var echelles = [1, 0.96, 0.92, 0.88]; // en dessous de ~8,5 pt le texte devient difficile à lire
    for (var i = 0; i < echelles.length; i++) {
      page.style.setProperty('--s', echelles[i]);
      // Jamais sous 8,5 pt (≈ 11,3 px), quelle que soit la police ou la taille choisie.
      var px = parseFloat(getComputedStyle(page).fontSize) || 12;
      if (i > 0 && px < 11.3) { page.style.setProperty('--s', echelles[i - 1]); break; }
      if (contenu.scrollHeight <= page.clientHeight + 1) { page.dataset.tient = 'oui'; return true; }
    }
    page.dataset.tient = 'non';
    return false;
  }

  // ---------- Impression / PDF ----------
  function imprimer(page, nom) {
    var zone = document.getElementById('zone-impression');
    if (root.CEDesktop) {
      // Version ordinateur : PDF A4 enregistré directement, sans fenêtre d'impression.
      zone.textContent = '';
      zone.appendChild(page);
      ajuster(page);
      document.body.classList.add('impression');
      return root.CEDesktop.enregistrerPDF(nom || 'document').finally(function () { document.body.classList.remove('impression'); zone.textContent = ''; });
    }
    zone.textContent = '';
    zone.appendChild(page);
    ajuster(page);
    document.body.classList.add('impression');
    var fin = function () { document.body.classList.remove('impression'); zone.textContent = ''; window.removeEventListener('afterprint', fin); };
    window.addEventListener('afterprint', fin);
    setTimeout(function () { window.print(); setTimeout(fin, 1000); }, 50);
  }

  // Logiciel : PDF enregistré sans boîte de dialogue dans le dossier d'envoi (pièce jointe d'un mail).
  function pdfPourEnvoi(page, nom, dossier, racine) {
    var zone = document.getElementById('zone-impression');
    zone.textContent = '';
    zone.appendChild(page);
    ajuster(page);
    document.body.classList.add('impression');
    return root.CEDesktop.pdfEnvoi(nom || 'document', dossier || '', racine || '').finally(function () { document.body.classList.remove('impression'); zone.textContent = ''; });
  }

  // Archive .zip simple (sans compression) : plusieurs fichiers en un seul téléchargement (version en ligne).
  var TABLE_CRC = null;
  function crc32(octets) {
    if (!TABLE_CRC) { TABLE_CRC = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; TABLE_CRC[n] = c >>> 0; } }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < octets.length; i++) crc = TABLE_CRC[(crc ^ octets[i]) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  // fichiers : [{ nom, octets (Uint8Array) }] ; dossier : nom du dossier dans l'archive.
  function creerZip(fichiers, dossier) {
    var enc = new TextEncoder(), morceaux = [], central = [], position = 0;
    var d = new Date(), heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), jour = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var u16 = function (v) { return [v & 255, (v >> 8) & 255]; }, u32 = function (v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; };
    fichiers.forEach(function (f) {
      var nom = enc.encode((dossier ? dossier + '/' : '') + f.nom), data = f.octets, crc = crc32(data);
      var tete = [].concat([0x50, 0x4b, 0x03, 0x04], u16(20), u16(0x0800), u16(0), u16(heure), u16(jour), u32(crc), u32(data.length), u32(data.length), u16(nom.length), u16(0));
      morceaux.push(new Uint8Array(tete), nom, data);
      central.push(new Uint8Array([].concat([0x50, 0x4b, 0x01, 0x02], u16(20), u16(20), u16(0x0800), u16(0), u16(heure), u16(jour), u32(crc), u32(data.length), u32(data.length), u16(nom.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(position))), nom);
      position += tete.length + nom.length + data.length;
    });
    var tailleCentral = central.reduce(function (t, x) { return t + x.length; }, 0);
    var fin = new Uint8Array([].concat([0x50, 0x4b, 0x05, 0x06], u16(0), u16(0), u16(fichiers.length), u16(fichiers.length), u32(tailleCentral), u32(position), u16(0)));
    return new Blob(morceaux.concat(central, [fin]), { type: 'application/zip' });
  }

  // ---------- Word (.docx) ----------
  function telecharger(blob, nom) {
    var url = URL.createObjectURL(blob);
    var a = h('a', { href: url, download: nom });
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 2000);
  }

  function photoEnOctets(dataUrl) {
    var b64 = String(dataUrl).split(',')[1] || '';
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function wordCV(cv, couleur) {
    if (!root.docx && root.CELibs) await root.CELibs.charger('docx');
    return Core.avecLangue(cv.langue || 'fr', function () { return wordCVBrut(cv, couleur); });
  }
  function wordCVBrut(cv, couleur) {
    var D = root.docx;
    var M = Core.modeleCV(cv.modele || 'classique');
    couleur = cv.couleur || M.couleur || couleur;
    var policeWord = (Core.POLICES_CV.filter(function (x) { return x.id === (cv.police || M.police); })[0] || { word: 'Calibri' }).word;
    if (!D) throw new Error('Le module Word est introuvable (dossier app/vendor).');
    var c = String(couleur || '#1f4e79').replace('#', '');
    var P = function (enfants, opts) { return new D.Paragraph(Object.assign({ children: enfants, spacing: { after: 40 } }, opts || {})); };
    var T = function (t, o) { return new D.TextRun(Object.assign({ text: String(t || ''), size: 19, font: policeWord }, o || {})); };
    var titre = function (t) { return P([T(t.toUpperCase(), { bold: true, color: c, size: 21 })], { spacing: { before: 140, after: 60 }, border: { bottom: { color: c, style: D.BorderStyle.SINGLE, size: 6, space: 1 } } }); };
    var puce = function (t) { return P([T(t)], { bullet: { level: 0 }, spacing: { after: 20 } }); };
    var idt = cv.identite;
    var enfants = [];
    var tete = [T(nomComplet(idt), { bold: true, size: 36, color: c })];
    if (cv.photo && !M.sansPhoto) {
      try { enfants.push(P([new D.ImageRun({ type: cv.photo.indexOf('image/png') > 0 ? 'png' : 'jpg', data: photoEnOctets(cv.photo), transformation: { width: 80, height: 80 } })], { alignment: D.AlignmentType.RIGHT, spacing: { after: 0 } })); } catch (e) { /* photo ignorée */ }
    }
    enfants.push(P(tete, { spacing: { after: 20 } }));
    if (cv.titre) enfants.push(P([T(cv.titre, { size: 24, bold: true })]));
    enfants.push(P([T([idt.telephone, idt.email, idt.ville || idt.adresse, idt.linkedin, idt.site].filter(Boolean).join('  |  '), { size: 18 })]));
    var infos = [idt.permis ? W('Permis ') + idt.permis.replace(/^permis\s*/i, '') : '', idt.mobilite, idt.disponibilite].filter(Boolean);
    if (infos.length) enfants.push(P([T(infos.join('  |  '), { size: 18 })]));
    if (cv.accroche) enfants.push(P([T(cv.accroche, { italics: true })], { spacing: { before: 100, after: 60 } }));
    if (cv.experiences.length) {
      enfants.push(titre(W('Expériences professionnelles')));
      cv.experiences.forEach(function (e) {
        enfants.push(P([T(e.poste, { bold: true }), T(e.periode ? '   ' + e.periode : '', { color: '666666' })], { spacing: { before: 60, after: 0 } }));
        var sous = [e.entreprise, e.lieu].filter(Boolean).join(' · ');
        if (sous) enfants.push(P([T(sous, { italics: true })]));
        e.missions.forEach(function (m) { enfants.push(puce(m)); });
      });
    }
    if (cv.formations.length) {
      enfants.push(titre(W('Formation')));
      cv.formations.forEach(function (f) {
        enfants.push(P([T(f.diplome, { bold: true }), T(f.periode ? '   ' + f.periode : '', { color: '666666' })], { spacing: { before: 40, after: 0 } }));
        var sous = [f.etablissement, f.lieu].filter(Boolean).join(' · ');
        if (sous) enfants.push(P([T(sous, { italics: true })]));
        if (f.details) enfants.push(P([T(f.details)]));
      });
    }
    var groupe = function (nom, cat) {
      var l = cv.competences.filter(function (x) { return x.categorie === cat; }).map(function (x) { return x.nom; });
      if (l.length) enfants.push(P([T(nom + ' : ', { bold: true }), T(l.join(', '))]));
    };
    if (cv.competences.length || cv.langues.length) {
      enfants.push(titre(W('Compétences')));
      groupe(W('Compétences'), 'technique');
      groupe(W('Logiciels'), 'logiciel');
      groupe(W('Qualités'), 'savoir-etre');
      if (cv.langues.length) enfants.push(P([T(W('Langues : '), { bold: true }), T(cv.langues.map(function (l) { return l.langue + (l.niveau ? ' (' + l.niveau + ')' : ''); }).join(', '))]));
    }
    if (cv.certifications.length) {
      enfants.push(titre(W('Certifications')));
      cv.certifications.forEach(function (x) { enfants.push(puce([x.nom, x.organisme, x.date].filter(Boolean).join(' – '))); });
    }
    if (cv.projets.length) {
      enfants.push(titre(W('Projets et engagements')));
      cv.projets.forEach(function (x) { enfants.push(puce([x.titre, x.description].filter(Boolean).join(' : '))); });
    }
    if (cv.interets.length) {
      enfants.push(titre(W("Centres d'intérêt")));
      enfants.push(P([T(cv.interets.join(', '))]));
    }
    var doc = new D.Document({
      creator: 'Candidature Express',
      sections: [{ properties: { page: { margin: { top: 567, bottom: 567, left: 680, right: 680 } } }, children: enfants }]
    });
    return D.Packer.toBlob(doc);
  }

  async function wordLettre(profil, cand) {
    if (!root.docx && root.CELibs) await root.CELibs.charger('docx');
    return Core.avecLangue((cand.resultat || {}).langue || 'fr', function () { return wordLettreBrut(profil, cand); });
  }
  function wordLettreBrut(profil, cand) {
    var D = root.docx;
    if (!D) throw new Error('Le module Word est introuvable (dossier app/vendor).');
    var idt = profil.identite, r = cand.resultat || {}, l = r.lettre || {};
    var T = function (t, o) { return new D.TextRun(Object.assign({ text: String(t || ''), size: 22, font: 'Calibri' }, o || {})); };
    var P = function (enfants, opts) { return new D.Paragraph(Object.assign({ children: enfants, spacing: { after: 0 } }, opts || {})); };
    var enfants = [P([T(nomComplet(idt), { bold: true })])];
    [idt.adresse, idt.ville !== idt.adresse ? idt.ville : '', idt.telephone, idt.email].filter(Boolean).forEach(function (x) { enfants.push(P([T(x)])); });
    enfants.push(P([T(r.entreprise || cand.entreprise || '', { bold: true })], { alignment: D.AlignmentType.RIGHT, spacing: { before: 300 } }));
    var o = cand.objectif || {};
    if (o.destinataire) enfants.push(P([T(W("À l'attention de ") + o.destinataire)], { alignment: D.AlignmentType.RIGHT }));
    if (o.adresse) enfants.push(P([T(o.adresse)], { alignment: D.AlignmentType.RIGHT }));
    else if (r.lieu || cand.lieu) enfants.push(P([T(r.lieu || cand.lieu)], { alignment: D.AlignmentType.RIGHT }));
    enfants.push(P([T(Core.ligneDateLettre(idt.ville, cand.dateLettre || Core.todayISO()))], { alignment: D.AlignmentType.RIGHT, spacing: { before: 240, after: 240 } }));
    if (l.objet) enfants.push(P([T(W('Objet : '), { bold: true }), T(l.objet.replace(/^(objet|subject|re|asunto)\s*:\s*/i, ''))], { spacing: { after: 240 } }));
    String(l.corps || '').split(/\n\s*\n/).map(function (p) { return p.trim(); }).filter(Boolean).forEach(function (p) {
      enfants.push(P([T(p.replace(/\s*\n\s*/g, ' '))], { spacing: { after: 160 }, alignment: D.AlignmentType.JUSTIFIED }));
    });
    if (Core.signatureActive(profil)) {
      // Signature : environ 4,5 cm de large au plus, proportions gardées.
      try {
        var sg = profil.signature, lg = sg.largeur || 400, ht = sg.hauteur || 140;
        var w = Math.min(170, lg), hgt = Math.round(w * ht / lg);
        if (hgt > 70) { w = Math.round(w * 70 / hgt); hgt = 70; }
        enfants.push(P([new D.ImageRun({ type: 'png', data: photoEnOctets(sg.image), transformation: { width: w, height: hgt } })], { alignment: D.AlignmentType.RIGHT, spacing: { before: 200 } }));
      } catch (e) { /* signature ignorée */ }
    }
    enfants.push(P([T(nomComplet(idt))], { alignment: D.AlignmentType.RIGHT, spacing: { before: Core.signatureActive(profil) ? 0 : 240 } }));
    var doc = new D.Document({ creator: 'Candidature Express', sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children: enfants }] });
    return D.Packer.toBlob(doc);
  }

  root.CEDocs = { pageCV: pageCV, pageLettre: pageLettre, ajuster: ajuster, imprimer: imprimer, pdfPourEnvoi: pdfPourEnvoi, creerZip: creerZip, crc32: crc32, wordCV: wordCV, wordLettre: wordLettre, telecharger: telecharger };
})(this);
