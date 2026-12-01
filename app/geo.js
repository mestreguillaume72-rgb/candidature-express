/*
 * Candidature Express — localisation des villes, sur l'appareil (sans Internet).
 * Base : app/vendor/communes.js (toutes les communes de France, coordonnées GPS).
 * Sert à vérifier qu'une offre est bien dans le rayon demandé autour de la ville choisie.
 */
(function (root) {
  'use strict';
  if (typeof require !== 'undefined' && !root.CECommunesData) { try { require('./vendor/communes.js'); } catch (e) { /* base absente */ } }

  // Marge ajoutée au rayon quand la position d'un village est estimée (pas de coordonnées exactes).
  var MARGE = { g: 0, d: 2, a: 0, p: 5, e: 8, r: 12, x: 25 };
  var PRECIS = { g: 1, d: 1, a: 1 };
  // Régions (actuelles et anciennes) : jamais prises pour une ville ou un département.
  var REGIONS = ['auvergne rhone alpes', 'bourgogne franche comte', 'bretagne', 'centre val de loire', 'corse', 'grand est', 'hauts de france',
    'ile de france', 'normandie', 'nouvelle aquitaine', 'occitanie', 'pays de la loire', 'provence alpes cote d azur', 'paca', 'region parisienne',
    'alsace', 'lorraine', 'champagne ardenne', 'picardie', 'nord pas de calais', 'aquitaine', 'limousin', 'poitou charentes', 'midi pyrenees',
    'languedoc roussillon', 'rhone alpes', 'auvergne', 'bourgogne', 'franche comte', 'haute normandie', 'basse normandie', 'cote d azur', 'france entiere', 'toute la france']
    .sort(function (a, b) { return b.length - a.length; });
  // Lieux connus qui ne sont pas des communes → commune proche (position approchée).
  var ALIAS = { 'la defense': ['Courbevoie', '92'], 'marne la vallee': ['Champs-sur-Marne', '77'], 'sophia antipolis': ['Valbonne', '06'], 'saint quentin en yvelines': ['Guyancourt', '78'], 'cergy pontoise': ['Cergy', '95'], 'aeroport roissy cdg': ['Roissy-en-France', '95'], 'roissy cdg': ['Roissy-en-France', '95'], 'orly': ['Orly', '94'], 'lyon part dieu': ['Lyon', '69'] };
  function sansRegions(n) {
    var t = ' ' + n + ' ';
    REGIONS.forEach(function (r) { t = t.split(' ' + r + ' ').join(' '); });
    return t.replace(/\s+/g, ' ').trim();
  }
  // Communes dont le nom est aussi un mot courant : jamais reconnues dans un texte libre sans département.
  var AMBIGUS = {};
  ('nice sens tours orange vire lens bar plan mont cedex grand port bourg mer pont ham ay ars bains fontaine bois fort chateau rive moulins vienne marche sports salon salons bon bonne tour villa abbaye centre commerce gare ile parc place riviere vallee')
    .split(' ').forEach(function (m) { AMBIGUS[m] = 1; });
  var IGNORES = { france: 1, centre: 1, nord: 1, sud: 1, est: 1, ouest: 1, teletravail: 1, hybride: 1, remote: 1, region: 1, departement: 1,
    arrondissement: 1, cedex: 1, et: 1, le: 1, la: 1, les: 1, de: 1, du: 1, des: 1, en: 1, sur: 1, ville: 1, lieu: 1, secteur: 1, proche: 1, pres: 1, agglomeration: 1, metropole: 1, zone: 1 };

  function norme(t) {
    return String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[-'’_.,;:/()|]/g, ' ').replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte').replace(/\s+/g, ' ').trim();
  }

  var base = null;
  function charger() {
    if (base) return base;
    var brut = root.CECommunesData;
    if (!brut) return null;
    base = { parNom: {}, parCp: {}, parCode: {}, deps: root.CEDepartements || {}, depParNom: {} };
    brut.split('\n').forEach(function (l) {
      var c = l.split('|');
      var x = { code: c[0], nom: c[1], dep: c[2], lat: +c[3], lon: +c[4], pop: +c[6] || 0, precision: c[7] };
      var n = norme(x.nom);
      (base.parNom[n] = base.parNom[n] || []).push(x);
      if (x.precision !== 'a') {
        base.parCode[x.code] = x;
        (c[5] ? c[5].split(' ') : []).forEach(function (cp) { (base.parCp[cp] = base.parCp[cp] || []).push(x); });
      }
    });
    Object.keys(base.deps).forEach(function (d) { if (base.deps[d]) base.depParNom[norme(base.deps[d])] = d; });
    return base;
  }
  function disponible() { return !!charger(); }

  function plusPeuplee(l) { return l.slice().sort(function (a, b) { return b.pop - a.pop; })[0]; }
  // faible = correspondance peu sûre (petit village ou mot courant trouvé dans un texte plus long) :
  // elle peut confirmer qu'une offre est proche, jamais la faire écarter.
  function resultat(x, via, faible) {
    var vraie = x.precision === 'a' ? (base.parCode[x.code] || x) : x;
    return { code: vraie.code, nom: vraie.nom, dep: x.dep, lat: x.lat, lon: x.lon, precision: x.precision, approx: !PRECIS[x.precision], via: via, niveau: 'commune', faible: !!faible };
  }

  // Département indiqué : « (87) », « 87 - LIMOGES », « Haute-Vienne ».
  function departementIndique(texte, sansNoms, texteNorme) {
    var b = charger(); if (!b) return '';
    var t = String(texte || '');
    // « Lyon 01 - 69 » (Apec) : 01 = arrondissement, 69 = département.
    var m = /\((\d{2,3}|2[AB])\)/i.exec(t) || /[A-Za-zÀ-ÿ]\s+\d{1,2}(?:e|er|ème)?\s+-\s+(\d{2}|2[AB]|97\d)(?!\d)/i.exec(t) || /(?:^|\s)(\d{2,3}|2[AB])\s+-\s+[A-Za-zÀ-ÿ]/i.exec(t) || /\b(?:d[ée]partement|dpt\.?)\s*(\d{2,3}|2[AB])\b/i.exec(t);
    if (m && b.deps[m[1].toUpperCase()] !== undefined) return m[1].toUpperCase();
    if (sansNoms) return '';
    var n = ' ' + (texteNorme !== undefined ? texteNorme : sansRegions(norme(t))) + ' ';
    var trouve = '';
    Object.keys(b.depParNom).forEach(function (nom) { if (nom.length > trouve.length && n.indexOf(' ' + nom + ' ') >= 0) trouve = nom; });
    return trouve ? b.depParNom[trouve] : '';
  }

  // Trouve la commune d'un texte de lieu (ex. « Lyon 3e », « 69 - LYON 07 », « Villeurbanne (69) »,
  // « 87000 Limoges »). strict = false : on cherche seulement des formes sûres (code postal,
  // « Ville (NN) », « NN - VILLE ») dans un texte libre (extrait d'annonce).
  function localiser(texte, opts) {
    opts = opts || {};
    var b = charger(); if (!b || !texte) return null;
    var t = String(texte);
    var n = sansRegions(norme(t));
    var depChiffre = opts.dep || departementIndique(t, true);
    // Texte libre : seul un numéro de département compte (« Paris » ou « Vienne » dans une phrase ne suffit pas).
    var dep = depChiffre || (opts.libre ? '' : departementIndique(t, false, n));
    var cps = t.match(/\b(\d{5})\b/g) || [];
    for (var i = 0; i < cps.length; i++) {
      var liste = b.parCp[cps[i]];
      if (!liste) continue;
      var nommee = liste.filter(function (x) { return (' ' + n + ' ').indexOf(' ' + norme(x.nom) + ' ') >= 0; });
      return resultat(plusPeuplee(nommee.length ? nommee : liste), 'code postal');
    }
    for (var al in ALIAS) {
      if ((' ' + n + ' ').indexOf(' ' + al + ' ') >= 0) {
        var ca = (b.parNom[norme(ALIAS[al][0])] || []).filter(function (x) { return x.dep === ALIAS[al][1]; })[0];
        if (ca) { var ra = resultat(ca, 'lieu connu'); ra.approx = true; ra.precision = 'e'; return ra; }
      }
    }
    if (!opts.libre && !n) return null;
    var morceaux;
    if (opts.libre) {
      // Texte libre : seulement « Ville (NN) » ou « NN - Ville ».
      morceaux = [];
      var re1 = /([A-ZÀ-Ý][A-Za-zÀ-ÿ'’ -]{1,40})\s*\((\d{2,3}|2[AB])\)/g, m1;
      while ((m1 = re1.exec(t))) morceaux.push({ texte: m1[1], dep: m1[2].toUpperCase() });
      var re2 = /(?:^|\s)(\d{2,3}|2[AB])\s+-\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ'’ -]{1,40})/g, m2;
      while ((m2 = re2.exec(t))) morceaux.push({ texte: m2[2], dep: m2[1].toUpperCase() });
      var re4 = /([A-ZÀ-Ý][A-Za-zÀ-ÿ'’ -]{1,40}?)\s+\d{1,2}(?:e|er|ème)?\s+-\s+(\d{2}|2[AB]|97\d)(?!\d)/g, m4;
      while ((m4 = re4.exec(t))) morceaux.push({ texte: m4[1], dep: m4[2].toUpperCase() });
      var re3 = /([A-ZÀ-Ý][A-Za-zÀ-ÿ'’ -]{1,40}?)\s+-\s+(\d{2}|2[AB]|9[78]\d)(?!\d)/g, m3;
      while ((m3 = re3.exec(t))) morceaux.push({ texte: m3[1], dep: m3[2].toUpperCase() });
    } else {
      morceaux = [{ texte: n, dep: dep }];
      // Département reconnu par son nom seulement (ex. « Vienne ») : on réessaie sans lui.
      // On retire le nom du département pour ne pas le prendre pour une ville (« Haute-Vienne » ≠ Vienne).
      if (dep && !depChiffre) {
        var nomDep = norme(b.deps[dep] || '');
        if (n === nomDep && !b.parNom[n]) return { niveau: 'departement', dep: dep, nom: b.deps[dep], approx: true, via: 'département' };
        if (n === nomDep) morceaux = [{ texte: n, dep: '' }];
        else morceaux.push({ texte: (' ' + n + ' ').replace(' ' + nomDep + ' ', ' '), dep: '' });
      }
    }
    for (var k = 0; k < morceaux.length; k++) {
      var mots = norme(morceaux[k].texte).split(' ').filter(Boolean);
      var d = morceaux[k].dep;
      for (var lg = Math.min(8, mots.length); lg >= 1; lg--) {
        var meilleurs = [];
        for (var s = 0; s + lg <= mots.length; s++) {
          var cand = mots.slice(s, s + lg).join(' ');
          if (lg === 1 && (cand.length < 3 || IGNORES[cand] || /^\d+$/.test(cand))) continue;
          var l = b.parNom[cand];
          if (!l) continue;
          var bonDep = d ? l.filter(function (x) { return x.dep === d; }) : l;
          if (d && !bonDep.length) continue;
          meilleurs = meilleurs.concat(bonDep);
        }
        if (meilleurs.length) {
          var choisie = plusPeuplee(meilleurs), nc = norme(choisie.nom);
          var faible = !d && nc !== n && (choisie.pop < 2000 || !!AMBIGUS[nc]);
          return resultat(choisie, 'nom', faible);
        }
      }
      if (d && !opts.libre && depChiffre) return { niveau: 'departement', dep: d, nom: b.deps[d] || d, approx: true, via: 'département' };
    }
    if (dep && !opts.libre) return { niveau: 'departement', dep: dep, nom: b.deps[dep] || dep, approx: true, via: 'département', faible: !depChiffre };
    if (opts.libre) {
      // Dernier essai : un nom de ville écrit avec une majuscule (ex. « Vendeur — Limoges »),
      // seulement pour les communes de plus de 2 000 habitants et hors mots courants.
      var noms = t.match(/[A-ZÀ-Ý][a-zà-ÿ]+(?:(?:[-' ]|’)(?:[A-ZÀ-Ý]?[a-zà-ÿ]+))*/g) || [];
      var trouve = null;
      noms.forEach(function (nm) {
        var mots = norme(nm).split(' ');
        for (var lg = Math.min(6, mots.length); lg >= 1; lg--) {
          for (var s0 = 0; s0 + lg <= mots.length; s0++) {
            var cand = mots.slice(s0, s0 + lg).join(' ');
            if (AMBIGUS[cand] || IGNORES[cand] || cand.length < 3) continue;
            var l = (b.parNom[cand] || []).filter(function (x) { return x.pop >= 2000 && (!dep || x.dep === dep); });
            if (l.length) {
              var x = plusPeuplee(l);
              // Plusieurs villes citées : la plus proche de la ville recherchée, sinon la plus peuplée.
              var mieux = !trouve || (opts.centre ? distanceKm(opts.centre, x) < distanceKm(opts.centre, trouve) : x.pop > trouve.pop);
              if (mieux) trouve = x;
              return;
            }
          }
        }
      });
      if (trouve) return resultat(trouve, 'nom dans le texte', true);
    }
    if (dep && opts.libre) return { niveau: 'departement', dep: dep, nom: b.deps[dep] || dep, approx: true, via: 'département' };
    return null;
  }

  function distanceKm(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return null;
    var r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // Distance entre une ville et la commune la plus proche d'un département.
  var cacheDep = {};
  function distanceDepartement(centre, dep) {
    var b = charger(); if (!b) return null;
    var cle = centre.code + '/' + dep;
    if (cacheDep[cle] !== undefined) return cacheDep[cle];
    var min = null;
    Object.keys(b.parCode).forEach(function (k) { var x = b.parCode[k]; if (x.dep === dep) { var d = distanceKm(centre, x); if (min === null || d < min) min = d; } });
    return (cacheDep[cle] = min === null ? null : Math.round(min));
  }

  // Vérifie le lieu d'une offre par rapport au centre de la recherche.
  // Renvoie { statut: 'dans'|'hors'|'inconnu'|'departement', km, ville, marge }.
  function verifierLieu(offre, centre, rayon) {
    if (!centre || centre.niveau !== 'commune') return { statut: 'inconnu' };
    var loc = localiser(offre.lieu) || localiser([offre.extrait, offre.description].join(' '), { libre: true, centre: centre });
    if (!loc) return { statut: 'inconnu' };
    rayon = Number(rayon) || 0;
    if (loc.niveau === 'departement') {
      var proche = distanceDepartement(centre, loc.dep);
      return { statut: 'departement', dep: loc.dep, ville: loc.nom, memeDep: loc.dep === centre.dep, horsRayon: !loc.faible && proche !== null && proche > rayon + 10 };
    }
    var km = Math.round(distanceKm(centre, loc));
    // Correspondance peu sûre et loin : on ne l'écarte pas, on la signale « à vérifier ».
    if (loc.faible && km > rayon + (MARGE[loc.precision] || 0)) return { statut: 'inconnu', douteux: loc.nom, km: km };
    // Rayon 0 : uniquement la ville choisie.
    if (rayon === 0) return { statut: loc.code === centre.code ? 'dans' : 'hors', km: km, ville: loc.nom, dep: loc.dep, approx: loc.approx, marge: 0 };
    var marge = MARGE[loc.precision] || 0;
    return { statut: km <= rayon + marge ? 'dans' : 'hors', km: km, ville: loc.nom, dep: loc.dep, approx: loc.approx, marge: marge };
  }

  root.CEGeo = { disponible: disponible, norme: norme, localiser: localiser, departementIndique: departementIndique, distanceKm: distanceKm, distanceDepartement: distanceDepartement, verifierLieu: verifierLieu, MARGE: MARGE };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CEGeo;
})(typeof window !== 'undefined' ? window : globalThis);
