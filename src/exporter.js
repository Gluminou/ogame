// OGame export bookmarklet: run on any OGame page while logged in.
// Reads each planet's pages (same site, your own session), builds the text export used by the advisor.
(async () => {
  if (window.__ogExportRunning) return; window.__ogExportRunning = true;
  const APP = 'https://gluminou.github.io/ogame/';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const N = {
    1: 'Mine de metal', 2: 'Mine de cristal', 3: 'Synthetiseur de deuterium', 4: 'Centrale electrique solaire', 12: 'Centrale electrique de fusion',
    22: 'Hangar de metal', 23: 'Hangar de cristal', 24: 'Reservoir de deuterium', 212: 'Satellite solaire', 217: 'Foreuse',
    14: 'Usine de robots', 21: 'Chantier spatial', 31: 'Laboratoire de recherche', 34: 'Depot de ravitaillement', 44: 'Silo de missiles',
    15: 'Usine de nanites', 33: 'Terraformeur', 36: 'Dock Spatial',
    113: 'Technologie energetique', 120: 'Technologie laser', 121: 'Technologie a ions', 114: 'Technologie hyperespace', 122: 'Technologie plasma',
    115: 'Reacteur a combustion', 117: 'Reacteur a impulsion', 118: 'Propulsion hyperespace', 106: 'Technologie espionnage', 108: 'Technologie ordinateur',
    124: 'Astrophysique', 123: 'Reseau de recherche intergalactique', 199: 'Technologie graviton', 109: 'Technologie armes', 110: 'Technologie bouclier',
    111: 'Technologie protection des vaisseaux spatiaux',
    204: 'Chasseur leger', 205: 'Chasseur lourd', 206: 'Croiseur', 207: 'Vaisseau de bataille', 215: 'Traqueur', 211: 'Bombardier', 213: 'Destructeur',
    214: 'Etoile de la mort', 218: 'Faucheur', 219: 'Eclaireur', 202: 'Petit transporteur', 203: 'Grand transporteur', 208: 'Vaisseau de colonisation',
    209: 'Recycleur', 210: "Sonde d'espionnage", 41: 'Base lunaire', 42: 'Phalange de capteur', 43: 'Porte de saut spatial',
    401: 'Lanceur de missiles', 402: 'Artillerie laser legere', 403: 'Artillerie laser lourde', 404: 'Canon de Gauss', 405: 'Artillerie a Ions',
    406: 'Lanceur de plasma', 407: 'Petit bouclier', 408: 'Grand bouclier', 502: "Missile d'interception", 503: 'Missile interplanetaire',
    11101: 'Secteur residentiel', 11102: 'Ferme Biospherique', 11103: 'Centre de recherche', 11104: 'Academie des sciences', 11105: 'Centre de neurocalibrage',
    11106: 'Fusion a haute energie', 11107: 'Reserve alimentaire', 11108: 'Extraction par fusion', 11109: "Tour d'habitation", 11110: 'Laboratoire de biotechnologie',
    11111: 'Metropolis', 11112: 'Bouclier planetaire',
    12101: 'Enclave stoique', 12102: 'Culture du cristal', 12103: 'Centre technologique runique', 12104: 'Forge runique', 12105: 'Orictorium',
    12106: 'Fusion magmatique', 12107: 'Chambre de disruption', 12108: 'Monument rocheux', 12109: 'Raffinerie de cristaux', 12110: 'Synthetiseur de deuterium',
    12111: 'Centre de recherche sur les mineraux', 12112: 'Usine de traitement a haut rendement',
    11201: 'Ambassadeurs intergalactiques', 11202: 'Extracteurs a haute performance', 11203: 'Moteurs a fusion', 11204: 'Generateur de champ de camouflage',
    11205: 'Planque Orbitale', 11206: 'IA de recherche', 12201: 'Batteries volcaniques',
  };
  const RES = [1, 2, 3, 4, 12, 22, 23, 24];

  // ---------- overlay ----------
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;inset:5% 10%;z-index:2147483647;background:#0b1020;color:#e6ebf7;border:2px solid #f5a623;border-radius:12px;padding:16px;font:14px/1.45 Arial,sans-serif;display:flex;flex-direction:column;gap:10px;box-shadow:0 10px 40px #000';
  box.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px;color:#f5a623">Export pour le conseiller OGame</b><button data-x style="background:none;border:0;color:#e6ebf7;font-size:22px;cursor:pointer">×</button></div><div data-msg>Préparation…</div><textarea data-out style="flex:1;width:100%;background:#050914;color:#e6ebf7;border:1px solid #26335a;border-radius:8px;padding:8px;font:12px monospace" readonly></textarea><div style="display:flex;gap:8px;flex-wrap:wrap"><button data-copy disabled style="background:#f5a623;border:0;border-radius:8px;padding:9px 16px;font-weight:bold;cursor:pointer">Copier</button><button data-open disabled style="background:#18223d;color:#e6ebf7;border:1px solid #26335a;border-radius:8px;padding:9px 16px;cursor:pointer">Ouvrir dans le conseiller</button><span data-note style="align-self:center;color:#8f9bbd"></span></div>';
  document.body.appendChild(box);
  const q = s => box.querySelector(s);
  const msg = t => { q('[data-msg]').textContent = t; };
  q('[data-x]').onclick = () => { box.remove(); window.__ogExportRunning = false; };

  // ---------- a phalanx window open in the game: export that fleet instead of the planets ----------
  const readPhalanx = () => {
    const dlg = [...document.querySelectorAll('.ui-dialog, .overlayDiv, [role="dialog"], #phalanxWrap, .phalanx')].find(d => d.offsetParent !== null && /capteurs|phalan/i.test(d.textContent || ''));
    if (!dlg) return null;
    const head = ((dlg.querySelector('.ui-dialog-title, h2, .title') || {}).textContent || '').replace(/\s+/g, ' ').trim();
    const html2txt = h => { const d = new DOMParser().parseFromString('<div>' + h + '</div>', 'text/html'); d.querySelectorAll('tr, br, div, li').forEach(e => e.append('\n')); return d.body.textContent; };
    const rows = [...dlg.querySelectorAll('[data-arrival-time], tr.eventFleet, .eventFleet, tr.partnerInfo')];
    const fleets = (rows.length ? rows : [dlg]).map(r => {
      const at = +(r.getAttribute('data-arrival-time') || 0) * 1000;
      // the ships are in a tooltip (title or data-tooltip-title), as HTML
      const tips = [...r.querySelectorAll('[title], [data-tooltip-title], [data-title]'), r].map(e => e.getAttribute('data-tooltip-title') || e.getAttribute('title') || e.getAttribute('data-title') || '').filter(t => /\d/.test(t)).map(html2txt).join('\n');
      const ships = [];
      (tips + '\n' + r.innerText).split(/\n/).forEach(l => { const m = l.trim().match(/^([^\d:]{4,}?)\s*:\s*([\d.  ]+)$/); if (m && !/vaisseaux|munitions|m[ée]tal|cristal|deut/i.test(m[1])) ships.push(m[1].trim() + ': ' + m[2].replace(/\D/g, '')); });
      const txt = r.innerText.replace(/\s+/g, ' ');
      const coords = (txt.match(/\[\d+:\d+:\d+\]/g) || []);
      const time = (txt.match(/\b\d{1,2}:\d{2}:\d{2}\b/) || [])[0] || '';
      const mission = (txt.match(/(Expédition|Attaquer|Transporter|Stationner|Exploiter|Espionner|Coloniser|Recycler|Détruire|Attaque groupée|Garder)(?:\s*\(R\))?/i) || [''])[0];
      return ships.length ? ['Flotte' + (at ? ': arrivee=' + at : time ? ': ' + time : ':') + (mission ? '; mission=' + mission : '') + (coords.length ? ' ' + coords.join(' ') : ''), ...ships].join('\n') : null;
    }).filter(Boolean);
    return fleets.length ? 'Phalange: ' + head + '\n' + fleets.join('\n\n') : '';
  };
  // the result in the box, with the copy and open buttons
  const show = (text, note, pasteHint) => {
    q('[data-out]').value = text; msg(note);
    const cb = q('[data-copy]'), ob = q('[data-open]'); cb.disabled = ob.disabled = false;
    cb.onclick = () => {
      const ta = q('[data-out]'); let ok = false;
      // iOS: select an editable textarea with setSelectionRange, then execCommand inside the tap
      try { ta.readOnly = false; ta.focus(); ta.setSelectionRange(0, ta.value.length); ok = document.execCommand('copy'); } catch (e) {}
      ta.readOnly = true; ta.blur();
      if (ok) { q('[data-note]').textContent = 'Copié ! ' + (pasteHint || 'Ouvre l\'application et appuie sur « Coller mon export ».') + ''; return; }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => { q('[data-note]').textContent = 'Copié !'; }, () => { q('[data-note]').textContent = 'Copie bloquée : appuie longuement dans le texte, « Tout sélectionner », puis « Copier ».'; ta.readOnly = false; ta.focus(); ta.setSelectionRange(0, ta.value.length); });
      else q('[data-note]').textContent = 'Copie bloquée : appuie longuement dans le texte, « Tout sélectionner », puis « Copier ».';
    };
    ob.onclick = () => { const b64 = btoa(unescape(encodeURIComponent(text))); window.open(APP + '#import=' + encodeURIComponent(b64), '_blank'); };
  };

  try {
    const ph = readPhalanx();
    if (ph) { show(ph, 'Rapport de phalange lu : colle-le dans l\'onglet Combat, « Intercepter une flotte vue à la phalange ».', 'Dans l\'onglet Combat, ouvre « Intercepter une flotte vue à la phalange » et colle.'); q('[data-open]').disabled = true; window.__ogExportRunning = false; return; }
    // ---------- planets ----------
    const planets = [...document.querySelectorAll('#planetList .smallplanet')].map(el => {
      const id = (el.id || '').replace(/\D/g, '');
      const name = (el.querySelector('.planet-name')?.textContent || '').trim();
      const coords = (el.querySelector('.planet-koords')?.textContent || '').replace(/[\[\]\s]/g, '');
      const title = el.querySelector('a.planetlink')?.getAttribute('title') || el.querySelector('a.planetlink')?.getAttribute('data-tooltip-title') || '';
      const tm = title.replace(/<[^>]+>/g, ' ').match(/(-?\d+)\s*°C\s*\S*\s*(-?\d+)\s*°C/);
      // its moon, if any: the moon link carries the moon's own id
      const ml = el.querySelector('a.moonlink'); const mid = ml ? ((ml.getAttribute('href') || '').match(/cp=(\d+)/) || [])[1] : null;
      const mt = ml ? (ml.getAttribute('data-tooltip-title') || ml.getAttribute('title') || ml.querySelector('img')?.getAttribute('alt') || '').replace(/<[^>]+>/g, ' ') : '';
      const mname = mt ? (mt.split('[')[0].trim() || 'Lune') : null;
      const mf = mt.match(/\((\d+)\s*\/\s*(\d+)\)/); // "8.660km (7/12)": fields used / available
      return { id, name, coords, tmax: tm ? +tm[2] : null, moon: mid ? { id: mid, name: mname, fields: mf ? mf[1] + '/' + mf[2] : null } : null };
    }).filter(p => p.id);
    if (!planets.length) throw new Error("Liste des planètes introuvable. Lance l'export depuis une page du jeu (Vue d'ensemble par exemple).");

    const base = location.origin + '/game/index.php?page=ingame&component=';
    const diag = [];
    let done = 0;
    const read = async (component, cp) => {
      const url = base + component + (cp ? '&cp=' + cp : '');
      const r = await fetch(url, { credentials: 'include' });
      if (!r.ok) throw new Error(component + ' : erreur ' + r.status);
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const out = {};
      doc.querySelectorAll('[data-technology]').forEach(li => {
        const id = +li.getAttribute('data-technology'); if (!id || out[id] != null) return;
        // the level element first (a selector list would take the first match in page order, which can be another number)
        const lvl = li.querySelector('.level'), lv = (lvl && lvl.hasAttribute('data-value') ? lvl : null) || li.querySelector('.amount[data-value]') || li.querySelector('.level [data-value]');
        let v = lv ? lv.getAttribute('data-value') : null;
        const shown = lvl ? (lvl.textContent.match(/\d[\d.\u00a0 ]*/) || [])[0] : null; // the level as written on the page
        if (shown != null) { const n = shown.replace(/\D/g, ''); if (n && (v == null || n !== String(v).replace(/\D/g, ''))) v = n; }
        if (v == null) { const t = (li.querySelector('.amount')?.textContent || '').replace(/[^\d]/g, ''); v = t || null; }
        if (v == null) return;
        const label = li.getAttribute('aria-label') || li.querySelector('[aria-label]')?.getAttribute('aria-label') || '';
        out[id] = { v: parseInt(String(v).replace(/[^\d]/g, ''), 10) || 0, label: label.trim() };
      });
      if (!Object.keys(out).length) diag.push(component + (cp ? '@' + cp : '') + ' : rien lu');
      if (component === 'supplies') {
        const st = {}; const html = doc.documentElement.innerHTML;
        for (const [k, ids] of Object.entries({ m: ['metal'], c: ['crystal'], d: ['deuterium'], e: ['energy'], pop: ['population'], food: ['food'] })) {
          const el = doc.getElementById('resources_' + ids[0]);
          let v = el ? el.getAttribute('data-raw') : null;
          if (v == null && el) { const tx = el.textContent.trim(); const mm = tx.match(/^(-?[\d.,]+)\s*([kKmM]?)/); if (mm) v = mm[2] ? parseFloat(mm[1].replace(',', '.')) * (/m/i.test(mm[2]) ? 1e6 : 1e3) : mm[1].replace(/[.,]/g, ''); }
          if (v == null) { const rm = html.match(new RegExp('"' + ids[0] + '"\\s*:\\s*\\{[^}]*?"amount"\\s*:\\s*(-?[\\d.]+)')); if (rm) v = rm[1]; }
          if (v != null && v !== '') st[k] = Math.floor(parseFloat(v));
        }
        // real production and storage from the resource bar tooltips (title or data-tooltip-title)
        const num = s => { const m = String(s).replace(/<[^>]+>/g, ' ').match(/[-+]?\d[\d.,]*/); return m ? parseInt(m[0].replace(/[.,]/g, ''), 10) : null; };
        for (const [k, id] of [['m', 'metal'], ['c', 'crystal'], ['d', 'deuterium'], ['e', 'energy']]) {
          const box = doc.getElementById(id + '_box') || doc.querySelector('[id^="' + id + '_box"]');
          const tip = box ? (box.getAttribute('title') || box.getAttribute('data-tooltip-title') || '') : '';
          const cells = [...tip.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => num(m[1])).filter(v => v != null);
          if (k === 'e') { if (cells.length >= 3) { st.eProd = cells[1]; st.eUse = Math.abs(cells[2]); } }
          else if (cells.length >= 3) { st['cap' + k] = cells[1]; st['prod' + k] = cells[2]; }
          else { const rm = html.match(new RegExp('"' + id + '"\\s*:\\s*\\{[^}]*?"production"\\s*:\\s*(-?[\\d.]+)')); if (rm && k !== 'e') st['prodps' + k] = parseFloat(rm[1]); }
        }
        out.__stock = st;
        if (!Object.keys(st).length) diag.push('stock@' + cp + ' : rien lu');
      }
      done++; msg(`Lecture… ${done} pages`);
      await sleep(350);
      return out;
    };
    const line = (techs, id) => techs[id] ? `${N[id] || techs[id].label || 'ID ' + id}: ${techs[id].v}` : null;
    const block = (techs, ids) => ids.map(id => line(techs, id)).filter(Boolean).join('\n');
    const others = (techs, known) => Object.keys(techs).map(Number).filter(id => !known.includes(id)).map(id => line(techs, id)).join('\n');

    const parts = [], labs = [];
    for (const p of planets) {
      msg(`Lecture de ${p.name}…`);
      const sup = await read('supplies', p.id), fac = await read('facilities', p.id);
      const lfb = await read('lfbuildings', p.id), lfr = await read('lfresearch', p.id);
      const shp = await read('shipyard', p.id), def = await read('defenses', p.id);
      const stock = sup.__stock || {}; delete sup.__stock; labs.push(fac[31] ? fac[31].v : 0);
      const all = Object.assign({}, sup, shp);
      const s = [`Planete: ${p.name}`, `Coordonnees: ${p.coords}`];
      if (p.tmax != null) s.push(`Temperature max: ${p.tmax}`);
      const SL = { m: 'Metal', c: 'Cristal', d: 'Deuterium', e: 'Energie', pop: 'Population', food: 'Nourriture', prodm: 'Production metal', prodc: 'Production cristal', prodd: 'Production deuterium', capm: 'Capacite metal', capc: 'Capacite cristal', capd: 'Capacite deuterium', eProd: 'Production energie', eUse: 'Consommation energie', prodpsm: 'Production metal par seconde', prodpsc: 'Production cristal par seconde', prodpsd: 'Production deuterium par seconde' };
      if (Object.keys(stock).length) s.push('', 'Stock:', Object.keys(SL).filter(k => stock[k] != null).map(k => `${SL[k]}: ${stock[k]}`).join('\n'));
      s.push('', 'Ressources', block(all, [...RES, 212, 217]), '', 'Forme de vie', others(lfb, []), '', 'Recherche Forme de vie:', others(lfr, []),
        '', 'Installations', others(fac, []), '', 'Defense:', others(def, []), '', 'Flotte:', others(shp, [212, 217]), '');
      parts.push(s.join('\n'));
      if (p.moon) { // the moon: stock, facilities (lunar base, phalanx, jump gate), fleet and defence parked there
        msg(`Lecture de la lune de ${p.name}…`);
        const ms = await read('supplies', p.moon.id), mf = await read('facilities', p.moon.id), mh = await read('shipyard', p.moon.id), md = await read('defenses', p.moon.id);
        const mst = ms.__stock || {}; delete ms.__stock;
        const t = [`Lune: ${p.moon.name}`, `Coordonnees: ${p.coords}`];
        if (p.moon.fields) t.push(`Cases: ${p.moon.fields}`);
        if (Object.keys(mst).length) t.push('', 'Stock:', ['m', 'c', 'd'].filter(k => mst[k] != null).map(k => `${({ m: 'Metal', c: 'Cristal', d: 'Deuterium' })[k]}: ${mst[k]}`).join('\n'));
        t.push('', 'Ressources', block(ms, [22, 23, 24]), '', 'Installations', others(mf, []), '', 'Defense:', others(md, []), '', 'Flotte:', others(mh, [212, 217]), '');
        parts.push(t.join('\n'));
      }
    }
    msg('Lecture des recherches…');
    // read on the planet with the best research lab (a new colony without one may show the page differently), and check the result
    const odd = t => { const v = Object.entries(t).filter(([id]) => +id !== 199).map(([, o]) => o.v); if (v.length < 8) return false;
      const c = {}; v.forEach(n => { c[n] = (c[n] || 0) + 1; }); const top = Object.entries(c).sort((a, b) => b[1] - a[1])[0]; return +top[0] >= 25 && top[1] >= v.length - 1; };
    const byLab = planets.map((p, i) => ({ p, lab: labs[i] || 0 })).sort((a, b) => b.lab - a.lab).map(o => o.p);
    let rs = await read('research', byLab[0].id);
    if (odd(rs)) { const rs2 = await read('research', (byLab[1] || byLab[0]).id); if (!odd(rs2)) rs = rs2; else diag.push('recherches illisibles (toutes au niveau ' + Object.values(rs)[0].v + ')'); }
    parts.push('Recherche:\n' + others(rs, []) + '\n');

    // ---------- lifeform levels (they raise the bonuses of the lifeform research of the planets of that race) ----------
    try {
      const r = await fetch(base + 'lfsettings', { credentials: 'include' }); const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
      const txt = (doc.body ? doc.body.textContent : '').replace(/\s+/g, ' ');
      const RACES = [['Humains', /humain/i], ["Rock'tal", /rock.?tal/i], ['Mécas', /m[ée]ca/i], ['Kaelesh', /kaelesh/i]];
      const lv = [];
      for (const [nm, re] of RACES) { const m = txt.match(new RegExp(re.source + '[^]{0,400}?niveau\\s*:?\\s*(\\d+)', 'i')); if (m) lv.push(nm + ' ' + m[1]); }
      if (lv.length) parts.push('Niveaux formes de vie: ' + lv.join(', ') + '\n'); else diag.push('niveaux de formes de vie non lus');
    } catch (e) { diag.push('formes de vie : ' + e.message); }

    // ---------- each ship as the game sees it (speed, consumption, hold, with every bonus) ----------
    try {
      const html = await (await fetch(base + 'fleetdispatch', { credentials: 'include' })).text();
      const IDS = { 202: 'SC', 203: 'LC', 204: 'LF', 205: 'HF', 206: 'Cr', 207: 'BS', 208: 'Col', 209: 'Rec', 210: 'EP', 211: 'Bo', 213: 'De', 214: 'RIP', 215: 'BC', 218: 'Re', 219: 'PF' };
      const out = [];
      for (const [id, k] of Object.entries(IDS)) {
        const m = html.match(new RegExp('"' + id + '"\\s*:\\s*\\{([^{}]*"speed"[^{}]*)\\}')); if (!m) continue;
        const g = re => { const x = m[1].match(re); return x ? x[1] : null; };
        const v = g(/"speed"\s*:\s*"?(\d+(?:\.\d+)?)/), f = g(/"fuelConsumption"\s*:\s*"?(\d+(?:\.\d+)?)/), c = g(/"cargoCapacity"\s*:\s*"?(\d+)/);
        if (v && f) out.push(`${k} v${v} c${f}${c ? ' s' + c : ''}`);
      }
      if (out.length) parts.push('Vaisseaux du jeu: ' + out.join('; ') + '\n'); else diag.push('vitesses des vaisseaux non lues');
    } catch (e) { diag.push('vaisseaux : ' + e.message); }

    // ---------- server settings ----------
    try {
      const x = new DOMParser().parseFromString(await (await fetch(location.origin + '/api/serverData.xml')).text(), 'text/xml');
      const g = t => x.querySelector(t)?.textContent;
      const sv = ['Parametres de serveur:'];
      if (g('speed')) sv.push(`Vitesse de développement : x${g('speed')}`);
      if (g('researchDurationDivisor')) sv.push(`Vitesse de recherche : x${(+g('speed') || 1) * (+g('researchDurationDivisor') || 1)}`);
      if (g('debrisFactor')) sv.push(`Flotte dans le champ de débris +${Math.round(parseFloat(g('debrisFactor')) * 100)} %`);
      if (g('debrisFactorDef')) sv.push(`Installations de défense dans le champ de débris +${Math.round(parseFloat(g('debrisFactorDef')) * 100)} %`);
      if (g('deuteriumInDebris') === '1') sv.push('Deutérium dans les champs de débris');
      if (g('galaxies')) sv.push(`Nombre de galaxies: ${g('galaxies')}`);
      const fp = g('speedFleetPeaceful') || g('speedFleet'); if (fp) sv.push(`Vitesse de flotte des unités pacifiques : x${fp}`);
      const fw = g('speedFleetWar') || g('speedFleet'); if (fw) sv.push(`Vitesse de flotte des unités de guerre : x${fw}`);
      try { const hx = new DOMParser().parseFromString(await (await fetch(location.origin + '/api/highscore.xml?category=1&type=0')).text(), 'text/xml');
        const top = hx.querySelector('player[position="1"]'); if (top) sv.push(`Points du top 1: ${Math.round(parseFloat(top.getAttribute('score')))}`); } catch (e) { diag.push('classement : ' + e.message); }
      parts.push(sv.join('\n'));
    } catch (e) { diag.push('serverData : ' + e.message); }

    // ---------- the universe, from the game's public API: every player near you, to find the planets you never spied ----------
    // players.xml (status: i inactive, I inactive 28 days, v vacation, b banned, a admin), universe.xml (planets, refreshed weekly),
    // highscore.xml (points: 0 total, 1 economy, 3 military). Kept: your galaxies and the next ones, players you can attack.
    try {
      const xml = async u => new DOMParser().parseFromString(await (await fetch(location.origin + '/api/' + u)).text(), 'text/xml');
      const [pl, un, hT, hE, hM, sd] = await Promise.all(['players.xml', 'universe.xml', 'highscore.xml?category=1&type=0', 'highscore.xml?category=1&type=1', 'highscore.xml?category=1&type=3', 'serverData.xml'].map(xml));
      const sc = d => { const o = {}; d.querySelectorAll('player').forEach(p => { o[p.getAttribute('id')] = Math.round(parseFloat(p.getAttribute('score')) || 0); }); return o; };
      const T = sc(hT), E = sc(hE), M = sc(hM);
      const me = document.querySelector('meta[name="ogame-player-id"]')?.content || '';
      const lim = +(sd.querySelector('newbieProtectionLimit')?.textContent || 0), high = +(sd.querySelector('newbieProtectionHigh')?.textContent || 0);
      const gals = new Set(); planets.forEach(p => { const g = +p.coords.split(':')[0]; if (g) [g - 1, g, g + 1].forEach(x => gals.add(x)); });
      const myPts = T[me] || 0;
      // newbie protection: under the low limit you cannot hit someone 5 times smaller than you, up to the high one 10 times
      const shielded = t => high > 0 && t < high && myPts >= (t < lim ? 5 : 10) * t;
      const who = {}; pl.querySelectorAll('player').forEach(p => { who[p.getAttribute('id')] = { name: p.getAttribute('name') || '?', st: p.getAttribute('status') || '' }; });
      const by = {}; un.querySelectorAll('planet').forEach(p => { const id = p.getAttribute('player'), c = p.getAttribute('coords') || ''; if (!id || id === me || !gals.has(+c.split(':')[0])) return;
        (by[id] = by[id] || []).push(c + (p.querySelector('moon') ? 'L' : '')); });
      const rows = []; for (const [id, cs] of Object.entries(by)) { const w = who[id]; if (!w || /[vba]/.test(w.st) || shielded(T[id] || 0)) continue;
        rows.push(`Joueur univers: ${id}|${w.st}|${T[id] || 0}|${E[id] || 0}|${M[id] || 0}|${cs.join(',')}|${w.name.replace(/[\r\n|]/g, ' ')}`); }
      parts.push(['Univers du serveur:', `Adresse du jeu: ${location.origin}`, `Mon joueur: ${me} ${myPts}`, `Protection debutants: ${lim} ${high}`, `Univers lu: ${Date.now()}`, ...rows].join('\n') + '\n');
      if (!rows.length) diag.push('univers : aucun joueur lu');
    } catch (e) { diag.push('univers : ' + e.message); }

    const offs = [...document.querySelectorAll('#officers a')].filter(a => /\bon\b/.test(a.className)).map(a => (a.className.match(/\b(commander|admiral|engineer|geologist|technocrat)\b/) || [])[1]).filter(Boolean);
    const head = 'Date export: ' + Date.now() + '\n' + (document.querySelector('#officers') ? 'Officiers actifs: ' + (offs.join(', ') || 'aucun') + '\n' : '');
    const text = head + '\n' + parts.join('\n');
    show(text, `Export prêt : ${planets.length} planètes, ${done} pages lues.` + (diag.length ? ' À vérifier : ' + diag.join(' ; ') : ''));
  } catch (e) { msg('Erreur : ' + e.message); }
  window.__ogExportRunning = false;
})();
