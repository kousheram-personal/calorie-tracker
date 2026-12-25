(() => {
  "use strict";

  // ---------- helpers ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = n => Math.round(n * 10) / 10;
  const r2 = n => Math.round(n * 100) / 100;
  const fmt = n => String(+(+n).toFixed(2));
  const num = n => Math.round(n).toLocaleString("en-IN");
  const kgf = n => (Math.round(n * 10) / 10).toFixed(1);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const MEALS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snacks"], ["dinner", "Dinner"]];
  const MEAL_NAME = Object.fromEntries(MEALS);
  const MEAL_TIME = { breakfast: [8, 30], lunch: [13, 30], snack: [17, 0], dinner: [20, 30] };
  const SERVING_UNITS = ["piece", "serving", "katori", "smallcup", "bowl", "cup", "glass", "plate", "slice", "scoop", "tbsp", "tsp", "packet", "bar"];
  const NUTRIENTS = ["kcal", "p", "c", "f", "fb", "b12", "fe", "ca", "vd", "gl"];
  const SCHEMA = 4;

  const store = {
    get(k, d) { try { const v = localStorage.getItem("ct." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem("ct." + k, JSON.stringify(v)); } catch (e) { console.warn("storage", k, e); } }
  };

  // ---------- state ----------
  const DEFAULT_GOALS = { kcal: 2000, p: 100, c: 250, f: 65, fb: 40 };
  let settings = Object.assign({ manual: false, adaptive: true, quickTab: "often" }, DEFAULT_GOALS, store.get("settings", {}));
  let profile = store.get("profile", null);   // {sex, age, heightCm, weightKg, activity, training, targetKg, pace}
  let weights = store.get("weights", {});     // { "2026-12-19": 78.4 }
  let log = store.get("log", {});
  let custom = store.get("custom", []);
  let learned = store.get("learned", {});
  // "hung curd" used to point at Greek yogurt; it has its own food now
  for (const k of Object.keys(learned)) if (/hung/.test(k) && /greek/.test(learned[k])) delete learned[k];
  let meals = store.get("meals", []);        // saved meals: [{id, name, items:[entry template]}]
  let banks = store.get("banks", []);        // calorie banking: [{id, day, label, kcal, base, deltas:{day: kcal}}]
  // water and workouts were removed from the app (tracked in other apps); data saved earlier is kept in backups
  let water = store.get("water", {});
  let workouts = store.get("workouts", {});
  let fasts = store.get("fasts", {});        // { "2026-12-20": {type, level, kcal} }
  let pending = [];
  let foods = [];
  let day = todayKey();
  let view = "today";
  let meal = mealForNow();
  let weekStart = mondayOf(todayKey());
  // change counters, used as cache keys: past days, weights, anything
  let verPast = 0, verW = 0, verAll = 0;

  const DATA_KEYS = ["log", "custom", "learned", "settings", "profile", "weights", "meals", "banks", "water", "workouts", "fasts"];
  const getters = { log: () => log, custom: () => custom, learned: () => learned, settings: () => settings, profile: () => profile, weights: () => weights,
    meals: () => meals, banks: () => banks, water: () => water, workouts: () => workouts, fasts: () => fasts };
  function save(k = day) {
    for (const key of DATA_KEYS) store.set(key, getters[key]());
    touch(k);
  }

  // ---------- daily & weekly summaries (stored, so charts never re-read all history) ----------
  const SUMS_V = 1;
  let sums = store.get("sums", null);
  if (!sums || sums.v !== SUMS_V) sums = { v: SUMS_V, d: {} };
  const weekMemo = new Map();
  let sumsTimer = 0;
  const persistSums = () => { clearTimeout(sumsTimer); sumsTimer = setTimeout(() => store.set("sums", sums), 1200); };
  function touch(k) {
    if (k) { delete sums.d[k]; weekMemo.delete(mondayOf(k)); if (k < todayKey()) verPast++; }
    verAll++;
    persistSums();
  }
  function touchAll() { sums.d = {}; weekMemo.clear(); verPast++; verW++; verAll++; persistSums(); }
  const EMPTY_SUM = Object.freeze({ n: 0, kcal: 0, p: 0, c: 0, f: 0, fb: 0, b12: 0, fe: 0, ca: 0, vd: 0, gl: 0, m: {}, h: {} });
  function hourOf(e, k) {
    const d = new Date(e.t);
    if (e.t && keyOf(d) === k) return d.getHours() + d.getMinutes() / 60;
    const [h, m] = MEAL_TIME[e.meal] || [12, 0];
    return h + m / 60;
  }
  function summarize(k, list) {
    const s = { n: list.length, kcal: 0, p: 0, c: 0, f: 0, fb: 0, b12: 0, fe: 0, ca: 0, vd: 0, gl: 0, m: {}, h: {} };
    for (const e of list) {
      for (const key of NUTRIENTS) s[key] += e[key] || 0;
      const mm = s.m[e.meal] ||= { kcal: 0, p: 0, gl: 0, n: 0 };
      mm.kcal += e.kcal; mm.p += e.p; mm.gl += e.gl || 0; mm.n++;
      const h = Math.floor(hourOf(e, k) * 2) / 2;      // half-hour buckets
      s.h[h] = (s.h[h] || 0) + e.kcal;
    }
    for (const key of NUTRIENTS) s[key] = r2(s[key]);
    for (const mm of Object.values(s.m)) { mm.kcal = Math.round(mm.kcal); mm.p = r1(mm.p); mm.gl = r1(mm.gl); }
    return s;
  }
  function daySum(k) {
    const list = log[k];
    if (!list || !list.length) return EMPTY_SUM;
    let s = sums.d[k];
    if (s && s.n === list.length) return s;
    s = summarize(k, list);
    sums.d[k] = s;
    persistSums();
    return s;
  }
  const totals = daySum;
  // week totals over complete logged days (today is left out until it's over)
  function weekSum(start) {
    const t = todayKey();
    const memo = weekMemo.get(start);
    if (memo && memo.t === t) return memo.v;
    const days = Array.from({ length: 7 }, (_, i) => {
      const k = shiftKey(start, i);
      return { k, ...daySum(k), future: k > t };
    });
    const done = days.filter(d => d.n && d.k !== t);
    const tot = {};
    for (const key of NUTRIENTS) tot[key] = done.reduce((a, d) => a + d[key], 0);
    const v = { start, days, done, n: done.length, tot };
    weekMemo.set(start, { t, v });
    return v;
  }

  // ---------- foods ----------
  function foodPer(f) {
    return { kcal: f.kcal, p: f.p, c: f.c, f: f.f, fb: f.fb || 0, b12: f.b12 || 0, fe: f.fe || 0, ca: f.ca || 0, vd: f.vd || 0, gi: f.gi ?? null };
  }
  function buildFoods() {
    const db = FOOD_DB.map(([name, al, kcal, p, c, f, u, d, dq]) => {
      const m = Nutr.MICRO[name] || [0, 0, 0, 0, null];
      return {
        id: "db-" + slug(name), name, aliases: al ? al.split("|") : [], kcal, p, c, f, fb: FIBRE[name] || 0,
        b12: m[0], fe: m[1], ca: m[2], vd: m[3], gi: m[4], group: Nutr.GROUP[name] || "other", u, d, dq: dq || 1, src: "db"
      };
    });
    for (const c of custom) {
      if (c.fb == null) c.fb = 0;
      for (const k of ["b12", "fe", "ca", "vd"]) if (c[k] == null) c[k] = 0;
      if (c.gi === undefined) c.gi = null;
      c.group ||= c.src === "recipe" ? "recipe" : "custom";
    }
    foods = [...custom, ...db];
    foodIndex = new Map(foods.map(f => [f.id, f]));
    candCache = null;
    Parser.buildIndex(foods);
  }
  let foodIndex = new Map();
  const foodById = id => foodIndex.get(id);

  // Bring stored data up to date. Old entries get fibre, micronutrients and GI from the food list.
  const RENAMED = { "db-cake": "db-eggless-cake", "db-mayonnaise": "db-eggless-mayonnaise" };
  function migrate() {
    const from = store.get("schema", 1);
    if (from >= SCHEMA) return;
    const fix = e => {
      if (RENAMED[e.foodId]) e.foodId = RENAMED[e.foodId];
      const f = foodById(e.foodId);
      e.per ||= {};
      for (const k of ["fb", "b12", "fe", "ca", "vd"]) if (e.per[k] == null) e.per[k] = f ? f[k] || 0 : 0;
      if (e.per.gi === undefined) e.per.gi = f ? f.gi ?? null : null;
      calc(e);
    };
    for (const list of Object.values(log)) list.forEach(fix);
    for (const m of meals) m.items.forEach(fix);
    for (const [q, id] of Object.entries(learned)) if (RENAMED[id]) learned[q] = RENAMED[id];
    store.set("schema", SCHEMA);
    for (const key of DATA_KEYS) store.set(key, getters[key]());
    touchAll();
  }

  // ---------- plan & targets ----------
  let adaptMemo = null;
  function adaptiveInfo() {
    if (!profile) return null;
    const key = `${todayKey()}|${verPast}|${verW}|${profile.sex}${profile.age}${profile.heightCm}${profile.weightKg}${profile.activity}${JSON.stringify(profile.act || "")}`;
    if (adaptMemo && adaptMemo.key === key) return adaptMemo.val;
    const formula = Plan.maintenance(profile);
    const t = todayKey();
    const days = [];
    for (let i = 1; i <= 28; i++) {
      const k = shiftKey(t, -i), s = daySum(k);
      if (s.n) days.push({ k, kcal: s.kcal });
    }
    const val = Object.assign(Plan.adaptive(days, weights, t, formula), { formula });
    adaptMemo = { key, val };
    return val;
  }
  function plan() {
    if (!profile) return null;
    const ad = adaptiveInfo();
    const use = settings.adaptive !== false && ad && ad.ready;
    const opts = { delta: use ? Math.round(ad.blended - ad.formula) : 0, };
    const pl = Plan.compute(profile, opts);
    pl.opts = opts;
    pl.adaptive = ad;
    pl.adaptiveOn = use;
    pl.formulaMaint = Math.round(ad.formula / 10) * 10;
    return pl;
  }
  function goals() {
    if (settings.manual || !profile) {
      const ref = profile ? Math.min(profile.weightKg, 25 * Math.pow(profile.heightCm / 100, 2)) : 60;
      return { kcal: settings.kcal, p: settings.p, c: settings.c, f: settings.f, fb: settings.fb ?? Plan.fibreFor(settings.kcal),
        pMin: Math.min(settings.p, Math.round(ref * 0.83)), fbMin: Math.min(settings.fb ?? 40, Plan.FIBRE_MIN) };
    }
    const pl = plan();
    return { kcal: pl.kcal, p: pl.protein, c: pl.carbs, f: pl.fat, fb: pl.fibre, pMin: pl.proteinMin, fbMin: pl.fibreMin };
  }
  // the target for one day: the plan, plus that day's adjustments
  const FAST_TYPES = { ekadashi: "Ekadashi", navratri: "Navratri", pradosham: "Pradosham", shivaratri: "Shivaratri", other: "Fast" };
  const FAST_LEVELS = { water: "water only", phal: "fruit and milk", one: "one meal", vrat: "vrat food" };
  function goalsFor(k) {
    const g = { ...goals(), notes: [], pills: [] };
    const f = fasts[k];
    if (f) {
      // protein and fibre goals shrink with the food allowed that day (at least half, none on a water fast)
      const share = f.level === "water" ? 0 : Math.max(0.5, Math.min(1, f.kcal / (g.kcal || 1)));
      for (const n of ["p", "fb", "pMin", "fbMin", "c", "f"]) g[n] = Math.round(g[n] * share);
      g.kcal = f.kcal;
      g.fast = f;
      g.extraGroups = ["vrat"];
      g.pills.push({ cls: "fast", text: `${FAST_TYPES[f.type] || "Fast"}, ${FAST_LEVELS[f.level] || ""} · ${num(f.kcal)} kcal` });
    }
    // calorie banking: a planned big (or light) day, balanced by the other days of that week
    for (const b of banks) {
      if (b.day === k) { g.kcal = b.kcal; g.pills.push({ cls: "bank", text: `${b.label}: ${num(b.kcal)} kcal planned` }); }
      else if (b.deltas[k]) {
        g.kcal += b.deltas[k];
        g.pills.push({ cls: "bank", text: `${b.deltas[k] < 0 ? "Banking" : "Light day credit"} for ${b.label}, ${b.deltas[k] > 0 ? "+" : "−"}${num(Math.abs(b.deltas[k]))}` });
      }
    }
    return g;
  }
  const microTargets = () => Nutr.microTargets(profile?.sex);

  // ---------- dates ----------
  function keyOf(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
  function todayKey() { return keyOf(new Date()); }
  function parseKey(k) { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); }
  function shiftKey(k, n) { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); }
  function dayLabel(k) {
    const t = todayKey();
    if (k === t) return "Today";
    if (k === shiftKey(t, -1)) return "Yesterday";
    if (k === shiftKey(t, 1)) return "Tomorrow";
    return parseKey(k).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
  }
  function mondayOf(k) { const d = parseKey(k); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return keyOf(d); }
  const shortDate = d => d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  function mealForNow() {
    const h = new Date().getHours();
    if (h < 11) return "breakfast";
    if (h < 16) return "lunch";
    if (h < 19) return "snack";
    return "dinner";
  }
  // when an item was eaten: now for today, the usual meal time for other days
  function entryTime(k, mealName) {
    if (k === todayKey()) return Date.now();
    const d = parseKey(k);
    const [h, m] = MEAL_TIME[mealName] || [12, 0];
    d.setHours(h, m, 0, 0);
    return d.getTime();
  }
  const entriesOf = k => (log[k] ||= []);
  function latestWeight() {
    const ks = Object.keys(weights).sort();
    return ks.length ? { k: ks[ks.length - 1], kg: weights[ks[ks.length - 1]] } : null;
  }
  const hhmm = t => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

  // ---------- entries ----------
  // "5 almonds", "10 grapes": a count with no measure means pieces, when the food has a piece size
  const BULK = new Set(["handful", "cup", "tbsp", "bowl", "serving", "katori"]);
  function makeEntry(food, qty, unit, size, mealName, raw, t) {
    if (!unit && qty != null && qty >= 3 && food.u && food.u.piece && BULK.has(food.d)) unit = "piece";
    const u = unit || food.d;
    const q = qty == null ? (u === food.d ? (food.dq || 1) : 1) : qty;
    const e = {
      id: uid(), foodId: food.id, name: food.name, qty: q, unit: u, size: size || 1,
      grams: r1(Parser.grams(food, q, u, size)),
      per: foodPer(food), u: food.u, d: food.d,
      meal: mealName, raw: raw || "", t: t ?? entryTime(day, mealName)
    };
    return calc(e);
  }
  function calc(e) {
    const k = e.grams / 100, p = e.per;
    e.kcal = Math.round(p.kcal * k);
    e.p = r1(p.p * k); e.c = r1(p.c * k); e.f = r1(p.f * k); e.fb = r1((p.fb || 0) * k);
    e.b12 = r2((p.b12 || 0) * k); e.fe = r2((p.fe || 0) * k); e.ca = Math.round((p.ca || 0) * k); e.vd = r2((p.vd || 0) * k);
    e.gl = r1(Nutr.gl(p, e.grams));
    return e;
  }
  function amountLabel(e) {
    if (e.foodId === "quick") return "quick add";
    if (Parser.WEIGHT[e.unit]) return `${fmt(e.qty)} ${Parser.unitLabel(e.unit, e.qty)}`;
    const sz = e.size && e.size !== 1 ? (e.size < 1 ? "small " : "large ") : "";
    return `${fmt(e.qty)} ${sz}${Parser.unitLabel(e.unit, e.qty)}, ${Math.round(e.grams)} g`;
  }
  function learn(rawText, food) {
    if (!rawText) return;
    const q = Parser.norm(Parser.parseItem(rawText).query);
    if (q) learned[q] = food.id;
  }
  // a calorie-only entry, no food lookup
  function quickEntry({ name, kcal, p = 0, c = 0, f = 0, fb = 0 }, mealName) {
    const e = {
      id: uid(), foodId: "quick", name: name || "Quick add", qty: 1, unit: "serving", size: 1, grams: 100,
      per: { kcal, p, c, f, fb, b12: 0, fe: 0, ca: 0, vd: 0, gi: null }, u: { serving: 100 }, d: "serving",
      meal: mealName, raw: "", t: entryTime(day, mealName)
    };
    return calc(e);
  }

  // ---------- saved meals ----------
  const findSavedMeal = q => { const n = Parser.norm(String(q || "").toLowerCase()); return n ? meals.find(m => Parser.norm(m.name.toLowerCase()) === n) : null; };
  const template = ({ id, meal: _m, t, raw, ...rest }) => ({ ...structuredClone(rest), raw: "" });
  function fromTemplate(tpl, mealName, mult = 1, t) {
    const e = structuredClone(tpl);
    e.id = uid(); e.meal = mealName; e.t = t ?? entryTime(day, mealName);
    if (mult !== 1) { e.qty = r1(e.qty * mult); e.grams = r1(e.grams * mult); }
    return calc(e);
  }
  function mealTotals(items) {
    const t = { kcal: 0, p: 0, fb: 0, gl: 0 };
    for (const e of items) { t.kcal += e.kcal; t.p += e.p; t.fb += e.fb || 0; t.gl += e.gl || 0; }
    return t;
  }
  function logSavedMeal(sm, mealName, mult = 1) {
    const added = sm.items.map(tpl => fromTemplate(tpl, mealName, mult));
    entriesOf(day).push(...added);
    return added;
  }
  function undoToast(added, k = day) {
    const kcal = added.reduce((s, e) => s + e.kcal, 0);
    toast(`Added ${added.length === 1 ? added[0].name : added.length + " items"}, ${num(kcal)} kcal`, "Undo", () => {
      const ids = new Set(added.map(e => e.id));
      log[k] = entriesOf(k).filter(e => !ids.has(e.id));
      save(k); render();
    });
  }

  // ---------- copy a past day or meal ----------
  function copyEntries(fromK, mealName, toK = day) {
    const src = (log[fromK] || []).filter(e => !mealName || e.meal === mealName);
    const added = src.map(e => {
      const c = structuredClone(e);
      c.id = uid(); c.raw = "";
      const d = new Date(e.t);
      if (e.t && keyOf(d) === fromK) { const nd = parseKey(toK); nd.setHours(d.getHours(), d.getMinutes(), 0, 0); c.t = nd.getTime(); }
      else c.t = entryTime(toK, c.meal);
      return calc(c);
    });
    entriesOf(toK).push(...added);
    save(toK);
    return added;
  }

  // ---------- typing ----------
  const QUICK_RE = /^(\d{2,4})\s*(kcal|cal|cals|calories)\b\s*(.*)$/i;
  function addText(text, mealName) {
    const added = [];
    const whole = findSavedMeal(text.trim());
    const parts = whole ? [] : Parser.split(text);
    if (whole) added.push(...logSavedMeal(whole, mealName));
    for (const raw of parts) {
      const qm = raw.trim().match(QUICK_RE);
      if (qm) {
        const e = quickEntry({ name: qm[3] ? qm[3].replace(/^\w/, c => c.toUpperCase()) : "Quick add", kcal: +qm[1] }, mealName);
        entriesOf(day).push(e); added.push(e); continue;
      }
      const it = Parser.parseItem(raw);
      if (!it.query) continue;
      if (Nutr.NONVEG.test(it.query)) { pending.push({ id: uid(), it, alts: [], meal: mealName, day, nonveg: true }); continue; }
      const sm = findSavedMeal(raw.trim()) || findSavedMeal(it.query);
      if (sm) { added.push(...logSavedMeal(sm, mealName, findSavedMeal(raw.trim()) ? 1 : (it.qty || 1))); continue; }
      const m = Parser.match(it.query, learned);
      if (m.food) {
        const e = makeEntry(m.food, it.qty, it.unit, it.size, mealName, raw);
        entriesOf(day).push(e);
        added.push(e);
      } else {
        pending.push({ id: uid(), it, alts: m.alts, meal: mealName, day });
      }
    }
    save();
    render();
    if (added.length) undoToast(added);
    return added.length;
  }

  // ---------- thali ----------
  const R = 100, CIRC = 2 * Math.PI * R, R2 = 80, CIRC2 = 2 * Math.PI * R2;
  // calorie gauge: a container that fills as you eat. White with room left, saffron from 85%, red once the target is reached.
  function drawGauge(goal, kcal) {
    const g = Math.max(goal, 1), pct = Math.round(kcal / g * 100);
    const st = pct >= 100 ? "full" : pct >= 85 ? "near" : "ok";
    const gauge = $("#gauge");
    gauge.className = "gauge " + st;
    $("#gFill").style.transform = `scaleY(${Math.min(1, kcal / g)})`;
    $("#gPct").textContent = pct + "%";
    gauge.classList.toggle("dark-text", pct >= 45);
    gauge.setAttribute("aria-label", `${num(kcal)} of ${num(goal)} kcal eaten, ${pct}%`);
    const left = g - Math.round(kcal), chip = $("#gChip");
    chip.className = "g-chip " + st;
    chip.textContent = left > 0 ? `${num(left)} kcal ${day === todayKey() ? "left" : "under"}` : left === 0 ? "Full · stop here" : `Full · ${num(-left)} kcal over`;
  }
  // one nutrient tile. Protein and fibre: green when the target is met. Carbs and fat: red when over.
  function ntile(label, val, goal, min, kind) {
    const v = Math.round(val), past = day < todayKey();
    let st = "", note;
    if (kind === "up") {
      if (v >= goal) { st = "good"; note = "done"; }
      else if (past && v < min) { st = "bad"; note = `${goal - v} short`; }
      else { st = "warn"; note = `${goal - v} to go`; }
    } else {
      if (v > goal) { st = "bad"; note = `${v - goal} over`; }
      else if (v >= goal * 0.9) { st = "warn"; note = `${goal - v} left`; }
      else note = `${goal - v} left`;
    }
    return `<div class="nt ${st}"><span>${label}</span><b>${v}</b><small>of ${goal} g</small><em>${note}</em></div>`;
  }

  // ---------- rendering: today ----------
  function renderToday() {
    const g = goalsFor(day);
    const s = daySum(day);
    drawGauge(g.kcal, s.kcal);
    $("#kcalEaten").textContent = num(s.kcal);
    $("#kcalGoal").textContent = ` / ${num(g.kcal)} kcal`;
    $("#ntiles").innerHTML = ntile("Protein", s.p, g.p, g.pMin, "up") + ntile("Fibre", s.fb, g.fb, g.fbMin, "up") +
      ntile("Carbs", s.c, g.c, 0, "down") + ntile("Fat", s.f, g.f, 0, "down");

    // day note: how today compares to maintenance
    const pl = plan();
    let note = "";
    if (pl) {
      const diff = pl.maintenance - Math.round(s.kcal);
      if (!s.kcal) {
        note = pl.goal === "lose"
          ? `Your plan: <b>${num(g.kcal)} kcal</b> a day to lose about ${r1(pl.pace)} kg a week.`
          : pl.goal === "gain" ? `Your plan: <b>${num(g.kcal)} kcal</b> a day to gain slowly.`
          : `Your plan: <b>${num(g.kcal)} kcal</b> a day to stay at your weight.`;
      } else if (diff >= 0) {
        note = `${day === todayKey() ? "So far" : "That day"} <b>${num(diff)} kcal under</b> your maintenance of ${num(pl.maintenance)}, about ${Math.round(diff / 7.7)} g of fat.`;
      } else {
        note = `<b>${num(-diff)} kcal over</b> your maintenance of ${num(pl.maintenance)}.`;
      }
    } else {
      note = `Set up your plan under Plan to get a personal calorie target.`;
    }
    if (g.notes.length) note += " " + g.notes.join(" ");
    $("#dayNote").innerHTML = note;

    const iw = ifPill();
    $("#dayPills").innerHTML = (iw ? `<span class="pill win">${esc(iw)}</span>` : "") + g.pills.map(p => `<span class="pill ${p.cls}">${esc(p.text)}</span>`).join("");
    renderMealSwitch();
    renderBanners();
    renderPending();
    renderSuggest(g, s);
    renderMeals(g);
    renderQuick();
    renderExtras(g, s);
  }

  // ---------- micronutrients ----------
  let warnMemo = null;
  // a warning when a nutrient stayed under its minimum for 3+ logged days in a row (ending yesterday)
  function microWarnings() {
    const t = todayKey();
    const key = `${t}|${verPast}|${JSON.stringify(settings.supp || {})}|${JSON.stringify(settings.snooze || {})}|${profile?.sex}`;
    if (warnMemo && warnMemo.key === key) return warnMemo.val;
    const mt = microTargets(), supp = settings.supp || {}, snooze = settings.snooze || {};
    const val = [];
    for (const [k, tg] of Object.entries(mt)) {
      if (supp[k] || (snooze[k] && snooze[k] > t)) continue;
      let run = 0;
      for (let i = 1; i <= 30; i++) { const s = daySum(shiftKey(t, -i)); if (!s.n || s[k] >= tg.min) break; run++; }
      if (run >= 3) val.push({ k, name: tg.name, run, min: tg.min, unit: tg.unit });
    }
    warnMemo = { key, val };
    return val;
  }
  function renderBanners() {
    const box = $("#banners");
    if (day !== todayKey()) { box.innerHTML = ""; return; }
    const rems = dueReminders().map(r => `<div class="banner rem" data-rem="${r.k}">
      <b>${esc(r.text)}</b>
      ${r.k === "weigh" ? `<button class="link-btn" data-rm="weigh-go">Log weight</button>` : `<button class="link-btn" data-rm="meal-go" data-meal="${r.meal}">Add</button>`}
      <button class="link-btn dim" data-rm="${r.k === "weigh" ? "weigh" : r.meal}" aria-label="Dismiss">✕</button>
    </div>`).join("");
    box.innerHTML = rems + microWarnings().map(w => `<details class="banner" data-n="${w.k}">
      <summary><b>${w.name}</b> low ${w.run} days in a row</summary>
      <p>Under ${w.min} ${w.unit} a day. ${esc(Nutr.MICRO_SOURCES[w.k])}</p>
      <button class="link-btn" data-bn="supp">${w.k === "vd" ? "I get sun or take D3" : "I take a supplement"}</button><button class="link-btn dim" data-bn="snooze">Hide for a week</button>
    </details>`).join("");
  }

  // protein per meal, and whether it's lopsided
  const ORDER = ["breakfast", "lunch", "snack", "dinner"];
  function proteinSpread(g, s) {
    const per = Math.round(g.p / 3);
    const vals = MEALS.map(([m, l]) => ({ m, l, p: s.m[m] ? s.m[m].p : 0, logged: !!s.m[m] }));
    const logged = vals.filter(v => v.logged), mains = logged.filter(v => v.m !== "snack");
    if (logged.length < 2) return "";
    const max = Math.max(per * 1.3, ...vals.map(v => v.p), 1);
    const top = logged.reduce((a, b) => (b.p > a.p ? b : a));
    const over = m => day < todayKey() || ORDER.indexOf(m) < ORDER.indexOf(mealForNow());
    const thin = mains.filter(v => v.p < 10 && over(v.m));
    let flag = "", cls = "";
    const second = logged.filter(v => v !== top).reduce((a, b) => Math.max(a, b.p), 0);
    if ((logged.length >= 3 || day < todayKey()) && s.p >= 30 && top.p / s.p > 0.55 && top.p - second >= 15) { flag = `Lopsided: ${Math.round(top.p / s.p * 100)}% of the day’s protein came at ${top.l.toLowerCase()}. Muscle uses it best as 20 to 40 g at each meal.`; cls = "warn"; }
    else if (thin.length) { flag = `${thin[0].l} had only ${Math.round(thin[0].p)} g. A katori of curd, sprouts or a glass of milk adds 8 to 10 g.`; cls = "warn"; }
    else if (mains.length >= 2 && mains.every(v => v.p >= 20)) { flag = "Nicely spread: 20 g or more at each main meal."; cls = "good"; }
    return `<section class="xbox pdist"><div class="x-head"><h2>Protein across the day</h2><span>${Math.round(s.p)} g, about ${per} g a main meal</span></div>
      <div class="pd-cols">${vals.map(v => `<div class="pd-col" style="--dot:var(--m-${v.m})">
        <div class="pd-bar"><i style="transform:scaleY(${v.p / max})"></i><span class="pd-line" style="bottom:${per / max * 100}%"></span></div>
        <b>${v.logged ? Math.round(v.p) : "–"}</b><small>${v.l}</small></div>`).join("")}</div>
      ${flag ? `<p class="x-flag ${cls}">${flag}</p>` : ""}</section>`;
  }
  function microPanel(s) {
    const mt = microTargets(), supp = settings.supp || {};
    return `<section class="xbox micro"><div class="x-head"><h2>Vitamins and minerals</h2><span>the vegetarian watch-list</span></div>
      ${Object.entries(mt).map(([k, t]) => {
        const v = s[k] || 0, top = Math.max(t.target, v, 0.001);
        const st = supp[k] ? "supp" : v >= t.target ? "hit" : v >= t.min ? "min" : "low";
        return `<div class="mrow ${st}"><span>${t.name}${supp[k] ? `<em>+ supplement</em>` : ""}</span>
          <b>${v.toFixed(t.dp)}<small> / ${t.target} ${t.unit}</small></b>
          <div class="nb-track"><i class="fill" style="transform:scaleX(${Math.min(1, v / top)})"></i><i class="min" style="left:${t.min / top * 100}%"></i></div></div>`;
      }).join("")}
      <p class="x-note">Tick marks are the minimum (ICMR-NIN 2020 average requirement); the bar end is the recommended amount.</p>
    </section>`;
  }
  function renderExtras(g, s) {
    const late = day === todayKey() && new Date().getHours() >= 19;
    const btn = s.n ? `<button class="btn wide recap-btn${late ? " primary" : ""}" data-recap="${day}">${day === todayKey() ? (late ? "Finish the day · see summary" : "Day summary so far") : "Day summary"}</button>` : "";
    $("#dayExtras").innerHTML = s.n ? btn + proteinSpread(g, s) + microPanel(s) : "";
  }

  // ---------- day summary (opens by itself the first time the app is opened on a new day) ----------
  function recapSheet(k) {
    const g = goalsFor(k), s = daySum(k), pl = plan();
    if (!s.n) return;
    const isToday = k === todayKey();
    const eaten = Math.round(s.kcal), burn = pl ? pl.maintenance : null;
    const bal = burn != null ? burn - eaten : null;
    const kcalFrom = (x, per) => (s.kcal ? Math.round(x * per / s.kcal * 100) : 0);
    const items = log[k] || [];
    const byKcal = [...items].sort((a, b) => b.kcal - a.kcal).slice(0, 3);
    const topP = [...items].sort((a, b) => b.p - a.p)[0];
    const checks = [
      { ok: Math.abs(eaten - g.kcal) <= Math.max(100, g.kcal * 0.07) || (eaten < g.kcal && eaten >= g.kcal * 0.8),
        text: eaten > g.kcal ? `${num(eaten - g.kcal)} kcal over your target of ${num(g.kcal)}` : `${num(g.kcal - eaten)} kcal under your target of ${num(g.kcal)}` },
      { ok: s.p >= g.pMin, text: s.p >= g.p ? `Protein target reached (${Math.round(s.p)} g)` : s.p >= g.pMin ? `Protein minimum reached, ${Math.round(g.p - s.p)} g short of the target` : `Protein ${Math.round(g.pMin - s.p)} g below the minimum` },
      { ok: s.fb >= g.fbMin, text: s.fb >= g.fb ? `Fibre target reached (${Math.round(s.fb)} g)` : s.fb >= g.fbMin ? `Fibre minimum reached, ${Math.round(g.fb - s.fb)} g short of the target` : `Fibre ${Math.round(g.fbMin - s.fb)} g below the minimum` },
      { ok: s.c <= g.c * 1.05, text: s.c <= g.c * 1.05 ? `Carbs within limit (${Math.round(s.c)} of ${g.c} g)` : `Carbs ${Math.round(s.c - g.c)} g over (${Math.round(s.c)} of ${g.c} g)` }
    ];
    const score = checks.filter(c => c.ok).length;
    const verdict = ["Tough day, tomorrow is a fresh plate", "A start, a couple of things to fix", "Decent day", "Good day", "Perfect day"][score];
    const macro = (label, v, goal, per, cls) => `<div class="rc-m ${cls}"><span>${label}</span><b>${Math.round(v)}<small> / ${goal} g</small></b>
      <div class="nb-track"><i class="fill" style="transform:scaleX(${Math.min(1, v / Math.max(goal, 1))})"></i></div><small>${kcalFrom(v, per)}% of calories</small></div>`;
    const sh = openSheet(`${head(isToday ? "Today’s summary" : `${dayLabel(k)}: your summary`)}
      <div class="recap">
        <p class="rc-verdict"><b>${score}/4</b> ${verdict}</p>
        <div class="rc-hero">
          <div><span>Eaten</span><b>${num(eaten)}</b><small>kcal</small></div>
          <div><span>Burned (est.)</span><b>${burn != null ? num(burn) : "–"}</b><small>kcal</small></div>
          <div class="${bal == null ? "" : bal >= 0 ? "good" : "bad"}"><span>${bal == null ? "Balance" : bal >= 0 ? "Deficit" : "Surplus"}</span><b>${bal == null ? "–" : num(Math.abs(bal))}</b><small>${bal == null ? "set up your plan" : `≈ ${Math.round(Math.abs(bal) / 7.7)} g fat`}</small></div>
        </div>
        ${burn != null ? `<p class="x-note">Burned is your estimated maintenance for the day (body at rest, daily activity, steps and workouts from your plan).</p>` : ""}
        <div class="rc-macros">
          ${macro("Protein", s.p, g.p, 4, s.p >= g.p ? "hit" : s.p >= g.pMin ? "min" : "low")}
          ${macro("Fibre", s.fb, g.fb, 2, s.fb >= g.fb ? "hit" : s.fb >= g.fbMin ? "min" : "low")}
          ${macro("Carbs", s.c, g.c, 4, s.c <= g.c ? "hit" : "low")}
          ${macro("Fat", s.f, g.f, 9, s.f <= g.f ? "hit" : "low")}
        </div>
        <ul class="rc-checks">${checks.map(c => `<li class="${c.ok ? "ok" : "no"}">${esc(c.text)}</li>`).join("")}</ul>
        <div class="x-head"><h2>By meal</h2><span>glycemic load ${Math.round(s.gl)} for the day</span></div>
        <div class="rc-meals">${MEALS.filter(([m]) => s.m[m]).map(([m, l]) => `<div style="--dot:var(--m-${m})"><span><i></i>${l}</span><b>${num(s.m[m].kcal)} kcal</b><small>${Math.round(s.m[m].p)} g protein</small></div>`).join("")}</div>
        <div class="x-head"><h2>Biggest items</h2><span>by calories</span></div>
        <div class="rc-top">${byKcal.map(e => `<div>${Art.icon(e, "sg-ic")}<span>${esc(e.name)}<small>${esc(amountLabel(e))}</small></span><b>${num(e.kcal)}</b></div>`).join("")}</div>
        ${topP && topP.p >= 3 ? `<p class="x-flag good">Best protein source: <b>${esc(topP.name)}</b>, ${Math.round(topP.p)} g.</p>` : ""}
        ${microPanel(s)}
        <button class="btn primary wide" data-close style="margin-top:18px">${isToday ? "Done for today" : "Start today"}</button>
      </div>`);
    return sh;
  }
  function maybeAutoRecap() {
    if (!profile || !$("#sheet").hidden) return;
    const y = shiftKey(todayKey(), -1);
    if ((settings.recapSeen || "") >= y || !(log[y] && log[y].length)) return;
    settings.recapSeen = y; store.set("settings", settings);
    recapSheet(y);
  }

  // ---------- high-protein, low-carb picks (Foods page; a different set each day) ----------
  function proteinPicks() {
    const seed = [...todayKey()].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const pool = candidates().filter(c => c.kind === "food" && !["ingredient", "fat", "drink", "hotdrink", "water"].includes(c.group))
      .map(c => { const f = foodById(c.id), k = Parser.grams(f, null, f.d, 1) / 100; return { ...c, c: f.c * k, f }; })
      .filter(c => c.p >= 7 && c.p * 4 / c.kcal >= 0.22 && c.c - c.fb <= 22)
      .map(c => ({ ...c, sc: c.p * 4 / c.kcal * 2 - (c.c - c.fb) / 40 + ([...c.id].reduce((a, ch) => (a * 33 + ch.charCodeAt(0)) >>> 0, seed) % 100) / 180 }))
      .sort((a, b) => b.sc - a.sc);
    return pool.slice(0, 10);
  }
  function renderPicks() {
    const list = proteinPicks();
    const s = daySum(todayKey()), g = goalsFor(todayKey()), gap = Math.round(g.p - s.p);
    return list.length ? `<section class="picks" aria-label="High protein, low carb picks">
      <div class="sg-head"><h2>High protein, low carb</h2><span>${gap > 0 ? `${gap} g protein to go today` : "protein done today"}</span></div>
      <div class="pk-row">${list.map(c => `<button class="pk" data-food="${c.id}">${Art.icon(c.f, "pk-ic")}
        <b>${esc(c.name)}</b><small>${esc(c.amount)}</small>
        <span class="pk-stats"><em>${Math.round(c.p)} g protein</em> · ${Math.round(c.c)} g carbs · ${num(c.kcal)} kcal</span></button>`).join("")}</div>
    </section>` : "";
  }

  // One-tap Milld chapati by the atta weight used (Foods page, top)
  const STAPLES = [["Milld protein chapati (50 g atta)", "50 g atta"], ["Milld protein chapati (35 g atta)", "35 g atta"]];
  function renderStaples() {
    const list = STAPLES.map(([id, amt]) => {
      const f = foods.find(x => x.src === "db" && x.name === id); if (!f) return "";
      const k = Parser.grams(f, null, f.d, 1) / 100;
      return `<button class="pk" data-food="${f.id}">${Art.icon(f, "pk-ic")}
        <b>Milld chapati</b><small>${amt}</small>
        <span class="pk-stats"><em>${Math.round(f.p * k)} g protein</em> · ${Math.round(f.c * k)} g carbs · ${num(f.kcal * k)} kcal</span></button>`;
    }).join("");
    return list ? `<section class="picks" aria-label="Quick add Milld chapati">
      <div class="sg-head"><h2>Milld chapati</h2><span>by the atta you used</span></div>
      <div class="pk-row">${list}</div></section>` : "";
  }

  // ---------- intermittent fasting window ----------
  const toH = s => { const [h, m] = String(s).split(":").map(Number); return h + (m || 0) / 60; };
  const dur = h => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return hh ? `${hh} h${mm ? ` ${mm} m` : ""}` : `${mm} m`; };
  function ifPill() {
    const w = settings.ifWin;
    if (!w || !w.on || day !== todayKey()) return "";
    const d = new Date(), now = d.getHours() + d.getMinutes() / 60, a = toH(w.start), b = toH(w.end);
    if (now < a) return `Fasting · eating window opens in ${dur(a - now)}`;
    if (now < b) return `Eating window open · closes in ${dur(b - now)}`;
    return `Fasting since ${w.end} · window ${w.start}–${w.end}`;
  }

  // ---------- glycemic load swaps ----------
  const SWAP_MAP = new Map();
  for (const [a, b, why] of Nutr.SWAPS) if (!SWAP_MAP.has(a)) SWAP_MAP.set(a, [b, why]);
  function swapIdea(items) {
    let best = null;
    for (const e of items) {
      const sw = SWAP_MAP.get(e.name);
      if (!sw || (e.gl || 0) < 6) continue;
      const tf = foods.find(f => f.name === sw[0] && f.src === "db");
      if (!tf) continue;
      const same = tf.u[e.unit] && !Parser.WEIGHT[e.unit];
      const alt = makeEntry(tf, same ? e.qty : e.grams, same ? e.unit : "g", 1, e.meal, "");
      const cut = (e.gl || 0) - alt.gl;
      if (cut >= 3 && (!best || cut > best.cut)) best = { e, tf, alt, cut, why: sw[1] };
    }
    return best;
  }

  // protein / fibre bar: fill to target, tick at the minimum
  function nutrientBar(label, val, min, target) {
    const v = Math.round(val);
    const top = Math.max(target, v, 1);
    const st = v >= target ? "hit" : v >= min ? "min" : "low";
    const sub = v >= target ? "Target reached" : v >= min ? `Minimum reached, ${target - v} g to target` : `${min - v} g to the minimum`;
    return `<div class="nbar ${st}">
      <div class="nb-top"><span>${label}</span><b>${v}<small> / ${target} g</small></b></div>
      <div class="nb-track"><i class="fill" style="transform:scaleX(${Math.min(1, v / top)})"></i><i class="min" style="left:${min / top * 100}%" title="Minimum ${min} g"></i></div>
      <small>${sub}</small></div>`;
  }

  function renderMealSwitch() {
    document.querySelectorAll("#mealSwitch button").forEach(b => {
      b.setAttribute("aria-checked", String(b.dataset.meal === meal));
      b.style.setProperty("--dot", `var(--m-${b.dataset.meal})`);
    });
  }

  function renderMeals(g) {
    const list = log[day] || [];
    const t = todayKey();
    if (!list.length && day !== t) {
      const prev = shiftKey(day, -1);
      const prevN = (log[prev] || []).length;
      $("#meals").innerHTML = `<div class="empty-day"><b>Nothing on the plate yet.</b>Type what you ate above, like “2 chapati with kurma”.
        ${prevN ? `<button class="link-btn" data-copyday="${prev}">Repeat ${esc(dayLabel(prev).toLowerCase())} (${prevN} items)</button>` : ""}</div>`;
      return;
    }
    const past = day < t;
    $("#meals").innerHTML = (past ? `<div class="copy-bar"><span>Ate the same today?</span><button class="link-btn" data-copyto="all">Copy this day to today</button></div>` : "") +
      MEALS.map(([m, label]) => {
        const items = list.filter(e => e.meal === m);
        if (!items.length) {
          if (day !== t) return "";
          return `<section class="meal empty-meal" style="--dot:var(--m-${m})">
            <div class="meal-head">${Art.scene(m)}<h2>${label}</h2><button class="link-btn" data-addmeal="${m}">Add</button></div>
            <p class="em-note">Nothing for ${label.toLowerCase()} yet</p></section>`;
        }
        const kcal = items.reduce((a, e) => a + e.kcal, 0);
        const gl = items.reduce((a, e) => a + (e.gl || 0), 0), gll = Nutr.mealGlLevel(gl);
        const sw = gll !== "low" ? swapIdea(items) : null;
        return `<section class="meal" style="--dot:var(--m-${m})">
          <div class="meal-head">${Art.scene(m)}<h2>${label}<span class="gl ${gll}" title="Glycemic load of this meal">GL ${Math.round(gl)}</span></h2>
            ${past ? `<button class="save-meal" data-copyto="${m}" aria-label="Copy ${label.toLowerCase()} to today">To today</button>` : ""}
            <button class="save-meal" data-save="${m}" aria-label="Save ${label.toLowerCase()} as a meal">Save</button>
            <span class="kcal">${num(kcal)}<small>kcal</small></span></div>
          ${items.map(e => `<div class="swipe"><span class="swipe-del" aria-hidden="true">Delete</span><button class="entry" data-id="${e.id}">${Art.icon(foodById(e.foodId) || e)}
            <div class="name"><div>${esc(e.name)}</div><small>${esc(amountLabel(e))}</small></div>
            <div class="kcal">${num(e.kcal)}</div></button></div>`).join("")}
          ${sw ? `<p class="swap"><b>Lower-GL swap</b> ${esc(sw.e.name)} → ${esc(sw.tf.name)}: GL ${Math.round(sw.e.gl)} to ${Math.round(sw.alt.gl)}. ${esc(sw.why)}.</p>` : ""}
        </section>`;
      }).join("");
  }

  function renderPending() {
    const mine = pending.filter(p => p.day === day);
    if (!mine.length) { $("#pending").innerHTML = ""; return; }
    $("#pending").innerHTML = `<div class="pending">${mine.map(p => p.nonveg ? `
      <div class="pending-item" data-pid="${p.id}">
        <h3>“${esc(p.it.raw)}” isn’t vegetarian</h3>
        <p class="muted small" style="margin:0 0 4px">Thali only tracks vegetarian food, so it isn’t in the list.</p>
        <button class="link-btn dim" data-act="dismiss">Dismiss</button>
      </div>` : `
      <div class="pending-item" data-pid="${p.id}">
        <h3>“${esc(p.it.raw)}” isn’t in the food list</h3>
        ${p.alts.length ? `<div class="chips">${p.alts.map(f =>
          `<button class="chip accent" data-act="pick" data-food="${f.id}">${esc(f.name)}</button>`).join("")}</div>` : ""}
        <button class="link-btn" data-act="online">Search online</button>
        <button class="link-btn" data-act="manual">Enter calories</button>
        <button class="link-btn dim" data-act="dismiss">Dismiss</button>
      </div>`).join("")}</div>`;
  }

  // ---------- recent and frequent foods ----------
  let quickMemo = null;
  function quickLists() {
    const t = todayKey();
    const key = `${t}|${verPast}`;
    if (!quickMemo || quickMemo.key !== key) {
      // past 30 days, counted once per screen-day; today is merged in live below
      const counts = new Map();
      const lastUse = new Map();
      for (let i = 30; i >= 1; i--) {
        for (const e of log[shiftKey(t, -i)] || []) {
          if (e.foodId === "quick") continue;
          const k = `${e.foodId}|${e.qty}|${e.unit}|${e.size}`;
          const c = counts.get(k) || { n: 0, e };
          c.n++; c.e = e; counts.set(k, c);
          lastUse.set(e.foodId, { e, t: e.t || 0 });
        }
      }
      quickMemo = { key, counts, lastUse };
    }
    const counts = new Map(quickMemo.counts), lastUse = new Map(quickMemo.lastUse);
    for (const e of log[t] || []) {
      if (e.foodId === "quick") continue;
      const k = `${e.foodId}|${e.qty}|${e.unit}|${e.size}`;
      const c = counts.get(k) || { n: 0, e };
      counts.set(k, { n: c.n + 1, e });
      lastUse.set(e.foodId, { e, t: e.t || Date.now() });
    }
    const often = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 12).map(c => c.e);
    const recent = [...lastUse.values()].sort((a, b) => b.t - a.t).slice(0, 12).map(c => c.e);
    return { often, recent, familiar: new Set([...lastUse.keys()]) };
  }

  function renderQuick() {
    const ql = quickLists();
    const tab = settings.quickTab === "recent" ? "recent" : "often";
    const list = ql[tab];
    $("#quickHead").hidden = !ql.often.length;
    document.querySelectorAll("#quickHead [data-qt]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.qt === tab)));
    $("#recentChips").innerHTML = list.map((e, i) => {
      const amt = Parser.WEIGHT[e.unit] ? `${fmt(e.qty)}${Parser.unitLabel(e.unit, e.qty)}` : fmt(e.qty);
      return `<button type="button" data-quick="${i}"><b>${esc(amt)}</b>${esc(e.name)}</button>`;
    }).join("");
    $("#recentChips").quick = list;

    // one tap: the same meal from the day before, when this meal is still empty
    const prev = shiftKey(day, -1);
    const prevMeal = (log[prev] || []).filter(e => e.meal === meal);
    const thisMeal = (log[day] || []).some(e => e.meal === meal);
    const rep = prevMeal.length && !thisMeal
      ? `<button type="button" class="repeat" data-repeat="${prev}"><b>${num(mealTotals(prevMeal).kcal)}</b>${day === todayKey() ? "Yesterday’s" : "Previous day’s"} ${MEAL_NAME[meal].toLowerCase()}</button>` : "";
    $("#savedChips").innerHTML = rep + meals.map(sm =>
      `<button type="button" data-sm="${sm.id}"><b>${num(mealTotals(sm.items).kcal)}</b>${esc(sm.name)}</button>`).join("");
  }

  // ---------- fill the gap: rule-based suggestions ----------
  // Score = how much of the protein and fibre gap one usual portion closes, how well it fits the calories
  // left for this meal, its protein density, plus a little for foods you already eat. High GL late in the day loses points.
  const SLOT_GROUPS = {
    breakfast: ["tiffin", "breakfast", "dairy", "protein", "fruit", "nut", "dryfruit", "bread"],
    lunch: ["rice", "bread", "curry", "tiffin", "protein", "veg", "side", "dairy"],
    dinner: ["rice", "bread", "curry", "tiffin", "protein", "veg", "side", "dairy"],
    snack: ["fruit", "nut", "dryfruit", "lightsnack", "protein", "dairy", "side", "drink"]
  };
  let candCache = null;
  function candidates() {
    if (candCache) return candCache;
    candCache = foods.filter(f => f.src === "db" && !/\((dry|packet)\)/.test(f.name)).map(f => {
      const g = Parser.grams(f, null, f.d, 1), k = g / 100;
      return { kind: "food", id: f.id, name: f.name, group: f.group, amount: `${fmt(f.dq || 1)} ${Parser.unitLabel(f.d, f.dq || 1)}`,
        kcal: f.kcal * k, p: f.p * k, fb: (f.fb || 0) * k, gl: Nutr.gl(foodPer(f), g) };
    }).filter(c => c.kcal >= 40);
    return candCache;
  }
  function suggestFor(g, s, slot, extraGroups = []) {
    const left = g.kcal - s.kcal;
    if (left < 80) return { left, list: [] };
    const pGap = Math.max(0, g.p - s.p), fbGap = Math.max(0, g.fb - s.fb);
    const order = ["breakfast", "lunch", "snack", "dinner"];
    const idx = order.indexOf(slot);
    const mainLeft = ["breakfast", "lunch", "dinner"].filter(m => order.indexOf(m) >= idx && !(s.m[m] && s.m[m].n)).length;
    const ideal = slot === "snack" ? clamp(left * 0.25, 100, 300) : clamp(left / Math.max(1, mainLeft), 150, 750);
    const late = new Date().getHours() >= 19;
    const groups = g.fast ? new Set([...Nutr.VRAT_OK, "vrat"]) : new Set([...SLOT_GROUPS[slot], ...extraGroups]);
    const notMain = slot === "lunch" || slot === "dinner" ? /whey|protein bar|peanut butter|milk\b/i : null;
    const familiar = quickLists().familiar;
    const pool = candidates().filter(c => groups.has(c.group) && !(notMain && notMain.test(c.name))).concat(meals.map(sm => {
      const t = mealTotals(sm.items);
      return { kind: "meal", id: sm.id, name: sm.name, group: "saved", amount: "saved meal", kcal: t.kcal, p: t.p, fb: t.fb, gl: t.gl };
    }));
    const scored = [];
    for (const c of pool) {
      if (c.kcal > left + 40 || c.kcal < 40) continue;
      const fit = 1 - Math.min(1, Math.abs(c.kcal - ideal) / ideal);
      const sP = pGap > 2 ? Math.min(c.p, pGap) / pGap : 0;
      const sF = fbGap > 1 ? Math.min(c.fb, fbGap) / fbGap : 0;
      const wP = pGap > 2 ? (s.p < g.pMin ? 3 : 2) : 0;
      const wF = fbGap > 1 ? (s.fb < g.fbMin ? 2 : 1.2) : 0;
      const dens = Math.min(0.45, c.p * 4 / c.kcal) / 0.45;
      let sc = wP * sP + wF * sF + 1.2 * fit + 0.8 * dens;
      if (familiar.has(c.id)) sc += 0.35;
      if (c.kind === "meal") sc += 0.25;
      if (Nutr.glLevel(c.gl) === "high") sc -= late ? 0.6 : 0.3;
      scored.push({ ...c, sc });
    }
    scored.sort((a, b) => b.sc - a.sc);
    const list = [], used = new Set();
    for (const c of scored) {
      if (used.has(c.group)) continue;
      used.add(c.group); list.push(c);
      if (list.length === 3) break;
    }
    return { left, pGap, fbGap, list };
  }
  function renderSuggest(g, s) {
    const box = $("#suggest");
    if (day !== todayKey()) { box.innerHTML = ""; return; }
    const r = suggestFor(g, s, meal);
    if (!r.list.length) { box.innerHTML = ""; return; }
    const gaps = [`<b>${num(r.left)}</b> kcal left`];
    if (r.pGap > 2) gaps.push(`<b>${Math.round(r.pGap)} g</b> protein to go`);
    if (r.fbGap > 1) gaps.push(`<b>${Math.round(r.fbGap)} g</b> fibre to go`);
    box.innerHTML = `<section class="suggest" aria-label="Suggestions">
      <div class="sg-head"><h2>Fill the gap</h2><span>for ${MEAL_NAME[meal].toLowerCase()}</span></div>
      <p class="sg-gaps">${gaps.join(" · ")}</p>
      ${r.list.map((c, i) => {
        const why = [];
        if (c.p >= 5) why.push(`+${Math.round(c.p)} g protein`);
        if (c.fb >= 2) why.push(`+${Math.round(c.fb)} g fibre`);
        return `<button class="sg-item" data-sg="${i}">
          ${Art.icon(c.food || c, "sg-ic")}
          <span class="sg-name">${esc(c.name)}<small>${esc(c.amount)}${why.length ? " · " + why.join(", ") : ""}</small></span>
          <span class="sg-k">${num(c.kcal)}<small>kcal</small></span><span class="sg-add" aria-hidden="true">+</span></button>`;
      }).join("")}
    </section>`;
    box.list = r.list;
  }

  // ---------- rendering: progress ----------
  function renderProgress() {
    const g = goals();
    const pl = plan();
    const lw = latestWeight();
    const nowKg = lw ? lw.kg : profile?.weightKg;
    $("#wNow").innerHTML = nowKg ? `${kgf(nowKg)}<small style="font-size:20px;margin-left:4px">kg</small>` : "–";
    const wk = Object.keys(weights).sort();
    if (wk.length > 1) {
      const d = weights[wk[wk.length - 1]] - weights[wk[0]];
      $("#wDelta").textContent = `${d <= 0 ? "Down" : "Up"} ${kgf(Math.abs(d))} kg since ${parseKey(wk[0]).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
    } else $("#wDelta").textContent = wk.length ? "Log again in a few days to see a trend." : "";
    $("#weighInput").placeholder = nowKg ? kgf(nowKg) : "kg";
    drawWeightChart(pl);
    renderAdaptive(pl);
    renderWeek(pl);
    renderWeeks(g);

    // calorie bars
    const t = todayKey();
    const days = [];
    for (let i = 13; i >= 0; i--) { const k = shiftKey(t, -i), s = daySum(k); days.push({ k, kcal: s.kcal, n: s.n, goal: goalsFor(k).kcal }); }
    const W = 320, H = 130, padL = 26, bw = (W - padL) / days.length;
    const max = Math.max(g.kcal * 1.25, ...days.map(d => d.kcal));
    const y = v => H - 16 - (v / max) * (H - 24);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calories for the last 14 days">`;
    days.forEach((d, i) => {
      const x = padL + i * bw + 2;
      if (d.kcal > 0) svg += `<rect class="bar ${d.kcal > d.goal ? "over" : ""}" x="${x}" y="${y(d.kcal)}" width="${bw - 4}" height="${H - 16 - y(d.kcal)}" rx="2"><title>${dayLabel(d.k)}: ${num(d.kcal)} kcal</title></rect>`;
      if (i % 2 === 1 || i === 13) svg += `<text x="${x + (bw - 4) / 2}" y="${H - 3}" text-anchor="middle">${parseKey(d.k).getDate()}</text>`;
    });
    svg += `<line class="goal" x1="${padL}" x2="${W}" y1="${y(g.kcal)}" y2="${y(g.kcal)}"/><text x="0" y="${y(g.kcal) + 3}">${r1(g.kcal / 1000)}k</text></svg>`;
    $("#chart").innerHTML = svg;

    // stats: last 7 logged days
    const last7 = days.slice(-7).filter(d => d.n && d.k !== t);
    const avg = last7.length ? last7.reduce((s, d) => s + d.kcal, 0) / last7.length : 0;
    const onTarget = days.filter(d => d.n && d.kcal <= d.goal).length;
    let paceTxt = "–";
    if (pl && last7.length) {
      const kgWeek = (pl.maintenance - avg) * 7 / Plan.KCAL_PER_KG;
      paceTxt = `${kgWeek >= 0 ? "−" : "+"}${kgf(Math.abs(kgWeek))}`;
    }
    $("#stats").innerHTML = `
      <div><b>${avg ? num(avg) : "–"}</b><span>average kcal, last 7 full days</span></div>
      <div><b>${paceTxt}</b><span>kg a week at that intake</span></div>
      <div><b>${onTarget}</b><span>of 14 days within target</span></div>`;

    const keys = Object.keys(log).filter(k => log[k].length).sort().reverse().slice(0, 90);
    $("#historyList").innerHTML = keys.length ? keys.map(k => {
      const tt = daySum(k);
      return `<button class="day-row" data-day="${k}">
        <div>${dayLabel(k)}<small>${tt.n} items, protein ${Math.round(tt.p)} g, fibre ${Math.round(tt.fb)} g</small></div>
        <b class="${tt.kcal > goalsFor(k).kcal ? "over" : ""}">${num(tt.kcal)}</b></button>`;
    }).join("") : `<p class="muted">Days you log will appear here.</p>`;
  }

  // the "real maintenance" card: formula next to what your logs say
  function renderAdaptive(pl) {
    const box = $("#adaptiveBox");
    if (!pl) { box.innerHTML = ""; return; }
    const ad = pl.adaptive;
    if (!ad.ready) {
      box.innerHTML = `<div class="adapt">
        <div class="adapt-row"><span>Maintenance, formula</span><b>${num(pl.formulaMaint)}</b></div>
        <p>After 14 days of food logs and a few weigh-ins, Thali will compare what you ate with how your weight moved, and estimate what you really burn. Still needed: ${esc(ad.need.join(" and "))}.</p>
      </div>`;
      return;
    }
    const conf = { high: "High confidence", medium: "Medium confidence", low: "Low confidence: an early estimate" }[ad.confidence];
    box.innerHTML = `<div class="adapt">
      <div class="adapt-row"><span>Maintenance, formula</span><b>${num(pl.formulaMaint)}</b></div>
      <div class="adapt-row main"><span>From your logs</span><b>${num(Math.round(ad.est / 10) * 10)}</b></div>
      <p><span class="conf ${ad.confidence}">${conf}</span> You averaged ${num(ad.intake)} kcal over ${ad.logged} full days while your weight moved ${ad.slopeWeek <= 0 ? "down" : "up"} ${kgf(Math.abs(ad.slopeWeek))} kg a week (${ad.weighIns} weigh-ins).
      ${ad.clamped ? " The raw number was far from the formula, so it’s held within 30%. Check that you log everything, including oil and drinks." : ""}
      ${pl.adaptiveOn ? ` Your plan now uses <b>${num(pl.maintenance)}</b> (${Math.round(ad.weight * 100)}% your logs, the rest formula).` : " Using your logs is switched off in Plan."}</p>
    </div>`;
  }

  // ---------- weekly ----------
  const dayShort = k => parseKey(k).toLocaleDateString(undefined, { weekday: "narrow" });
  const rangeLabel = start => {
    const a = parseKey(start), b = parseKey(shiftKey(start, 6));
    const o = { day: "numeric", month: "short" };
    return `${a.toLocaleDateString(undefined, o)} – ${b.toLocaleDateString(undefined, o)}`;
  };
  const lvl = (v, min, target) => (v >= target ? "hit" : v >= min ? "min" : "low");

  function renderWeek(pl) {
    const w = weekSum(weekStart);
    const today = todayKey();
    const days = w.days, logged = w.done, n = w.n;
    const todayNote = days.some(d => d.k === today && d.n) ? " Today counts once it’s over." : "";
    const { kcal, p, fb } = w.tot;
    const thisWeek = weekStart === mondayOf(todayKey());
    $("#weekLabel").textContent = thisWeek ? `This week, ${rangeLabel(weekStart)}` : rangeLabel(weekStart);
    $("#nextWeek").disabled = thisWeek;
    const gs = days.map(d => goalsFor(d.k));
    const g = gs[0];
    const max = Math.max(g.kcal * 1.2, ...days.map(d => d.kcal), ...gs.map(x => x.kcal));
    $("#weekGrid").innerHTML = days.map((d, i) => `
      <div class="wd ${d.future ? "future" : ""} ${d.k === today ? "today" : ""}">
        <div class="wbar"><i class="${d.kcal > gs[i].kcal ? "over" : ""}" style="height:${d.kcal / max * 100}%"></i><span class="wgoal" style="bottom:${gs[i].kcal / max * 100}%"></span></div>
        <b>${d.n ? (d.kcal >= 1000 ? r1(d.kcal / 1000) + "k" : num(d.kcal)) : "–"}</b>
        <span class="wdots">${d.n ? `<i class="dot ${lvl(d.p, g.pMin, g.p)}" title="Protein ${Math.round(d.p)} g"></i><i class="dot fb ${lvl(d.fb, g.fbMin, g.fb)}" title="Fibre ${Math.round(d.fb)} g"></i>` : ""}</span>
        <small>${dayShort(d.k)}</small>
      </div>`).join("");
    if (!n) { $("#weekSummary").innerHTML = `<p class="muted">${todayNote ? "Your weekly averages start tomorrow, once today is complete." : "Nothing logged this week."}</p>`; return; }
    const budget = logged.reduce((a, d) => a + goalsFor(d.k).kcal, 0);
    const count = (k, lim) => logged.filter(d => d[k] >= lim).length;
    let vsMaint = "";
    if (pl) {
      const diff = pl.maintenance * n - kcal;
      vsMaint = `<div class="ledger-row"><span>Against maintenance</span><b>${diff >= 0 ? "−" : "+"}${num(Math.abs(diff))}</b>
        <small>${diff >= 0 ? `About ${kgf(diff / Plan.KCAL_PER_KG)} kg of fat lost on the logged days` : `About ${kgf(-diff / Plan.KCAL_PER_KG)} kg gained on the logged days`}</small></div>`;
    }
    $("#weekSummary").innerHTML = `
      <div class="ledger-row"><span>Calories</span><b>${num(kcal)}<small> / ${num(budget)}</small></b>
        <small>${num(kcal / n)} a day on average over ${n} full day${n > 1 ? "s" : ""}.${todayNote} ${kcal <= budget ? `${num(budget - kcal)} under budget.` : `${num(kcal - budget)} over budget.`}</small></div>
      <div class="ledger-row"><span><i class="dot hit"></i>Protein</span><b>${Math.round(p / n)}<small> g / ${g.p} g a day</small></b>
        <small>Target hit on ${count("p", g.p)} of ${n} days, minimum (${g.pMin} g) on ${count("p", g.pMin)}.</small></div>
      <div class="ledger-row"><span><i class="dot fb hit"></i>Fibre</span><b>${Math.round(fb / n)}<small> g / ${g.fb} g a day</small></b>
        <small>Target hit on ${count("fb", g.fb)} of ${n} days, minimum (${g.fbMin} g) on ${count("fb", g.fbMin)}.</small></div>
      ${vsMaint}`;
  }

  function renderWeeks(g) {
    const cur = mondayOf(todayKey());
    const rows = [];
    const wkeys = Object.keys(weights).sort();
    for (let i = 0; i < 8; i++) {
      const start = shiftKey(cur, -7 * i);
      const w = weekSum(start);
      if (!w.n) continue;
      const n = w.n, avg = k => w.tot[k] / n;
      const end = shiftKey(start, 6);
      const wk = wkeys.filter(k => k >= start && k <= end);
      const prev = wkeys.filter(k => k < start).pop();
      const wt = wk.length ? weights[wk[wk.length - 1]] : null;
      const base = prev ? weights[prev] : wk.length > 1 ? weights[wk[0]] : null;
      const dw = wt != null && base != null ? wt - base : null;
      rows.push(`<tr data-week="${start}">
        <th>${rangeLabel(start)}<small>${n} day${n > 1 ? "s" : ""}</small></th>
        <td class="${avg("kcal") > g.kcal ? "over" : ""}">${num(avg("kcal"))}</td>
        <td class="${lvl(avg("p"), g.pMin, g.p)}">${Math.round(avg("p"))}</td>
        <td class="${lvl(avg("fb"), g.fbMin, g.fb)}">${Math.round(avg("fb"))}</td>
        <td>${dw == null ? (wt != null ? kgf(wt) : "–") : `${dw <= 0 ? "−" : "+"}${kgf(Math.abs(dw))}`}</td></tr>`);
    }
    $("#weeksTable").innerHTML = rows.length ? `<table class="weeks"><thead><tr><th></th><td>kcal/day</td><td>Protein g</td><td>Fibre g</td><td>Weight kg</td></tr></thead><tbody>${rows.join("")}</tbody></table>`
      : `<p class="muted">Weeks you log will appear here.</p>`;
  }

  function drawWeightChart(pl) {
    const series = Plan.trend(weights);
    const pts = series.map(s => ({ t: parseKey(s.k).getTime(), kg: s.kg, tr: s.trend }));
    const box = $("#weightChart");
    $("#plateauBox").innerHTML = "";
    if (!pts.length) {
      box.innerHTML = `<p class="chart-empty">Log your weight once or twice a week, same time of day, to see your trend here.</p>`;
      $("#weightNote").textContent = "";
      return;
    }
    // plateau: the smoothed trend hasn't moved for 14+ days
    const pt = pl ? Plan.plateau(series, todayKey(), pl.goal) : null;
    if (pt) $("#plateauBox").innerHTML = `<div class="x-flag warn plateau"><b>Your trend has held near ${kgf(pt.kg)} kg for ${pt.days} days.</b>
      That’s common: water and food in the gut can hide fat loss for a week or two. If it lasts another week, try one change: measure oil, ghee and chutney for a few days, ${pl.goal === "lose" ? "trim the target by 100 to 150 kcal" : "add 150 kcal a day"}, or add a 30-minute walk. Don’t cut harder than that.</div>`;
    // projection from the latest trend value
    const last = { t: pts[pts.length - 1].t, kg: pts[pts.length - 1].tr };
    let proj = [];
    if (pl && profile && pl.goal !== "maintain") {
      const pr = Plan.project({ ...profile, weightKg: last.kg }, pl.opts);
      proj = pr.points.slice(0, 13).map(p => ({ t: last.t + p.w * 7 * 864e5, kg: p.kg }));
      const done = new Date(last.t + pr.weeks * 7 * 864e5);
      $("#weightNote").textContent = pr.weeks
        ? `On plan, you’d reach ${kgf(pl.target)} kg around ${shortDate(done)} (${pr.weeks} weeks from your last weigh-in). The dashed line shows the next 12 weeks.`
        : "";
    } else $("#weightNote").textContent = "";
    const all = pts.concat(proj);
    if (pts.length > 1) $("#weightNote").textContent = `The line is your smoothed trend (a moving average), the dots are single weigh-ins. Trend now ${kgf(last.kg)} kg. ` + $("#weightNote").textContent;
    const t0 = Math.min(...all.map(p => p.t)), t1 = Math.max(...all.map(p => p.t), t0 + 7 * 864e5);
    let lo = Math.min(...all.map(p => p.kg)), hi = Math.max(...all.map(p => p.kg));
    if (hi - lo < 2) { lo -= 1; hi += 1; }
    const W = 320, H = 150, padL = 30, padB = 16;
    const x = t => padL + (t - t0) / (t1 - t0) * (W - padL - 6);
    const y = kg => 6 + (hi - kg) / (hi - lo) * (H - padB - 12);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Weight trend">`;
    const ticks = [hi, (hi + lo) / 2, lo];
    ticks.forEach(v => { svg += `<line class="grid" x1="${padL}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="0" y="${y(v) + 3}">${kgf(v)}</text>`; });
    if (proj.length > 1) svg += `<polyline class="plan" points="${proj.map(p => `${x(p.t)},${y(p.kg)}`).join(" ")}"/>`;
    pts.forEach(p => { svg += `<circle class="wraw" cx="${x(p.t)}" cy="${y(p.kg)}" r="2.6"><title>${shortDate(new Date(p.t))}: ${kgf(p.kg)} kg</title></circle>`; });
    if (pts.length > 1) svg += `<polyline class="wline" points="${pts.map(p => `${x(p.t)},${y(p.tr)}`).join(" ")}"/>`;
    svg += `<circle class="wdot" cx="${x(last.t)}" cy="${y(last.kg)}" r="4"><title>Trend ${kgf(last.kg)} kg</title></circle>`;
    const fmtD = t => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
    svg += `<text x="${padL}" y="${H - 2}">${fmtD(t0)}</text><text x="${W}" y="${H - 2}" text-anchor="end">${fmtD(t1)}</text></svg>`;
    box.innerHTML = svg;
  }

  // ---------- rendering: foods ----------
  function foodLine(f) {
    const g = (f.u[f.d] ?? 100) * (f.dq || 1);
    const k = g / 100;
    return `${num(f.kcal * k)} kcal for ${fmt(f.dq || 1)} ${Parser.unitLabel(f.d, f.dq || 1)} (${fmt(g)} g), protein ${r1(f.p * k)} g, fibre ${r1((f.fb || 0) * k)} g`;
  }
  function glTag(f) {
    if (f.gi == null) return "";
    const v = Nutr.gl(foodPer(f), Parser.grams(f, null, f.d, 1)), l = Nutr.glLevel(v);
    return `<span class="gl ${l}" title="Glycemic load of one usual portion: ${Math.round(v)}">GL ${l === "medium" ? "med" : l}</span>`;
  }
  function renderFoods() {
    const q = $("#foodSearch").value.trim();
    const sms = q ? meals.filter(m => m.name.toLowerCase().includes(q.toLowerCase())) : meals;
    $("#savedMealsBox").hidden = !!q && !sms.length;
    $("#savedMealsList").innerHTML = sms.length ? sms.map(sm => {
      const t = mealTotals(sm.items);
      return `<button class="result" data-sm="${sm.id}">${esc(sm.name)}<small>${num(t.kcal)} kcal, protein ${Math.round(t.p)} g, fibre ${Math.round(t.fb)} g: ${esc(sm.items.map(e => e.name).join(", "))}</small></button>`;
    }).join("") : `<p class="muted small">Save a meal you eat often, like your usual breakfast, and log it with one tap. Tap “Save” next to a meal on Today, or create one here.</p>`;
    const list = q ? Parser.search(q, 60) : [...foods].sort((a, b) => (a.src === "db") - (b.src === "db") || a.name.localeCompare(b.name));
    $("#picksTop").innerHTML = q ? "" : renderStaples() + renderPicks();
    $("#picksBottom").innerHTML = q ? renderPicks() : "";
    $("#foodList").innerHTML = list.length ? list.map(f => `
      <button class="result has-ic" data-food="${f.id}">${Art.icon(f)}<span>
        ${esc(f.name)}${f.src !== "db" ? `<span class="tag">${f.src === "recipe" ? "recipe" : "mine"}</span>` : ""}${glTag(f)}
        <small>${esc(foodLine(f))}</small></span></button>`).join("")
      : `<p class="muted">No match for “${esc(q)}”. Search online or add it as your own food.</p>`;
  }

  // warning for a fast weight-loss pace (nothing is blocked, you're just told plainly)
  function paceWarning(c, kg) {
    if (c.goal !== "lose" || c.risk === "ok") return "";
    const pct = r1(c.pace / kg * 100);
    const why = [];
    if (c.kcal < c.sexMin) why.push(`${num(c.kcal)} kcal is under the ${num(c.sexMin)} kcal minimum usually advised without medical supervision`);
    else if (c.kcal < c.resting) why.push(`${num(c.kcal)} kcal is below your resting burn of ${num(c.resting)} kcal`);
    if (c.pace / kg > 0.01) why.push(`${r1(c.pace)} kg a week is ${pct}% of your body weight (the usual limit is 1%)`);
    if (!why.length) why.push(`that’s a cut of ${num(c.maintenance - c.kcal)} kcal a day, more than a quarter of what you burn`);
    const tips = c.risk === "extreme"
      ? "This much risks muscle loss, tiredness, dizziness, hair fall and gallstones, and is hard to keep up. Talk to a doctor before going this fast, keep protein at target, and keep it short."
      : "Fine for a few weeks if you feel well. Keep protein at target and keep strength training so the weight comes off fat, not muscle.";
    return `<p class="pace-warn ${c.risk}"><b>${c.risk === "extreme" ? "Very aggressive" : "Fast pace"}:</b> ${why.join("; ")}. ${tips}
      ${c.limited ? ` Your target is held at ${num(c.hardFloor)} kcal, the lowest the app will plan, so you’d lose about ${r1(c.pace)} kg a week.` : ""}</p>`;
  }

  // ---------- rendering: plan ----------
  const ACT_NAME = Object.fromEntries(Plan.ACTIVITY.map(a => [a.id, a.name]));
  const TRAIN_NAME = Object.fromEntries(Plan.TRAINING.map(a => [a.id, a.name]));
  function renderYou() {
    const pl = plan();
    if (!pl) {
      $("#planSummary").innerHTML = `<div class="plan-card"><p style="margin:0">Add your height, weight, age and activity to get a daily calorie target and a weight plan.</p></div>`;
      $("#editProfileBtn").textContent = "Set up my plan";
    } else {
      const pr = Plan.project(profile, pl.opts);
      const done = new Date(Date.now() + pr.weeks * 7 * 864e5);
      const goalLine = pl.goal === "lose"
        ? `Losing about <b>${r1(pl.pace)} kg a week</b>, you’d reach <b>${kgf(pl.target)} kg</b> around ${shortDate(done)}, ${pr.weeks} weeks away.`
        : pl.goal === "gain" ? `Gaining about <b>${r1(pl.pace)} kg a week</b> toward <b>${kgf(pl.target)} kg</b>, around ${shortDate(done)}.`
        : `You’re aiming to <b>stay at ${kgf(profile.weightKg)} kg</b>.`;
      const ad = pl.adaptive;
      const adLine = ad.ready
        ? `<div class="rung"><span>From your logs (${ad.confidence} confidence)</span><b>${num(Math.round(ad.est / 10) * 10)}</b></div>`
        : "";
      $("#planSummary").innerHTML = `<div class="plan-card">
        <div class="who">${profile.sex === "male" ? "Male" : "Female"}, ${profile.age} years, ${Math.round(profile.heightCm)} cm, ${kgf(profile.weightKg)} kg, ${esc(Plan.actComplete(profile.act) ? Plan.describeAct(profile.act) : (ACT_NAME[profile.activity] || "lightly active").toLowerCase())}</div>
        <div class="plan-ladder">
          <div class="rung"><span>Maintenance, formula</span><b>${num(pl.formulaMaint)}</b></div>
          ${adLine}
          <div class="rung main"><span>Your daily target</span><b>${num(pl.kcal)}</b></div>
        </div>
        <div class="nutri-grid">
          <div><span>Protein a day</span><b>${pl.protein} g</b><small>Minimum ${pl.proteinMin} g</small></div>
          <div><span>Fibre a day</span><b>${pl.fibre} g</b><small>Minimum ${pl.fibreMin} g</small></div>
          <div><span>BMI</span><b>${r1(pl.bmi)}</b><small>${pl.category}</small></div>
        </div>
        ${pl.adaptiveOn ? `<p>Target is based on maintenance of <b>${num(pl.maintenance)}</b>, adjusted from your own food and weight logs.</p>`
          : ad.ready ? `<p>Your logs suggest maintenance is ${num(Math.round(ad.est / 10) * 10)}. Switch on “Adjust from my logs” below to use it.</p>`
          : `<p>After 14 days of logs, the target adjusts to what you really burn. Still needed: ${esc(ad.need.join(" and "))}.</p>`}
        <p>${profile.training ? `Protein is set for <b>${TRAIN_NAME[profile.training].toLowerCase()}</b>${pl.goal === "lose" ? " while losing weight" : ""}.` : `<b>Tell me if you work out</b> (Update my details) to get the right protein target.`}</p>
        <p>${goalLine}</p>
        <p>BMI ${r1(pl.bmi)} is <b>${pl.category.toLowerCase()}</b> for Asian Indians. A healthy weight for your height is ${kgf(pl.healthy[0])} to ${kgf(pl.healthy[1])} kg.</p>
        ${paceWarning(pl, profile.weightKg)}
      </div>`;
      $("#editProfileBtn").textContent = "Update my details";
    }
    $("#adaptiveOn").checked = settings.adaptive !== false;
    const r = rem();
    $("#remOn").checked = r.on; $("#remBox").hidden = !r.on;
    $("#remB").value = r.breakfast; $("#remL").value = r.lunch; $("#remD").value = r.dinner; $("#remW").value = String(r.weigh);
    const np = "Notification" in window ? Notification.permission : "unsupported";
    $("#remNotify").hidden = np === "granted" || np === "unsupported";
    const standalone = navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    $("#remNote").textContent = (np === "granted" ? "Notifications are on while Thali is open or recently used. " : "")
      + (/iP(hone|ad|od)/.test(navigator.userAgent)
        ? (standalone ? "" : "On iPhone, notifications need Thali added to the Home Screen (Share › Add to Home Screen). ")
          + "iPhone web apps can’t schedule alerts for later, so for reminders that arrive when Thali is closed, tap “Add to Calendar”: it adds repeating events with alerts."
        : "Reminders show inside Thali. For alerts when it’s closed, tap “Add to Calendar”.");
    $("#autoBk").value = String(settings.autoBk ?? 1);
    const lb = store.get("lastBackup", 0);
    $("#autoBkNote").textContent = lb ? `Last automatic copy: ${new Date(lb).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}. The newest ${BK_KEEP} are kept on this phone.` : "No automatic copy yet.";
    const w = settings.ifWin || {};
    $("#ifOn").checked = !!w.on; $("#ifStart").value = w.start || "12:00"; $("#ifEnd").value = w.end || "20:00";
    const upcoming = Object.entries(fasts).filter(([k]) => k >= todayKey()).sort();
    $("#fastList").innerHTML = upcoming.map(([k, f]) => `<div class="bank-row"><div><b>${esc(FAST_TYPES[f.type] || "Fast")}</b>, ${esc(dayLabel(k))}<small>${esc(FAST_LEVELS[f.level] || "")}, ${num(f.kcal)} kcal target</small></div><button class="link-btn dim" data-unfast="${k}">Remove</button></div>`).join("");
    const supp = settings.supp || {};
    document.querySelectorAll("#suppBox [data-supp]").forEach(c => (c.checked = !!supp[c.dataset.supp]));
    const t = todayKey();
    const live = banks.filter(b => b.day >= t || Object.keys(b.deltas).some(k => k >= t));
    $("#bankList").innerHTML = live.length ? live.map(b => `<div class="bank-row"><div><b>${esc(b.label)}</b>, ${esc(dayLabel(b.day))}: ${num(b.kcal)} kcal
        <small>${Object.entries(b.deltas).map(([k, d]) => `${parseKey(k).toLocaleDateString(undefined, { weekday: "short" })} ${d > 0 ? "+" : "−"}${num(Math.abs(d))}`).join(", ")}</small></div>
        <button class="link-btn dim" data-unbank="${b.id}">Remove</button></div>`).join("")
      : `<p class="muted small">Planning a wedding, festival or party? Bank calories: eat a little less on the other days of that week so the weekly average stays on target.</p>`;
    const g = goals();
    $("#manualGoals").checked = !!settings.manual;
    for (const [id, k] of [["#goalKcal", "kcal"], ["#goalP", "p"], ["#goalC", "c"], ["#goalF", "f"], ["#goalFb", "fb"]]) {
      $(id).value = g[k];
      $(id).disabled = !settings.manual && !!profile;
    }
  }

  // ---------- lazy screens ----------
  const lazyMods = {};
  function loadModule(name) {
    return lazyMods[name] ||= new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = `js/${name}.js`;
      s.onload = () => res(window["Thali_" + name]);
      s.onerror = () => { delete lazyMods[name]; rej(new Error("Couldn’t load " + name)); };
      document.head.appendChild(s);
    });
  }
  function renderInsights() {
    loadModule("insights").then(m => { if (view === "insights") m.render(API, $("#insightsBody")); })
      .catch(() => { $("#insightsBody").innerHTML = `<p class="muted">Couldn’t open insights. Reload the app once while online.</p>`; });
  }

  function render() {
    $("#nextDay").disabled = day >= todayKey();
    $("#dateLabel").textContent = dayLabel(day);
    if (view === "today") renderToday();
    if (view === "progress") renderProgress();
    if (view === "insights") renderInsights();
    if (view === "foods") renderFoods();
    if (view === "you") renderYou();
  }

  function setView(v) {
    view = v;
    document.querySelectorAll(".view").forEach(s => s.classList.toggle("active", s.id === "view-" + v));
    document.querySelectorAll(".tabs button").forEach(b => {
      b.classList.toggle("active", b.dataset.view === v);
      if (b.dataset.view === v) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    });
    window.scrollTo(0, 0);
    render();
  }
  function goDay(k) { day = k; setView("today"); }

  // ---------- onboarding ----------
  let ob = null;
  function startOnboarding() {
    ob = {
      i: 0, hUnit: "cm",
      d: Object.assign({ sex: null, age: null, heightCm: null, weightKg: null, activity: null, training: null, targetKg: null, pace: 0.5 }, profile || {})
    };
    ob.d.act = Object.assign({ day: null, steps: null }, JSON.parse(JSON.stringify(ob.d.act || {})));   // a copy: Cancel leaves the saved plan alone
    // older answers (one workout with a single intensity) are asked again in the new form
    if (!ob.d.act.w) { delete ob.d.act.wMin; delete ob.d.act.wDays; delete ob.d.act.wInt; }
    const lw = latestWeight();
    if (lw) ob.d.weightKg = lw.kg;
    $("#onboard").hidden = false;
    document.body.style.overflow = "hidden";
    renderOb();
  }
  function obSteps() {
    const d = ob.d;
    const losing = d.targetKg != null && d.weightKg != null && d.targetKg < d.weightKg - 0.4;
    return ["sex", "age", "height", "weight", "activity", "goal", "pace", "result"].filter(s => s !== "pace" || losing);
  }
  function finishOnboarding() {
    const d = ob.d;
    const first = !profile;
    profile = { sex: d.sex, age: +d.age, heightCm: +d.heightCm, weightKg: +d.weightKg, activity: Plan.activityId(d.act), act: JSON.parse(JSON.stringify(d.act)), training: Plan.trainingFor(d.act) || d.training || "none", targetKg: +d.targetKg, pace: +d.pace || 0.5 };
    const lw = latestWeight();
    if (!lw || Math.abs(lw.kg - profile.weightKg) > 0.05) { weights[todayKey()] = profile.weightKg; verW++; }
    settings.manual = false;
    save();
    $("#onboard").hidden = true;
    document.body.style.overflow = "";
    ob = null;
    render();
    toast(first ? `Plan ready: ${num(plan().kcal)} kcal a day` : `Plan updated: ${num(plan().kcal)} kcal a day`);
  }

  // soft: while typing, refresh only the parts around the number box, never the box itself
  // (redrawing it moved the cursor to the start on iPhone, so 29 came out as 92)
  function renderOb(soft = false) {
    const d = ob.d;
    if (d.targetKg == null && d.weightKg >= 30 && d.heightCm >= 120) d.targetKg = Plan.suggestTarget(d);
    const steps = obSteps();
    const step = steps[ob.i];
    const n = steps.length - 1;
    const dp = { ...d, training: Plan.trainingFor(d.act) || d.training || "none" };   // protein follows the workouts
    const el = $("#onboard");
    const top = `<div class="ob-top">
        ${ob.i > 0 ? `<button class="ob-back" data-ob="back">Back</button>` : (profile ? `<button class="ob-back" data-ob="close">Cancel</button>` : `<button class="ob-back" data-ob="skip">Skip for now</button>`)}
        <span class="ob-step">${step === "result" ? "Your plan" : `Step ${ob.i + 1} of ${n}`}</span>
      </div>
      <div class="ob-bar"><i style="transform:scaleX(${ob.i / n})"></i></div>`;
    let body = "", valid = false, nextLabel = "Continue";

    if (step === "sex") {
      body = `<h1>Let’s work out what your body needs.</h1>
        <p class="lede">Calorie needs depend on sex, age, height, weight and how active you are. Everything stays on this phone.</p>
        <div class="ob-choices">
          ${[["male", "Male"], ["female", "Female"]].map(([v, l]) => `<button class="ob-choice" data-set="sex" data-val="${v}" aria-pressed="${d.sex === v}"><b>${l}</b></button>`).join("")}
        </div>`;
      valid = !!d.sex;
    }
    if (step === "age") {
      const a = +d.age;
      body = `<h1>How old are you?</h1><p class="lede">Energy needs drop a little each decade.</p>
        <div class="ob-big"><input id="obIn" type="number" inputmode="numeric" placeholder="30" value="${d.age ?? ""}"><span>years</span></div>
        <p class="ob-hint ${d.age && (a < 19 || a > 100) ? "ob-err" : ""}">${d.age && a < 19 ? "These equations are for adults 19 and over." : ""}</p>`;
      valid = a >= 19 && a <= 100;
    }
    if (step === "height") {
      const cm = +d.heightCm;
      const ft = cm ? Math.floor(cm / 30.48) : "", inch = cm ? Math.round((cm / 2.54) % 12) : "";
      body = `<h1>How tall are you?</h1><p class="lede">Barefoot, standing straight.</p>
        <div class="ob-toggle"><button data-hunit="cm" aria-pressed="${ob.hUnit === "cm"}">cm</button><button data-hunit="ft" aria-pressed="${ob.hUnit === "ft"}">feet + inches</button></div>
        ${ob.hUnit === "cm"
          ? `<div class="ob-big"><input id="obIn" type="number" inputmode="decimal" placeholder="170" value="${d.heightCm ? Math.round(cm) : ""}"><span>cm</span></div>`
          : `<div class="ob-pair"><div class="ob-big"><input id="obFt" type="number" inputmode="numeric" placeholder="5" value="${ft}"><span>ft</span></div>
             <div class="ob-big"><input id="obInch" type="number" inputmode="numeric" placeholder="7" value="${inch}"><span>in</span></div></div>`}
        <p class="ob-hint">${cm ? `${Math.round(cm)} cm` : ""}</p>`;
      valid = cm >= 120 && cm <= 230;
    }
    if (step === "weight") {
      const kg = +d.weightKg;
      let hint = "";
      if (kg >= 30 && d.heightCm) {
        const b = Plan.bmi(kg, d.heightCm);
        hint = `BMI <b>${r1(b)}</b>, which is <b>${Plan.bmiCategory(b).toLowerCase()}</b> by the Asian Indian cut-offs (healthy is 18.5 to 22.9).`;
      }
      body = `<h1>What do you weigh today?</h1><p class="lede">Morning weight, before breakfast, is the most consistent.</p>
        <div class="ob-big"><input id="obIn" type="number" inputmode="decimal" step="0.1" placeholder="70" value="${d.weightKg ?? ""}"><span>kg</span></div>
        <p class="ob-hint" id="obHint">${hint}</p>`;
      valid = kg >= 30 && kg <= 300;
    }
    if (step === "activity") {
      const a = d.act;
      const chip = (k, v, label) => `<button class="ob-chip" data-set="act.${k}" data-val="${v}" aria-pressed="${a[k] === v}">${label}</button>`;
      valid = Plan.actComplete(a);
      let est = "";
      if (valid) {
        const v = Plan.pal(a), id = Plan.activityId(a);
        const tr = Plan.trainingFor(a);
        est = `Activity level <b>${v.toFixed(2)}</b> (${ACT_NAME[id].toLowerCase()}), so you burn about <b>${num(Math.round(Plan.maintenance({ ...d, act: a }) / 10) * 10)} kcal</b> a day.
          Protein will be set for <b>${TRAIN_NAME[tr].toLowerCase()}</b>.`;
      }
      body = `<h1>What does a normal week look like?</h1><p class="lede">Mix and match. Your phone’s Health app shows your average daily steps.</p>
        <h3 class="ob-q">Your day, outside workouts</h3>
        <div class="ob-choices">${Plan.DAYS.map(x => `<button class="ob-choice" data-set="act.day" data-val="${x.id}" aria-pressed="${a.day === x.id}"><b>${x.name}</b><span>${x.desc}</span></button>`).join("")}</div>
        <h3 class="ob-q">Steps on a normal day</h3>
        <div class="ob-chips">${Plan.STEPS.map(([v, l]) => chip("steps", v, l)).join("")}</div>
        <h3 class="ob-q">Workouts: pick all you do</h3>
        <div class="ob-chips">${Plan.WTYPES.map(t => `<button class="ob-chip" data-wt="${t.id}" aria-pressed="${!!(a.w && a.w[t.id])}">${t.name}</button>`).join("")}
          <button class="ob-chip" data-wnone aria-pressed="${!!a.w && !Object.keys(a.w).length}">None</button></div>
        ${a.w ? Plan.WTYPES.filter(t => a.w[t.id]).map(t => {
          const x = a.w[t.id];
          const wc = (k, v, l) => `<button class="ob-chip" data-wset="${t.id}.${k}" data-val="${v}" aria-pressed="${x[k] === v}">${l}</button>`;
          return `<div class="ob-wcard"><b>${t.name}</b><span>${t.desc}</span>
            <div class="ob-wl">Minutes each time</div><div class="ob-chips">${Plan.WT_MIN.map(v => wc("min", v, v)).join("")}</div>
            <div class="ob-wl">How often, a week</div><div class="ob-chips">${Plan.WT_DAYS.map(([v, l]) => wc("days", v, l)).join("")}</div></div>`;
        }).join("") : ""}
        ${a.w && a.w.cardio ? `<p class="ob-hint">If your cardio is a walk or run your phone already counts in steps, count it once only.</p>` : ""}
        <p class="ob-hint ob-est">${est}</p>`;
    }
    if (step === "goal") {
      const [lo, hi] = Plan.healthyRange(d.heightCm);
      if (d.targetKg == null) d.targetKg = Plan.suggestTarget(d);
      const t = +d.targetKg, kg = +d.weightKg;
      const diff = kg - t;
      const minS = Math.min(lo, t, kg) - 4, maxS = Math.max(hi, t, kg) + 4;
      const pos = v => ((v - minS) / (maxS - minS)) * 100;
      body = `<h1>What weight do you want to reach?</h1>
        <p class="lede">A healthy weight for your height is <b>${kgf(lo)} to ${kgf(hi)} kg</b>. I’ve suggested the top of that range. Change it if you like.</p>
        <div class="ob-big"><input id="obIn" type="number" inputmode="decimal" step="0.5" value="${d.targetKg}"><span>kg</span></div>
        <div class="ob-scale" aria-hidden="true">
          <div class="band" style="left:0;width:100%;background:rgba(255,255,255,.12)"></div>
          <div class="band" style="left:${pos(lo)}%;width:${pos(hi) - pos(lo)}%;background:#7fc28b"></div>
          <div class="you" style="left:${pos(kg)}%"></div><span class="mk" style="left:${pos(kg)}%">Now</span>
          <div class="you" style="left:${pos(t)}%;background:var(--turmeric)"></div><span class="mk goal" style="left:${pos(t)}%">Goal</span>
        </div>
        <div class="ob-scale-labels" style="margin-top:22px"><span>${kgf(minS)} kg</span><span>Green band is the healthy range</span><span>${kgf(maxS)} kg</span></div>
        <p class="ob-hint">${t ? (Math.abs(diff) < 0.5 ? "You’ll get a plan to stay at your current weight."
          : diff > 0 ? `That’s <b>${kgf(diff)} kg to lose</b>.` : `That’s <b>${kgf(-diff)} kg to gain</b>.`) : ""}</p>
        <div class="row-gap"><button class="ob-choice" data-set="targetKg" data-val="${kg}" style="flex:1"><b>Stay at ${kgf(kg)} kg</b></button></div>`;
      valid = t >= 30 && t <= 300;
    }
    if (step === "pace") {
      const BADGE = { ok: "Steady", fast: "Fast", extreme: "Very aggressive" };
      const sel = Plan.compute({ ...dp, pace: +d.pace });
      body = `<h1>How many kilos a week do you want to lose?</h1>
        <p class="lede">Pick any pace. The plan is worked out from it, with a warning if it’s too extreme. You’ll often see 1–2 kg drop in the first week or two anyway; much of that is water.</p>
        <div class="ob-choices">${Plan.PACES.map(kg => {
          const c = Plan.compute({ ...dp, pace: kg });
          const pr = Plan.project({ ...dp, pace: kg });
          return `<button class="ob-choice ob-pace" data-set="pace" data-val="${kg}" aria-pressed="${+d.pace === kg}">
            <b>${kg} kg a week <i class="risk ${c.risk}">${BADGE[c.risk]}</i></b>
            <span>${num(c.kcal)} kcal a day, about ${pr.weeks} weeks${c.limited ? ` (held at ${num(c.hardFloor)} kcal, so about ${r1(c.pace)} kg a week)` : ""}</span></button>`;
        }).join("")}</div>
        ${paceWarning(sel, d.weightKg)}`;
      valid = !!d.pace;
    }
    if (step === "result") {
      const c = Plan.compute(dp);
      const pr = Plan.project(dp);
      const done = new Date(Date.now() + pr.weeks * 7 * 864e5);
      body = `<div class="ob-result"><h1>Here’s your plan.</h1>
        <div class="plan-ladder">
          <div class="rung"><span>Maintenance, to stay at ${kgf(d.weightKg)} kg</span><b>${num(c.maintenance)}</b></div>
          <div class="rung main"><span>${c.goal === "lose" ? "To lose weight, eat" : c.goal === "gain" ? "To gain weight, eat" : "Eat about"}</span><b>${num(c.kcal)}</b></div>
          ${c.goal !== "maintain" ? `<div class="rung"><span>Expected change</span><b>${c.goal === "lose" ? "−" : "+"}${r1(c.pace)} kg/wk</b></div>` : ""}
          <div class="rung"><span>Protein a day</span><b>${c.protein} g</b></div>
          <div class="rung"><span>Fibre a day</span><b>${c.fibre} g</b></div>
        </div>
        <p class="ob-hint">Try not to go below ${c.proteinMin} g protein and ${c.fibreMin} g fibre on any day.</p>
        <p class="lede" style="margin-top:14px">${c.goal === "maintain" ? "Eat around your maintenance and log your weight weekly. If it drifts, update your plan."
          : `At this pace you’d reach <b>${kgf(c.target)} kg</b> around <b>${shortDate(done)}</b>, about ${pr.weeks} weeks. Expect a bigger drop in the first week (water), then a steadier line. Log your weight weekly and the plan adjusts as you go.`}
          </p>${paceWarning(c, d.weightKg)}</div>`;
      valid = true;
      nextLabel = profile ? "Save plan" : "Start tracking";
    }

    const html = `<div class="onboard-inner">${top}${body}<div class="ob-foot"><button class="ob-next" data-ob="next" ${valid ? "" : "disabled"}>${nextLabel}</button></div></div>`;
    if (soft) {
      const tpl = document.createElement("div");
      tpl.innerHTML = html;
      const nw = tpl.firstElementChild, old = el.firstElementChild;
      if (old && nw.children.length === old.children.length) {
        const fresh = [...nw.children];
        [...old.children].forEach((c, i) => {
          if (c.querySelector("input")) return;                 // keep the box being typed in
          if (!c.isEqualNode(fresh[i])) c.replaceWith(fresh[i]);
        });
        return;
      }
    }
    el.innerHTML = html;
    const inp = el.querySelector("#obIn");
    if (inp) {
      if (!inp.value) inp.focus({ preventScroll: true });
      inp.addEventListener("input", () => {
        const v = inp.value === "" ? null : parseFloat(inp.value);
        if (step === "age") d.age = v;
        if (step === "height") d.heightCm = v;
        if (step === "weight") { d.weightKg = v; d.targetKg = null; }
        if (step === "goal") d.targetKg = v;
        softUpdate();
      });
      inp.addEventListener("keydown", ev => { if (ev.key === "Enter") el.querySelector(".ob-next").click(); });
    }
    const ftIn = el.querySelector("#obFt"), inIn = el.querySelector("#obInch");
    if (ftIn) {
      const upd = () => { const f = parseFloat(ftIn.value) || 0, i = parseFloat(inIn.value) || 0; d.heightCm = f || i ? (f * 12 + i) * 2.54 : null; softUpdate(); };
      ftIn.addEventListener("input", upd); inIn.addEventListener("input", upd);
    }
    function softUpdate() { renderOb(true); }
  }

  $("#onboard").addEventListener("click", ev => {
    if (!ob) return;
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    const keepPlace = fn => { const sc = $("#onboard").scrollTop; fn(); renderOb(); $("#onboard").scrollTop = sc; };
    const a = ob.d.act;
    if (b.dataset.wt != null) {          // tick or untick a kind of workout
      keepPlace(() => {
        a.w = a.w || {};
        if (a.w[b.dataset.wt]) delete a.w[b.dataset.wt]; else a.w[b.dataset.wt] = { min: null, days: null };
      });
      return;
    }
    if (b.dataset.wnone != null) { keepPlace(() => { a.w = {}; }); return; }
    if (b.dataset.wset) {
      const [id, k] = b.dataset.wset.split(".");
      keepPlace(() => { a.w[id][k] = +b.dataset.val; });
      return;
    }
    if (b.dataset.set) {
      const k = b.dataset.set, v = isNaN(+b.dataset.val) ? b.dataset.val : +b.dataset.val;
      if (k.startsWith("act.")) {
        ob.d.act[k.slice(4)] = v;
        const y = scrollY, sc = $("#onboard").scrollTop;   // keep your place on this long screen
        renderOb();
        $("#onboard").scrollTop = sc; scrollTo(0, y);
        return;
      }
      keepPlace(() => { ob.d[k] = v; });
      return;
    }
    if (b.dataset.hunit) { ob.hUnit = b.dataset.hunit; renderOb(); return; }
    const act = b.dataset.ob;
    if (act === "back") { ob.i = Math.max(0, ob.i - 1); renderOb(); }
    if (act === "next") {
      const steps = obSteps();
      if (steps[ob.i] === "result") finishOnboarding();
      else { ob.i++; renderOb(); }
    }
    if (act === "close" || act === "skip") {
      $("#onboard").hidden = true; document.body.style.overflow = ""; ob = null;
      if (act === "skip") store.set("skippedSetup", true);
      render();
    }
  });

  // ---------- bottom sheet ----------
  function openSheet(html) {
    const sh = $("#sheet");
    sh.onclick = null;
    sh.innerHTML = html;
    sh.hidden = false;
    sh.scrollTop = 0;
    $("#sheetBackdrop").hidden = false;
    sh.querySelectorAll("[data-close]").forEach(b => (b.onclick = closeSheet));
    return sh;
  }
  function closeSheet() { const sh = $("#sheet"); sh.hidden = true; sh.onclick = null; sh.innerHTML = ""; $("#sheetBackdrop").hidden = true; }
  const head = title => `<h2><span>${esc(title)}</span><button class="close" data-close aria-label="Close">✕</button></h2>`;
  const mealOptions = sel => MEALS.map(([m, l]) => `<option value="${m}" ${m === sel ? "selected" : ""}>${l}</option>`).join("");

  // ---------- portion helper ----------
  // household measures that make sense for each food group, on top of the food's own units
  const GROUP_UNITS = {
    drink: ["glass", "cup", "ml"], hotdrink: ["cup", "tumbler", "glass", "ml"], dairy: ["glass", "cup", "katori", "tbsp"],
    curry: ["katori", "bowl", "tbsp", "cup"], side: ["katori", "bowl", "tbsp"], rice: ["katori", "cup", "bowl", "plate"],
    tiffin: ["piece", "bowl", "plate"], breakfast: ["bowl", "cup", "katori"], condiment: ["tbsp", "tsp", "smallcup"],
    nut: ["handful", "piece", "tbsp"], dryfruit: ["piece", "handful", "tbsp"], fat: ["tsp", "tbsp"], lightsnack: ["cup", "handful", "bowl"],
    snack: ["piece", "plate", "handful"], chaat: ["plate", "bowl"], sweet: ["piece", "katori"], veg: ["cup", "katori", "piece"],
    fruit: ["piece", "cup", "bowl"], protein: ["serving", "katori", "cup"], vrat: ["bowl", "katori", "piece"], outside: ["plate", "piece"]
  };
  const LIQUID = new Set(["drink", "hotdrink", "water"]);
  function unitsFor(food, cur) {
    const own = Object.keys(food.u || {});
    const base = LIQUID.has(food.group) || own.includes("glass") ? "ml" : "g";
    const extra = (GROUP_UNITS[food.group] || ["katori", "cup", "tbsp"]).filter(u => u !== "ml" && (u !== "piece" || own.includes("piece")));
    const list = [...new Set([food.d, ...own, ...extra].filter(Boolean))].slice(0, 5);
    return [...new Set([...list, cur, base].filter(Boolean))];
  }
  const FRACTIONS = [[0.25, "¼"], [0.5, "½"], [0.75, "¾"], [1, "1"], [1.5, "1½"], [2, "2"], [3, "3"]];
  const GRAM_STEPS = [50, 100, 150, 200, 250];

  function amountSheet({ title, food, qty, unit, size, meal: m, entry, onSave, onDelete, deleteLabel, t }) {
    const cur = { food, unit: unit || food.d, size: size || 1 };
    const startQty = qty ?? (cur.unit === food.d ? (food.dq || 1) : (Parser.WEIGHT[cur.unit] ? 100 : 1));
    const time = hhmm(t ?? entryTime(day, m));
    const sh = openSheet(`${head(title)}
      <div class="food-title" id="amFood">${esc(food.name)}</div>
      <input type="search" id="amSwap" placeholder="Swap for another food…" style="margin-top:10px">
      <div id="amSwapRes" class="swap-res"></div>
      <div class="portion">
        <div class="stepper">
          <button type="button" data-step="-1" aria-label="Less">−</button>
          <input type="number" id="amQty" inputmode="decimal" step="any" min="0" value="${fmt(startQty)}" aria-label="Amount">
          <button type="button" data-step="1" aria-label="More">+</button>
        </div>
        <div class="pchips" id="amFracs" aria-label="Quick amounts"></div>
        <div class="units" id="amUnits" role="radiogroup" aria-label="Measure"></div>
      </div>
      <div class="preview"><span id="amGrams"></span><b id="amKcal"></b></div>
      <div class="field-pair">
        <label class="field"><span>Meal</span><select id="amMeal">${mealOptions(m)}</select></label>
        <label class="field"><span>Time</span><input type="time" id="amTime" value="${time}"></label>
      </div>
      <div class="sheet-actions">
        ${onDelete ? `<button class="btn danger" id="amDel">${deleteLabel || "Delete"}</button>` : ""}
        <button class="btn primary" id="amSave">${entry ? "Save" : "Add"}</button>
      </div>`);
    const qIn = sh.querySelector("#amQty");
    const isWeight = () => !!Parser.WEIGHT[cur.unit];
    const drawUnits = () => {
      sh.querySelector("#amUnits").innerHTML = unitsFor(cur.food, cur.unit).map(u => {
        const g = Parser.WEIGHT[u] ? "" : `${fmt(r1(Parser.grams(cur.food, 1, u, 1)))} g`;
        return `<button type="button" role="radio" data-unit="${u}" aria-checked="${u === cur.unit}"><b>${esc(Parser.unitLabel(u, 1))}</b>${g ? `<small>${g}</small>` : ""}</button>`;
      }).join("");
      sh.querySelector("#amFracs").innerHTML = isWeight()
        ? GRAM_STEPS.map(v => `<button type="button" data-q="${v}">${v}</button>`).join("")
        : FRACTIONS.map(([v, l]) => `<button type="button" data-q="${v}">${l}</button>`).join("");
    };
    const update = () => {
      const q = parseFloat(qIn.value) || 0;
      const g = Parser.grams(cur.food, q, cur.unit, isWeight() ? 1 : cur.size);
      const f = cur.food, k = g / 100;
      const gl = Nutr.gl(foodPer(f), g);
      sh.querySelector("#amGrams").textContent = `${Math.round(g)} g, protein ${r1(f.p * k)} g, fibre ${r1((f.fb || 0) * k)} g${f.gi != null ? `, GL ${Math.round(gl)} (${Nutr.glLevel(gl)})` : ""}`;
      sh.querySelector("#amKcal").textContent = `${num(f.kcal * k)} kcal`;
      sh.querySelectorAll("#amFracs [data-q]").forEach(b => b.setAttribute("aria-pressed", String(+b.dataset.q === q)));
      return { g, q };
    };
    qIn.oninput = update;
    sh.querySelector(".stepper").onclick = ev => {
      const b = ev.target.closest("[data-step]"); if (!b) return;
      const q = parseFloat(qIn.value) || 0, dir = +b.dataset.step;
      const step = isWeight() ? (q >= 200 ? 50 : 25) : q < 1 || (q === 1 && dir < 0) ? 0.25 : 0.5;
      qIn.value = fmt(Math.max(0, r2(q + dir * step)));
      update();
    };
    sh.querySelector("#amFracs").onclick = ev => { const b = ev.target.closest("[data-q]"); if (b) { qIn.value = b.dataset.q; update(); } };
    sh.querySelector("#amUnits").onclick = ev => {
      const b = ev.target.closest("[data-unit]"); if (!b) return;
      const oldG = update().g;
      cur.unit = b.dataset.unit;
      // keep roughly the same amount when switching measure; then tap ½, 1, 2… to change it
      qIn.value = isWeight() ? fmt(Math.round(oldG)) : fmt(Math.max(0.25, Math.round(oldG / Parser.grams(cur.food, 1, cur.unit, 1) * 4) / 4));
      drawUnits(); update();
    };
    sh.querySelector("#amSwap").oninput = ev => {
      const res = Parser.search(ev.target.value, 8);
      sh.querySelector("#amSwapRes").innerHTML = res.map(f =>
        `<button class="result" data-food="${f.id}">${esc(f.name)}<small>${esc(foodLine(f))}</small></button>`).join("");
    };
    sh.querySelector("#amSwapRes").onclick = ev => {
      const b = ev.target.closest("[data-food]"); if (!b) return;
      const f = foodById(b.dataset.food);
      cur.food = f;
      if (!Parser.WEIGHT[cur.unit] && !f.u[cur.unit]) { cur.unit = f.d; qIn.value = fmt(f.dq || 1); }
      sh.querySelector("#amFood").textContent = f.name;
      sh.querySelector("#amSwap").value = "";
      sh.querySelector("#amSwapRes").innerHTML = "";
      drawUnits(); update();
    };
    sh.querySelector("#amSave").onclick = () => {
      const { g, q } = update();
      if (!(g > 0)) return toast("Enter an amount above zero");
      const [hh, mm] = (sh.querySelector("#amTime").value || time).split(":").map(Number);
      const when = parseKey(day); when.setHours(hh || 0, mm || 0, 0, 0);
      onSave({ food: cur.food, qty: q, unit: cur.unit, size: isWeight() ? 1 : cur.size, meal: sh.querySelector("#amMeal").value, t: when.getTime() });
      closeSheet();
    };
    if (onDelete) sh.querySelector("#amDel").onclick = () => { onDelete(); closeSheet(); };
    drawUnits(); update();
  }

  function openEntry(id) {
    const list = entriesOf(day);
    const e = list.find(x => x.id === id);
    if (!e) return;
    if (e.foodId === "quick") return quickSheet(e);
    const food = foodById(e.foodId) || { id: e.foodId, name: e.name, ...e.per, u: e.u, d: e.d, dq: 1, group: "custom" };
    amountSheet({
      title: "Edit item", food, qty: e.qty, unit: e.unit, size: e.size, meal: e.meal, entry: e, t: e.t,
      onSave: ({ food: f, qty, unit, size, meal: m, t }) => {
        if (f.id !== e.foodId) learn(e.raw, f);
        const ne = makeEntry(f, qty, unit, size, m, e.raw, t);
        ne.id = e.id;
        list[list.indexOf(e)] = ne;
        save(); render();
        toast("Saved");
      },
      onDelete: () => {
        const idx = list.indexOf(e);
        list.splice(idx, 1);
        save(); render();
        toast(`Deleted ${e.name}`, "Undo", () => { list.splice(idx, 0, e); save(); render(); });
      }
    });
  }

  function openFoodAdd(id) {
    const f = foodById(id);
    if (!f) return;
    amountSheet({
      title: `Add to ${dayLabel(day).toLowerCase()}`, food: f, unit: f.d, meal: day === todayKey() ? mealForNow() : meal,
      onSave: ({ food, qty, unit, size, meal: m, t }) => {
        const e = makeEntry(food, qty, unit, size, m, "", t);
        entriesOf(day).push(e);
        save(); render();
        toast(`Added ${food.name}, ${num(e.kcal)} kcal`);
      },
      deleteLabel: "Remove food",
      onDelete: f.src !== "db" ? () => {
        if (!confirm(`Remove “${f.name}” from your foods? Items already logged stay.`)) return;
        custom = custom.filter(c => c.id !== f.id);
        for (const k of Object.keys(learned)) if (learned[k] === f.id) delete learned[k];
        buildFoods(); save(); render();
      } : null
    });
  }

  // ---------- quick add ----------
  function quickSheet(entry) {
    const e = entry || {};
    const v = k => (entry ? fmt(e.per[k] || 0) : "");
    const sh = openSheet(`${head(entry ? "Edit quick add" : "Quick add")}
      <p class="muted small" style="margin-top:0">Just the number, no food lookup. Handy for a restaurant meal or a packet you don’t want to save.</p>
      <div class="ob-big quick-big"><input type="number" id="qKcal" inputmode="numeric" placeholder="0" value="${v("kcal")}"><span>kcal</span></div>
      <label class="field"><span>Name</span><input type="text" id="qName" placeholder="Quick add" value="${esc(entry ? e.name : "")}" style="width:62%"></label>
      <div class="macro-row">
        <label><span>Protein g</span><input type="number" id="qP" inputmode="decimal" step="any" placeholder="–" value="${v("p")}"></label>
        <label><span>Carbs g</span><input type="number" id="qC" inputmode="decimal" step="any" placeholder="–" value="${v("c")}"></label>
        <label><span>Fat g</span><input type="number" id="qF" inputmode="decimal" step="any" placeholder="–" value="${v("f")}"></label>
      </div>
      <label class="field"><span>Meal</span><select id="qMeal">${mealOptions(entry ? e.meal : meal)}</select></label>
      <div class="sheet-actions">
        ${entry ? `<button class="btn danger" id="qDel">Delete</button>` : ""}
        <button class="btn primary" id="qAdd">${entry ? "Save" : "Add"}</button>
      </div>`);
    const kIn = sh.querySelector("#qKcal");
    if (!entry) kIn.focus({ preventScroll: true });
    sh.querySelector("#qAdd").onclick = () => {
      const n = id => parseFloat(sh.querySelector(id).value) || 0;
      const kcal = n("#qKcal");
      if (!(kcal > 0)) return toast("Enter the calories");
      const ne = quickEntry({ name: sh.querySelector("#qName").value.trim(), kcal, p: n("#qP"), c: n("#qC"), f: n("#qF") }, sh.querySelector("#qMeal").value);
      if (entry) {
        const list = entriesOf(day);
        ne.id = e.id; ne.t = e.t;
        list[list.indexOf(e)] = ne;
        save(); closeSheet(); render(); toast("Saved");
      } else {
        entriesOf(day).push(ne);
        save(); closeSheet(); render(); undoToast([ne]);
      }
    };
    if (entry) sh.querySelector("#qDel").onclick = () => {
      const list = entriesOf(day), idx = list.indexOf(e);
      list.splice(idx, 1); save(); closeSheet(); render();
      toast(`Deleted ${e.name}`, "Undo", () => { list.splice(idx, 0, e); save(); render(); });
    };
  }

  // ---------- repeat a past day ----------
  function repeatSheet() {
    const keys = Object.keys(log).filter(k => k < day && log[k].length).sort().reverse().slice(0, 14);
    const sh = openSheet(`${head("Repeat a day")}
      <p class="muted small" style="margin-top:0">Copies to ${esc(dayLabel(day).toLowerCase())}. Tap a whole day, or just one meal.</p>
      ${keys.length ? keys.map(k => {
        const s = daySum(k);
        return `<div class="rep-day">
          <div class="rep-top"><b>${esc(dayLabel(k))}</b><span>${num(s.kcal)} kcal</span><button class="link-btn" data-rk="${k}" data-rm="">Whole day</button></div>
          <div class="chips">${MEALS.filter(([m]) => s.m[m]).map(([m, l]) => `<button class="chip" data-rk="${k}" data-rm="${m}">${l} <b>${num(s.m[m].kcal)}</b></button>`).join("")}</div>
        </div>`;
      }).join("") : `<p class="muted">No earlier days logged yet.</p>`}`);
    sh.onclick = ev => {
      const b = ev.target.closest("[data-rk]"); if (!b) return;
      const added = copyEntries(b.dataset.rk, b.dataset.rm || null);
      closeSheet(); render(); undoToast(added);
    };
  }

  // ---------- saved meal sheets ----------
  const itemLines = items => items.map(e => `<div class="sm-item"><span>${esc(e.name)}<small>${esc(amountLabel(e))}</small></span><b>${num(e.kcal)}</b></div>`).join("");
  const totalLine = items => { const t = mealTotals(items); return `${num(t.kcal)} kcal, protein ${Math.round(t.p)} g, fibre ${Math.round(t.fb)} g`; };

  function saveMealSheet(m) {
    const items = (log[day] || []).filter(e => e.meal === m);
    if (!items.length) return;
    const sh = openSheet(`${head("Save as a meal")}
      <label class="field"><span>Name</span><input type="text" id="smName" value="${esc("My " + MEAL_NAME[m].toLowerCase())}" style="width:62%"></label>
      <div class="sm-items">${itemLines(items)}</div>
      <p class="muted small">${totalLine(items)}. Next time tap it above the food box, or type its name.</p>
      <div class="sheet-actions"><button class="btn primary" id="smSave">Save meal</button></div>`);
    sh.querySelector("#smName").select();
    sh.querySelector("#smSave").onclick = () => {
      const name = sh.querySelector("#smName").value.trim();
      if (!name) return toast("Give the meal a name");
      storeMeal(name, items);
    };
  }
  function storeMeal(name, items) {
    const same = findSavedMeal(name);
    if (same && !confirm(`Replace your saved meal “${same.name}”?`)) return false;
    meals = meals.filter(x => x !== same);
    meals.push({ id: "m-" + uid(), name, items: items.map(template) });
    save(); closeSheet(); render();
    toast(`Saved “${name}”`);
    return true;
  }

  function savedMealSheet(id) {
    const sm = meals.find(x => x.id === id);
    if (!sm) return;
    const sh = openSheet(`${head(sm.name)}
      <div class="sm-items">${itemLines(sm.items)}</div>
      <div class="preview"><span>${totalLine(sm.items).replace(/^[^,]+, /, "")}</span><b>${num(mealTotals(sm.items).kcal)} kcal</b></div>
      <label class="field"><span>How many servings</span><input type="number" id="smMult" inputmode="decimal" step="any" min="0" value="1"></label>
      <label class="field"><span>Meal</span><select id="smMeal">${mealOptions(meal)}</select></label>
      <label class="field"><span>Rename</span><input type="text" id="smRename" value="${esc(sm.name)}" style="width:62%"></label>
      <div class="sheet-actions">
        <button class="btn danger" id="smDel">Delete</button>
        <button class="btn primary" id="smAdd">Add to ${esc(dayLabel(day).toLowerCase())}</button>
      </div>`);
    const rename = () => {
      const nm = sh.querySelector("#smRename").value.trim();
      if (nm && nm !== sm.name) { sm.name = nm; save(); }
    };
    sh.querySelector("#smAdd").onclick = () => {
      rename();
      const mult = parseFloat(sh.querySelector("#smMult").value) || 1;
      const added = logSavedMeal(sm, sh.querySelector("#smMeal").value, mult);
      save(); closeSheet(); render(); undoToast(added);
    };
    sh.querySelector("#smRename").onchange = () => { rename(); render(); };
    sh.querySelector("#smDel").onclick = () => {
      const idx = meals.indexOf(sm);
      meals.splice(idx, 1);
      save(); closeSheet(); render();
      toast(`Deleted “${sm.name}”`, "Undo", () => { meals.splice(idx, 0, sm); save(); render(); });
    };
  }

  // parse a block of text into entries (saved-meal builder, recipes, meal planner)
  // rawFirst (recipes): "200 g toor dal" means the raw dal, when the list has a raw version
  function parseLines(text, mealName = "breakfast", rawFirst = false) {
    const items = [], miss = [];
    for (const raw of Parser.split(text)) {
      const it = Parser.parseItem(raw);
      if (!it.query) continue;
      let m = Parser.match(it.query, learned);
      if (rawFirst && !/\b(cooked|boiled)\b/i.test(it.query)) {
        const r = Parser.match(it.query + " raw");
        if (r.food && Nutr.GROUP[r.food.name] === "ingredient" && r.score >= 300) m = r;
      }
      if (m.food) items.push(makeEntry(m.food, it.qty, it.unit, it.size, mealName, raw));
      else miss.push(raw.trim());
    }
    return { items, miss };
  }

  function newSavedMealSheet() {
    const sh = openSheet(`${head("New saved meal")}
      <label class="field"><span>Name</span><input type="text" id="nmName" placeholder="Usual breakfast" style="width:62%"></label>
      <label class="tray-label" for="nmText" style="margin-top:6px">What’s in it?</label>
      <textarea id="nmText" class="plain-ta" rows="3" placeholder="3 idli, 1 katori sambar, 3 tbsp chutney, filter coffee"></textarea>
      <div id="nmPrev" class="sm-items"></div>
      <p class="muted small" id="nmNote"></p>
      <div class="sheet-actions"><button class="btn primary" id="nmSave">Save meal</button></div>`);
    let items = [];
    const parse = () => {
      const r = parseLines(sh.querySelector("#nmText").value);
      items = r.items;
      sh.querySelector("#nmPrev").innerHTML = itemLines(items);
      sh.querySelector("#nmNote").textContent = (items.length ? totalLine(items) + ". " : "") + (r.miss.length ? `Not found: ${r.miss.join(", ")}. Add them as your own food first, or leave them out.` : "");
    };
    sh.querySelector("#nmText").oninput = parse;
    sh.querySelector("#nmSave").onclick = () => {
      const name = sh.querySelector("#nmName").value.trim();
      if (!name) return toast("Give the meal a name");
      if (!items.length) return toast("Add at least one food");
      storeMeal(name, items);
    };
  }

  // ---------- custom / manual foods ----------
  function addCustomFood({ name, aliases, unit, grams, kcal, p, c, f, fb = 0, b12 = 0, fe = 0, ca = 0, vd = 0, gi = null, src, extra }) {
    const g = grams > 0 ? grams : 100;
    const k = 100 / g;
    const food = {
      id: "c-" + uid(), name, aliases: aliases || [], kcal: r1(kcal * k), p: r1(p * k), c: r1(c * k), f: r1(f * k), fb: r1(fb * k),
      b12: r2(b12 * k), fe: r2(fe * k), ca: r1(ca * k), vd: r2(vd * k), gi,
      u: { [unit]: g }, d: unit, dq: 1, src: src || "custom", ...(extra || {})
    };
    custom.push(food);
    buildFoods();
    return food;
  }
  const unitSelect = id => `<select id="${id}" style="width:130px">${SERVING_UNITS.map(u => `<option value="${u}">${Parser.unitLabel(u, 1)}</option>`).join("")}</select>`;

  function manualSheet({ name = "", qty = 1, meal: m, raw, pendingId } = {}) {
    const sh = openSheet(`${head("Enter calories")}
      <label class="field"><span>Name</span><input type="text" id="mName" value="${esc(name)}" style="width:62%"></label>
      <label class="field"><span>How many</span><input type="number" id="mQty" inputmode="decimal" step="any" value="${fmt(qty)}"></label>
      <label class="field"><span>Serving</span>${unitSelect("mUnit")}</label>
      <p class="muted small">Nutrition for one serving (from the pack or a recipe site):</p>
      <label class="field"><span>Calories</span><input type="number" id="mKcal" inputmode="decimal" step="any"></label>
      <label class="field"><span>Protein (g)</span><input type="number" id="mP" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="field"><span>Carbs (g)</span><input type="number" id="mC" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="field"><span>Fat (g)</span><input type="number" id="mF" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="field"><span>Fibre (g)</span><input type="number" id="mFb" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="field"><span>Serving weight (g)</span><input type="number" id="mG" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="check"><input type="checkbox" id="mSave" checked> Remember this food</label>
      <label class="field"><span>Meal</span><select id="mMeal">${mealOptions(m || meal)}</select></label>
      <div class="sheet-actions"><button class="btn primary" id="mAdd">Add</button></div>`);
    sh.querySelector("#mAdd").onclick = () => {
      const v = id => parseFloat(sh.querySelector(id).value) || 0;
      const nm = sh.querySelector("#mName").value.trim();
      if (!nm) return toast("Enter a name");
      if (sh.querySelector("#mKcal").value === "") return toast("Enter the calories");
      const unit = sh.querySelector("#mUnit").value;
      const spec = { name: nm, unit, grams: v("#mG"), kcal: v("#mKcal"), p: v("#mP"), c: v("#mC"), f: v("#mF"), fb: v("#mFb") };
      let food;
      if (sh.querySelector("#mSave").checked) {
        const q = raw ? Parser.parseItem(raw).query : "";
        food = addCustomFood({ ...spec, aliases: q && Parser.norm(q) !== Parser.norm(nm) ? [q] : [] });
        if (raw) learn(raw, food);
      } else {
        const g = spec.grams > 0 ? spec.grams : 100, k = 100 / g;
        food = { id: "manual-" + uid(), name: nm, kcal: spec.kcal * k, p: spec.p * k, c: spec.c * k, f: spec.f * k, fb: spec.fb * k, gi: null, u: { [unit]: g }, d: unit, dq: 1 };
      }
      const e = makeEntry(food, v("#mQty") || 1, unit, 1, sh.querySelector("#mMeal").value, raw || "");
      entriesOf(day).push(e);
      if (pendingId) pending = pending.filter(p => p.id !== pendingId);
      save(); closeSheet(); render();
      toast(`Added ${food.name}, ${num(e.kcal)} kcal`);
    };
  }

  function customFoodSheet() {
    const sh = openSheet(`${head("Add my own food")}
      <label class="field"><span>Name</span><input type="text" id="cName" style="width:62%"></label>
      <label class="field"><span>Other names</span><input type="text" id="cAlias" placeholder="comma separated" style="width:62%"></label>
      <label class="field"><span>Serving</span>${unitSelect("cUnit")}</label>
      <label class="field"><span>Serving weight (g)</span><input type="number" id="cG" inputmode="decimal" step="any" placeholder="optional"></label>
      <p class="muted small">Nutrition for one serving:</p>
      <label class="field"><span>Calories</span><input type="number" id="cKcal" inputmode="decimal" step="any"></label>
      <label class="field"><span>Protein (g)</span><input type="number" id="cP" inputmode="decimal" step="any"></label>
      <label class="field"><span>Carbs (g)</span><input type="number" id="cC" inputmode="decimal" step="any"></label>
      <label class="field"><span>Fat (g)</span><input type="number" id="cF" inputmode="decimal" step="any"></label>
      <label class="field"><span>Fibre (g)</span><input type="number" id="cFb" inputmode="decimal" step="any" placeholder="optional"></label>
      <div class="sheet-actions"><button class="btn primary" id="cAdd">Save food</button></div>`);
    sh.querySelector("#cAdd").onclick = () => {
      const v = id => parseFloat(sh.querySelector(id).value) || 0;
      const name = sh.querySelector("#cName").value.trim();
      if (!name) return toast("Enter a name");
      if (sh.querySelector("#cKcal").value === "") return toast("Enter the calories");
      const aliases = sh.querySelector("#cAlias").value.split(",").map(s => s.trim()).filter(Boolean);
      addCustomFood({ name, aliases, unit: sh.querySelector("#cUnit").value, grams: v("#cG"), kcal: v("#cKcal"), p: v("#cP"), c: v("#cC"), f: v("#cF"), fb: v("#cFb") });
      save(); closeSheet(); render();
      toast(`Saved ${name}`);
    };
  }

  // ---------- online search (Open Food Facts: free, no account) ----------
  // vegetarian only: products tagged non-vegetarian, or named after meat, fish or egg, are left out
  const isVegProduct = p => !(p.ingredients_analysis_tags || []).includes("en:non-vegetarian") && !Nutr.NONVEG.test(`${p.product_name} ${p.categories || ""}`);
  function offFood(p, raw, extra) {
    const n = p.nutriments;
    const sq = parseFloat(p.serving_quantity) > 0 ? parseFloat(p.serving_quantity) : 100;
    const name = p.product_name + (p.brands ? ` (${p.brands.split(",")[0].trim()})` : "");
    const per = x => r1(parseFloat(x) || 0);
    return addCustomFood({
      name, aliases: raw ? [Parser.parseItem(raw).query] : [], unit: "serving", grams: sq, src: "online",
      kcal: per(n["energy-kcal_100g"]) * sq / 100, p: per(n.proteins_100g) * sq / 100,
      c: per(n.carbohydrates_100g) * sq / 100, f: per(n.fat_100g) * sq / 100, fb: per(n.fiber_100g) * sq / 100,
      ca: per(n.calcium_100g) * 1000 * sq / 100, fe: per(n.iron_100g) * 1000 * sq / 100, extra
    });
  }
  function onlineSheet({ query = "", qty, unit, meal: m, raw, pendingId } = {}) {
    const sh = openSheet(`${head("Search online")}
      <p class="muted small">Searches Open Food Facts, a free food database. Best for packaged products. Non-vegetarian products are hidden.</p>
      <form id="oForm" class="qty-row"><input type="search" id="oQ" value="${esc(query)}" placeholder="e.g. amul paneer"><button class="btn primary" style="flex:0 0 auto">Search</button></form>
      <div id="oRes" style="margin-top:10px"></div>`);
    const run = async () => {
      const q = sh.querySelector("#oQ").value.trim();
      if (!q) return;
      const box = sh.querySelector("#oRes");
      if (!navigator.onLine) { box.innerHTML = `<p class="muted">You’re offline. Online search needs a connection; you can enter the calories yourself instead.</p>`; return; }
      box.innerHTML = `<p class="muted">Searching…</p>`;
      try {
        const url = "https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=25" +
          "&fields=product_name,brands,nutriments,serving_quantity,serving_size,ingredients_analysis_tags,categories&search_terms=" + encodeURIComponent(q);
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();
        const items = (data.products || []).filter(p => p.product_name && p.nutriments && p.nutriments["energy-kcal_100g"] != null && isVegProduct(p));
        if (!items.length) { box.innerHTML = `<p class="muted">No vegetarian results for “${esc(q)}”. Try fewer words, or enter the calories yourself.</p>`; return; }
        box.innerHTML = items.map((p, i) => `<button class="result" data-i="${i}">${esc(p.product_name)}${p.brands ? `, ${esc(p.brands.split(",")[0])}` : ""}
          <small>${Math.round(p.nutriments["energy-kcal_100g"])} kcal per 100 g${p.serving_size ? `, serving ${esc(p.serving_size)}` : ""}</small></button>`).join("");
        box.onclick = ev => {
          const b = ev.target.closest("[data-i]"); if (!b) return;
          const food = offFood(items[+b.dataset.i], raw);
          if (raw) learn(raw, food);
          save();
          const u = unit && (Parser.WEIGHT[unit] || food.u[unit]) ? unit : "serving";
          amountSheet({
            title: "How much?", food, qty: qty ?? 1, unit: u, meal: m || meal,
            onSave: ({ food: f, qty: q2, unit: u2, size, meal: m2, t }) => {
              entriesOf(day).push(makeEntry(f, q2, u2, size, m2, raw || "", t));
              if (pendingId) pending = pending.filter(x => x.id !== pendingId);
              save(); render();
              toast(`Added ${f.name}`);
            }
          });
        };
      } catch {
        box.innerHTML = `<p class="muted">Couldn’t reach the online database. Check your connection, or enter the calories yourself.</p>`;
      }
    };
    sh.querySelector("#oForm").onsubmit = ev => { ev.preventDefault(); run(); };
    if (query) run();
  }

  // ---------- toast ----------
  let toastTimer;
  function toast(msg, action, fn) {
    const t = $("#toast");
    t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ""}`;
    t.hidden = false;
    if (action) t.querySelector("button").onclick = () => { t.hidden = true; fn(); };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), action ? 5000 : 2600);
  }

  // ---------- backup ----------
  function snapshot() {
    return { app: "calorie-tracker", version: 4, exported: new Date().toISOString(), settings, profile, weights, log, custom, learned, meals, banks, water, workouts, fasts };
  }
  async function shareFile(name, text, type) {
    const file = new File([text], name, { type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  // replace everything with a saved copy (Saved copies > Restore)
  function loadSnapshot(d) {
    if (d.app !== "calorie-tracker" || typeof d.log !== "object") throw new Error("bad file");
    log = d.log || {}; custom = d.custom || []; learned = d.learned || {}; weights = d.weights || {}; meals = d.meals || [];
    banks = d.banks || []; water = d.water || {}; workouts = d.workouts || {}; fasts = d.fasts || {}; profile = d.profile || null;
    const keep = { theme: settings.theme, autoBk: settings.autoBk };          // device choices stay as they are
    settings = Object.assign({ manual: false, adaptive: true, quickTab: "often" }, DEFAULT_GOALS, d.settings || {}, keep);
    buildFoods();
    store.set("schema", 1); migrate();
    save(); touchAll(); applyTheme(); render();
  }

  // ---------- automatic local backups (IndexedDB on this phone; the newest 10 are kept) ----------
  const BK_KEEP = 10;
  function idb() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error("no indexedDB"));
      const rq = indexedDB.open("thali", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("backups", { keyPath: "id" });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
  }
  const tx = (db, mode, fn) => new Promise((res, rej) => {
    const t = db.transaction("backups", mode), st = t.objectStore("backups");
    let out; const r = fn(st);
    if (r) r.onsuccess = () => (out = r.result);
    t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
  });
  async function listBackups() {
    const db = await idb();
    const all = await tx(db, "readonly", st => st.getAll());
    db.close();
    return (all || []).sort((a, b) => b.id - a.id);
  }
  async function saveBackup(reason = "auto") {
    const json = JSON.stringify(snapshot());
    const db = await idb();
    const id = Date.now();
    await tx(db, "readwrite", st => st.put({ id, reason, size: json.length, entries: Object.values(log).reduce((a, l) => a + l.length, 0), json }));
    const keys = (await tx(db, "readonly", st => st.getAllKeys())).sort((a, b) => b - a);
    if (keys.length > BK_KEEP) await tx(db, "readwrite", st => { keys.slice(BK_KEEP).forEach(k => st.delete(k)); });
    db.close();
    store.set("lastBackup", id);
    return id;
  }
  async function deleteBackup(id) { const db = await idb(); await tx(db, "readwrite", st => st.delete(id)); db.close(); }
  function autoBackup() {
    const every = settings.autoBk ?? 1;
    if (!every || !profile && !Object.keys(log).length) return;
    const last = store.get("lastBackup", 0);
    if (Date.now() - last < every * 864e5 - 36e5) return;           // an hour's slack, so "daily" doesn't drift later
    const run = () => saveBackup("auto").catch(() => {});
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(run, { timeout: 5000 }) : run()), 2000);   // after start-up, when idle
  }

  // ---------- theme ----------
  // one look: premium dark (the old Light/Dark/System choice is no longer offered; a saved choice is ignored)
  function applyTheme() { document.documentElement.setAttribute("data-theme", "dark"); document.documentElement.setAttribute("data-look", "glass"); }

  // ---------- reminders ----------
  // In the app: a gentle banner when a meal's time has passed with nothing logged, and on weigh-in day.
  // Notifications: shown while Thali is open or in the background; iPhone web apps can't schedule them for later,
  // so "Add to Calendar" makes repeating calendar alerts that work even when Thali is closed.
  const REM_DEF = { on: false, breakfast: "10:00", lunch: "14:30", dinner: "21:30", weigh: 1 };
  const rem = () => Object.assign({}, REM_DEF, settings.rem || {});
  function dueReminders(now = new Date()) {
    const r = rem(), out = [], t = todayKey();
    if (!r.on) return out;
    const mins = now.getHours() * 60 + now.getMinutes();
    const s = daySum(t);
    const late = ["breakfast", "lunch", "dinner"].filter(m => toMin(r[m]) <= mins && !s.m[m] && !(fasts[t] && fasts[t].level === "water"));
    if (late.length && !(settings.remSnooze && settings.remSnooze === t + late[late.length - 1])) out.push({ k: "meal", meal: late[late.length - 1], text: `Nothing logged for ${MEAL_NAME[late[late.length - 1]].toLowerCase()} yet` });
    const lw = latestWeight();
    if (r.weigh >= 0 && now.getDay() === +r.weigh && (!lw || lw.k !== t) && settings.remSnooze !== t + "weigh") out.push({ k: "weigh", text: "Weigh-in day: before breakfast, after the bathroom" });
    return out;
  }
  const toMin = hm => { const [h, m] = String(hm || "0:0").split(":").map(Number); return h * 60 + (m || 0); };
  let remTimer = 0;
  function scheduleNotifications() {
    clearTimeout(remTimer);
    const r = rem();
    if (!r.on || !("Notification" in window) || Notification.permission !== "granted") return;
    const now = new Date(), mins = now.getHours() * 60 + now.getMinutes();
    const next = ["breakfast", "lunch", "dinner"].map(m => ({ m, at: toMin(r[m]) })).filter(x => x.at > mins).sort((a, b) => a.at - b.at)[0];
    if (!next) return;
    const ms = (next.at - mins) * 60000 - now.getSeconds() * 1000;
    remTimer = setTimeout(async () => {
      if (!daySum(todayKey()).m[next.m]) {
        const body = `Nothing logged for ${MEAL_NAME[next.m].toLowerCase()} yet. Tap to add it.`;
        try {
          const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
          if (reg) reg.showNotification("Thali", { body, tag: "meal-" + next.m, icon: "icons/icon-192.png" });
          else new Notification("Thali", { body, tag: "meal-" + next.m });
        } catch {}
      }
      render(); scheduleNotifications();
    }, Math.max(1000, ms));
  }

  function exportData() {
    return shareFile(`thali-backup-${todayKey()}.json`, JSON.stringify(snapshot(), null, 1), "application/json");
  }
  function mergeData(d) {
    if (d.app !== "calorie-tracker" || typeof d.log !== "object") throw new Error("bad file");
    for (const [k, list] of Object.entries(d.log)) {
      const cur = entriesOf(k), ids = new Set(cur.map(e => e.id));
      for (const e of list) if (!ids.has(e.id)) cur.push(e);
    }
    const cids = new Set(custom.map(c => c.id));
    for (const c of d.custom || []) if (!cids.has(c.id)) custom.push(c);
    learned = Object.assign({}, d.learned || {}, learned);
    const mids = new Set(meals.map(m => m.id));
    for (const m of d.meals || []) if (!mids.has(m.id)) meals.push(m);
    weights = Object.assign({}, d.weights || {}, weights);
    water = Object.assign({}, d.water || {}, water);
    fasts = Object.assign({}, d.fasts || {}, fasts);
    for (const [k, list] of Object.entries(d.workouts || {})) {
      const cur = workouts[k] ||= [], ids = new Set(cur.map(w => w.id));
      for (const w of list) if (!ids.has(w.id)) cur.push(w);
    }
    const bids = new Set(banks.map(b => b.id));
    for (const b of d.banks || []) if (!bids.has(b.id)) banks.push(b);
    if (!profile && d.profile) profile = d.profile;
    if (d.settings) settings = Object.assign({}, settings, d.settings);
  }
  function importData(file) {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        mergeData(JSON.parse(rd.result));
        buildFoods();
        store.set("schema", 1); migrate();
        save(); touchAll(); render();
        toast("Backup imported");
      } catch { toast("That file isn’t a Thali backup"); }
    };
    rd.readAsText(file);
  }

  // ---------- events ----------
  function openTool(name, opts) {
    loadModule("tools").then(m => m[name](API, opts)).catch(err => { console.error(err); toast("Couldn’t open that. Reload once while online."); });
  }
  function logOne(e) {
    entriesOf(day).push(e);
    save(); render();
    toast(`Added ${e.name}, ${num(e.kcal)} kcal`, "Undo", () => { log[day] = entriesOf(day).filter(x => x.id !== e.id); save(); render(); });
  }
  // ---------- type-ahead: matching foods as you type, with one-tap amounts ----------
  // Ranked by what you log most (for this meal first) and most recently, then by how well the name matches.
  let histMemo = null;
  function foodHistory() {
    if (histMemo && histMemo.v === verAll) return histMemo.h;
    const h = new Map(), t = todayKey();
    for (let i = 0; i <= 60; i++) {
      for (const e of log[shiftKey(t, -i)] || []) {
        if (e.foodId === "quick") continue;
        let r = h.get(e.foodId);
        if (!r) h.set(e.foodId, (r = { n: 0, m: {}, last: i, amt: new Map() }));
        r.n++; r.m[e.meal] = (r.m[e.meal] || 0) + 1; r.last = Math.min(r.last, i);
        const ak = `${e.qty}|${e.unit}`;
        r.amt.set(ak, (r.amt.get(ak) || 0) + 1);
      }
    }
    histMemo = { v: verAll, h };
    return h;
  }
  const SEP_RE = /(,|\+|&|\s+and\s+|\s+with\s+)/gi;
  function splitLast(text) {
    let last = -1, len = 0, m;
    SEP_RE.lastIndex = 0;
    while ((m = SEP_RE.exec(text))) { last = m.index; len = m[0].length; }
    return last < 0 ? { head: "", seg: text } : { head: text.slice(0, last + len), seg: text.slice(last + len) };
  }
  const acWords = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/);
  function acMatches(q) {
    q = q.toLowerCase().trim();
    if (!q) return [];
    const hist = foodHistory(), out = [];
    for (const f of foods) {
      const nameL = f.name.toLowerCase();
      let fit = 0;
      if (nameL.startsWith(q)) fit = 3;
      else if (acWords(f.name).some(w => w.startsWith(q))) fit = 2.5;
      else for (const a of f.aliases) {
        if (a.startsWith(q)) { fit = 2; break; }
        if (!fit && a.split(" ").some(w => w.startsWith(q))) fit = 1.5;
      }
      if (!fit) continue;
      if (acWords(f.name).includes(q)) fit += 0.4;                        // "milk" -> Milk before Milkshake
      const h = hist.get(f.id);
      const score = fit + (h ? 4 + Math.min(6, h.n * 0.5) + (h.m[meal] || 0) * 1.5 + (h.last < 7 ? 2 : 0) : 0)
        - (f.group === "ingredient" ? 1.5 : 0) - f.name.length * 0.02;
      out.push({ f, score });
    }
    const list = out.sort((a, b) => b.score - a.score).slice(0, 5).map(x => x.f);
    if (list.length < 3 && q.length >= 3) for (const f of Parser.search(q, 6)) if (!list.includes(f) && list.length < 5) list.push(f);   // small typos
    return list;
  }
  // the amounts offered for a food: counts for pieces, its own measures, and grams (ml for drinks)
  function acAmounts(f) {
    const h = foodHistory().get(f.id);
    const usual = h ? [...h.amt.entries()].sort((a, b) => b[1] - a[1])[0][0] : null;
    const out = [], seen = new Set();
    const add = (q, u) => {
      const k = `${q}|${u}`;
      if (seen.has(k) || !(Parser.WEIGHT[u] || (f.u && f.u[u]))) return;
      seen.add(k); out.push({ q, u, usual: k === usual });
    };
    if (f.d === "piece") [1, 2, 3, 4].forEach(n => add(n, "piece"));
    else {
      add(f.dq || 1, f.d);
      Object.keys(f.u || {}).filter(u => u !== f.d && !["smallcup", "tsp", "handful", "square"].includes(u)).slice(0, 2).forEach(u => add(1, u));
      const liquid = f.u && f.u.glass || /drink/.test(f.group || "") || /milk|juice|lassi|buttermilk|water|coffee|tea|shake/i.test(f.name);
      const gd = Parser.grams(f, f.dq || 1, f.d, 1);
      (gd < 40 ? [25, 50] : [100, 200]).forEach(n => add(n, liquid ? "ml" : "g"));
    }
    if (usual && !out.some(a => a.usual)) { const [q, u] = usual.split("|"); if (Parser.WEIGHT[u] || f.u[u]) out.unshift({ q: +q, u, usual: true }); }
    return out.slice(0, 5);
  }
  let acItems = [];
  function renderAc() {
    const input = $("#foodInput"), box = $("#acList");
    const text = input.value;
    const { seg } = splitLast(text);
    // the food words of the last item; a lone letter like "i" is kept even though the parser drops it
    const q = seg.trim() ? ((Parser.parseItem(seg).query || "").trim() || (/^[a-z]+$/i.test(seg.trim()) ? seg.trim() : "")) : "";
    if (!q || document.activeElement !== input || Nutr.NONVEG.test(q)) { box.hidden = true; acItems = []; return; }
    const sm = meals.filter(m => m.name.toLowerCase().startsWith(q.toLowerCase())).slice(0, 2);
    acItems = [...sm.map(m => ({ meal: m })), ...acMatches(q).slice(0, 5 - sm.length).map(f => ({ f, amts: acAmounts(f) }))];
    if (!acItems.length) { box.hidden = true; return; }
    box.innerHTML = acItems.map((it, i) => {
      if (it.meal) return `<div class="ac-row"><button type="button" class="ac-name" data-acname="${i}">${esc(it.meal.name)}<small>saved meal · ${num(mealTotals(it.meal.items).kcal)} kcal</small></button>
        <div class="ac-amts"><button type="button" data-ac="${i}:0">Add</button></div></div>`;
      const f = it.f, one = Parser.grams(f, 1, f.d, 1) / 100 * f.kcal;
      const sub = f.d === "piece" ? `pieces · ${num(one)} kcal each` : `${num(one * (f.dq || 1))} kcal for ${fmt(f.dq || 1)} ${Parser.unitLabel(f.d, f.dq || 1)}`;
      return `<div class="ac-row"><button type="button" class="ac-name" data-acname="${i}">${Art.icon(f)}<span>${esc(f.name)}<small>${esc(sub)}</small></span></button>
        <div class="ac-amts">${it.amts.map((a, j) => `<button type="button" data-ac="${i}:${j}" class="${a.usual ? "usual" : ""}" ${a.usual ? `title="what you usually have"` : ""}>${f.d === "piece" && a.u === "piece" ? a.q : `${fmt(a.q)} ${esc(Parser.unitLabel(a.u, a.q))}`}</button>`).join("")}</div></div>`;
    }).join("");
    box.hidden = false;
  }
  function acPick(i, j) {
    const it = acItems[i]; if (!it) return;
    const input = $("#foodInput");
    const { head } = splitLast(input.value);
    const rest = head.replace(/(,|\+|&|\s+and\s*|\s+with\s*)\s*$/i, "").trim();
    input.value = "";
    $("#acList").hidden = true;
    if (rest) addText(rest, meal);
    if (it.meal) {
      const added = logSavedMeal(it.meal, meal);
      save(); render(); undoToast(added);
    } else {
      const a = it.amts[j];
      logOne(makeEntry(it.f, a.q, a.u, 1, meal, `${fmt(a.q)} ${Parser.unitLabel(a.u, a.q)} ${it.f.name}`));
    }
    input.style.height = "auto";
    input.focus();
  }
  function acName(i) {
    const it = acItems[i]; if (!it) return;
    const input = $("#foodInput");
    const { head, seg } = splitLast(input.value);
    const q = (Parser.parseItem(seg).query || "").trim().split(" ")[0];
    const at = q ? seg.toLowerCase().lastIndexOf(q.toLowerCase()) : -1;
    const prefix = at >= 0 ? seg.slice(0, at) : "";
    input.value = head + (head && !/\s$/.test(head) ? " " : "") + prefix + (it.meal ? it.meal.name : it.f.name.toLowerCase()) + ", ";
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    $("#acList").hidden = true;
  }

  function bind() {
    const input = $("#foodInput");
    const grow = () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight, 140) + "px"; };
    input.addEventListener("input", grow);
    $("#addForm").onsubmit = ev => {
      ev.preventDefault();
      const txt = input.value.trim();
      if (!txt) { input.focus(); return; }
      addText(txt, meal);
      input.value = ""; grow();
      $("#acList").hidden = true;
    };
    input.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); $("#addForm").requestSubmit(); }
      if (ev.key === "Escape") $("#acList").hidden = true;
    });
    input.addEventListener("input", renderAc);
    // Swipe a food left to delete it (Undo in the toast)
    function deleteEntry(id) {
      const list = entriesOf(day), idx = list.findIndex(x => x.id === id);
      if (idx < 0) return;
      const [e] = list.splice(idx, 1);
      save(); render();
      toast(`Deleted ${e.name}`, "Undo", () => { list.splice(idx, 0, e); save(); render(); });
    }
    let sw = null, swiped = false;
    $("#meals").addEventListener("touchstart", ev => {
      const b = ev.target.closest(".swipe .entry");
      sw = b && ev.touches.length === 1 ? { b, x: ev.touches[0].clientX, y: ev.touches[0].clientY, dx: 0, on: null } : null;
    }, { passive: true });
    $("#meals").addEventListener("touchmove", ev => {
      if (!sw) return;
      const dx = ev.touches[0].clientX - sw.x, dy = ev.touches[0].clientY - sw.y;
      if (sw.on === null && Math.abs(dx) + Math.abs(dy) > 8) sw.on = dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.2;
      if (!sw.on) return;
      ev.preventDefault();
      sw.dx = Math.min(0, dx);
      sw.b.classList.add("dragging");
      sw.b.style.transform = `translateX(${sw.dx}px)`;
      sw.b.parentNode.classList.toggle("armed", sw.dx < -sw.b.offsetWidth * 0.35);
    }, { passive: false });
    $("#meals").addEventListener("touchend", () => {
      if (!sw) return;
      const { b, dx, on } = sw; sw = null;
      if (!on) return;
      swiped = true; setTimeout(() => { swiped = false; }, 350);
      b.classList.remove("dragging");
      if (dx < -b.offsetWidth * 0.35) {
        b.style.transform = "translateX(-100%)";
        setTimeout(() => deleteEntry(b.dataset.id), 180);
      } else { b.style.transform = ""; b.parentNode.classList.remove("armed"); }
    });
    $("#meals").addEventListener("touchcancel", () => { if (sw) { sw.b.classList.remove("dragging"); sw.b.style.transform = ""; sw = null; } });
    $("#meals").addEventListener("click", ev => {
      if (swiped) return;
      const b = ev.target.closest("[data-addmeal]"); if (!b) return;
      meal = b.dataset.addmeal; renderMealSwitch(); renderQuick();
      $("#addForm").scrollIntoView({ behavior: "smooth", block: "center" });
      input.focus({ preventScroll: true });
    });
    input.addEventListener("focus", renderAc);
    input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) $("#acList").hidden = true; }, 150));
    const ac = $("#acList");
    ac.addEventListener("mousedown", ev => ev.preventDefault());           // keep the keyboard up while tapping
    ac.addEventListener("pointerdown", ev => { if (ev.pointerType !== "mouse") return; ev.preventDefault(); });
    ac.onclick = ev => {
      const b = ev.target.closest("[data-ac]");
      if (b) { const [i, j] = b.dataset.ac.split(":").map(Number); return acPick(i, j); }
      const n = ev.target.closest("[data-acname]");
      if (n) acName(+n.dataset.acname);
    };
    $("#mealSwitch").onclick = ev => { const b = ev.target.closest("[data-meal]"); if (b) { meal = b.dataset.meal; renderMealSwitch(); renderQuick(); renderSuggest(goalsFor(day), daySum(day)); } };
    $("#quickHead").onclick = ev => { const b = ev.target.closest("[data-qt]"); if (b) { settings.quickTab = b.dataset.qt; store.set("settings", settings); renderQuick(); } };
    $("#recentChips").onclick = ev => {
      const b = ev.target.closest("[data-quick]"); if (!b) return;
      const src = $("#recentChips").quick[+b.dataset.quick];
      logOne(calc({ ...structuredClone(src), id: uid(), meal, raw: "", t: entryTime(day, meal) }));
    };
    $("#tools").onclick = ev => {
      const b = ev.target.closest("[data-tool]"); if (!b) return;
      const tool = b.dataset.tool;
      if (tool === "quick") quickSheet();
      if (tool === "repeat") repeatSheet();
      if (tool !== "quick" && tool !== "repeat") openTool(tool);
    };
    $("#suggest").onclick = ev => {
      const b = ev.target.closest("[data-sg]"); if (!b) return;
      const c = $("#suggest").list[+b.dataset.sg];
      if (c.kind === "meal") { const sm = meals.find(x => x.id === c.id); const added = logSavedMeal(sm, meal); save(); render(); undoToast(added); }
      else { const f = foodById(c.id); logOne(makeEntry(f, null, f.d, 1, meal, "")); }
    };
    $("#meals").onclick = ev => {
      const cd = ev.target.closest("[data-copyday]");
      if (cd) { const added = copyEntries(cd.dataset.copyday, null); render(); return undoToast(added); }
      const ct = ev.target.closest("[data-copyto]");
      if (ct) {
        const t = todayKey(), added = copyEntries(day, ct.dataset.copyto === "all" ? null : ct.dataset.copyto, t);
        render();
        return toast(`Copied ${added.length} item${added.length === 1 ? "" : "s"} to today`, "Undo", () => {
          const ids = new Set(added.map(e => e.id)); log[t] = entriesOf(t).filter(e => !ids.has(e.id)); save(t); render();
        });
      }
      const sv = ev.target.closest("[data-save]"); if (sv) return saveMealSheet(sv.dataset.save);
      const b = ev.target.closest(".entry"); if (b) openEntry(b.dataset.id);
    };
    $("#savedChips").onclick = ev => {
      const r = ev.target.closest("[data-repeat]");
      if (r) { const added = copyEntries(r.dataset.repeat, meal); render(); return undoToast(added); }
      const b = ev.target.closest("[data-sm]"); if (!b) return;
      const sm = meals.find(x => x.id === b.dataset.sm); if (!sm) return;
      const added = logSavedMeal(sm, meal);
      save(); render(); undoToast(added);
    };
    $("#savedMealsList").onclick = ev => { const b = ev.target.closest("[data-sm]"); if (b) savedMealSheet(b.dataset.sm); };
    $("#newMealBtn").onclick = newSavedMealSheet;
    $("#prevWeek").onclick = () => { weekStart = shiftKey(weekStart, -7); render(); };
    $("#nextWeek").onclick = () => { const c = mondayOf(todayKey()); if (weekStart < c) { weekStart = shiftKey(weekStart, 7); render(); } };
    $("#weeksTable").onclick = ev => { const r = ev.target.closest("[data-week]"); if (r) { weekStart = r.dataset.week; render(); $("#weekLabel").scrollIntoView({ behavior: "smooth", block: "center" }); } };
    $("#pending").onclick = ev => {
      const b = ev.target.closest("[data-act]"); if (!b) return;
      const p = pending.find(x => x.id === b.closest("[data-pid]").dataset.pid); if (!p) return;
      const act = b.dataset.act;
      if (act === "dismiss") { pending = pending.filter(x => x !== p); render(); }
      if (act === "pick") {
        const f = foodById(b.dataset.food);
        learn(p.it.raw, f);
        entriesOf(day).push(makeEntry(f, p.it.qty, p.it.unit, p.it.size, p.meal, p.it.raw));
        pending = pending.filter(x => x !== p);
        save(); render();
        toast(`Added ${f.name}. “${p.it.query}” will match it from now on.`);
      }
      if (act === "online") onlineSheet({ query: p.it.query, qty: p.it.qty, unit: p.it.unit, meal: p.meal, raw: p.it.raw, pendingId: p.id });
      if (act === "manual") manualSheet({ name: p.it.query.replace(/^\w/, c => c.toUpperCase()), qty: p.it.qty ?? 1, meal: p.meal, raw: p.it.raw, pendingId: p.id });
    };
    $("#prevDay").onclick = () => { day = shiftKey(day, -1); render(); };
    $("#nextDay").onclick = () => { if (day < todayKey()) { day = shiftKey(day, 1); render(); } };
    $("#dateLabel").onclick = () => { day = todayKey(); render(); };
    document.querySelectorAll(".tabs button").forEach(b => (b.onclick = () => setView(b.dataset.view)));
    $("#historyList").onclick = ev => { const b = ev.target.closest("[data-day]"); if (b) goDay(b.dataset.day); };
    $("#foodSearch").oninput = renderFoods;
    $("#foodList").onclick = ev => { const b = ev.target.closest("[data-food]"); if (b) openFoodAdd(b.dataset.food); };
    for (const id of ["#picksTop", "#picksBottom"]) $(id).onclick = ev => { const b = ev.target.closest("[data-food]"); if (b) openFoodAdd(b.dataset.food); };
    $("#dayExtras").onclick = ev => { const b = ev.target.closest("[data-recap]"); if (b) { if (b.dataset.recap === todayKey()) { settings.recapSeen = todayKey(); store.set("settings", settings); } recapSheet(b.dataset.recap); } };
    $("#addCustomBtn").onclick = customFoodSheet;
    $("#onlineBtn").onclick = () => onlineSheet({ query: $("#foodSearch").value.trim(), meal });
    $("#weighForm").onsubmit = ev => {
      ev.preventDefault();
      const kg = parseFloat($("#weighInput").value);
      if (!(kg >= 30 && kg <= 300)) return toast("Enter your weight in kg");
      weights[todayKey()] = r1(kg);
      verW++;
      if (profile) profile.weightKg = r1(kg);
      $("#weighInput").value = "";
      save(); render();
      toast(profile && !settings.manual ? `Logged ${kgf(kg)} kg. Plan updated to ${num(plan().kcal)} kcal a day` : `Logged ${kgf(kg)} kg`);
    };
    $("#editProfileBtn").onclick = startOnboarding;
    $("#adaptiveOn").onchange = ev => { settings.adaptive = ev.target.checked; save(); render(); };
    $("#manualGoals").onchange = ev => {
      const cur = goals();
      settings.manual = ev.target.checked;
      if (settings.manual) Object.assign(settings, { kcal: cur.kcal, p: cur.p, c: cur.c, f: cur.f, fb: cur.fb });
      save(); render();
    };
    $("#settingsForm").onsubmit = ev => {
      ev.preventDefault();
      if (!settings.manual && profile) return toast("Tick “Set my own targets” to change these");
      const n = (id, d) => Math.max(0, parseFloat($(id).value) || d);
      Object.assign(settings, { kcal: n("#goalKcal", 2000), p: n("#goalP", 0), c: n("#goalC", 0), f: n("#goalF", 0), fb: n("#goalFb", 0) });
      save(); render(); toast("Targets saved");
    };
    $("#banners").addEventListener("click", ev => {
      const b = ev.target.closest("[data-rm]"); if (!b) return;
      const a = b.dataset.rm;
      if (a === "weigh-go") { setView("progress"); render(); setTimeout(() => $("#weighInput")?.focus(), 50); return; }
      if (a === "meal-go") { meal = b.dataset.meal; render(); $("#foodInput").focus(); return; }
      settings.remSnooze = todayKey() + a; save(); render();
    });
    $("#banners").onclick = ev => {
      const b = ev.target.closest("[data-bn]"); if (!b) return;
      const n = b.closest("[data-n]").dataset.n;
      if (b.dataset.bn === "supp") { settings.supp = { ...(settings.supp || {}), [n]: true }; toast("Noted. Change it any time under Plan"); }
      else settings.snooze = { ...(settings.snooze || {}), [n]: shiftKey(todayKey(), 7) };
      save(); render();
    };
    $("#suppBox").onchange = ev => { const c = ev.target.closest("[data-supp]"); if (c) { settings.supp = { ...(settings.supp || {}), [c.dataset.supp]: c.checked }; save(); render(); } };
    $("#bankBtn").onclick = () => openTool("bank");
    $("#fastBtn").onclick = () => openTool("fast");
    $("#recipeBtn").onclick = () => openTool("recipe");
    $("#csvLogBtn").onclick = () => openTool("csv", "log");
    $("#csvDayBtn").onclick = () => openTool("csv", "days");
    $("#fastList").onclick = ev => { const b = ev.target.closest("[data-unfast]"); if (b) { delete fasts[b.dataset.unfast]; save(); render(); } };
    const ifSave = () => { settings.ifWin = { on: $("#ifOn").checked, start: $("#ifStart").value || "12:00", end: $("#ifEnd").value || "20:00" }; save(); render(); };
    ["#ifOn", "#ifStart", "#ifEnd"].forEach(id => ($(id).onchange = ifSave));
    $("#bankList").onclick = ev => {
      const b = ev.target.closest("[data-unbank]"); if (!b) return;
      const idx = banks.findIndex(x => x.id === b.dataset.unbank), old = banks[idx];
      banks.splice(idx, 1); save(); render();
      toast(`Removed ${old.label}`, "Undo", () => { banks.splice(idx, 0, old); save(); render(); });
    };
    $("#exportBtn").onclick = exportData;
    $("#backupsBtn").onclick = () => openTool("backups");
    $("#autoBk").onchange = ev => { settings.autoBk = +ev.target.value; save(); autoBackup(); render(); };
    const remSave = () => {
      settings.rem = { on: $("#remOn").checked, breakfast: $("#remB").value || REM_DEF.breakfast, lunch: $("#remL").value || REM_DEF.lunch, dinner: $("#remD").value || REM_DEF.dinner, weigh: +$("#remW").value };
      save(); scheduleNotifications(); render();
    };
    ["#remOn", "#remB", "#remL", "#remD", "#remW"].forEach(id => ($(id).onchange = remSave));
    $("#remNotify").onclick = async () => {
      if (!("Notification" in window)) return toast("This browser can’t show notifications");
      const p = await Notification.requestPermission();
      toast(p === "granted" ? "Notifications on" : "Notifications weren’t allowed. You can change this in Settings.");
      scheduleNotifications(); render();
    };
    $("#remIcs").onclick = () => openTool("ics");
    $("#importFile").onchange = ev => { if (ev.target.files[0]) importData(ev.target.files[0]); ev.target.value = ""; };
    $("#resetBtn").onclick = () => {
      if (!confirm("Erase all your logged food, weights, plan and custom foods on this phone?")) return;
      if (!confirm("This can’t be undone. One last automatic copy is kept under Saved copies. Erase everything?")) return;
      saveBackup("before erase").catch(() => {});
      Object.keys(localStorage).filter(k => k.startsWith("ct.")).forEach(k => localStorage.removeItem(k));
      log = {}; custom = []; learned = {}; weights = {}; profile = null; pending = []; meals = []; banks = []; water = {}; workouts = {}; fasts = {};
      settings = Object.assign({ manual: false, adaptive: true, quickTab: "often" }, DEFAULT_GOALS, { theme: settings.theme });
      store.set("schema", SCHEMA);
      buildFoods(); touchAll(); render(); toast("All data erased");
      startOnboarding();
    };
    $("#sheetBackdrop").onclick = closeSheet;
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") closeSheet(); });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") { meal = mealForNow(); render(); scheduleNotifications(); maybeAutoRecap(); }
      else autoBackup();
    });
  }

  // ---------- internal API for the lazy screens (insights.js, tools.js) ----------
  const API = {
    $, esc, r1, r2, fmt, num, kgf, clamp, uid, MEALS, MEAL_NAME, MEAL_TIME, Parser, Plan, Nutr, store,
    get log() { return log; }, get weights() { return weights; }, get meals() { return meals; }, get foods() { return foods; },
    get settings() { return settings; }, get profile() { return profile; }, get day() { return day; }, get meal() { return meal; },
    get learned() { return learned; }, get verAll() { return verAll; }, get banks() { return banks; }, set banks(v) { banks = v; },
    microTargets, swapIdea, openTool, mealForNow, ORDER, FAST_TYPES, FAST_LEVELS,
    get fasts() { return fasts; },
    save, render, setView, goDay, goals, goalsFor, plan, daySum, weekSum, totals, keyOf, todayKey, parseKey, shiftKey, mondayOf,
    dayLabel, rangeLabel, shortDate, openSheet, closeSheet, head, toast, undoToast, mealOptions, makeEntry, quickEntry, calc,
    addCustomFood, buildFoods, amountLabel, itemLines, totalLine, mealTotals, foodById, foodPer, entriesOf, parseLines, storeMeal,
    template, findSavedMeal, snapshot, shareFile, undoToast, touchAll, learn, rem, listBackups, saveBackup, deleteBackup, loadSnapshot, applyTheme, entryTime, hourOf, isVegProduct, offFood, amountSheet, manualSheet, latestWeight, lvl, loadModule
  };

  // ---------- start ----------
  Art.inject();
  buildFoods();
  migrate();
  bind();
  applyTheme();
  render();
  autoBackup();
  scheduleNotifications();
  if (!profile && !store.get("skippedSetup", false)) startOnboarding();
  else maybeAutoRecap();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    // Check for a new version on every open; when one takes over, reload once so it shows straight away
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
      document.addEventListener("visibilitychange", () => { if (!document.hidden) reg.update().catch(() => {}); });
    }).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloaded || !$("#sheet").hidden || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) return;
      reloaded = true; location.reload();
    });
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // for testing in the browser console
  window.CT = Object.assign(API, { addText, suggestFor, recapSheet, proteinPicks, adaptiveInfo, quickLists, copyEntries, get pending() { return pending; },
    setProfile(p) { profile = p; weights[todayKey()] = p.weightKg; verW++; save(); render(); } });
})();
