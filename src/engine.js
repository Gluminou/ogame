// OGame planner engine: parse export text, compute production, energy, storage, ROI and recommendations.
const OG = (() => {
  const norm = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  // key -> list of accepted (normalized) labels
  const LABELS = {
    metal: ['mine de metal'], crystal: ['mine de cristal'], deut: ['synthetiseur de deuterium'],
    solar: ['centrale electrique solaire'], fusion: ['centrale electrique de fusion'], sats: ['satellite solaire'],
    stM: ['hangar de metal'], stC: ['hangar de cristal'], stD: ['reservoir de deuterium'], crawlers: ['foreuse'],
    lfRes: ['secteur residentiel'], lfFarm: ['ferme biospherique'], lfRC: ['centre de recherche'], lfAcad: ['academie des sciences'],
    lfNeuro: ['centre de neurocalibrage'], lfHES: ['fusion a haute energie'], lfFood: ['reserve alimentaire'], lfFPP: ['extraction par fusion'],
    lfTower: ['tour d habitation'], lfBio: ['laboratoire de biotechnologie'], lfMetro: ['metropolis'], lfShield: ['bouclient planetaire', 'bouclier planetaire'],
    robots: ['usine de robots'], shipyard: ['chantier spatial'], lab: ['laboratoire de recherche'], depot: ['depot de ravitaillement'],
    silo: ['silo de missiles'], nanite: ['usine de nanites'], terra: ['terraformeur'], dock: ['dock spatial'], scanner: ['scanner d anomalies interstellaire'],
    tempMax: ['temperature max', 'temperature maximale', 'temp max'],
    dRL: ['lanceur de missiles'], dLL: ['artillerie laser legere'], dHL: ['artillerie laser lourde'], dGauss: ['canon de gauss'], dIon: ['artillerie a ions'],
    dPlasma: ['lanceur de plasma'], dSS: ['petit bouclier'], dLS: ['grand bouclier'], dABM: ['missile d interception'], dIPM: ['missile interplanetaire'],
    sLF: ['chasseur leger'], sHF: ['chasseeur lourd', 'chasseur lourd'], sCr: ['croiseur'], sBS: ['vaisseau de bataille'], sBC: ['traqueur'], sBo: ['bombardier'],
    sDe: ['destructeur'], sRIP: ['etoile de la mort'], sRe: ['faucheur'], sPF: ['eclaireur'], sSC: ['petit transporteur'], sLC: ['grand transporteur'],
    sCol: ['vaisseau de colonisation'], sRec: ['recycleur'], sProbe: ['sonde d espionnage'],
    // research
    rEnergy: ['technologie energetique'], rLaser: ['technologie laser'], rIon: ['technologie a ions'], rHyper: ['technologie hyperespace'],
    rPlasma: ['technologie plasma'], rComb: ['reacteur a combustion'], rImp: ['reacteur a impulsion'], rHD: ['propulsion hyperespace'],
    moonBase: ['base lunaire'], phalanx: ['phalange de capteur', 'phalange de capteurs'], jumpGate: ['porte de saut spatial', 'porte de saut'],
    rEsp: ['technologie espionnage'], rComp: ['technologie ordinateur'], rAstro: ['astrophysique'], rIRN: ['reseau de recherche intergalactique'],
    rGrav: ['technologie graviton'], rWeap: ['technologie armes'], rShield: ['technologie bouclier'], rArmour: ['technologie protection des vaisseaux spatiaux'],
  };
  const LF_LABELS = {
    lfRes: ['secteur residentiel'], lfFarm: ['ferme biospherique'], lfRC: ['centre de recherche'], lfAcad: ['academie des sciences'],
    lfNeuro: ['centre de neurocalibrage'], lfHES: ['fusion a haute energie'], lfFood: ['reserve alimentaire'], lfFPP: ['extraction par fusion'],
    lfTower: ['tour d habitation'], lfBio: ['laboratoire de biotechnologie'], lfMetro: ['metropolis'], lfShield: ['bouclient planetaire', 'bouclier planetaire'],
    rtEnclave: ['enclave stoique', 'enclave meditative'], rtFarm: ['culture du cristal', 'ferme cristalline'], rtRTech: ['centre technologique runique'],
    rtForge: ['forge runique'], rtOrik: ['orictorium', 'oriktorium'], rtMagma: ['fusion magmatique', 'forge magmatique'], rtDisrupt: ['chambre de disruption'],
    rtMonument: ['monument rocheux'], rtRefinery: ['raffinerie de cristaux'], rtDeutSynth: ['synthetiseur de deuterium'], rtMinRC: ['centre de recherche sur les mineraux'],
    rtHighYield: ['usine de traitement a haut rendement'],
  };
  const LF_LOOKUP = {};
  for (const [k, arr] of Object.entries(LF_LABELS)) for (const l of arr) LF_LOOKUP[l] = k;
  const LOOKUP = {};
  for (const [k, arr] of Object.entries(LABELS)) for (const l of arr) LOOKUP[l] = k;

  // lifeform research (tier 1 names, FR). eff = production bonus per level on all resources
  const LFR = {
    'ambassadeurs intergalactiques': { name: 'Ambassadeurs intergalactiques', race: 'Humains', role: 'envoys' },
    'extracteurs a haute performance': { name: 'Extracteurs à haute performance', race: 'Humains', role: 'prod', eff: 0.0006 },
    'moteurs a fusion': { name: 'Moteurs à fusion', race: 'Humains', role: 'speed' },
    'generateur de champ de camouflage': { name: 'Générateur de champ de camouflage', race: 'Humains', role: 'spy' },
    'planque orbitale': { name: 'Planque orbitale', race: 'Humains', role: 'hide' },
    'ia de recherche': { name: 'IA de recherche', race: 'Humains', role: 'research' },
    'batteries volcaniques': { name: 'Batteries volcaniques', race: "Rock'tal", role: 'energy' },
    'sondage acoustique': { name: 'Sondage acoustique', race: "Rock'tal", role: 'prod', effR: { c: 0.0008 } },
    'systeme de pompage a haute energie': { name: 'Système de pompage à haute énergie', race: "Rock'tal", role: 'prod', effR: { d: 0.0008 } },
    'extension d espace fret vaisseaux civils': { name: "Extension d'espace fret (vaisseaux civils)", race: "Rock'tal", role: 'cargo' },
    'centrales geothermiques': { name: 'Centrales géothermiques', race: "Rock'tal", role: 'energy' },
    'batteries volaniques': { name: 'Batteries volcaniques', race: "Rock'tal", role: 'energy' },
  };

  let goodResearch = null; // set by the page: the research of the last export that was read correctly
  const setResearchFallback = r => { goodResearch = r && Object.keys(r).length ? Object.assign({}, r) : null; };
  function parse(text) {
    const planets = [], moons = []; const research = {}; const server = {}; const lfLevels = {}; let shipLive = null; let cur = null, lastPlanet = null; let sec = ''; let exportedAt = null; let officers = null;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim(); if (!line) continue;
      const m = line.match(/^([^:]+?)\s*:\s*(.*)$/);
      if (!m) { if (sec !== 'server') sec = norm(line); else { const nl = norm(line); const pc = (line.match(/([+-]?\d+)\s*%/) || [])[1];
        if (nl.includes('deuterium dans les champs de debris')) server.dfDeut = true;
        else if (nl.startsWith('flotte dans le champ de debris') && pc != null) server.dfShips = +pc;
        else if (nl.startsWith('installations de defense dans le champ de debris') && pc != null) server.dfDef = +pc; } continue; } // header line without colon
      const label = norm(m[1]); const val = m[2].trim();
      if (label === 'date export') { exportedAt = +val || Date.parse(val) || null; continue; }
      if (label === 'officiers actifs') { officers = val.toLowerCase().split(/[,\s]+/).filter(Boolean); continue; }
      if (label === 'niveaux formes de vie') { val.split(',').forEach(s => { const m = s.trim().match(/^(.+?)\s+(\d+)$/); if (m) lfLevels[/rock/i.test(m[1]) ? 'rocktal' : /humain/i.test(m[1]) ? 'humans' : /m[ée]ca/i.test(m[1]) ? 'mechas' : 'kaelesh'] = +m[2]; }); continue; }
      if (label === 'planete') { cur = { name: val, coords: null, pos: 8, b: {}, lfr: {} }; planets.push(cur); lastPlanet = cur; sec = ''; continue; }
      // a moon follows its planet in the export: same layout, kept apart from the planets (no mines, no production)
      if (label === 'lune') { cur = { name: lastPlanet ? 'Lune de ' + lastPlanet.name : val, moonName: val, coords: null, pos: 8, b: {}, lfr: {}, isMoon: true, planet: lastPlanet ? lastPlanet.name : null }; moons.push(cur); if (lastPlanet) lastPlanet.moon = cur; sec = ''; continue; }
      if (label === 'vaisseaux du jeu') { const live = {}; val.split(';').forEach(x => { const m = x.trim().match(/^(\w+)\s+v(\d+(?:\.\d+)?)\s+c(\d+(?:\.\d+)?)(?:\s+s(\d+))?/); if (m) live[m[1]] = { v: +m[2], f: +m[3], c: m[4] ? +m[4] : null }; }); shipLive = live; continue; }
      if (label === 'cases') { const m = val.match(/(\d+)\s*\/\s*(\d+)/); if (cur && m) cur.fields = { used: +m[1], max: +m[2] }; continue; }
      if (label === 'coordonnees') { if (cur) { cur.coords = val; const p = val.split(':').map(Number); cur.pos = p[2] || 8; cur.gal = p[0]; cur.sys = p[1]; } continue; }
      if (label === 'recherche' && !val) { sec = 'research'; continue; }
      if (label === 'recherche forme de vie' || label === 'recherches forme de vie' || label === 'recherche formes de vie') { sec = 'lfr'; continue; }
      if (label === 'parametres de serveur' || label === 'parametres du serveur') { sec = 'server'; continue; }
      if (sec === 'server') {
        const x = val.match(/x\s*([\d.,]+)/i); const n = x ? parseFloat(x[1].replace(',', '.')) : parseFloat(val.replace(',', '.'));
        if (label.startsWith('vitesse de developpement') || label.startsWith('vitesse economique')) server.speed = n;
        else if (label.startsWith('vitesse de recherche')) server.researchSpeed = n;
        else if (label.startsWith('nombre de galaxies')) server.galaxies = n;
        else if (label.startsWith('vitesse de flotte des unites pacifiques')) server.speedPeace = n;
        else if (label.startsWith('vitesse de flotte des unites de guerre')) server.speedWar = n;
        else if (label.startsWith('points du top 1')) server.top1 = parseInt(val.replace(/[^\d]/g, ''), 10);
        else if (label.startsWith('flotte dans le champ de debris')) server.dfShips = n;
        else if (label.startsWith('installations de defense dans le champ de debris')) server.dfDef = n;
        continue;
      }
      if (!val) { sec = label; continue; } // "Defense:", "Flotte:" headers
      const num = parseInt(val.replace(/[^\d-]/g, ''), 10); if (isNaN(num)) continue;
      if (sec === 'lfr') { if (cur) cur.lfr[label] = num; continue; }
      if (sec === 'stock') { const SK = { metal: 'm', cristal: 'c', deuterium: 'd', energie: 'e', population: 'pop', nourriture: 'food', 'production metal': 'prodm', 'production cristal': 'prodc', 'production deuterium': 'prodd', 'capacite metal': 'capm', 'capacite cristal': 'capc', 'capacite deuterium': 'capd', 'production energie': 'eProd', 'consommation energie': 'eUse', 'production metal par seconde': 'prodpsm', 'production cristal par seconde': 'prodpsc', 'production deuterium par seconde': 'prodpsd' }[label];
        if (cur && SK) { cur.stock = cur.stock || {}; cur.stock[SK] = /par seconde/.test(label) ? parseFloat(val.replace(',', '.')) : num; } continue; }
      if (sec === 'forme de vie' || sec === 'formes de vie') { const lk = LF_LOOKUP[label]; if (cur && lk) cur.b[lk] = num; continue; }
      const key = LOOKUP[label]; if (!key) continue;
      if (/^r[A-Z]/.test(key)) research[key] = num;
      else if (cur && sec !== 'research') cur.b[key] = num;
    }
    // a broken export (the research page read wrongly) gives one same high level everywhere: keep the last good research instead
    let researchBad = false, researchFallback = false;
    const rv = Object.entries(research).filter(([k]) => k !== 'rGrav').map(([, v]) => v);
    if (rv.length >= 8) { const cnt = {}; rv.forEach(v => { cnt[v] = (cnt[v] || 0) + 1; }); const [mv, mc] = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
      if (+mv >= 25 && mc >= rv.length - 1) researchBad = true; }
    if (researchBad && goodResearch) { for (const k of Object.keys(research)) delete research[k]; Object.assign(research, goodResearch); researchFallback = true; }
    return { planets, moons, research, server, exportedAt, officers, researchBad, researchFallback, lfLevels, shipLive };
  }

  const POS_TEMP = { 1: 240, 2: 190, 3: 140, 4: 90, 5: 80, 6: 70, 7: 60, 8: 50, 9: 40, 10: 30, 11: 20, 12: 10, 13: -30, 14: -70, 15: -110 };
  const METAL_POS = { 6: 0.17, 7: 0.23, 8: 0.35, 9: 0.23, 10: 0.17 };
  const CRYS_POS = { 1: 0.40, 2: 0.30, 3: 0.20 };

  const cost = {
    metal: n => [60 * 1.5 ** (n - 1), 15 * 1.5 ** (n - 1), 0],
    crystal: n => [48 * 1.6 ** (n - 1), 24 * 1.6 ** (n - 1), 0],
    deut: n => [225 * 1.5 ** (n - 1), 75 * 1.5 ** (n - 1), 0],
    solar: n => [75 * 1.5 ** (n - 1), 30 * 1.5 ** (n - 1), 0],
    fusion: n => [900 * 1.8 ** (n - 1), 360 * 1.8 ** (n - 1), 180 * 1.8 ** (n - 1)],
    stM: n => [1000 * 2 ** (n - 1), 0, 0],
    stC: n => [1000 * 2 ** (n - 1), 500 * 2 ** (n - 1), 0],
    stD: n => [1000 * 2 ** (n - 1), 1000 * 2 ** (n - 1), 0],
    robots: n => [400 * 2 ** (n - 1), 120 * 2 ** (n - 1), 200 * 2 ** (n - 1)],
    shipyard: n => [400 * 2 ** (n - 1), 200 * 2 ** (n - 1), 100 * 2 ** (n - 1)],
    lab: n => [200 * 2 ** (n - 1), 400 * 2 ** (n - 1), 200 * 2 ** (n - 1)],
    nanite: n => [1e6 * 2 ** (n - 1), 5e5 * 2 ** (n - 1), 1e5 * 2 ** (n - 1)],
    rPlasma: n => [2000 * 2 ** (n - 1), 4000 * 2 ** (n - 1), 1000 * 2 ** (n - 1)],
    rAstro: n => [4000 * 1.75 ** (n - 1), 8000 * 1.75 ** (n - 1), 4000 * 1.75 ** (n - 1)].map(x => Math.round(x / 100) * 100),
    rComp: n => [0, 400 * 2 ** (n - 1), 600 * 2 ** (n - 1)],
    rEnergy: n => [0, 800 * 2 ** (n - 1), 400 * 2 ** (n - 1)],
    rIRN: n => [240000 * 2 ** (n - 1), 400000 * 2 ** (n - 1), 160000 * 2 ** (n - 1)],
    rWeap: n => [800 * 2 ** (n - 1), 200 * 2 ** (n - 1), 0],
    rShield: n => [200 * 2 ** (n - 1), 600 * 2 ** (n - 1), 0],
    rArmour: n => [1000 * 2 ** (n - 1), 0, 0],
    rEsp: n => [200 * 2 ** (n - 1), 1000 * 2 ** (n - 1), 200 * 2 ** (n - 1)],
    rHyper: n => [0, 4000 * 2 ** (n - 1), 2000 * 2 ** (n - 1)],
    rComb: n => [400 * 2 ** (n - 1), 0, 600 * 2 ** (n - 1)],
    rImp: n => [2000 * 2 ** (n - 1), 4000 * 2 ** (n - 1), 600 * 2 ** (n - 1)],
    rHD: n => [10000 * 2 ** (n - 1), 20000 * 2 ** (n - 1), 6000 * 2 ** (n - 1)],
    rLaser: n => [200 * 2 ** (n - 1), 100 * 2 ** (n - 1), 0],
    rIon: n => [1000 * 2 ** (n - 1), 300 * 2 ** (n - 1), 100 * 2 ** (n - 1)],
  };
  // ---------- research: names, requirements (lab level + other research), and the targets for your stage ----------
  const RNAMES = { rEsp: 'Technologie espionnage', rComp: 'Technologie ordinateur', rWeap: 'Technologie armes', rShield: 'Technologie bouclier', rArmour: 'Technologie protection des vaisseaux', rEnergy: 'Technologie énergétique', rHyper: 'Technologie hyperespace', rComb: 'Réacteur à combustion', rImp: 'Réacteur à impulsion', rHD: 'Propulsion hyperespace', rLaser: 'Technologie laser', rIon: 'Technologie à ions', rPlasma: 'Technologie plasma', rIRN: 'Réseau de recherche intergalactique', rAstro: 'Astrophysique' };
  const RREQ = { rEsp: { lab: 3 }, rComp: { lab: 1 }, rWeap: { lab: 4 }, rShield: { lab: 6, rEnergy: 3 }, rArmour: { lab: 2 }, rEnergy: { lab: 1 }, rHyper: { lab: 7, rEnergy: 5, rShield: 5 }, rComb: { lab: 1, rEnergy: 1 }, rImp: { lab: 2, rEnergy: 1 }, rHD: { lab: 7, rHyper: 3 }, rLaser: { lab: 1, rEnergy: 2 }, rIon: { lab: 4, rLaser: 5, rEnergy: 4 }, rPlasma: { lab: 4, rEnergy: 8, rLaser: 10, rIon: 5 }, rIRN: { lab: 10, rComp: 8, rHyper: 8 }, rAstro: { lab: 3, rEsp: 4, rImp: 3 } };
  // [target level, weight (lower = sooner for the same cost), why]
  const RTARGET = {
    rAstro: [null, 0.5, 'une planète de plus (nouvelle file de construction et de production)'],
    rPlasma: [null, 0.6, 'production de tout l\'empire'],
    rComp: [10, 0.8, '+1 flotte en vol par niveau ; le niveau 10 débloque l\'usine de nanites'],
    rEsp: [10, 0.8, 'voir flotte et défense des joueurs mieux équipés que toi'],
    rHyper: [12, 0.9, '+5 % de soute par niveau pour tous tes vaisseaux (raids, transports), prérequis du Réseau de recherche'],
    rIRN: [1, 0.6, 'relie un 2e laboratoire niveau 10 : recherches plus rapides'],
    rWeap: [10, 1, 'dégâts de ta flotte et de ta défense'], rShield: [10, 1, 'boucliers de ta flotte et de ta défense'], rArmour: [10, 1, 'coque de ta flotte et de ta défense'],
    rEnergy: [10, 1, 'centrales à fusion, prérequis'], rComb: [10, 1.2, 'vitesse des transporteurs et chasseurs légers'], rImp: [7, 1.2, 'vitesse des croiseurs et chasseurs lourds'],
    rHD: [7, 1.2, 'vitesse des vaisseaux de bataille, destructeurs'], rLaser: [12, 1.3, 'prérequis du traqueur'], rIon: [5, 1.3, 'prérequis'],
  };
  // ctx: { lab, plasmaPayback(level) -> hours, minePayback } ; returns the next research for levels R, or null
  function researchPick(R, ctx) {
    const msu = c => c[0] + c[1] * ctx.ratioC + c[2] * ctx.ratioD; let best = null;
    for (const k of Object.keys(RTARGET)) {
      const lvl = (R[k] || 0) + 1; let [target, w, why] = RTARGET[k];
      if (k === 'rAstro') target = (R.rAstro || 0) % 2 ? (R.rAstro || 0) + 2 : (R.rAstro || 0) + 1;
      if (k === 'rPlasma') { const pb = ctx.plasmaPayback(lvl); if (!(pb <= 3 * ctx.minePayback)) continue; target = lvl; why = `production de tout l'empire, amortie en ${fmtH(pb)}`; }
      // weapons, shields and armour go up together, to the highest of the three (a fleet is as strong as its weakest)
      if (k === 'rWeap' || k === 'rShield' || k === 'rArmour') target = Math.max(target, R.rWeap || 0, R.rShield || 0, R.rArmour || 0);
      if (lvl > target) continue;
      if (!Object.entries(RREQ[k]).every(([q, l]) => (q === 'lab' ? ctx.lab : (R[q] || 0)) >= l)) continue;
      const cc = cost[k](lvl); if (ctx.filter && !ctx.filter(cc)) continue;
      // an even astrophysics level gives no planet by itself: it is weighed with the next one, the whole price of the planet
      const score = (k === 'rAstro' && lvl % 2 === 0 ? msu(cc) + msu(cost[k](lvl + 1)) : msu(cc)) * w;
      if (!best || score < best.score) best = { key: k, lvl, cost: cc, score, name: `${RNAMES[k]} ${lvl}`, why };
    }
    return best;
  }


  const storageCap = n => 5000 * Math.floor(2.5 * Math.exp(20 * n / 33));
  const mineBase = { metal: n => 30 * n * 1.1 ** n, crystal: n => 20 * n * 1.1 ** n, deut: (n, t) => 10 * n * 1.1 ** n * (1.44 - 0.004 * t) };
  const mineEnergy = { metal: n => 10 * n * 1.1 ** n, crystal: n => 10 * n * 1.1 ** n, deut: n => 20 * n * 1.1 ** n };

  // lifeform research: each planet levels its own techs, but the bonuses add up over all planets and apply account-wide
  // the level of the planet's race raises the bonuses of its techs by 0.1 % per level (level 50: +5 %)
  const raceOf = b => (b.lfRes || b.lfFarm) ? 'humans' : (b.rtEnclave || b.rtFarm) ? 'rocktal' : null;
  function lfBonus(planets, levels){ const o = { m: 0, c: 0, d: 0 };
    planets.forEach(p => { const k0 = raceOf(p.b || {}), mul = 1 + 0.001 * ((levels || {})[k0] || 0);
      Object.entries(p.lfr || {}).forEach(([k, v]) => { const L = LFR[k]; if (!L) return;
        if (L.eff) { o.m += L.eff * v * mul; o.c += L.eff * v * mul; o.d += L.eff * v * mul; } if (L.effR) Object.entries(L.effR).forEach(([r, x]) => { o[r] += x * v * mul; }); }); });
    return o; }
  function planetCalc(p, R, S) {
    const b = p.b; const t = b.tempMax != null ? b.tempMax : POS_TEMP[p.pos] ?? 50;
    const sp = S.speed;
    const collector = S.collector ? 0.25 : 0; const geo = (S.geologist ? 0.10 : 0) + (S.allyTrader ? 0.05 : 0) + (S.extraPct || 0) / 100;
    const plasma = R.rPlasma || 0;
    const lfE = S.lfEmpire || lfBonus([p]); const lfProd = lfE.m; // research bonuses of every planet, applied to all planets
    const crawlerBonus = Math.min((b.crawlers || 0) * (S.collector ? 0.0003 : 0.0002), 0.5);
    const bonM = 1 + (METAL_POS[p.pos] || 0) + collector + geo + plasma * 0.01 + (b.lfHES || 0) * 0.015 + (b.rtMagma || 0) * 0.02 + crawlerBonus + lfE.m;
    const bonC = 1 + (CRYS_POS[p.pos] || 0) + collector + geo + plasma * 0.0066 + (b.lfFPP || 0) * 0.015 + (b.rtRefinery || 0) * 0.02 + crawlerBonus + lfE.c;
    const bonD = 1 + collector + geo + plasma * 0.0033 + (b.lfFPP || 0) * 0.01 + (b.rtDeutSynth || 0) * 0.02 + crawlerBonus + lfE.d;
    const eTech = R.rEnergy || 0;
    let plantBonus = 1 + (S.collector ? 0.10 : 0) + (S.engineer ? 0.10 : 0);
    const solarE = l => 20 * l * 1.1 ** l;
    const fusionE = l => 30 * l * (1.05 + 0.01 * eTech) ** l;
    let satE = Math.max(1, Math.floor(t / 4 + 20));
    const crawlerE = (b.crawlers || 0) * 50;
    // energy: calibrated on the game's own figures when the export has them (life-form bonuses, items... are not all modelled)
    const st0 = p.stock || {}; let eCal = p.eCalFixed || null;
    if (!eCal && st0.eProd > 0 && st0.eUse > 0) { // always: these are the game's own figures, not an estimate
      const rawP = (solarE(b.solar || 0) + fusionE(b.fusion || 0)) * plantBonus + (b.sats || 0) * satE;
      const rawU = mineEnergy.metal(b.metal || 0) + mineEnergy.crystal(b.crystal || 0) + mineEnergy.deut(b.deut || 0) + crawlerE;
      const kp = rawP > 0 ? st0.eProd / rawP : 1, ku = rawU > 0 ? st0.eUse / rawU : 1;
      if (kp > 0.6 && kp < 1.6 && ku > 0.6 && ku < 1.6) eCal = { p: kp, u: ku };
    }
    if (eCal) { plantBonus *= eCal.p; satE *= eCal.p; }
    const eProd = (solarE(b.solar || 0) + fusionE(b.fusion || 0)) * plantBonus + (b.sats || 0) * satE;
    const eUse = (mineEnergy.metal(b.metal || 0) + mineEnergy.crystal(b.crystal || 0) + mineEnergy.deut(b.deut || 0) + crawlerE) * (eCal ? eCal.u : 1);
    const factor = eUse > 0 ? Math.min(1, eProd / eUse) : 1;
    const fusionDeut = 10 * (b.fusion || 0) * 1.1 ** (b.fusion || 0) * sp;
    const prod = {
      m: (30 + mineBase.metal(b.metal || 0) * factor * bonM) * sp,
      c: (15 + mineBase.crystal(b.crystal || 0) * factor * bonC) * sp,
      d: (mineBase.deut(b.deut || 0, t) * factor * bonD) * sp - fusionDeut,
    };
    const cap = { m: storageCap(b.stM || 0), c: storageCap(b.stC || 0), d: storageCap(b.stD || 0) };
    const fill = { m: cap.m / Math.max(prod.m, 1), c: cap.c / Math.max(prod.c, 1), d: prod.d > 0 ? cap.d / prod.d : Infinity };
    // calibrate on the game's real numbers when the export has them
    const st = p.stock || {}; const calib = {};
    const realProd = r => st['prod' + r] != null ? st['prod' + r] : (st['prodps' + r] != null ? st['prodps' + r] * 3600 : null);
    let bm = bonM, bc = bonC, bd = bonD;
    if (!S.noCalib) {
      const rm = realProd('m'), rc = realProd('c'), rd = realProd('d');
      const mm = mineBase.metal(b.metal || 0) * factor * bonM * sp, mc = mineBase.crystal(b.crystal || 0) * factor * bonC * sp, md = mineBase.deut(b.deut || 0, t) * factor * bonD * sp;
      const fit = (real, base, model) => { if (real == null || model <= 0) return null; const u = (real - base) / model; return u > 0.5 && u < 3 ? u : null; };
      const um = fit(rm, 30 * sp, mm), uc = fit(rc, 15 * sp, mc), ud = fit(rd != null ? rd + fusionDeut : null, 0, md);
      if (um) { bm = bonM * um; prod.m = rm; calib.m = um; }
      if (uc) { bc = bonC * uc; prod.c = rc; calib.c = uc; }
      if (ud) { bd = bonD * ud; prod.d = rd; calib.d = ud; }
    }
    if (p.calibFixed) { // used by the plan simulation: keep the calibration found on the real planet
      const cf = p.calibFixed;
      if (cf.m) { bm = bonM * cf.m; prod.m = (30 + mineBase.metal(b.metal || 0) * factor * bm) * sp; calib.m = cf.m; }
      if (cf.c) { bc = bonC * cf.c; prod.c = (15 + mineBase.crystal(b.crystal || 0) * factor * bc) * sp; calib.c = cf.c; }
      if (cf.d) { bd = bonD * cf.d; prod.d = mineBase.deut(b.deut || 0, t) * factor * bd * sp - fusionDeut; calib.d = cf.d; }
    }
    const capRatio = p.capRatio || {};
    for (const r of ['m', 'c', 'd']) { if (st['cap' + r]) { capRatio[r] = st['cap' + r] / cap[r]; cap[r] = st['cap' + r]; } else if (p.capRatio && p.capRatio[r]) cap[r] = Math.round(cap[r] * p.capRatio[r]); }
    const fill2 = { m: cap.m / Math.max(prod.m, 1), c: cap.c / Math.max(prod.c, 1), d: prod.d > 0 ? cap.d / prod.d : Infinity };
    return { lfProd, t, bonM: bm, bonC: bc, bonD: bd, eProd, eUse, eCal, factor, prod, cap, fill: fill2, satE, solarE, plantBonus, fusionDeut, calib, capRatio, modelBon: { m: bonM, c: bonC, d: bonD } };
  }

  const fmt = n => { const a = Math.abs(n); if (a >= 1e6) return (n / 1e6).toFixed(a >= 1e7 ? 1 : 2).replace('.', ',') + ' M'; if (a >= 1e3) return Math.round(n / 1e3) + 'k'; return Math.round(n).toString(); };
  const fmtCost = c => [c[0] ? fmt(c[0]) + ' M' : null, c[1] ? fmt(c[1]) + ' C' : null, c[2] ? fmt(c[2]) + ' D' : null].filter(Boolean).join(' · ');
  const fmtH = h => !isFinite(h) ? '∞' : h < 48 ? Math.round(h) + ' h' : (h / 24).toFixed(1).replace('.', ',') + ' j';



  // ---------- multi-day build plan (per planet, buildings queue) ----------
  // ---------- one rule set for the building queue: used by the plan AND by the Planètes tab ----------
  const QNAMES = { lab: 'Laboratoire de recherche', metal: 'Mine de métal', crystal: 'Mine de cristal', deut: 'Synthétiseur de deutérium', solar: 'Centrale solaire', fusion: 'Centrale de fusion', stM: 'Hangar de métal', stC: 'Hangar de cristal', stD: 'Réservoir de deutérium', robots: 'Usine de robots', shipyard: 'Chantier spatial', nanite: 'Usine de nanites' };
  const SAT_N = 10;
  // returns the next build for planet p (state c, stock) and why, in priority order
  function pickNext(p, c, stock, R, S) {
    const msu = x => x[0] + x[1] * S.ratioC + x[2] * S.ratioD; const b = p.b; const K = ['m', 'c', 'd'];
    const eSurplus = c.eProd - c.eUse; const eTech = R.rEnergy || 0; const fl = b.fusion || 0;
    const solarGain = (c.solarE((b.solar || 0) + 1) - c.solarE(b.solar || 0)) * c.plantBonus;
    const fusE = l => 30 * l * (1.05 + 0.01 * eTech) ** l;
    const fusGain = (fusE(fl + 1) - fusE(fl)) * c.plantBonus; const fusBurn = (10 * (fl + 1) * 1.1 ** (fl + 1) - 10 * fl * 1.1 ** fl) * S.speed;
    const eOpts = [{ key: 'solar', price: msu(cost.solar((b.solar || 0) + 1)) / solarGain }];
    if (eTech >= 3 && (b.deut || 0) >= 5) eOpts.push({ key: 'fusion', price: (msu(cost.fusion(fl + 1)) + fusBurn * S.ratioD * 720) / fusGain });
    if ((b.shipyard || 0) >= 1) eOpts.push({ key: 'sats', price: msu([0, 2000, 500]) / c.satE });
    eOpts.sort((x, y) => x.price - y.price); const ePrice = eOpts[0].price;
    // live fill time of each storage
    const fillLeft = {}; K.forEach(r => { const s = stock[r] || 0; fillLeft[r] = s >= c.cap[r] ? 0 : c.prod[r] > 0 ? (c.cap[r] - s) / c.prod[r] : Infinity; });
    const ST = { m: 'stM', c: 'stC', d: 'stD' };
    // 1. energy deficit, 2. new colony: robots up to 4
    let base = null;
    if (c.factor < 0.999) base = { key: eOpts[0].key, why: 'energy' };
    else if ((b.robots || 0) < 4) base = { key: 'robots', why: 'robots' };
    // 4. best mine (energy for the next level counted in its price)
    const gainOf = k => { const l = b[k] || 0; const g0 = k === 'metal' ? (mineBase.metal(l + 1) - mineBase.metal(l)) * c.bonM : k === 'crystal' ? (mineBase.crystal(l + 1) - mineBase.crystal(l)) * c.bonC * S.ratioC : (mineBase.deut(l + 1, c.t) - mineBase.deut(l, c.t)) * c.bonD * S.ratioD; return g0 * S.speed; };
    const cands = ['metal', 'crystal', 'deut'].map(k => { const l = b[k] || 0; const cc = cost[k](l + 1); const dE = mineEnergy[k](l + 1) - mineEnergy[k](l); const short = Math.max(0, dE - Math.max(0, eSurplus)); return { k, cc, pay: (msu(cc) + short * ePrice) / gainOf(k) }; }).sort((x, y) => x.pay - y.pay);
    let pick = base || { key: cands[0].k, why: 'mine' };
    // 5. infrastructure goes first when it costs less than that mine
    const rob = b.robots || 0; const infra = [];
    if (rob >= 4 && rob < 10 && (b.metal || 0) >= 12) infra.push('robots');
    if ((b.shipyard || 0) < 2 && (b.metal || 0) >= 10) infra.push('shipyard');
    if (rob >= 10 && (R.rComp || 0) >= 10 && (b.nanite || 0) < 1) infra.push('nanite');
    if (p.labTarget && (b.lab || 0) < p.labTarget) infra.push('lab'); // research planet: lab 10 for the Intergalactic Research Network
    const mineMsu = msu(cands[0].cc);
    if (!base) for (const k of infra) if (msu(cost[k]((b[k] || 0) + 1)) <= mineMsu) { pick = { key: k, why: 'infra' }; break; }
    const cc = pick.key === 'sats' ? [0, 2000 * SAT_N, 500 * SAT_N] : cost[pick.key]((b[pick.key] || 0) + 1);
    // 6. a build larger than the storage needs a bigger storage first
    for (const [j, r] of K.entries()) if (cc[j] > c.cap[r] * 0.98) return { key: ST[r], why: 'storage-size', for: pick.key };
    // 7. storage that would fill up before you can pay for that build (or before your next login)
    let waitH = 0; K.forEach((r, j) => { const miss = cc[j] - (stock[r] || 0); if (miss > 0) waitH = Math.max(waitH, c.prod[r] > 0 ? miss / c.prod[r] : Infinity); });
    // a resource the build does not use keeps piling up: only your next login empties it
    for (const [j, r] of K.entries()) { if (S.surplus && S.surplus[r]) continue; // full of a resource you have too much of: spend it rather than store it
      const lim = cc[j] > 0 ? Math.min(waitH, S.fillHours) : S.fillHours; if (fillLeft[r] < lim) return { key: ST[r], why: 'storage', fillLeft: fillLeft[r], waitH }; }
    return pick;
  }

  // opt.share: part of stock and production kept for research (sent to the research planet); opt.labTarget; opt.defense: { name, cost } paid first (shipyard queue)
  function simulatePlan(p0, R0, S, startStock, hours, opt = {}) {
    const c0 = planetCalc(p0, R0, S); const R = Object.assign({}, R0);
    const p = { name: p0.name, pos: p0.pos, coords: p0.coords, temp: p0.temp, b: Object.assign({}, p0.b), lfr: p0.lfr, calibFixed: c0.calib, eCalFixed: c0.eCal, capRatio: c0.capRatio, labTarget: opt.labTarget || 0 };
    const keep = 1 - (opt.share || 0); const stock = { m: (startStock.m || 0) * keep, c: (startStock.c || 0) * keep, d: (startStock.d || 0) * keep };
    const K = ['m', 'c', 'd']; const steps = []; const pending = []; let T = 0; let guard = 0;
    let bFree = 0; let defLeft = opt.defense ? opt.defense.cost.slice() : null;
    const buildH = (cst, b) => (cst[0] + cst[1]) / (2500 * (1 + (b.robots || 0)) * Math.pow(2, b.nanite || 0) * S.speed);
    // move the clock to `to`, producing with the levels of the moment and applying the builds that finish on the way
    const advance = to => {
      while (T < to - 1e-9) {
        pending.sort((x, y) => x.at - y.at); const nx = pending[0] && pending[0].at <= to ? pending[0] : null;
        const seg = nx ? Math.max(T, nx.at) : to; const c = planetCalc(p, R, S); const h = seg - T;
        K.forEach(r => { if (stock[r] < c.cap[r]) stock[r] = Math.min(c.cap[r], stock[r] + c.prod[r] * keep * h); });
        T = seg; if (nx) { pending.shift(); nx.apply(); }
      }
      while (pending.length && pending[0].at <= T + 1e-9) pending.shift().apply();
    };
    const waitFor = (cc, c) => { let w = 0; for (const [j, r] of K.entries()) { const miss = cc[j] - stock[r]; if (miss > 0) { if (c.prod[r] <= 0 || cc[j] > c.cap[r]) return Infinity; w = Math.max(w, miss / (c.prod[r] * keep)); } } return w; };
    const pay = cc => K.forEach((r, j) => { stock[r] = Math.max(0, stock[r] - cc[j]); });
    while (guard++ < 400) {
      const c = planetCalc(p, R, S);
      // 1. defence first: everything that can be paid now goes to it, the rest when produced
      if (defLeft) {
        const w = waitFor(defLeft, c);
        if (!isFinite(w)) { steps.push({ start: T, name: opt.defense.name, kind: 'defense', blocked: true }); defLeft = null; continue; }
        if (T + w > hours) { steps.push({ start: T + w, name: opt.defense.name, kind: 'defense', late: true, cost: opt.defense.cost }); break; }
        advance(T + w); pay(defLeft); steps.push({ start: T, end: T, name: opt.defense.name, kind: 'defense', cost: opt.defense.cost }); defLeft = null; continue;
      }
      // 2. building queue and research queue: whichever can start first
      const cand = [];
      { const b = p.b; const pk = pickNext(p, c, stock, R, S); const key = pk.key;
        const isSat = key === 'sats'; const lvl = isSat ? (b.sats || 0) + SAT_N : (b[key] || 0) + 1;
        const cc = isSat ? [0, 2000 * SAT_N, 500 * SAT_N] : cost[key](lvl);
        cand.push({ kind: 'build', key, lvl, cc, isSat, why: pk.why, name: isSat ? `${SAT_N} satellites solaires` : `${QNAMES[key]} ${lvl}`, start: Math.max(bFree, T + waitFor(cc, c)) }); }
      cand.sort((x, y) => x.start - y.start);
      const pk = cand[0];
      if (!isFinite(pk.start)) { if (pk.kind === 'build') steps.push({ t: T, name: pk.name, key: pk.key, kind: 'build', why: pk.why, blocked: true }); break; }
      if (pk.start > hours) break;
      advance(pk.start); pay(pk.cc);
      if (pk.kind === 'build') {
        const bt = pk.isSat ? 0 : buildH(pk.cc, p.b);
        steps.push({ start: T, end: T + bt, key: pk.key, kind: 'build', why: pk.why, name: pk.name, cost: pk.cc });
        if (pk.isSat) { p.b.sats = pk.lvl; } // shipyard queue: does not hold the building queue
        else { bFree = T + bt; p.b[pk.key] = pk.lvl; } // level counted from the start, as in the game's queue view
      }
    }
    const after = planetCalc(p, R, S);
    return { steps, before: c0.prod, after: after.prod, levels: p.b, research: R };
  }

  // research queue on the research planet, paid from a pot: a share of the empire's stock and production, shipped there
  // labAt(t) -> lab level at time t (from the research planet's building plan)
  function simulateResearch(R0, ctx, pot0, potProd, labAt, speed, hours) {
    const R = Object.assign({}, R0); const pot = pot0.slice(); const steps = []; let t = 0; let guard = 0;
    const wait = cc => { let w = 0; for (let j = 0; j < 3; j++) { const miss = cc[j] - pot[j]; if (miss > 0) { if (potProd[j] <= 0) return Infinity; w = Math.max(w, miss / potProd[j]); } } return w; };
    while (t < hours && guard++ < 100) {
      const rp = researchPick(R, Object.assign({}, ctx, { lab: labAt(t), filter: cc => wait(cc) <= 48 }));
      if (!rp) { // nothing affordable within two days yet: look again in 6 hours
        const any = researchPick(R, Object.assign({}, ctx, { lab: labAt(t) })); if (!any) break;
        t += 6; for (let j = 0; j < 3; j++) pot[j] += potProd[j] * 6; continue; }
      const w = wait(rp.cost); const start = t + w; if (start > hours) break;
      for (let j = 0; j < 3; j++) pot[j] += potProd[j] * w - rp.cost[j];
      const dur = (rp.cost[0] + rp.cost[1]) / (1000 * (1 + labAt(start))) / speed;
      for (let j = 0; j < 3; j++) pot[j] += potProd[j] * dur;
      steps.push({ start, end: start + dur, key: rp.key, lvl: rp.lvl, name: rp.name, why: rp.why, cost: rp.cost, kind: 'research' });
      R[rp.key] = rp.lvl; t = start + dur;
    }
    return { steps, levels: R };
  }

  // ---------- transports between planets ----------
  function flight(a, b, shipSpeed, fleetSpeed) {
    let d;
    if (a.gal !== b.gal) d = 20000 * Math.abs(a.gal - b.gal);
    else if (a.sys !== b.sys) d = 2700 + 95 * Math.abs(a.sys - b.sys);
    else if (a.pos !== b.pos) d = 1000 + 5 * Math.abs(a.pos - b.pos);
    else d = 5;
    const sec = (10 + 3500 * Math.sqrt(10 * d / shipSpeed)) / fleetSpeed; // at 100 % speed; checked in game: 3840 u, 21112, x4 = 19:43
    return { d, h: sec / 3600 };
  }
  function planTransports(out, R, S) {
    const P = out.planets; const cm = 1 + 0.05 * (R.rHyper || 0) + (S.collector ? 0.25 : 0); // bonuses add up (checked in game: hyper 4 + collector = 36 250 per GT)
    const capLC = 25000 * cm, capSC = 5000 * cm;
    const speedLC = 7500 * (1 + 0.1 * (R.rComb || 0) + (S.collector ? 1 : 0));
    const fleetSpeed = (out.server && out.server.speedPeace) || S.fleetSpeed || 1;
    const K = ['m', 'c', 'd'];
    // what each planet can give: stock minus what its own next build needs
    const avail = P.map(x => {
      if (!x.c.stockNow) return null;
      // keep what its own next three builds need
      const res = [0, 0, 0]; x.recs.slice(0, 3).forEach(r => { if (r.cost) r.cost.forEach((v, j) => { res[j] += v; }); });
      return K.map((k, j) => Math.max(0, Math.floor((x.c.stockNow[k] || 0) - res[j])));
    });
    const ships = P.map(x => ({ LC: x.p.b.sLC || 0, SC: x.p.b.sSC || 0 }));
    const plans = [];
    P.forEach((x, ti) => {
      // first of the next three builds that waits for resources (not for the queue): the stock left after the earlier ones decides
      if (!x.c.stockNow) return;
      let r = null, need = null, prevEnd = 0; const left = K.map(k => x.c.stockNow[k] || 0);
      for (const [i, q] of x.recs.slice(0, 3).entries()) {
        if (!q.cost || q.waitBlock === 'hangar' || q.waitBlock === 'prod') break;
        const miss = q.cost.map((v, j) => Math.ceil(v - left[j]));
        const start = i === 0 ? (q.affordable ? 0 : q.waitH) : (q.planStart ?? q.waitH);
        if (miss.some(v => v > 0) && isFinite(start) && start > prevEnd + 0.05) { r = q; need = miss.map(v => Math.max(0, v)); r.missing = need.slice(); r.queueFreeH = prevEnd; r.startH = start; break; }
        q.cost.forEach((v, j) => { left[j] -= v; }); prevEnd = q.planEnd ?? prevEnd;
      }
      if (!r) return;
      const legs = [];
      const sources = P.map((s, si) => ({ s, si, f: flight(s.p, x.p, speedLC, fleetSpeed) }))
        .filter(o => o.si !== ti && avail[o.si])
        .sort((a, b) => ((ships[b.si].LC + ships[b.si].SC > 0) - (ships[a.si].LC + ships[a.si].SC > 0)) || a.f.h - b.f.h);
      for (const o of sources) {
        if (need.every(v => v <= 0)) break;
        const give = need.map((v, j) => Math.min(Math.max(0, v), avail[o.si][j]));
        const tot = give.reduce((a, b) => a + b, 0); if (tot <= 0) continue;
        let lc = Math.min(ships[o.si].LC, Math.ceil(tot / capLC)); let rest = tot - lc * capLC;
        let sc = rest > 0 ? Math.min(ships[o.si].SC, Math.ceil(rest / capSC)) : 0; rest -= sc * capSC;
        let carry = give.slice();
        const shortShips = rest > 0 ? Math.ceil(rest / capLC) : 0;
        if (rest > 0) { // not enough transporters: scale the load down
          const ratio = Math.max(0, (tot - rest) / tot); carry = give.map(v => Math.floor(v * ratio));
        }
        const fuel = Math.round(1 + (lc * 50 + sc * 10) * o.f.d / 35000 * 4);
        carry.forEach((v, j) => { need[j] -= v; avail[o.si][j] -= v; });
        if (lc) ships[o.si].LC -= lc; if (sc) ships[o.si].SC -= sc;
        legs.push({ from: o.s.p.name, carry, lc, sc, h: o.f.h, fuel, shortShips });
      }
      if (!legs.length) return;
      const covered = need.every(v => v <= 0);
      const arrive = Math.max(...legs.map(l => l.h));
      const ready = Math.max(arrive, r.queueFreeH);
      if (covered && ready >= r.startH - 0.05) return; // waiting is as fast
      const plan = { to: x.p.name, build: r.title, legs, covered, arriveH: ready, waitH: r.startH, left: need.map(v => Math.max(0, v)) };
      plans.push(plan); r.transport = plan;
    });
    out.transports = plans;
  }

  function analyse(text, S) {
    const { planets, moons, research: R, server, exportedAt, officers, researchBad, researchFallback, lfLevels } = parse(text);
    if (server.speed) S = Object.assign({}, S, { speed: server.speed });
    if (officers) S = Object.assign({}, S, { geologist: officers.includes('geologist'), engineer: officers.includes('engineer') });
    const msu = c => c[0] + c[1] * S.ratioC + c[2] * S.ratioD; // metal standard units
    const out = { planets: [], research: [], warnings: [], R, server, speedUsed: S.speed, exportedAt, officers };
    if (researchBad) out.warnings.push(researchFallback
      ? 'Les recherches de cet export sont illisibles (toutes au même niveau) : j\'utilise celles de ton dernier bon export. Réinstalle le favori Export OGame (onglet Export) puis refais l\'export.'
      : 'Les recherches de cet export sont illisibles (toutes au même niveau) : combat, vols et recherches sont faussés. Réinstalle le favori Export OGame (onglet Export) puis refais l\'export, ou corrige les lignes « Recherche » dans Mes données.');
    const lvl = Object.assign({}, lfLevels, S.lfLevels || {}); // the settings override the export
    out.moons = moons;
    S = Object.assign({}, S, { lfEmpire: lfBonus(planets, lvl), lfLevelsUsed: lvl }); out.lfLevels = lvl;
    const calcs = planets.map(p => planetCalc(p, R, S));
    // live stock: exported amount + production since the export, capped by storage
    const elapsedH = exportedAt ? Math.max(0, ((S.now || Date.now()) - exportedAt) / 3600000) : 0;
    planets.forEach((p, i) => { const c = calcs[i]; c.fillLeft = Object.assign({}, c.fill); c.full = {};
      if (!p.stock) return;
      c.stockNow = {}; c.stockAt = exportedAt;
      for (const r of ['m', 'c', 'd']) {
        const s0 = p.stock[r]; if (s0 == null) continue;
        const now = s0 >= c.cap[r] ? s0 : Math.min(c.cap[r], s0 + Math.max(0, c.prod[r]) * elapsedH);
        c.stockNow[r] = now; c.full[r] = now >= c.cap[r];
        c.fillLeft[r] = c.full[r] ? 0 : (c.prod[r] > 0 ? (c.cap[r] - now) / c.prod[r] : Infinity);
      }
    });

    // empire totals
    const tot = { m: 0, c: 0, d: 0 };
    calcs.forEach(c => { tot.m += c.prod.m; tot.c += c.prod.c; tot.d += c.prod.d; });
    out.totals = tot;

    // energy unit price: cost of next solar level per energy, averaged across planets (msu per energy)
    planets.forEach((p, i) => {
      const b = p.b; const c = calcs[i]; const recs = [];
      const sp = S.speed;
      const solarNext = (b.solar || 0) + 1;
      const solarGain = (c.solarE(solarNext) - c.solarE(b.solar || 0)) * c.plantBonus;
      const eSurplus = c.eProd - c.eUse;
      // energy options: solar, fusion (deut burn counted over 30 days), satellites
      const eTech = R.rEnergy || 0; const fl = b.fusion || 0;
      const fusE = l => 30 * l * (1.05 + 0.01 * eTech) ** l;
      const fusGain = (fusE(fl + 1) - fusE(fl)) * c.plantBonus;
      const fusBurn = (10 * (fl + 1) * 1.1 ** (fl + 1) - 10 * fl * 1.1 ** fl) * sp;
      const eOpts = [
        { title: `Centrale solaire ${solarNext}`, cost: cost.solar(solarNext), gain: solarGain, price: msu(cost.solar(solarNext)) / solarGain, note: '' },
      ];
      if ((R.rEnergy || 0) >= 3 && (b.deut || 0) >= 5) eOpts.push({ title: `Centrale de fusion ${fl + 1}`, cost: cost.fusion(fl + 1), gain: fusGain, price: (msu(cost.fusion(fl + 1)) + fusBurn * S.ratioD * 720) / fusGain, note: ` Elle brûle ${Math.round(fusBurn)} deut/h de plus.` });
      if ((b.shipyard || 0) >= 1) { const n = 10; eOpts.push({ title: `${n} satellites solaires`, cost: [0, 2000 * n, 500 * n], gain: c.satE * n, price: msu([0, 2000, 500]) / c.satE, note: ' Attention : les satellites sont détruits en cas d\'attaque.' }); }
      eOpts.sort((a, b2) => a.price - b2.price);
      const eBest = eOpts[0]; const ePrice = eBest.price;

      // candidate mine upgrades with ROI
      const cands = [];
      const mineGain = (k, lvl) => {
        if (k === 'metal') return (mineBase.metal(lvl + 1) - mineBase.metal(lvl)) * c.bonM * sp;
        if (k === 'crystal') return (mineBase.crystal(lvl + 1) - mineBase.crystal(lvl)) * c.bonC * sp * S.ratioC;
        return (mineBase.deut(lvl + 1, c.t) - mineBase.deut(lvl, c.t)) * c.bonD * sp * S.ratioD;
      };
      const NAMES = { metal: 'Mine de métal', crystal: 'Mine de cristal', deut: 'Synthétiseur de deutérium' };
      for (const k of ['metal', 'crystal', 'deut']) {
        const lvl = b[k] || 0; const cc = cost[k](lvl + 1);
        const dE = mineEnergy[k](lvl + 1) - mineEnergy[k](lvl);
        const eShort = Math.max(0, dE - Math.max(0, eSurplus));
        const total = msu(cc) + eShort * ePrice;
        const gain = mineGain(k, lvl) * c.factor;
        cands.push({ key: k, name: `${NAMES[k]} ${lvl + 1}`, cost: cc, gain, payback: total / gain, needEnergy: eShort > 0, dE });
      }
      cands.sort((a, b2) => a.payback - b2.payback);

      // 1. energy
      const eAlt = eOpts.slice(1).map(o => `${o.title} : ${Math.round(o.price)} unités/énergie`);
      if (c.factor < 0.999) recs.push({ prio: 1, type: 'urgent', title: eBest.title, cost: eBest.cost, why: `Énergie insuffisante : tes mines tournent à ${Math.round(c.factor * 100)} %. C'est la source d'énergie la moins chère ici (+${Math.round(eBest.gain)}).${eBest.note}`, alt: eAlt });

      // 2. storage
      const ST = { m: ['stM', 'Hangar de métal'], c: ['stC', 'Hangar de cristal'], d: ['stD', 'Réservoir de deutérium'] };
      for (const r of ['m', 'c', 'd']) {
        const left = c.fillLeft[r];
        if (left < S.fillHours) {
          const [key, nm] = ST[r]; const lvl = (b[key] || 0) + 1; const RN = { m: 'métal', c: 'cristal', d: 'deutérium' }[r];
          const why = c.full[r] ? `Déjà plein (${fmt(c.cap[r])}) : la production de ${RN} est arrêtée sur cette planète. Dépense ce stock ou monte le hangar tout de suite.`
            : `${c.stockNow ? 'Plein dans' : 'Plein en'} ${fmtH(left)} (capacité ${fmt(c.cap[r])}). Si tu ne te connectes pas avant, la production s'arrête.`;
          recs.push({ prio: left < S.fillHours / 2 ? 1 : 2, type: left < S.fillHours / 2 ? 'urgent' : 'important', title: `${nm} ${lvl}`, cost: cost[key](lvl), why: why + ` Le niveau ${lvl} porte la capacité à ${fmt(storageCap(lvl))}.` });
        }
      }

      // 3. best mine
      const best = cands[0];
      recs.push({ prio: 3, type: 'eco', title: best.name, cost: best.cost, why: `Meilleure rentabilité de la planète : +${fmt(best.gain / (best.key === 'metal' ? 1 : best.key === 'crystal' ? S.ratioC : S.ratioD))}/h, amorti en ${fmtH(best.payback)}${best.needEnergy ? ' (énergie du niveau suivant de centrale incluse : prévois de l\'énergie juste après)' : ''}.`, alt: cands.slice(1).map(x => `${x.name} : amorti en ${fmtH(x.payback)}`) });
      if (best.needEnergy && c.factor >= 0.999) recs.push({ prio: 3, type: 'eco', title: eBest.title, cost: eBest.cost, why: `Il te reste ${Math.round(eSurplus)} d'énergie, ce qui ne suffit pas pour le prochain niveau de mine (+${Math.round(best.dE)}). C'est la source d'énergie la moins chère ici (+${Math.round(eBest.gain)}).${eBest.note}`, alt: eAlt });

      // new colony: robots first
      if ((b.robots || 0) < 4) recs.push({ prio: 2, type: 'infra', title: `Usine de robots ${(b.robots || 0) + 1}`, cost: cost.robots((b.robots || 0) + 1), why: 'Presque gratuit à ce niveau et chaque niveau accélère toutes les constructions de la colonie. À faire passer avant les mines.' });

      // 4. infrastructure
      const rob = b.robots || 0;
      if (rob >= 4 && rob < 10 && (b.metal || 0) >= 12) recs.push({ prio: 4, type: 'infra', title: `Usine de robots ${rob + 1}`, cost: cost.robots(rob + 1), why: rob < 2 ? 'Indispensable sur une nouvelle colonie : chaque niveau réduit les temps de construction de tous les bâtiments.' : 'Accélère toutes les constructions de la planète. Vise 10 pour débloquer ensuite l\'usine de nanites.' });
      if ((b.shipyard || 0) < 2 && (b.metal || 0) >= 10) recs.push({ prio: 4, type: 'infra', title: `Chantier spatial ${(b.shipyard || 0) + 1}`, cost: cost.shipyard((b.shipyard || 0) + 1), why: 'Pour construire quelques défenses et transporteurs sur place.' });
      if (rob >= 10 && (R.rComp || 0) >= 10 && (b.nanite || 0) < 1) recs.push({ prio: 4, type: 'infra', title: 'Usine de nanites 1', cost: cost.nanite(1), why: 'Divise par deux tous les temps de construction de la planète.' });

      // 5. lifeform
      const isRock = (b.rtEnclave || 0) > 0 || (b.rtFarm || 0) > 0;
      const rc = b.lfRC || 0; const hasLF = (b.lfRes || 0) > 0 || isRock;
      if (isRock) {
        const rt = b.rtRTech || 0;
        if (rt < 5) recs.push({ prio: 5, type: 'lf', title: `Rock'tal : Centre technologique runique ${rt + 1}`, cost: null, why: 'Ta population Rock\'tal est là, mais les bâtiments de production ne sont pas débloqués. Le Centre technologique runique (niveau 5 en général) ouvre la Fusion magmatique (+2 % de métal par niveau). Vérifie les prérequis exacts dans le jeu.' });
        else if ((b.rtMagma || 0) < 5) recs.push({ prio: 5, type: 'lf', title: `Rock'tal : Fusion magmatique ${(b.rtMagma || 0) + 1}`, cost: null, why: '+2 % de production de métal par niveau, sur une file de construction séparée. La Raffinerie de cristaux (+2 % cristal) et le Synthétiseur de deutérium Rock\'tal (+2 % deut) suivent.' });
        else recs.push({ prio: 5, type: 'lf', title: `Rock'tal : Raffinerie de cristaux ${(b.rtRefinery || 0) + 1}`, cost: null, why: '+2 % de production de cristal par niveau.' });
      }
      else if (!hasLF && (b.metal || 0) >= 10) recs.push({ prio: 5, type: 'lf', title: 'Formes de vie : Secteur résidentiel', cost: null, why: 'Aucun bâtiment de forme de vie ici. Monte le secteur résidentiel et la ferme biosphérique en parallèle (ils ont leur propre file de construction).' });
      else if (hasLF && rc < 5 && (b.lfRes || 0) >= 12) recs.push({ prio: 5, type: 'lf', title: `Formes de vie : Centre de recherche ${rc + 1}`, cost: null, why: 'Ta population est là, mais les bâtiments de production ne sont pas débloqués. Le centre de recherche (niveau 5 en général) ouvre Fusion à haute énergie (+1,5 % métal par niveau). Vérifie les prérequis exacts dans le jeu.' });
      else if (hasLF && rc >= 5 && (b.lfHES || 0) < 10) recs.push({ prio: 5, type: 'lf', title: `Formes de vie : Fusion à haute énergie ${(b.lfHES || 0) + 1}`, cost: null, why: '+1,5 % de production de métal par niveau, sur une file de construction séparée.' });

      // 5b. lifeform research
      const lfr = p.lfr || {}; const lfKeys = Object.keys(lfr);
      const races = new Set(lfKeys.filter(k => LFR[k]).map(k => LFR[k].race));
      const unknown = lfKeys.filter(k => !LFR[k] && lfr[k] > 0);
      if (races.has("Rock'tal") && hasLF && !isRock) recs.push({ prio: 5, type: 'lf', title: 'Formes de vie : vérifie l\'espèce de la planète', cost: null, why: `Tes recherches ici sont Rock'tal (Batteries volcaniques), mais tes bâtiments portent les noms humains. Si la planète est Rock'tal, ses bâtiments s'appellent autrement : envoie-moi leurs vrais noms pour que je les prenne en compte.` });
      if (unknown.length) recs.push({ prio: 6, type: 'lf', title: 'Recherches de forme de vie non reconnues', cost: null, why: `Je ne connais pas encore l'effet de : ${unknown.join(', ')}. Elles ne sont pas comptées dans la production.` });
      if (hasLF && lfKeys.length && !lfKeys.some(k => lfr[k] > 0)) recs.push({ prio: 5, type: 'lf', title: 'Formes de vie : lance une première recherche', cost: null, why: 'Tu as de la population mais aucune recherche de forme de vie. Les recherches tournent en parallèle de la recherche classique.' });
      const hpeKey = 'extracteurs a haute performance';
      if (lfr[hpeKey] != null && c.lfProd > 0) recs.push({ prio: 6, type: 'lf', title: `Extracteurs à haute performance (niv. ${lfr[hpeKey]})`, cost: null, why: `Compté dans la production : +${(c.lfProd * 100).toFixed(2).replace('.', ',')} % sur les trois ressources. C'est un petit bonus par niveau, à monter quand le reste est fait.` });

      // 6. defense sanity
      const defPts = (b.dRL || 0) * 2 + (b.dLL || 0) * 2 + (b.dHL || 0) * 8 + (b.dGauss || 0) * 37 + (b.dIon || 0) * 8 + (b.dPlasma || 0) * 130;
      if (defPts === 0 && (b.metal || 0) >= 10) recs.push({ prio: 5, type: 'def', title: 'Défense de base', cost: null, why: 'Aucune défense : la planète est une cible facile pour les petits raideurs. Quelques lanceurs de missiles et lasers légers suffisent à les décourager (chantier spatial requis).' });

      recs.sort((a, b2) => a.prio - b2.prio);
      if (c.stockNow) recs.forEach(r => { if (!r.cost) return; const miss = ['m', 'c', 'd'].map((k, j) => Math.max(0, r.cost[j] - (c.stockNow[k] ?? Infinity))); r.missing = miss; r.affordable = miss.every(v => v <= 0);
        if (!r.affordable) { const P3 = [c.prod.m, c.prod.c, c.prod.d], K3 = ['m', 'c', 'd'];
          let w = 0, block = null;
          miss.forEach((v, j) => { if (v <= 0) return; if (r.cost[j] > c.cap[K3[j]]) block = 'hangar'; else if (P3[j] <= 0) block = 'prod'; else w = Math.max(w, v / P3[j]); });
          r.waitH = block ? Infinity : w; r.waitBlock = block; } });
      out.planets.push({ p, c, recs, cands, eSurplus });
    });

    // empire-wide lifeform notes
    const envoys = planets.filter(p => (p.lfr || {})['ambassadeurs intergalactiques'] > 0);
    const envoysOver = envoys.filter(p => p.lfr['ambassadeurs intergalactiques'] > 1);
    if (envoys.length > 1 || envoysOver.length) out.warnings.push(`Ambassadeurs intergalactiques : le niveau 1 sur une seule planète suffit pour les missions de découverte, et les niveaux suivants n'augmentent pas les chances. Tu les as sur ${envoys.length} planète(s)${envoysOver.length ? `, dont au niveau ${envoysOver.map(p => p.lfr['ambassadeurs intergalactiques']).join('/')} sur ${envoysOver.map(p => p.name).join(', ')}` : ''}. N'y mets plus de ressources.`);

    // research
    const Rr = k => R[k] || 0;
    const sumBase = { m: 0, c: 0, d: 0 };
    planets.forEach((p, i) => { const c = calcs[i]; sumBase.m += mineBase.metal(p.b.metal || 0) * c.factor * S.speed; sumBase.c += mineBase.crystal(p.b.crystal || 0) * c.factor * S.speed; sumBase.d += mineBase.deut(p.b.deut || 0, c.t) * c.factor * S.speed; });
    const pl = Rr('rPlasma') + 1; const plCost = cost.rPlasma(pl);
    const plGain = sumBase.m * 0.01 + sumBase.c * 0.0066 * S.ratioC + sumBase.d * 0.0033 * S.ratioD;
    out.research.push({ title: `Technologie plasma ${pl}`, cost: plCost, payback: msu(plCost) / plGain, why: `+${fmt(sumBase.m * 0.01)} métal, +${fmt(sumBase.c * 0.0066)} cristal, +${fmt(sumBase.d * 0.0033)} deut par heure sur tout l'empire. Amorti en ${fmtH(msu(plCost) / plGain)}.` });

    const ast = Rr('rAstro'); const maxPl = 1 + Math.ceil(ast / 2);
    const nextOdd = ast % 2 === 0 ? ast + 1 : ast + 2;
    const astroCost = [0, 0, 0]; for (let l = ast + 1; l <= nextOdd; l++) cost.rAstro(l).forEach((v, j) => astroCost[j] += v);
    out.research.push({ title: `Astrophysique ${nextOdd}${nextOdd - ast > 1 ? ` (${ast + 1} puis ${nextOdd})` : ''}`, cost: astroCost, payback: null, why: `Débloque la planète n°${maxPl + 1} (tu en as ${planets.length}/${maxPl}). Une nouvelle colonie, c'est une nouvelle file de construction et ${fmt(tot.m / planets.length)} de métal/h à terme.` });

    const comp = Rr('rComp') + 1;
    out.research.push({ title: `Technologie ordinateur ${comp}`, cost: cost.rComp(comp), payback: null, why: `+1 slot de flotte (${comp + 1} au total) pour raids, expéditions et fleet-save.${comp === 10 ? ' Le niveau 10 débloque aussi l\'usine de nanites.' : ''}` });

    const maxLab = Math.max(0, ...planets.map(p => p.b.lab || 0));
    if (Rr('rIRN') === 0) {
      if (maxLab >= 10 && Rr('rComp') >= 8 && Rr('rHyper') >= 3) out.research.push({ title: 'Réseau de recherche intergalactique 1', cost: cost.rIRN(1), payback: null, why: 'Relie un 2e laboratoire à ton labo principal : toutes tes recherches vont plus vite.' });
      else { const labP = planets.find(p => (p.b.lab || 0) === maxLab); out.research.push({ title: `Prérequis du Réseau de recherche : laboratoire 10`, cost: cost.lab(maxLab + 1), payback: null, why: `Ton meilleur laboratoire est niveau ${maxLab}${labP ? ` (${labP.name})` : ''}. Il faut le niveau 10 pour le Réseau de recherche intergalactique, qui accélère toutes les recherches. Coût affiché : laboratoire ${maxLab + 1}.`, isBuilding: true }); }
    }
    if (Rr('rEnergy') < 12) out.research.push({ title: `Technologie énergétique ${Rr('rEnergy') + 1}`, cost: cost.rEnergy(Rr('rEnergy') + 1), payback: null, why: 'Améliore tes centrales à fusion et reste un prérequis de nombreuses technologies.' });

    // plasma vs mines: deprioritise plasma when mines pay back much faster
    const bestMine = Math.min(...out.planets.map(x => x.cands[0].payback));
    const plIdx = out.research.findIndex(r => r.title.startsWith('Technologie plasma'));
    if (plIdx >= 0 && out.research[plIdx].payback > 3 * bestMine) {
      const pr = out.research.splice(plIdx, 1)[0];
      pr.why += ` Tes mines s'amortissent en ${fmtH(bestMine)} : investis d'abord dans les mines, la plasma deviendra rentable plus tard.`;
      out.research.push(pr);
    }
    const H = (S.planDays || 3) * 24;
    // research runs on one planet (the one with the best lab, or the one chosen), until the Intergalactic Research Network
    const hostIdx = Math.max(0, S.researchPlanet ? planets.findIndex(p => p.name === S.researchPlanet) : planets.reduce((bi, p, i) => (p.b.lab || 0) > (planets[bi].b.lab || 0) ? i : bi, 0));
    // research speed: the server page may give the full speed (x16) or only the extra factor over the economy speed (x2)
    const rs = server.researchSpeed; const rSpeed = (rs ? (rs >= S.speed ? rs : S.speed * rs) : S.speed) / ((officers || []).includes('technocrat') ? 0.75 : 1);
    const rctx = { ratioC: S.ratioC, ratioD: S.ratioD, minePayback: bestMine, plasmaPayback: l => msu(cost.rPlasma(l)) / plGain };
    const share = Math.min(0.9, Math.max(0, (S.researchShare ?? 20) / 100));
    out.plan = planets.map((p, i) => {
      const dz = S.defense && S.defense[p.name]; const opt = { share };
      if (i === hostIdx) opt.labTarget = 10;
      if (dz && dz.cost && dz.cost.some(v => v > 0)) opt.defense = dz;
      return { planet: p, hasStock: !!calcs[i].stockNow, ...simulatePlan(p, R, S, calcs[i].stockNow || {}, H, opt) };
    });
    // research pot: the share of every planet's stock and production
    const pot0 = [0, 0, 0], potProd = [0, 0, 0];
    planets.forEach((p, i) => { const c = calcs[i]; ['m', 'c', 'd'].forEach((k, j) => { pot0[j] += ((c.stockNow || {})[k] || 0) * share; potProd[j] += (c.prod[k] || 0) * share; }); });
    const hostSteps = (out.plan[hostIdx] || { steps: [] }).steps; const lab0 = planets[hostIdx] ? planets[hostIdx].b.lab || 0 : 0;
    const labAt = t => hostSteps.filter(s => s.key === 'lab' && s.kind === 'build' && s.end <= t).reduce((l, s) => Math.max(l, +s.name.match(/\d+$/)[0]), lab0);
    const rsim = planets.length ? simulateResearch(R, rctx, pot0, potProd, labAt, rSpeed, H) : { steps: [] };
    out.researchHost = planets[hostIdx] ? { name: planets[hostIdx].name, lab: lab0, speed: rSpeed, irn: R.rIRN || 0, share, potProd, pot0 } : null;
    out.researchSteps = rsim.steps;
    // the next planet, when the plan leaves it for later: what it costs, in days of the research pot
    if (!rsim.steps.some(x => x.key === 'rAstro')) { const pm = c => c[0] + c[1] * S.ratioC + c[2] * S.ratioD, day = pm(potProd) * 24;
      out.researchAstro = { from: ast + 1, to: nextOdd, planet: maxPl + 1, cost: astroCost, days: day > 0 ? pm(astroCost) / day : null }; }
    // the Planètes tab shows the same building order as the plan: first steps of the plan, with the explanations of the matching recommendations
    const WHY = { mine: 'Meilleure rentabilité de la planète après les étapes précédentes.', storage: 'Le hangar sera plein avant que tu aies de quoi lancer la suite : monte-le pour ne pas perdre de production.', 'storage-size': 'La construction suivante coûte plus que ce que le hangar peut contenir.', energy: 'La construction précédente consomme plus d\'énergie que tu n\'en produis.', robots: 'Presque gratuit à ce niveau et accélère toutes les constructions de la colonie.', infra: 'Coûte moins que la prochaine mine et accélère toutes les constructions suivantes.' };
    out.planets.forEach((x, i) => {
      const defStep = out.plan[i].steps.find(s => s.kind === 'defense' && !s.blocked);
      const steps = out.plan[i].steps.filter(s => s.kind === 'build'); const old = x.recs; const used = new Set(); const q = [];
      steps.slice(0, 3).forEach((s, si) => {
        const m = old.find(r => r.title === s.name && !used.has(r)); if (m) used.add(m);
        const r = m ? Object.assign({}, m) : { prio: 3, type: s.why === 'infra' || s.why === 'robots' ? 'infra' : 'eco', title: s.name, cost: s.cost || null, why: WHY[s.why] || '' };
        if (!r.cost && s.cost) r.cost = s.cost;
        if (si === 0 && !m && s.why === 'storage-size') r.type = 'important';
        r.planEnd = s.end;
        if (s.blocked) { r.affordable = false; r.waitH = Infinity; r.waitBlock = 'prod'; r.missing = r.missing || [0, 0, 0]; }
        else if (si > 0) { r.planStart = s.start; r.planEnd = s.end; r.affordable = s.start <= 0.001; r.missing = r.missing || [0, 0, 0]; r.waitH = s.start; r.waitBlock = null; r.why = (r.why ? r.why + ' ' : '') + 'Étape ' + (si + 1) + ' du plan.'; }
        else if (defStep && s.start > 0.01) { r.affordable = false; r.missing = [0, 0, 0]; r.waitH = s.start; r.waitBlock = null; r.why = (r.why ? r.why + ' ' : '') + 'Lancée après la défense conseillée, payée en premier.'; }
        else if (calcs[i].stockNow) { const c = calcs[i]; const miss = ['m', 'c', 'd'].map((k, j) => Math.max(0, r.cost[j] - (c.stockNow[k] ?? Infinity))); r.missing = miss; r.affordable = miss.every(v => v <= 0); if (!r.affordable) { r.waitH = s.start; r.waitBlock = null; } }
        q.push(r);
      });
      // other queues (lifeform, defence) and building advice that is not part of the plan stay after
      const others = old.filter(r => !used.has(r) && !r.cost);
      const restBuild = q.length ? [] : old.filter(r => !used.has(r) && r.cost);
      x.recs = [...q, ...restBuild, ...others];
      x.parallel = others;
    });
    planTransports(out, R, S);
    // warnings
    const ar = autoRates({ planets }); out.rates = { ratioC: S.ratioC, ratioD: S.ratioD, auto: !!S.autoRates, hours: ar ? ar.hours : null };
    if (ar) { const h = ar.hours, NM = { m: 'métal', c: 'cristal', d: 'deutérium' }; const ks = ['m', 'c', 'd'].sort((a, b) => h[a] - h[b]);
      if (h[ks[0]] * 2 < h[ks[2]]) out.warnings.push(`Ta ressource la plus rare est le ${NM[ks[0]]} : tu as ${fmtH(h[ks[0]])} de production en stock, contre ${fmtH(h[ks[1]])} de ${NM[ks[1]]} et ${fmtH(h[ks[2]])} de ${NM[ks[2]]}.${ar.surplus.d ? ' Le deutérium est en surplus : dépense-le (recherche, centrales à fusion, vols) plutôt que d\'agrandir les réservoirs.' : ''}${ar.surplus.c ? ' Le cristal est en surplus : dépense-le plutôt que d\'agrandir les hangars.' : ''}`); }
    return out;
  }

  // ---------- exchange rates from your own stocks: what is scarce is worth more ----------
  // hours of stock = total stock / total production per hour. Crystal and deuterium are compared with metal:
  // rate = usual rate x sqrt(metal hours / its hours), within bounds. A resource with 2.5x more hours than metal is a surplus.
  function autoRates(parsed) {
    const tot = { m: 0, c: 0, d: 0 }, pr = { m: 0, c: 0, d: 0 };
    (parsed.planets || []).forEach(p => { const s = p.stock; if (!s) return; ['m', 'c', 'd'].forEach(k => { tot[k] += s[k] || 0; pr[k] += s['prod' + k] || 0; }); });
    if (!(pr.m > 0 && pr.c > 0 && pr.d > 0)) return null;
    const h = { m: Math.max(0.5, tot.m / pr.m), c: Math.max(0.5, tot.c / pr.c), d: Math.max(0.5, tot.d / pr.d) };
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v)); const r1 = v => Math.round(v * 10) / 10;
    return { ratioC: r1(clamp(1.5 * Math.sqrt(h.m / h.c), 1, 4)), ratioD: r1(clamp(3 * Math.sqrt(h.m / h.d), 0.75, 5)), hours: h,
      surplus: { c: h.c > 2.5 * h.m, d: h.d > 2.5 * h.m } };
  }

  // the universe block of the export (public API of the game, read by the bookmarklet): players you can attack in and around your galaxies
  function parseUni(text) {
    const out = { players: [], at: null, origin: null, me: null, myPts: 0 };
    for (const raw of String(text || '').split(/\r?\n/)) {
      const m = raw.trim().match(/^([^:]+?)\s*:\s*(.*)$/); if (!m) continue; const label = norm(m[1]), val = m[2].trim();
      if (label === 'joueur univers') { const f = val.split('|'); if (f.length < 7) continue;
        const planets = f[5].split(',').filter(Boolean).map(c => ({ coords: c.replace(/L$/, ''), moon: /L$/.test(c) }));
        out.players.push({ id: f[0], st: f[1], total: +f[2] || 0, eco: +f[3] || 0, mil: +f[4] || 0, planets, name: f.slice(6).join('|') }); }
      else if (label === 'adresse du jeu') out.origin = /^https:\/\/[\w.-]+$/.test(val) ? val : null;
      else if (label === 'mon joueur') { const [id, pts] = val.split(/\s+/); out.me = id || null; out.myPts = +pts || 0; }
      else if (label === 'univers lu') out.at = +val || null;
    }
    return out.players.length ? out : null;
  }

  return { parse, parseUni, setResearchFallback, analyse, fmt, fmtCost, fmtH, planetCalc, storageCap, cost, flight, autoRates };
})();
if (typeof module !== 'undefined') module.exports = OG;
