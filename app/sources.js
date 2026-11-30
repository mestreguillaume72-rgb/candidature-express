/*
 * Candidature Express — sources officielles d'offres (API Adzuna et France Travail).
 * Dans le logiciel, les appels passent par le programme (pas de blocage du navigateur).
 * Dans la version web, le navigateur peut refuser ces appels : on l'explique clairement.
 */
(function (root) {
  'use strict';
  var V = root.CEVeille;
  var PAGES_API = 10; // au plus 500 offres Adzuna / 1 500 France Travail par intitulé

  function erreurReseau(source, e) {
    if (root.CEDesktop) return new Error(source + ' : connexion impossible (' + (e && e.message ? e.message : 'réseau') + ').');
    return new Error(source + ' : le navigateur a bloqué l\'appel. Cette source fonctionne dans le logiciel pour Mac / Windows.');
  }

  async function http(url, options) {
    options = options || {};
    if (root.CEDesktop && root.CEDesktop.http) return root.CEDesktop.http({ url: url, method: options.method || 'GET', headers: options.headers || {}, body: options.body || '' });
    var rep = await fetch(url, { method: options.method || 'GET', headers: options.headers || {}, body: options.body || undefined });
    return { status: rep.status, body: await rep.text() };
  }

  function lireJson(rep) {
    if (!rep || !rep.body) return null;
    try { return JSON.parse(rep.body); } catch (e) { return null; }
  }

  // ---------- Adzuna ----------
  async function chercherAdzuna(recherche, reglages) {
    var id = String(reglages.adzunaId || '').trim(), cle = String(reglages.adzunaCle || '').trim();
    if (!id || !cle) throw new Error('Adzuna : ajoute ton identifiant et ta clé dans Réglages.');
    var offres = [];
    var intitules = V.intitulesEffectifs(recherche).liste.slice(0, 4);
    for (var i = 0; i < intitules.length; i++) {
      // Toutes les pages de résultats (50 offres par page), dans la limite de PAGES_API.
      for (var page = 1; page <= PAGES_API; page++) {
        var rep;
        try { rep = await http(V.requeteAdzuna(recherche, intitules[i], { id: id, cle: cle }, page)); } catch (e) { throw erreurReseau('Adzuna', e); }
        if (rep.status === 401 || rep.status === 403) throw new Error('Adzuna : identifiant ou clé refusés. Vérifie-les dans Réglages.');
        if (rep.status === 429) { if (offres.length) return offres; throw new Error('Adzuna : trop de recherches aujourd\'hui (limite gratuite). Réessaie demain.'); }
        if (rep.status >= 400) throw new Error('Adzuna : erreur ' + rep.status + '.');
        var lot = V.depuisAdzuna(lireJson(rep));
        offres = offres.concat(lot);
        if (lot.length < 50) break;
      }
    }
    return offres;
  }

  // ---------- France Travail ----------
  var jeton = { valeur: '', expire: 0, pour: '' };
  async function jetonFranceTravail(reglages) {
    var id = String(reglages.ftId || '').trim(), secret = String(reglages.ftSecret || '').trim();
    if (!id || !secret) throw new Error('France Travail : ajoute ton identifiant client et ta clé secrète dans Réglages.');
    if (jeton.valeur && jeton.pour === id && Date.now() < jeton.expire) return jeton.valeur;
    var corps = 'grant_type=client_credentials&client_id=' + encodeURIComponent(id) + '&client_secret=' + encodeURIComponent(secret) + '&scope=' + encodeURIComponent(V.FT_SCOPE);
    var rep;
    try { rep = await http(V.FT_JETON, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: corps }); } catch (e) { throw erreurReseau('France Travail', e); }
    var j = lireJson(rep);
    if (rep.status === 400 && j && /scope/i.test(j.error || '')) throw new Error("France Travail : ton application n'a pas (ou plus) accès à l'API « Offres d'emploi ». Demande l'accès sur francetravail.io.");
    if (rep.status === 401 || rep.status === 400) throw new Error('France Travail : identifiant client ou clé secrète refusés.');
    if (!j || !j.access_token) throw new Error('France Travail : réponse inattendue (' + rep.status + ').');
    jeton = { valeur: j.access_token, expire: Date.now() + Math.max(60, (Number(j.expires_in) || 1400) - 60) * 1000, pour: id };
    return jeton.valeur;
  }

  async function chercherFranceTravail(recherche, reglages) {
    var t = await jetonFranceTravail(reglages);
    var offres = [];
    var intitules = V.intitulesEffectifs(recherche).liste.slice(0, 4);
    for (var i = 0; i < intitules.length; i++) {
      // Toutes les pages (150 offres par appel), dans la limite de PAGES_API appels.
      for (var page = 0; page < PAGES_API; page++) {
        var rep;
        try { rep = await http(V.requeteFranceTravail(recherche, intitules[i], page * 150), { headers: { Authorization: 'Bearer ' + t, Accept: 'application/json' } }); } catch (e) { throw erreurReseau('France Travail', e); }
        if (rep.status === 204) break;
        if (rep.status === 401 || rep.status === 403) { jeton.valeur = ''; throw new Error("France Travail : accès refusé à l'API « Offres d'emploi » (accès à demander sur francetravail.io)."); }
        if (rep.status === 429) { if (offres.length) return offres; throw new Error('France Travail : trop de requêtes, réessaie dans une minute.'); }
        if (rep.status >= 400) { if (page > 0) break; throw new Error('France Travail : erreur ' + rep.status + '.'); }
        var lot = V.depuisFranceTravail(lireJson(rep));
        offres = offres.concat(lot);
        if (lot.length < 150) break;
      }
    }
    return offres;
  }

  async function tester(source, reglages) {
    var r = Object.assign(V.nouvelleRecherche(), { intitules: ['assistant'], jours: 7, contrats: [] });
    var o = source === 'api-adzuna' ? await chercherAdzuna(r, reglages) : await chercherFranceTravail(r, reglages);
    return o.length;
  }

  root.CESources = { chercherAdzuna: chercherAdzuna, chercherFranceTravail: chercherFranceTravail, tester: tester, _http: http };
})(this);
