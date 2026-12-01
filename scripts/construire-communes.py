#!/usr/bin/env python3
"""Construit app/vendor/communes.js : toutes les communes de France avec leurs coordonnées.

Sources (à télécharger avec npm pack, versions utilisées entre parenthèses) :
  - @etalab/decoupage-administratif (6.1.0), data/communes.json : communes, codes INSEE,
    codes postaux, départements, population (Licence Ouverte / MIT).
  - cities.json (1.1.66), cities.json : coordonnées GeoNames des villes de plus de 1 000
    habitants (CC-BY 4.0, https://www.geonames.org).
Coordonnées des autres communes, dans l'ordre : ancienne commune (déléguée) connue de GeoNames,
puis commune voisine partageant le même code postal, puis centre de l'intercommunalité,
de l'arrondissement, enfin du département.

Usage : python3 scripts/construire-communes.py communes.json cities.json app/vendor/communes.js
"""
import collections, json, re, sys, unicodedata

def norme(s):
    s = unicodedata.normalize('NFD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[-'’]", ' ', s)
    s = re.sub(r'\bst\b', 'saint', s); s = re.sub(r'\bste\b', 'sainte', s)
    return re.sub(r'\s+', ' ', s).strip()

def main(chemin_communes, chemin_villes, sortie):
    com = json.load(open(chemin_communes, encoding='utf-8'))
    # France métropolitaine + outre-mer (codes pays GeoNames propres : GP, MQ, GF, RE, YT, PM, BL, MF).
    gn = [c for c in json.load(open(chemin_villes, encoding='utf-8')) if c.get('country') in ('FR', 'GP', 'MQ', 'GF', 'RE', 'YT', 'PM', 'BL', 'MF')]
    coord = {}
    dep_pays = {'YT': '976', 'GP': '971', 'MQ': '972', 'GF': '973', 'RE': '974', 'PM': '975', 'BL': '977', 'MF': '978'}
    for g in gn:
        cle = (norme(g['name']), g.get('admin2') or dep_pays.get(g.get('country'), ''))
        coord.setdefault(cle, (float(g['lat']), float(g['lng'])))
    actuelles = [c for c in com if c['type'] == 'commune-actuelle']
    anciennes = [c for c in com if c['type'] in ('commune-deleguee', 'commune-associee')]
    pos, prec = {}, {}
    for c in actuelles:
        k = (norme(c['nom']), c['departement'])
        if k in coord: pos[c['code']] = coord[k]; prec[c['code']] = 'g'
    # Anciennes communes (fusions) : position de l'ancienne commune la plus proche du nom.
    par_parent = collections.defaultdict(list)
    for a in anciennes:
        k = (norme(a['nom']), a['departement'])
        if k in coord: par_parent[a.get('chefLieu')].append(coord[k])
    for c in actuelles:
        if c['code'] not in pos and par_parent.get(c['code']):
            pts = par_parent[c['code']]
            pos[c['code']] = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)); prec[c['code']] = 'd'
    # Même code postal qu'une commune déjà placée.
    par_cp = collections.defaultdict(list)
    for c in actuelles:
        if c['code'] in pos:
            for cp in c.get('codesPostaux', []): par_cp[cp].append((c.get('population', 0), pos[c['code']]))
    for c in actuelles:
        if c['code'] in pos: continue
        voisins = [v for cp in c.get('codesPostaux', []) for v in par_cp.get(cp, [])]
        if voisins:
            pos[c['code']] = max(voisins)[1]; prec[c['code']] = 'p'
    # Centre de l'intercommunalité (EPCI), puis de l'arrondissement, à partir des communes placées.
    def centre_groupes(groupes):
        out = {}
        for g, codes in groupes.items():
            pts = [pos[x] for x in codes if x in pos and prec.get(x) in ('g', 'd', 'p')]
            if pts: out[g] = (sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))
        return out
    try:
        import os
        epci = json.load(open(os.path.join(os.path.dirname(chemin_communes), 'epci.json'), encoding='utf-8'))
        membres = {e['code']: [m['code'] for m in e.get('membres', [])] for e in epci}
        centres_epci = centre_groupes(membres)
        for g, codes in membres.items():
            for x in codes:
                if x not in pos and g in centres_epci: pos[x] = centres_epci[g]; prec[x] = 'e'
    except FileNotFoundError:
        pass
    arr = collections.defaultdict(list)
    for c in actuelles:
        if c.get('arrondissement'): arr[c['arrondissement']].append(c['code'])
    centres_arr = centre_groupes(arr)
    for c in actuelles:
        if c['code'] not in pos and c.get('arrondissement') in centres_arr: pos[c['code']] = centres_arr[c.get('arrondissement')]; prec[c['code']] = 'r'
    # Centre du département.
    dep = collections.defaultdict(list)
    for c in actuelles:
        if c['code'] in pos: dep[c['departement']].append(pos[c['code']])
    centres = {d: (sum(p[0] for p in l) / len(l), sum(p[1] for p in l) / len(l)) for d, l in dep.items()}
    lignes = []
    for c in actuelles:
        if c['code'] not in pos:
            if c['departement'] not in centres: continue
            pos[c['code']] = centres[c['departement']]; prec[c['code']] = 'x'
        la, lo = pos[c['code']]
        lignes.append('|'.join([c['code'], c['nom'], c['departement'], '%.3f' % la, '%.3f' % lo, ' '.join(c.get('codesPostaux', [])), str(c.get('population', 0)), prec[c['code']]]))
    # Anciens noms encore utilisés dans les annonces → commune actuelle (position propre si connue).
    nouveaux = {c['code'] for c in actuelles}
    for a in anciennes:
        parent = a.get('chefLieu')
        if parent not in pos or norme(a['nom']) == norme(next((c['nom'] for c in actuelles if c['code'] == parent), '')): continue
        k = (norme(a['nom']), a['departement'])
        la, lo = coord.get(k, pos[parent])
        lignes.append('|'.join([parent, a['nom'], a['departement'], '%.3f' % la, '%.3f' % lo, '', '0', 'a']))
    stats = collections.Counter(l.rsplit('|', 1)[1] for l in lignes)
    deps = sorted({c['departement'] for c in actuelles})
    noms_dep = {}
    try:
        import os
        for d in json.load(open(os.path.join(os.path.dirname(chemin_communes), 'departements.json'), encoding='utf-8')):
            noms_dep[d['code']] = d['nom']
    except Exception:
        pass
    contenu = ('/* Communes de France (INSEE / Etalab, Licence Ouverte) et coordonnées GeoNames (CC-BY 4.0).\n'
               ' * Généré par scripts/construire-communes.py — ne pas modifier à la main.\n'
               ' * Format : code INSEE|nom|département|latitude|longitude|codes postaux|population|précision\n'
                ' * précision : g = GeoNames, d = anciennes communes, p = code postal voisin, e = centre de l\'intercommunalité,\n'
               ' * r = centre de l\'arrondissement, x = centre du département, a = ancien nom */\n'
               '(function (r) {\n'
               'r.CECommunesData = ' + json.dumps('\n'.join(lignes), ensure_ascii=False) + ';\n'
               'r.CEDepartements = ' + json.dumps({d: noms_dep.get(d, '') for d in deps}, ensure_ascii=False) + ';\n'
               '})(typeof window !== \'undefined\' ? window : globalThis);\n')
    open(sortie, 'w', encoding='utf-8').write(contenu)
    print('Communes :', len(lignes), dict(stats), '— taille', len(contenu.encode()) // 1024, 'Ko')

if __name__ == '__main__':
    main(*sys.argv[1:4])
