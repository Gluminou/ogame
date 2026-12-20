// OGame combat simulator: units, spy report parser, Monte Carlo battle engine.
const CB = (() => {
  // id: [name FR, metal, crystal, deut, shield, attack, cargo, isDefense, aliases]
  const U = {
    LF: ['Chasseur léger', 3000, 1000, 0, 10, 50, 50, 0, ['chasseur leger']],
    HF: ['Chasseur lourd', 6000, 4000, 0, 25, 150, 100, 0, ['chasseur lourd', 'chasseeur lourd']],
    Cr: ['Croiseur', 20000, 7000, 2000, 50, 400, 800, 0, ['croiseur']],
    BS: ['Vaisseau de bataille', 45000, 15000, 0, 200, 1000, 1500, 0, ['vaisseau de bataille']],
    BC: ['Traqueur', 30000, 40000, 15000, 400, 700, 750, 0, ['traqueur']],
    Bo: ['Bombardier', 50000, 25000, 15000, 500, 1000, 500, 0, ['bombardier']],
    De: ['Destructeur', 60000, 50000, 15000, 500, 2000, 2000, 0, ['destructeur']],
    RIP: ['Étoile de la mort', 5000000, 4000000, 1000000, 50000, 200000, 1000000, 0, ['etoile de la mort']],
    Re: ['Faucheur', 85000, 55000, 20000, 700, 2800, 10000, 0, ['faucheur']],
    PF: ['Éclaireur', 8000, 15000, 8000, 100, 200, 10000, 0, ['eclaireur']],
    SC: ['Petit transporteur', 2000, 2000, 0, 10, 5, 5000, 0, ['petit transporteur']],
    LC: ['Grand transporteur', 6000, 6000, 0, 25, 5, 25000, 0, ['grand transporteur']],
    Col: ['Vaisseau de colonisation', 10000, 20000, 10000, 100, 50, 7500, 0, ['vaisseau de colonisation']],
    Rec: ['Recycleur', 10000, 6000, 2000, 10, 1, 20000, 0, ['recycleur']],
    EP: ['Sonde d\'espionnage', 0, 1000, 0, 0.01, 0.01, 0, 0, ['sonde d espionnage', 'sonde d espionage']],
    Sat: ['Satellite solaire', 0, 2000, 500, 1, 1, 0, 0, ['satellite solaire']],
    Cw: ['Foreuse', 2000, 2000, 1000, 1, 1, 0, 0, ['foreuse']],
    RL: ['Lanceur de missiles', 2000, 0, 0, 20, 80, 0, 1, ['lanceur de missiles']],
    LL: ['Artillerie laser légère', 1500, 500, 0, 25, 100, 0, 1, ['artillerie laser legere']],
    HL: ['Artillerie laser lourde', 6000, 2000, 0, 100, 250, 0, 1, ['artillerie laser lourde']],
    GC: ['Canon de Gauss', 20000, 15000, 2000, 200, 1100, 0, 1, ['canon de gauss']],
    IC: ['Artillerie à ions', 5000, 3000, 0, 500, 150, 0, 1, ['artillerie a ions']],
    PT: ['Lanceur de plasma', 50000, 50000, 30000, 300, 3000, 0, 1, ['lanceur de plasma']],
    SS: ['Petit bouclier', 10000, 10000, 0, 2000, 1, 0, 1, ['petit bouclier']],
    LS: ['Grand bouclier', 50000, 50000, 0, 10000, 1, 0, 1, ['grand bouclier']],
  };
  const SHIPS = ['LF', 'HF', 'Cr', 'BS', 'BC', 'Bo', 'De', 'RIP', 'Re', 'PF', 'SC', 'LC', 'Col', 'Rec', 'EP', 'Sat', 'Cw'];
  const ATTACK_SHIPS = SHIPS.filter(k => !['Sat', 'Cw'].includes(k));
  const DEFS = ['RL', 'LL', 'HL', 'GC', 'IC', 'PT', 'SS', 'LS'];
  const base5 = { EP: 5, Sat: 5, Cw: 5 };
  const RF = {
    LF: { ...base5 }, HF: { ...base5, SC: 3 }, Cr: { ...base5, LF: 6, RL: 10 }, BS: { ...base5, PF: 5 },
    BC: { ...base5, SC: 3, LC: 3, HF: 4, Cr: 4, BS: 7 }, Bo: { ...base5, RL: 20, LL: 20, HL: 10, IC: 10, GC: 5, PT: 5 },
    De: { ...base5, BC: 2, LL: 10 }, Re: { ...base5, BS: 7, Bo: 4, De: 3 }, PF: { ...base5, Cr: 3, LF: 3, HF: 2 },
    SC: { ...base5 }, LC: { ...base5 }, Col: { ...base5 }, Rec: { ...base5 },
    RIP: { SC: 250, LC: 250, LF: 200, HF: 100, Cr: 33, BS: 30, BC: 15, Bo: 25, De: 5, Col: 250, Rec: 250, EP: 1250, Sat: 1250, Cw: 1250, RL: 200, LL: 200, HL: 100, GC: 50, IC: 100, Re: 10, PF: 30 },
  };

  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`']/g, ' ').replace(/[^a-z0-9.,\s:]+/g, ' ').replace(/[ \t]+/g, ' ');
  const num = s => {
    if (!s) return 0; let t = s.trim().toLowerCase().replace(/\s/g, ''); let mult = 1;
    if (/(mrd|bn|b)$/.test(t)) { mult = 1e9; t = t.replace(/(mrd|bn|b)$/, ''); }
    else if (t.endsWith('m')) { mult = 1e6; t = t.slice(0, -1); } else if (t.endsWith('k')) { mult = 1e3; t = t.slice(0, -1); }
    if (mult > 1) return Math.round(parseFloat(t.replace(',', '.')) * mult) || 0;
    return parseInt(t.replace(/[.,]/g, ''), 10) || 0;
  };
  const NUM = '([0-9][0-9.,]*\\s*(?:mrd|m|k)?)(?![a-z])';

  // Parse a spy report (FR) or a "Nom: nombre" list
  function parseReport(text) {
    const t = norm(text);
    const out = { units: {}, tech: {}, res: {}, found: 0 };
    const grabIn = (txt, alias) => { const re = new RegExp('(?:^|[^a-z])' + alias.replace(/ /g, '\\s+') + '\\s*:?\\s*' + NUM, 'g'); let m, v = null; while ((m = re.exec(txt))) v = num(m[1]); return v; };
    const grab = alias => grabIn(t, alias);
    // "Réparations en cours": wrecks being repaired in the space dock. They do not fight: kept apart, never counted as the fleet.
    const rep = t.match(/(?:^|\n)\s*reparations en cours\s*\r?\n([\s\S]*?)(?=\r?\n\s*(?:defenses?|batiments?|recherches?|flottes?)\s*\r?(?:\n|$)|$)/);
    const tU = rep ? t.replace(rep[0], '\n') : t;
    if (rep && !/aucune donnee fiable/.test(rep[1])) { out.repair = {}; for (const [k, u] of Object.entries(U)) for (const a of u[8]) { const v = grabIn(rep[1], a); if (v != null) { out.repair[k] = v; break; } } }
    for (const [k, u] of Object.entries(U)) for (const a of u[8]) { const v = grabIn(tU, a); if (v != null) { out.units[k] = v; out.found++; break; } }
    const TECH = { esp: ['technologie espionnage', 'technologie d espionnage'], weap: ['technologie armes', 'technologie des armes'], shield: ['technologie bouclier', 'technologie des boucliers', 'technologie de bouclier'], armour: ['technologie protection des vaisseaux spatiaux', 'technologie de protection des vaisseaux spatiaux', 'protection des vaisseaux spatiaux'], hyper: ['technologie hyperespace'] };
    for (const [k, arr] of Object.entries(TECH)) for (const a of arr) { const v = grab(a); if (v != null) { out.tech[k] = v; out.found++; break; } }
    const RES = { m: '(?<!de\\s)metal', c: '(?<!de\\s)cristal', d: '(?<!de\\s)(?<!en\\s)deuterium' };
    // the debris field block repeats Métal / Cristal / Deutérium: read the planet's resources before it, the debris inside it
    const dfAt = t.search(/champ de debris/); const tRes = dfAt >= 0 ? t.slice(0, dfAt) : t;
    const tDf = dfAt >= 0 ? t.slice(dfAt).split(/\n\s*(?:flottes?|defense|batiments?|recherche)\s*\n/)[0] : '';
    const lastNum = (txt, a) => { const re = new RegExp('(?:^|[^a-z])' + a + '\\s*:?\\s*' + NUM, 'g'); let m, v = null; while ((m = re.exec(txt))) v = num(m[1]); return v; };
    for (const [k, a] of Object.entries(RES)) { const v = lastNum(tRes, a); if (v != null) { out.res[k] = v; out.found++; } }
    if (tDf) { out.df = {}; for (const [k, a] of Object.entries(RES)) { const v = lastNum(tDf, a); if (v != null) out.df[k] = v; } }
    const lm = t.match(/butin\s*:?\s*(\d{1,3})(?!\d)/); if (lm) out.lootPct = +lm[1];
    const cm = t.match(/classe\s*:\s*(le |la )?(collecteur|general|explorateur)/); if (cm) out.cls = cm[2];
    out.noResearch = /recherche\s+aucune donnee fiable/.test(t);
    const pm = text.match(/\[(\d+:\d+:\d+)\]/); if (pm) out.coords = pm[1];
    const dm = text.match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/); if (dm) out.date = { y: +dm[3], mo: +dm[2], d: +dm[1], h: +dm[4], mi: +dm[5], s: +dm[6] };
    const nm = text.match(/(?:Planète|Lune)\s*\n?\s*([^\[\n]*?)\s*\[\d+:\d+:\d+\]/i); if (nm) out.planetName = nm[1].trim();
    out.isMoon = /de\s+Lune/i.test(text);
    // which sections the probes could read: 'shown', 'hidden' (espionage level too low) or 'missing'
    const L = text.split(/\r?\n/).map(l => /:/.test(l) ? '#' + norm(l) : norm(l).replace(/[.]+$/, '').trim()); // lines with ':' are summaries, not section headers
    const sec = {}; const HEAD = { fleet: ['flottes', 'flotte', 'vaisseaux'], def: ['defense', 'defenses'], build: ['batiment', 'batiments'], lfb: ['batiments des formes de vie'], research: ['recherche', 'recherches'], lfr: ['recherche des formes de vie'] };
    for (const [k, names] of Object.entries(HEAD)) {
      const i = L.findIndex(l => names.includes(l)); if (i < 0) { sec[k] = 'missing'; continue; }
      const next = L.slice(i + 1).find(l => l.length) || '';
      sec[k] = /aucune donnee fiable|niveau d.espionnage trop|trop faible/.test(next) ? 'hidden' : 'shown';
    }
    // sections are cumulative: a later one shown means the earlier ones were readable too
    const order = ['fleet', 'def', 'build', 'research'];
    for (let i = order.length - 1; i > 0; i--) if (sec[order[i]] === 'shown') for (let j = 0; j < i; j++) if (sec[order[j]] !== 'shown') sec[order[j]] = 'shown';
    out.sections = sec;
    out.fleetKnown = sec.fleet === 'shown'; out.defKnown = sec.def === 'shown';
    const sv = (re) => { const m = text.match(re); return m ? num(norm(m[1])) : null; };
    { const m = t.match(/missiles? d.?interception\s*:?\s*([0-9][0-9.]*)/); out.abm = m ? num(m[1]) : 0; }
    out.summary = { fleet: sv(/Flottes?\s*:\s*\n?\s*([0-9][0-9.,]*\s*[kKmM]?)/), def: sv(/D[ée]fenses?\s*:\s*\n?\s*([0-9][0-9.,]*\s*[kKmM]?)/) };
    const jm = text.match(/Joueur\s*:\s*([^\n]+)/i); if (jm) out.player = jm[1].trim();
    // the player's status, on the line under the name: (i) inactive, (I) inactive for 28 days, (ph) honourable target, (o) outlaw, (v) vacation
    { const sm = text.match(/Joueur\s*:\s*[^\n]+\n\s*\(([a-zA-Z ]{1,8})\)/i); if (sm) out.status = sm[1].trim(); }
    const am = t.match(/activite sur cette planete dans les (\d+) dernieres minutes/); if (am) out.activity = +am[1];
    return out;
  }

  // Build a side: {units:{k:n}, tech:{weap,shield,armour}}
  function buildSide(side) {
    const types = [], hullInit = [], hull = [], shieldMax = [], attack = [];
    const tw = 1 + 0.1 * (side.tech.weap || 0), ts = 1 + 0.1 * (side.tech.shield || 0), ta = 1 + 0.1 * (side.tech.armour || 0);
    const keys = Object.keys(side.units).filter(k => side.units[k] > 0 && U[k]);
    for (const k of keys) {
      const u = U[k]; const h = (u[1] + u[2]) / 10 * ta;
      for (let i = 0; i < side.units[k]; i++) { types.push(k); hullInit.push(h); hull.push(h); shieldMax.push(u[4] * ts); attack.push(u[5] * tw); }
    }
    return { types, hullInit, hull, shieldMax, attack, shield: shieldMax.slice() };
  }

  // ---- fast fight: typed arrays, unit types as small integers, rapid fire as one table ----
  const KEYS = Object.keys(U), KI = {}; KEYS.forEach((k, i) => KI[k] = i);
  const NT = KEYS.length, AGAIN = new Float64Array(NT * NT);
  for (const a in RF) for (const b in RF[a]) if (KI[a] != null && KI[b] != null && RF[a][b] > 1) AGAIN[KI[a] * NT + KI[b]] = (RF[a][b] - 1) / RF[a][b];
  // one side laid out once; each run only copies its hulls
  function sideTemplate(side) {
    const tw = 1 + 0.1 * (side.tech.weap || 0), ts = 1 + 0.1 * (side.tech.shield || 0), ta = 1 + 0.1 * (side.tech.armour || 0);
    const keys = Object.keys(side.units).filter(k => side.units[k] > 0 && U[k]); let n = 0; keys.forEach(k => n += side.units[k]);
    const type = new Int16Array(n), hullInit = new Float64Array(n), shieldMax = new Float64Array(n), attack = new Float64Array(n), bounce = new Float64Array(n);
    let p = 0; for (const k of keys) { const u = U[k], h = (u[1] + u[2]) / 10 * ta, sm = u[4] * ts, at = u[5] * tw, ti = KI[k];
      for (let i = 0; i < side.units[k]; i++, p++) { type[p] = ti; hullInit[p] = h; shieldMax[p] = sm; attack[p] = at; bounce[p] = sm * 0.01; } }
    return { n, type, hullInit, shieldMax, attack, bounce };
  }
  function fightT(A, D, hA, hD, rnd) {
    const sA = new Float64Array(A.n), sD = new Float64Array(D.n);
    let la = new Int32Array(A.n), ld = new Int32Array(D.n), na = 0, nd = 0;
    for (let i = 0; i < A.n; i++) la[na++] = i; for (let i = 0; i < D.n; i++) ld[nd++] = i;
    let rounds = 0;
    const fire = (S, Sl, Sn, T, Th, Ts, Tl, Tn) => {
      for (let q = 0; q < Sn; q++) { const i = Sl[q], dmg = S.attack[i], row = S.type[i] * NT;
        for (;;) { const j = Tl[(rnd() * Tn) | 0];
          if (Th[j] > 0 && dmg >= T.bounce[j]) { let d = dmg; const sh = Ts[j];
            if (sh >= d) { Ts[j] = sh - d; d = 0; } else { d -= sh; Ts[j] = 0; }
            if (d > 0) { const h = Th[j] - d; Th[j] = h; const hi = T.hullInit[j]; if (h > 0 && h < 0.7 * hi && rnd() < 1 - h / hi) Th[j] = 0; } }
          const ag = AGAIN[row + T.type[j]]; if (!(ag > 0 && rnd() < ag)) break; } }
    };
    for (let r = 0; r < 6; r++) {
      if (!na || !nd) break; rounds++;
      for (let q = 0; q < na; q++) { const i = la[q]; sA[i] = A.shieldMax[i]; }
      for (let q = 0; q < nd; q++) { const i = ld[q]; sD[i] = D.shieldMax[i]; }
      fire(A, la, na, D, hD, sD, ld, nd);
      fire(D, ld, nd, A, hA, sA, la, na);
      let k = 0; for (let q = 0; q < na; q++) if (hA[la[q]] > 0) la[k++] = la[q]; na = k;
      k = 0; for (let q = 0; q < nd; q++) if (hD[ld[q]] > 0) ld[k++] = ld[q]; nd = k;
    }
    return { rounds, winner: !nd && na ? 'A' : !na && nd ? 'D' : 'draw' };
  }
  function countAliveT(T, h) { const c = {}; for (let i = 0; i < T.n; i++) if (h[i] > 0) { const k = KEYS[T.type[i]]; c[k] = (c[k] || 0) + 1; } return c; }
  // kept for callers that want a side as plain arrays
  function fight(A, D, rnd) {
    const sides = [A, D];
    let rounds = 0;
    const alive = s => { const idx = []; for (let i = 0; i < s.hull.length; i++) if (s.hull[i] > 0) idx.push(i); return idx; };
    let aliveA = alive(A), aliveD = alive(D);
    for (let r = 0; r < 6; r++) {
      if (!aliveA.length || !aliveD.length) break;
      rounds++;
      for (const s of sides) for (const i of (s === A ? aliveA : aliveD)) s.shield[i] = s.shieldMax[i];
      const fire = (S, Sa, T, Ta) => {
        for (const i of Sa) {
          const myType = S.types[i]; const rf = RF[myType]; const dmg = S.attack[i];
          let again = true;
          while (again) {
            const j = Ta[(rnd() * Ta.length) | 0];
            if (T.hull[j] > 0 && dmg >= T.shieldMax[j] * 0.01) {
              let d = dmg;
              if (T.shield[j] >= d) { T.shield[j] -= d; d = 0; } else { d -= T.shield[j]; T.shield[j] = 0; }
              if (d > 0) {
                T.hull[j] -= d;
                if (T.hull[j] > 0 && T.hull[j] < 0.7 * T.hullInit[j] && rnd() < 1 - T.hull[j] / T.hullInit[j]) T.hull[j] = 0;
              }
            }
            const r2 = rf && rf[T.types[j]];
            again = !!r2 && rnd() < (r2 - 1) / r2;
          }
        }
      };
      fire(A, aliveA, D, aliveD);
      fire(D, aliveD, A, aliveA);
      aliveA = alive(A); aliveD = alive(D);
    }
    return { rounds, winner: !aliveD.length && aliveA.length ? 'A' : !aliveA.length && aliveD.length ? 'D' : !aliveA.length && !aliveD.length ? 'draw' : 'draw' };
  }

  function countAlive(s) { const c = {}; for (let i = 0; i < s.hull.length; i++) if (s.hull[i] > 0) c[s.types[i]] = (c[s.types[i]] || 0) + 1; return c; }

  function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  // opts: {runs, lootPct, dfShips, dfDef, dfDeut, attackerCollector, hyperA}
  function simulate(att, def, opts) {
    const runs = opts.runs || 200; const rnd = opts.rnd || mulberry(12345);
    const stat = { A: 0, D: 0, draw: 0, rounds: 0, lossA: {}, lossD: {}, survA: {}, n: runs };
    const TA = sideTemplate(att), TD = sideTemplate(def);
    for (let r = 0; r < runs; r++) {
      const hA = TA.hullInit.slice(), hD = TD.hullInit.slice();
      const res = fightT(TA, TD, hA, hD, rnd);
      stat[res.winner]++; stat.rounds += res.rounds;
      const ca = countAliveT(TA, hA), cd = countAliveT(TD, hD);
      for (const k in att.units) { const lost = (att.units[k] || 0) - (ca[k] || 0); stat.lossA[k] = (stat.lossA[k] || 0) + lost; stat.survA[k] = (stat.survA[k] || 0) + (ca[k] || 0); }
      for (const k in def.units) { const lost = (def.units[k] || 0) - (cd[k] || 0); stat.lossD[k] = (stat.lossD[k] || 0) + lost; }
    }
    for (const o of [stat.lossA, stat.lossD, stat.survA]) for (const k in o) o[k] /= runs;
    stat.rounds /= runs;
    const val = (loss, filter) => { const v = [0, 0, 0]; for (const k in loss) if (filter(k)) { v[0] += loss[k] * U[k][1]; v[1] += loss[k] * U[k][2]; v[2] += loss[k] * U[k][3]; } return v; };
    stat.costA = val(stat.lossA, () => true); stat.costD = val(stat.lossD, () => true);
    const shipsLost = [val(stat.lossA, k => !U[k][7]), val(stat.lossD, k => !U[k][7])];
    const defLost = val(stat.lossD, k => U[k][7]);
    const f = opts.dfShips ?? 0.3, fd = opts.dfDef ?? 0;
    stat.debris = [0, 1, 2].map(i => (i === 2 && !opts.dfDeut) ? 0 : (shipsLost[0][i] + shipsLost[1][i]) * f + defLost[i] * fd);
    const cargoMult = 1 + 0.05 * (opts.hyperA || 0);
    let cap = 0; for (const k in stat.survA) { let c = U[k][6] * (cargoMult + (opts.attackerCollector && (k === 'SC' || k === 'LC') ? 0.25 : 0)); cap += stat.survA[k] * c; }
    stat.cargo = cap;
    const res = def.res || {}; const lp = opts.lootPct ?? 0.5;
    const avail = [(res.m || 0) * lp, (res.c || 0) * lp, (res.d || 0) * lp];
    const winShare = stat.A / runs;
    // plunder: fill evenly, capped by capacity
    const loot = [0, 0, 0]; let left = cap; const want = avail.slice();
    for (let pass = 0; pass < 3 && left > 1; pass++) { const n = want.filter(x => x > 0).length; if (!n) break; const share = left / n; for (let i = 0; i < 3; i++) if (want[i] > 0) { const take = Math.min(want[i], share); loot[i] += take; want[i] -= take; left -= take; } }
    stat.lootIfWin = loot; stat.lootAvail = avail; stat.winShare = winShare;
    stat.lootExpected = loot.map(x => x * winShare);
    return stat;
  }


  // Smallest-cost fleet reaching minWin: start from everything available, remove ships while the cost
  // (expected losses + fuel, in metal units) does not go up. cfg: {minWin, fixed, cost(units)->extra, ratioC, ratioD, runs, maxEvals}
  function optimize(avail, tech, def, opts, cfg) {
    const combat = ['LF','HF','Cr','BS','BC','Bo','De','RIP','Re','PF'];
    const types = combat.filter(k => (avail[k] || 0) > 0);
    const fixed = cfg.fixed || {}; let evals = 0; const cache = new Map();
    // the search compares fleets on a few fights each; only the finalists are fought again in full
    const full_runs = cfg.runs || 100; let quick = Math.min(full_runs, cfg.searchRuns || 16);
    const evalU = u => {
      const all = Object.assign({}, u); for (const k in fixed) all[k] = (all[k] || 0) + fixed[k];
      Object.keys(all).forEach(k => { if (!all[k]) delete all[k]; });
      const key = JSON.stringify(all); if (cache.has(key)) return cache.get(key);
      if (!Object.keys(all).length) return null;
      evals++;
      const st = simulate({ units: all, tech }, def, Object.assign({}, opts, { runs: quick }));
      const loss = st.costA[0] + st.costA[1] * cfg.ratioC + st.costA[2] * cfg.ratioD;
      const extra = cfg.cost ? cfg.cost(all) : 0;
      const r = { units: all, esc: Object.assign({}, u), st, win: st.A / st.n, loss, obj: loss + extra, value: Object.entries(all).reduce((a, [k, n]) => a + n * (U[k][1] + U[k][2] + U[k][3]), 0) };
      cache.set(key, r); return r;
    };
    const descend = (start, budget) => {
      let best = evalU(start); if (!best || best.win < cfg.minWin) return best;
      const limit = evals + budget; let improved = true;
      while (improved && evals < limit) {
        improved = false;
        for (const f of fracs) {
          for (const k of types) {
            if (!best.esc[k]) continue;
            const n = best.esc[k]; const drop = f === 0 ? 1 : Math.max(1, Math.floor(n * f));
            const e = evalU(Object.assign({}, best.esc, { [k]: n - drop })); if (better(e, best)) { best = e; improved = true; }
            if (evals >= limit) break;
          }
          if (improved) break;
        }
      }
      return best;
    };
    const better = (a, b) => a && a.win >= cfg.minWin && (a.obj < b.obj - 1 || (a.obj <= b.obj + Math.max(50, b.obj * 0.01) && a.value < b.value));
    const fracs = [1, 0.5, 0.25, 0.1, 0];
    const full = {}; types.forEach(k => full[k] = avail[k]);
    const fullE = evalU(full); if (!fullE) return null;
    if (fullE.win < cfg.minWin) { // checked in full before giving up
      if (quick >= full_runs) return { impossible: true, best: fullE, evals };
      const q0 = quick; quick = full_runs; cache.clear(); const chk = evalU(full); quick = q0; cache.clear();
      if (!chk || chk.win < cfg.minWin) return { impossible: true, best: chk || fullE, evals };
      cache.set(JSON.stringify(chk.units), Object.assign({}, chk, { win: cfg.minWin })); }
    // several starting points (whole fleet, then each type alone and the main pairs) to avoid a local optimum
    const starts = [full];
    types.forEach(k => starts.push({ [k]: avail[k] }));
    for (let i = 0; i < types.length; i++) for (let j = i + 1; j < types.length; j++) starts.push({ [types[i]]: avail[types[i]], [types[j]]: avail[types[j]] });
    const total = cfg.maxEvals || 120; const per = Math.max(8, Math.floor(total / starts.length));
    let best = fullE;
    for (const s of starts) { if (evals >= total) break; const r = descend(s, per); if (r && r.win >= cfg.minWin && (r.obj < best.obj - 1 || (r.obj <= best.obj + Math.max(50, best.obj * 0.01) && r.value < best.value))) best = r; }
    // finalists, fought again with every run: the cheapest that still wins often enough
    if (quick < full_runs) {
      const fin = [...cache.values()].filter(e => e && e.win >= cfg.minWin).sort((a, b) => a.obj - b.obj).slice(0, 4);
      if (!fin.includes(best)) fin.push(best);
      quick = full_runs; cache.clear(); let pick = null;
      for (const e of fin) { const fullR = evalU(e.esc); if (fullR && fullR.win >= cfg.minWin && (!pick || fullR.obj < pick.obj)) pick = fullR; }
      if (!pick) { const all = evalU(full); if (!all || all.win < cfg.minWin) return { impossible: true, best: all || fullE, evals }; pick = all; }
      best = pick;
    }
    return { best, evals };
  }

  // split a paste holding several spy reports
  function splitReports(text) {
    const parts = text.split(/(?=Rapport d.espionnage de)/i).map(s => s.trim()).filter(s => s.length > 40);
    return parts.length ? parts : [text];
  }
  // ship speeds (base) and drive used
  const SPEED = { LF: [12500, 'comb'], HF: [10000, 'imp'], Cr: [15000, 'imp'], BS: [10000, 'hd'], BC: [10000, 'hd'], Bo: [4000, 'imp'], De: [5000, 'hd'], RIP: [100, 'hd'], Re: [7000, 'hd'], PF: [12000, 'hd'], SC: [5000, 'comb'], LC: [7500, 'comb'], Col: [2500, 'imp'], Rec: [2000, 'comb'], EP: [100000000, 'comb'] };
  const FUEL = { LF: 20, HF: 75, Cr: 300, BS: 500, BC: 250, Bo: 700, De: 1000, RIP: 1, Re: 1100, PF: 300, SC: 10, LC: 50, Col: 1000, Rec: 300, EP: 1 };
  // the game's own figures (speed, consumption, hold of each ship with every bonus: class, lifeforms...), read by the export
  let LIVE = {};
  function setLive(m){ LIVE = m || {}; }
  const fuelOf = k => (LIVE[k] && LIVE[k].f) || FUEL[k] || 0;
  // fuel for one way: the game's formula, each ship at its own share of the fleet's speed (faster ships burn less)
  function fleetFuel(units, d, pct, R, collector, fsp){
    const ks = Object.keys(units).filter(k => units[k] > 0); if (!ks.length) return 0;
    const vmin = Math.min(...ks.map(k => shipSpeed(k, R, collector))), T = (10 + 3500 * (100 / (pct || 100)) * Math.sqrt(10 * d / vmin)) / (fsp || 1);
    return Math.round(1 + ks.reduce((a, k) => { const spd = 35000 / (T * (fsp || 1) - 10) * Math.sqrt(d * 10 / shipSpeed(k, R, collector));
      return a + units[k] * fuelOf(k) * d / 35000 * (spd / 10 + 1) ** 2; }, 0)); }
  function shipSpeed(k, R, collector) {
    if (LIVE[k] && LIVE[k].v) return LIVE[k].v;
    const [base, drv] = SPEED[k] || [10000, 'comb'];
    const lvl = drv === 'comb' ? (R.rComb || 0) : drv === 'imp' ? (R.rImp || 0) : (R.rHD || 0);
    const per = drv === 'comb' ? 0.1 : drv === 'imp' ? 0.2 : 0.3;
    return base * (1 + per * lvl + (collector && (k === 'SC' || k === 'LC') ? 1 : 0));
  }
  // ---------- interplanetary missiles (IPM): they destroy defences before the fleet arrives ----------
  // each missile: 12 000 damage, +10 % per level of YOUR weapons; a defence holds (metal + crystal) / 10, +10 % per level of HIS armour.
  // anti-ballistic missiles stop one IPM each. The chosen target is hit first, the rest goes to the other defences, cheapest first.
  // Destroyed defences are not rebuilt at 70 % and leave no debris.
  const IPM_COST = [12500, 2500, 10000];
  const IPM_ORDER = ['RL', 'LL', 'HL', 'GC', 'IC', 'PT', 'SS', 'LS'];
  function ipmStrike(units, n, cfg) {
    const left = Object.assign({}, units); const destroyed = {};
    const hits = Math.max(0, n - (cfg.abm || 0)); let dmg = hits * 12000 * (1 + 0.1 * (cfg.weap || 0));
    const hull = k => (U[k][1] + U[k][2]) / 10 * (1 + 0.1 * (cfg.armour || 0));
    const order = cfg.primary ? [cfg.primary, ...IPM_ORDER.filter(k => k !== cfg.primary)] : IPM_ORDER;
    for (const k of order) { if (!(left[k] > 0) || dmg <= 0) continue; const kill = Math.min(left[k], Math.floor(dmg / hull(k))); if (kill <= 0) continue;
      left[k] -= kill; destroyed[k] = kill; dmg -= kill * hull(k); if (!left[k]) delete left[k]; }
    return { left, destroyed, hits, intercepted: n - hits };
  }
  const ipmRange = imp => Math.max(0, 5 * (imp || 0) - 1); // systems, same galaxy
  const ipmFlightS = (dSys, speed) => (30 + 60 * dSys) / (speed || 1); // seconds

  // ---------- cannon fodder: how many light fighters to add to cut the losses of this fleet ----------
  // cfg: { ratioC, ratioD, spare: light fighters still on the planet, runs }
  function fodderPlan(att, def, opts, cfg) {
    const val = v => v[0] + v[1] * cfg.ratioC + v[2] * cfg.ratioD;
    const run = u => { const s = simulate({ units: u, tech: att.tech }, def, Object.assign({}, opts, { runs: cfg.runs || 60, rnd: mulberry(4242) })); return { win: s.A / s.n, loss: val(s.costA), st: s }; };
    const base = run(att.units); if (base.loss < 1) return null;
    const ships = Object.entries(att.units).reduce((a, [k, n]) => a + (k === 'LF' ? 0 : n), 0) || 1;
    const spare = cfg.spare || 0, lfCost = val([U.LF[1], U.LF[2], U.LF[3]]), tried = [];
    const ms = new Set([0.25, 0.5, 1, 2, 4, 8].map(f => Math.max(5, Math.round(ships * f)))); if (spare >= 5) ms.add(spare);
    for (const m of ms) { const u = Object.assign({}, att.units); u.LF = (u.LF || 0) + m;
      const r = run(u); if (r.win < base.win - 0.02) continue;
      const toBuild = Math.max(0, m - spare), saving = base.loss - r.loss;
      tried.push(Object.assign(r, { m, toBuild, saving, raids: toBuild ? Math.ceil(toBuild * lfCost / Math.max(saving, 1)) : 0 })); }
    // worth it: losses cut by 15 % at least, and anything to build pays back within 10 raids
    const ok = tried.filter(r => r.loss <= base.loss * 0.85 && r.saving >= 1e4 && r.raids <= 10);
    const best = ok.sort((a, b) => a.loss - b.loss)[0];
    if (!best) return { none: true, base };
    const fromSpare = Math.min(best.m, spare), toBuild = best.m - fromSpare;
    return { m: best.m, fromSpare, toBuild, buildCost: toBuild * lfCost, before: base.loss, after: best.loss, saving: best.saving, raids: best.raids, win: best.win };
  }

  // ---------- defence planner: enough defence that raiding the planet no longer pays for an attacker of your level ----------
  const DEF_REQ = { RL: { sy: 1 }, LL: { sy: 2, rEnergy: 1, rLaser: 3 }, HL: { sy: 4, rEnergy: 3, rLaser: 6 }, GC: { sy: 6, rEnergy: 6, rWeap: 3, rShield: 1 }, IC: { sy: 4, rIon: 4 }, PT: { sy: 8, rPlasma: 7 }, SS: { sy: 1, rShield: 2 }, LS: { sy: 6, rShield: 6 } };
  // budget shares, by cost: several mixes are tried and the cheapest one that does the job wins
  const DEF_MIXES = [
    { RL: 0.30, LL: 0.25, HL: 0.15, GC: 0.20, PT: 0.10 },
    { RL: 0.25, LL: 0.20, HL: 0.10, GC: 0.20, PT: 0.25 },
    { RL: 0.20, LL: 0.15, HL: 0.05, GC: 0.30, PT: 0.30 }, // heavy guns: bombers have no rapid fire on Gauss and plasma
  ];
  const DEF_SHARE = DEF_MIXES[0];
  // cfg: { have:{RL..LS}, sy, R, stock:{m,c,d}, ratioC, ratioD, dfShips, dfDef, dfDeut, lootPct, attackers:[...], threatMsu }
  // Dissuasion, not invulnerability: the planet must be clearly less tempting than an undefended one with the same stock
  // (the best raid on it gains at most 40 % of the loot an open planet would give), within a budget: what a raid would take
  // and a share of the planet's daily production. If the goal is out of reach, the budget buys the step that cuts the raid gain most.
  function planDefense(cfg) { return planOnce(cfg); }
  function planOnce(cfg) {
    const rc = cfg.ratioC, rd = cfg.ratioD, R = cfg.R || {};
    const msuOf = k => U[k][1] + U[k][2] * rc + U[k][3] * rd;
    const ok = k => Object.entries(DEF_REQ[k]).every(([q, l]) => (q === 'sy' ? cfg.sy || 0 : R[q] || 0) >= l);
    const avail = Object.keys(DEF_SHARE).filter(ok);
    const stock = cfg.stock || {}; const lootPct = cfg.lootPct ?? 0.5;
    const lootMsu = ((stock.m || 0) + (stock.c || 0) * rc + (stock.d || 0) * rd) * lootPct;
    const tech = { weap: R.rWeap || 0, shield: R.rShield || 0, armour: R.rArmour || 0 };
    const opts = { dfShips: cfg.dfShips ?? 0.3, dfDef: cfg.dfDef ?? 0, dfDeut: cfg.dfDeut ?? true, lootPct, hyperA: R.rHyper || 0, rnd: mulberry(777) };
    const capLC = 25000 * (1 + 0.05 * (R.rHyper || 0));
    const lc = Math.ceil(lootMsu / capLC) || 0; // the attacker brings the cargo for the loot
    const attackers = (cfg.attackers || ['Cr', 'BS', 'Bo']);
    const val = v => v[0] + v[1] * rc + v[2] * rd;
    const defRes = { m: stock.m || 0, c: stock.c || 0, d: stock.d || 0 };
    // best gain an attacker can make with one ship type (+ cargo) against these defences
    function worst(defUnits) {
      const units = {}; Object.entries(defUnits).forEach(([k, n]) => { if (n > 0) units[k] = n; });
      if (!Object.keys(units).length) return { gain: lootMsu, by: null, n: 1 };
      const def = { units, tech, res: defRes };
      let w = { gain: -Infinity, by: null, n: 0 };
      for (const a of attackers) {
        // an attacker of your level: his fleet is worth at most threatMsu (default: no limit but 20x the loot)
        const cap = Math.max(1, Math.floor(Math.min(20 * Math.max(lootMsu, 1e5), cfg.threatMsu || Infinity) / msuOf(a)));
        const sim = (n, runs) => simulate({ units: lc ? { [a]: n, LC: lc } : { [a]: n }, tech }, def, Object.assign({}, opts, { runs, rnd: mulberry(99) }));
        const wins = n => { const s = sim(n, 10); return s.A / s.n >= 0.9; };
        let hi = 1; while (hi <= cap && !wins(hi)) hi *= 2;
        if (hi > cap) { if (!wins(cap)) continue; hi = cap; }
        let lo = Math.floor(hi / 2); for (let i = 0; i < 6 && hi - lo > 1; i++) { const m = (lo + hi) >> 1; if (wins(m)) hi = m; else lo = m; }
        for (const f of [1, 1.5, 2.5]) {
          const n = Math.min(cap, Math.ceil(hi * f)); if (f > 1 && n === hi) continue; const s = sim(n, 14);
          const gain = val(s.lootIfWin) * (s.A / s.n) + val(s.debris) - val(s.costA);
          if (gain > w.gain) w = { gain, by: a, n };
        }
      }
      return w;
    }
    let mix = DEF_SHARE;
    const plus = k => { // additions for a budget of k (metal units), with the current mix
      const add = {}; if (k <= 0) return add; const tot = avail.reduce((a, t) => a + mix[t], 0);
      avail.forEach(t => { const n = Math.round(k * mix[t] / tot / msuOf(t)); if (n > 0) add[t] = n; });
      if (ok('SS') && !(cfg.have.SS > 0)) add.SS = 1;
      if (ok('LS') && !(cfg.have.LS > 0) && k >= 3 * msuOf('LS')) add.LS = 1;
      return add;
    };
    const merged = add => { const u = Object.assign({}, cfg.have); Object.entries(add).forEach(([k, n]) => { u[k] = (u[k] || 0) + n; }); return u; };
    const costOf = add => { const c = [0, 0, 0]; Object.entries(add).forEach(([k, n]) => { c[0] += n * U[k][1]; c[1] += n * U[k][2]; c[2] += n * U[k][3]; }); return c; };
    const now = worst(cfg.have), goal = 0.4 * lootMsu;
    if (now.gain <= goal) return { safe: true, add: {}, cost: [0, 0, 0], lootMsu, goal, before: now, after: now };
    if (!avail.length) return { safe: false, noShipyard: true, add: {}, cost: [0, 0, 0], lootMsu, goal, before: now, after: now };
    const budget = Math.max(2e4, Math.min(1.5 * lootMsu, cfg.budget || Infinity)); let best = null, step = null; const tried = [];
    const mixes = avail.includes('PT') ? DEF_MIXES : DEF_MIXES.slice(0, 1);
    for (const m of mixes) {
      mix = m;
      let k = Math.min(budget, Math.max(2e4, lootMsu * 0.1)), w = worst(merged(plus(k)));
      while (w.gain > goal && k < budget) { k = Math.min(budget, k * 2); w = worst(merged(plus(k))); }
      if (w.gain > goal) { if (!step || w.gain < step.w.gain) step = { add: plus(k), w }; continue; } // out of reach: the budget's best step
      let lo = k / 2, hi = k, wHi = w;
      for (let i = 0; i < 5; i++) { const md = (lo + hi) / 2; const wm = worst(merged(plus(md))); if (wm.gain <= goal) { hi = md; wHi = wm; } else lo = md; }
      const add = plus(hi); const v = val(costOf(add)); tried.push({ v, add });
      if (!best || v < best.v) best = { add, v, w: wHi };
    }
    if (!best) return { safe: false, partial: true, add: step.add, cost: costOf(step.add), lootMsu, goal, budget, before: now, after: step.w };
    return { safe: false, add: best.add, cost: costOf(best.add), lootMsu, goal, budget, before: now, after: best.w, tried };
  }

  return { U, SHIPS, ATTACK_SHIPS, DEFS, RF, parseReport, planDefense, DEF_REQ, fodderPlan, ipmStrike, ipmRange, ipmFlightS, IPM_COST, splitReports, simulate, optimize, buildSide, num, shipSpeed, FUEL, setLive, fuelOf, fleetFuel };
})();
if (typeof module !== 'undefined') module.exports = CB;
