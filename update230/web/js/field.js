/* One shore survey feeds the chart, bite forecasts, ice holes and catch records. */
(function (FZ) {
  "use strict";
  const G = FZ.Game, U = FZ.U;
  const charts = new Map();
  const ids = ["shelf", "break", "basin"];
  const names = {
    lake: ["Кромка травы", "Бровка", "Донная яма"],
    river: ["Тихая заводь", "Граница струи", "Русловая яма"],
    sea: ["Прибрежные камни", "Подводный свал", "Глубокая ложбина"]
  };
  const margins = new Set(["pike","tench","rudd","crucian","gcrucian","rotan","perch","chub"]);
  const channels = new Set(["bream","zander","catfish","burbot","sturgeon","carp","wildcarp","whitefish","omul"]);
  const bonusXP = 120;

  function chart(loc) {
    if (charts.has(loc.id)) return charts.get(loc.id);
    const rng = U.rng("shore-survey-23|" + loc.id);
    const type = loc.style === "coast" || ["barents","blacksea"].includes(loc.id) ? "sea" : loc.current > .3 ? "river" : "lake";
    const range = 12 + Math.min(20, (loc.lvl - 1) * .5);
    const shape = { range, phase: rng.range(0, 6), turn: rng.range(-.25, .25) };
    const side = rng() < .5 ? 1 : -1;
    const fractions = [.5, .71, .92], bearings = [-.15, .16, -.045];
    shape.sites = ids.map((id, i) => {
      const distance = range * (fractions[i] + rng.range(-.018, .018));
      const Z = i === 0 ? Math.min(distance, 11) : distance;
      const X = Z * (bearings[i] * side + rng.range(-.015,.015));
      return {id, index:i, name:names[type][i], X, Z};
    });
    charts.set(loc.id, shape);
    return shape;
  }

  // Distances are world metres and stay fixed when the phone turns or gear changes.
  function depth(loc, X, Z) {
    const c = chart(loc), x = X / c.range, z = Z / c.range;
    const [min, max] = loc.depth;
    const bend = .58 + Math.sin(x * 5 + c.phase) * .064 + x * c.turn;
    const ledge = U.smooth(U.clamp((z - bend) / .32, 0, 1));
    const pool = c.sites[2], dx = (X - pool.X) / (c.range * .22), dz = (Z - pool.Z) / (c.range * .25);
    const bed = .045 + .20 * U.clamp(z, 0, 1) + .36 * ledge + .34 * Math.exp(-dx*dx - dz*dz)
      + .04 * Math.sin(z * 8 + x * 5 + c.phase) + .24 * U.smooth(U.clamp((z - 1) / 2, 0, 1));
    return min + (max - min) * U.clamp(bed, .015, 1);
  }

  function siteAt(loc, X, Z) {
    const c = chart(loc);
    let best = null, nearest = 1;
    for (const site of c.sites) {
      const d = ((X - site.X) / (c.range * .135)) ** 2 + ((Z - site.Z) / (c.range * .125)) ** 2;
      if (d < nearest) { best = site; nearest = d; }
    }
    return best;
  }

  function affinity(site, fish) {
    if (!site) return 1;
    const d = fish.depth;
    if (site.id === "shelf") return margins.has(fish.id) ? 1.85 : .68 + .52 * Math.min(1.5, d.top);
    if (site.id === "basin") return channels.has(fish.id) ? 1.95 : .53 + .69 * Math.min(1.5, d.bottom);
    return fish.kind === "pred" ? 1.7 : .82 + .28 * Math.min(1.5, d.mid);
  }

  function layer(s) { return s.ice ? "ice" : "open"; }
  function selected(s) {
    const sites = chart(s.loc).sites;
    const id = s.fieldChoice || G.state().fieldAtlas?.[s.loc.id]?.[layer(s)]?.last;
    return sites.find(site => site.id === id) || sites[0];
  }
  function book(state, locId, medium) {
    state.fieldAtlas ||= {};
    const loc = state.fieldAtlas[locId] ||= {};
    return loc[medium] ||= {marks:{}};
  }
  function choose(s, site) {
    s.fieldChoice = site.id;
    book(G.state(), s.loc.id, layer(s)).last = site.id;
    if (!s.ice) { s.lastAim = G.aimClamp(site.X, site.Z); G.rig().aimSelected = true; }
    G.save(true);
  }
  function stamp(state, result) {
    const site = result.fieldSite, medium = result.fieldLayer;
    if (!ids.includes(site) || !["open","ice"].includes(medium)) return 0;
    const page = book(state, result.loc, medium), prev = page.marks[site];
    page.marks[site] = {
      count:(prev?.count || 0) + 1,
      best:Math.max(prev?.best || 0, result.w),
      sid:prev && prev.best > result.w ? prev.sid : result.s.id
    };
    if (page.complete || !ids.every(id => page.marks[id])) return 0;
    page.complete = true;
    return bonusXP;
  }

  // Alignment drives both the fish's visible position and the input window.
  function offset(landing) {
    if (landing.secured) return landing.gripOffset * Math.max(0, 1 - (landing.k - .43) * 5);
    const amplitude = landing.still ? 0 : Math.max(.25, 1 - Math.max(0, landing.clock-5) * .09);
    return Math.cos(landing.clock * 2.45) * amplitude;
  }
  function ready(landing) { return !landing.secured && landing.k >= .429 && Math.abs(offset(landing)) <= .43; }
  function lift() {
    const r = G.rig(), l = r?.landing;
    if (!l || !l.manual || l.secured || l.cooldown > 0) return false;
    if (!ready(l)) {
      l.cooldown = .52; FZ.Platform.vibrate(12); return false;
    }
    l.gripOffset = offset(l); l.secured = true; r.reeling = false;
    FZ.Platform.vibrate(32);
    return true;
  }
  function advanceLanding(l, dt, ice) {
    if (!l.manual || l.secured) return l.k + dt / (ice ? 1.25 : 1.65);
    l.clock += dt; l.cooldown = Math.max(0, l.cooldown - dt);
    return Math.min(.43, l.k + dt * .79);
  }

  FZ.Field = {chart, depth, siteAt, affinity, selected, choose, layer, stamp, bonusXP, offset, ready, lift, advanceLanding};
  const images = FZ.Assets.manifest.images;
  images["field/water"] = "field/water.webp";
  images["field/ice"] = "field/ice.webp";
})(window.FZ);
