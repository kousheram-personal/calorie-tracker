(() => {
  "use strict";

  // ---------- helpers ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = n => Math.round(n * 10) / 10;
  const fmt = n => String(+(+n).toFixed(2));
  const num = n => Math.round(n).toLocaleString("en-IN");
  const kgf = n => (Math.round(n * 10) / 10).toFixed(1);
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const MEALS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snacks"], ["dinner", "Dinner"]];
  const SERVING_UNITS = ["piece", "serving", "katori", "smallcup", "bowl", "cup", "glass", "plate", "slice", "scoop", "tbsp", "tsp", "packet", "bar"];

  const store = {
    get(k, d) { try { const v = localStorage.getItem("ct." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { localStorage.setItem("ct." + k, JSON.stringify(v)); }
  };

  // ---------- state ----------
  const DEFAULT_GOALS = { kcal: 2000, p: 100, c: 250, f: 65, fb: 40 };
  let settings = Object.assign({ manual: false }, DEFAULT_GOALS, store.get("settings", {}));
  let profile = store.get("profile", null);   // {sex, age, heightCm, weightKg, activity, targetKg, pace}
  let weights = store.get("weights", {});     // { "2026-12-19": 78.4 }
  let log = store.get("log", {});
  let custom = store.get("custom", []);
  let learned = store.get("learned", {});
  let meals = store.get("meals", []);        // saved meals: [{id, name, items:[entry template]}]
  let pending = [];
  let foods = [];
  let day = todayKey();
  let view = "today";
  let meal = mealForNow();
  let weekStart = mondayOf(todayKey());

  function save() {
    store.set("log", log); store.set("custom", custom); store.set("learned", learned);
    store.set("settings", settings); store.set("profile", profile); store.set("weights", weights);
    store.set("meals", meals);
  }

  function buildFoods() {
    const db = FOOD_DB.map(([name, al, kcal, p, c, f, u, d, dq]) => ({
      id: "db-" + slug(name), name, aliases: al ? al.split("|") : [], kcal, p, c, f, fb: FIBRE[name] || 0, u, d, dq: dq || 1, src: "db"
    }));
    for (const c of custom) if (c.fb == null) c.fb = 0;
    foods = [...custom, ...db];
    Parser.buildIndex(foods);
  }
  // entries logged before fibre was tracked: fill it in from the food list
  function migrateFibre() {
    let changed = false;
    const fix = e => {
      if (e.per && e.per.fb == null) { const f = foodById(e.foodId); e.per.fb = f ? f.fb || 0 : 0; calc(e); changed = true; }
    };
    for (const list of Object.values(log)) list.forEach(fix);
    for (const m of meals) m.items.forEach(fix);
    if (changed) save();
  }
  const foodById = id => foods.find(f => f.id === id);

  // ---------- plan & targets ----------
  const plan = () => (profile ? Plan.compute(profile) : null);
  function goals() {
    if (settings.manual || !profile) {
      const ref = profile ? Math.min(profile.weightKg, 25 * Math.pow(profile.heightCm / 100, 2)) : 60;
      return { kcal: settings.kcal, p: settings.p, c: settings.c, f: settings.f, fb: settings.fb ?? Plan.fibreFor(settings.kcal),
        pMin: Math.min(settings.p, Math.round(ref * 0.83)), fbMin: Math.min(settings.fb ?? 40, Plan.FIBRE_MIN) };
    }
    const pl = plan();
    return { kcal: pl.kcal, p: pl.protein, c: pl.carbs, f: pl.fat, fb: pl.fibre, pMin: pl.proteinMin, fbMin: pl.fibreMin };
  }

  // ---------- dates ----------
  function keyOf(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
  function todayKey() { return keyOf(new Date()); }
  function parseKey(k) { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); }
  function shiftKey(k, n) { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); }
  function dayLabel(k) {
    const t = todayKey();
    if (k === t) return "Today";
    if (k === shiftKey(t, -1)) return "Yesterday";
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
  const entriesOf = k => (log[k] ||= []);
  function totals(k) {
    const t = { kcal: 0, p: 0, c: 0, f: 0, fb: 0 };
    for (const e of log[k] || []) { t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; t.fb += e.fb || 0; }
    return t;
  }
  function latestWeight() {
    const ks = Object.keys(weights).sort();
    return ks.length ? { k: ks[ks.length - 1], kg: weights[ks[ks.length - 1]] } : null;
  }

  // ---------- entries ----------
  function makeEntry(food, qty, unit, size, mealName, raw) {
    const u = unit || food.d;
    const q = qty == null ? (u === food.d ? (food.dq || 1) : 1) : qty;
    const e = {
      id: uid(), foodId: food.id, name: food.name, qty: q, unit: u, size: size || 1,
      grams: r1(Parser.grams(food, q, u, size)),
      per: { kcal: food.kcal, p: food.p, c: food.c, f: food.f, fb: food.fb || 0 }, u: food.u, d: food.d,
      meal: mealName, raw: raw || "", t: Date.now()
    };
    return calc(e);
  }
  function calc(e) {
    const k = e.grams / 100;
    e.kcal = Math.round(e.per.kcal * k);
    e.p = r1(e.per.p * k); e.c = r1(e.per.c * k); e.f = r1(e.per.f * k); e.fb = r1((e.per.fb || 0) * k);
    return e;
  }
  function amountLabel(e) {
    if (Parser.WEIGHT[e.unit]) return `${fmt(e.qty)} ${Parser.unitLabel(e.unit, e.qty)}`;
    const sz = e.size && e.size !== 1 ? (e.size < 1 ? "small " : "large ") : "";
    return `${fmt(e.qty)} ${sz}${Parser.unitLabel(e.unit, e.qty)}, ${Math.round(e.grams)} g`;
  }
  function learn(rawText, food) {
    if (!rawText) return;
    const q = Parser.norm(Parser.parseItem(rawText).query);
    if (q) learned[q] = food.id;
  }

  // ---------- saved meals ----------
  const findSavedMeal = q => { const n = Parser.norm(String(q || "").toLowerCase()); return n ? meals.find(m => Parser.norm(m.name.toLowerCase()) === n) : null; };
  const template = ({ id, meal: _m, t, raw, ...rest }) => ({ ...structuredClone(rest), raw: "" });
  function fromTemplate(tpl, mealName, mult = 1) {
    const e = structuredClone(tpl);
    e.id = uid(); e.meal = mealName; e.t = Date.now();
    if (mult !== 1) { e.qty = r1(e.qty * mult); e.grams = r1(e.grams * mult); }
    return calc(e);
  }
  function mealTotals(items) {
    const t = { kcal: 0, p: 0, fb: 0 };
    for (const e of items) { t.kcal += e.kcal; t.p += e.p; t.fb += e.fb || 0; }
    return t;
  }
  function logSavedMeal(sm, mealName, mult = 1) {
    const added = sm.items.map(tpl => fromTemplate(tpl, mealName, mult));
    entriesOf(day).push(...added);
    return added;
  }
  function undoToast(added) {
    const kcal = added.reduce((s, e) => s + e.kcal, 0);
    toast(`Added ${added.length === 1 ? added[0].name : added.length + " items"}, ${num(kcal)} kcal`, "Undo", () => {
      const ids = new Set(added.map(e => e.id));
      log[day] = entriesOf(day).filter(e => !ids.has(e.id));
      save(); render();
    });
  }

  function addText(text, mealName) {
    const added = [];
    const whole = findSavedMeal(text.trim());
    const parts = whole ? [] : Parser.split(text);
    if (whole) added.push(...logSavedMeal(whole, mealName));
    for (const raw of parts) {
      const it = Parser.parseItem(raw);
      if (!it.query) continue;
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
  function initThali() {
    const s = $("#thali");
    s.innerHTML = `
      <circle class="rim" cx="120" cy="120" r="118"/>
      <circle class="rim-edge" cx="120" cy="120" r="116.5"/>
      <circle class="track" cx="120" cy="120" r="${R}"/>
      ${MEALS.map(([m]) => `<circle class="seg" data-m="${m}" cx="120" cy="120" r="${R}" stroke="var(--m-${m})"
        transform="rotate(-90 120 120)" stroke-dasharray="0 ${CIRC}"/>`).join("")}
      <circle class="well" cx="120" cy="120" r="${R - 9}"/>
      <circle class="over" cx="120" cy="120" r="${R2}" transform="rotate(-90 120 120)" stroke-dasharray="0 ${CIRC2}"/>`;
  }
  function drawThali(goal) {
    const list = log[day] || [];
    const total = list.reduce((s, e) => s + e.kcal, 0);
    let start = 0;
    const active = MEALS.filter(([m]) => list.some(e => e.meal === m && e.kcal > 0)).length;
    for (const [m] of MEALS) {
      const kc = list.filter(e => e.meal === m).reduce((s, e) => s + e.kcal, 0);
      const frac = Math.max(0, Math.min(kc / goal, 1 - start));
      let len = frac * CIRC;
      const gap = active > 1 && len > 4 ? 2.5 : 0;
      const el = $(`#thali .seg[data-m="${m}"]`);
      el.setAttribute("stroke-dasharray", `${Math.max(0, len - gap)} ${CIRC}`);
      el.setAttribute("stroke-dashoffset", `${-start * CIRC}`);
      start += frac;
    }
    const over = Math.max(0, Math.min((total - goal) / goal, 1));
    $("#thali .over").setAttribute("stroke-dasharray", `${over * CIRC2} ${CIRC2}`);
    $("#thali .over").style.opacity = over > 0 ? 1 : 0;
    $("#thali").setAttribute("aria-label", `${num(total)} of ${num(goal)} kcal eaten`);
  }

  // ---------- rendering: today ----------
  function renderToday() {
    const g = goals();
    const t = totals(day);
    drawThali(g.kcal);
    $("#kcalEaten").textContent = num(t.kcal);
    $("#kcalGoal").textContent = `of ${num(g.kcal)} kcal`;
    const left = g.kcal - Math.round(t.kcal);
    $("#kcalLeft").textContent = num(Math.abs(left));
    $("#leftLabel").textContent = left >= 0 ? (day === todayKey() ? "Left today" : "Under target") : "Over target";
    $("#kcalLeft").parentElement.classList.toggle("over", left < 0);
    $("#nbars").innerHTML = nutrientBar("Protein", t.p, g.pMin, g.p) + nutrientBar("Fibre", t.fb, g.fbMin, g.fb);
    $("#valC").textContent = Math.round(t.c); $("#goalCtxt").textContent = `/ ${g.c} g`;
    $("#valF").textContent = Math.round(t.f); $("#goalFtxt").textContent = `/ ${g.f} g`;

    // day note: how today compares to maintenance
    const pl = plan();
    let note = "";
    if (pl) {
      const diff = pl.maintenance - Math.round(t.kcal);
      if (!t.kcal) {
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
    $("#dayNote").innerHTML = note;

    renderMealSwitch();
    renderPending();
    renderMeals();
    renderQuick();
  }

  // protein / fibre bar: fill to target, tick at the minimum
  function nutrientBar(label, val, min, target) {
    const v = Math.round(val);
    const top = Math.max(target, v, 1);
    const st = v >= target ? "hit" : v >= min ? "min" : "low";
    const sub = v >= target ? "Target reached" : v >= min ? `Minimum reached, ${target - v} g to target` : `${min - v} g to the minimum`;
    return `<div class="nbar ${st}">
      <div class="nb-top"><span>${label}</span><b>${v}<small> / ${target} g</small></b></div>
      <div class="nb-track"><i class="fill" style="width:${Math.min(100, v / top * 100)}%"></i><i class="min" style="left:${min / top * 100}%" title="Minimum ${min} g"></i></div>
      <small>${sub}</small></div>`;
  }

  function renderMealSwitch() {
    document.querySelectorAll("#mealSwitch button").forEach(b => {
      b.setAttribute("aria-checked", String(b.dataset.meal === meal));
      b.style.setProperty("--dot", `var(--m-${b.dataset.meal})`);
    });
  }

  function renderMeals() {
    const list = log[day] || [];
    if (!list.length) {
      $("#meals").innerHTML = `<div class="empty-day"><b>Nothing on the plate yet.</b>Type what you ate above, like “2 chapati with kurma”.</div>`;
      return;
    }
    $("#meals").innerHTML = MEALS.map(([m, label]) => {
      const items = list.filter(e => e.meal === m);
      if (!items.length) return "";
      const kcal = items.reduce((s, e) => s + e.kcal, 0);
      return `<section class="meal" style="--dot:var(--m-${m})">
        <div class="meal-head"><h2><i></i>${label}</h2><button class="save-meal" data-save="${m}" aria-label="Save ${label.toLowerCase()} as a meal">Save</button><span class="kcal">${num(kcal)}<small>kcal</small></span></div>
        ${items.map(e => `<button class="entry" data-id="${e.id}">
          <div class="name"><div>${esc(e.name)}</div><small>${esc(amountLabel(e))}</small></div>
          <div class="kcal">${num(e.kcal)}</div></button>`).join("")}
      </section>`;
    }).join("");
  }

  function renderPending() {
    const mine = pending.filter(p => p.day === day);
    if (!mine.length) { $("#pending").innerHTML = ""; return; }
    $("#pending").innerHTML = `<div class="pending">${mine.map(p => `
      <div class="pending-item" data-pid="${p.id}">
        <h3>“${esc(p.it.raw)}” isn’t in the food list</h3>
        ${p.alts.length ? `<div class="chips">${p.alts.map(f =>
          `<button class="chip accent" data-act="pick" data-food="${f.id}">${esc(f.name)}</button>`).join("")}</div>` : ""}
        <button class="link-btn" data-act="online">Search online</button>
        <button class="link-btn" data-act="manual">Enter calories</button>
        <button class="link-btn dim" data-act="dismiss">Dismiss</button>
      </div>`).join("")}</div>`;
  }

  function renderQuick() {
    const counts = new Map();
    const from = shiftKey(todayKey(), -30);
    for (const [k, list] of Object.entries(log)) {
      if (k < from) continue;
      for (const e of list) {
        const key = `${e.foodId}|${e.qty}|${e.unit}|${e.size}`;
        const c = counts.get(key) || { n: 0, e };
        c.n++; c.e = e;
        counts.set(key, c);
      }
    }
    const top = [...counts.values()].sort((a, b) => b.n - a.n).slice(0, 10);
    $("#recentChips").innerHTML = top.map(({ e }, i) => {
      const amt = Parser.WEIGHT[e.unit] ? `${fmt(e.qty)}${Parser.unitLabel(e.unit, e.qty)}` : fmt(e.qty);
      return `<button type="button" data-quick="${i}"><b>${esc(amt)}</b>${esc(e.name)}</button>`;
    }).join("");
    $("#recentChips").quick = top.map(t => t.e);
    $("#savedChips").innerHTML = meals.map(sm =>
      `<button type="button" data-sm="${sm.id}"><b>${num(mealTotals(sm.items).kcal)}</b>${esc(sm.name)}</button>`).join("");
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
    renderWeek(g, pl);
    renderWeeks(g);

    // calorie bars
    const t = todayKey();
    const days = [];
    for (let i = 13; i >= 0; i--) { const k = shiftKey(t, -i); days.push({ k, kcal: totals(k).kcal, n: (log[k] || []).length }); }
    const W = 320, H = 130, padL = 26, bw = (W - padL) / days.length;
    const max = Math.max(g.kcal * 1.25, ...days.map(d => d.kcal));
    const y = v => H - 16 - (v / max) * (H - 24);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calories for the last 14 days">`;
    days.forEach((d, i) => {
      const x = padL + i * bw + 2;
      if (d.kcal > 0) svg += `<rect class="bar ${d.kcal > g.kcal ? "over" : ""}" x="${x}" y="${y(d.kcal)}" width="${bw - 4}" height="${H - 16 - y(d.kcal)}" rx="2"><title>${dayLabel(d.k)}: ${num(d.kcal)} kcal</title></rect>`;
      if (i % 2 === 1 || i === 13) svg += `<text x="${x + (bw - 4) / 2}" y="${H - 3}" text-anchor="middle">${parseKey(d.k).getDate()}</text>`;
    });
    svg += `<line class="goal" x1="${padL}" x2="${W}" y1="${y(g.kcal)}" y2="${y(g.kcal)}"/><text x="0" y="${y(g.kcal) + 3}">${r1(g.kcal / 1000)}k</text></svg>`;
    $("#chart").innerHTML = svg;

    // stats: last 7 logged days
    const last7 = days.slice(-7).filter(d => d.n && d.k !== t);
    const avg = last7.length ? last7.reduce((s, d) => s + d.kcal, 0) / last7.length : 0;
    const onTarget = days.filter(d => d.n && d.kcal <= g.kcal).length;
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
      const tt = totals(k);
      return `<button class="day-row" data-day="${k}">
        <div>${dayLabel(k)}<small>${log[k].length} items, protein ${Math.round(tt.p)} g, fibre ${Math.round(tt.fb)} g</small></div>
        <b class="${tt.kcal > g.kcal ? "over" : ""}">${num(tt.kcal)}</b></button>`;
    }).join("") : `<p class="muted">Days you log will appear here.</p>`;
  }

  // ---------- weekly ----------
  function weekDays(start) {
    const t = todayKey();
    return Array.from({ length: 7 }, (_, i) => {
      const k = shiftKey(start, i);
      return { k, ...totals(k), n: (log[k] || []).length, future: k > t };
    });
  }
  const dayShort = k => parseKey(k).toLocaleDateString(undefined, { weekday: "narrow" });
  const rangeLabel = start => {
    const a = parseKey(start), b = parseKey(shiftKey(start, 6));
    const o = { day: "numeric", month: "short" };
    return `${a.toLocaleDateString(undefined, o)} – ${b.toLocaleDateString(undefined, o)}`;
  };
  const lvl = (v, min, target) => (v >= target ? "hit" : v >= min ? "min" : "low");

  function renderWeek(g, pl) {
    const days = weekDays(weekStart);
    const today = todayKey();
    const logged = days.filter(d => d.n && d.k !== today);   // today isn't over yet
    const todayNote = days.some(d => d.k === today && d.n) ? " Today counts once it’s over." : "";
    const n = logged.length;
    const sum = k => logged.reduce((s, d) => s + d[k], 0);
    const kcal = sum("kcal"), p = sum("p"), fb = sum("fb");
    const thisWeek = weekStart === mondayOf(todayKey());
    $("#weekLabel").textContent = thisWeek ? `This week, ${rangeLabel(weekStart)}` : rangeLabel(weekStart);
    $("#nextWeek").disabled = thisWeek;
    const max = Math.max(g.kcal * 1.2, ...days.map(d => d.kcal));
    $("#weekGrid").innerHTML = days.map(d => `
      <div class="wd ${d.future ? "future" : ""} ${d.k === todayKey() ? "today" : ""}">
        <div class="wbar"><i class="${d.kcal > g.kcal ? "over" : ""}" style="height:${d.kcal / max * 100}%"></i><span class="wgoal" style="bottom:${g.kcal / max * 100}%"></span></div>
        <b>${d.n ? (d.kcal >= 1000 ? r1(d.kcal / 1000) + "k" : num(d.kcal)) : "–"}</b>
        <span class="wdots">${d.n ? `<i class="dot ${lvl(d.p, g.pMin, g.p)}" title="Protein ${Math.round(d.p)} g"></i><i class="dot fb ${lvl(d.fb, g.fbMin, g.fb)}" title="Fibre ${Math.round(d.fb)} g"></i>` : ""}</span>
        <small>${dayShort(d.k)}</small>
      </div>`).join("");
    if (!n) { $("#weekSummary").innerHTML = `<p class="muted">${todayNote ? "Your weekly averages start tomorrow, once today is complete." : "Nothing logged this week."}</p>`; return; }
    const count = (k, lim) => logged.filter(d => d[k] >= lim).length;
    let vsMaint = "";
    if (pl) {
      const diff = pl.maintenance * n - kcal;
      vsMaint = `<div class="ledger-row"><span>Against maintenance</span><b>${diff >= 0 ? "−" : "+"}${num(Math.abs(diff))}</b>
        <small>${diff >= 0 ? `About ${kgf(diff / Plan.KCAL_PER_KG)} kg of fat lost on the logged days` : `About ${kgf(-diff / Plan.KCAL_PER_KG)} kg gained on the logged days`}</small></div>`;
    }
    $("#weekSummary").innerHTML = `
      <div class="ledger-row"><span>Calories</span><b>${num(kcal)}<small> / ${num(g.kcal * n)}</small></b>
        <small>${num(kcal / n)} a day on average over ${n} full day${n > 1 ? "s" : ""}.${todayNote} ${kcal <= g.kcal * n ? `${num(g.kcal * n - kcal)} under budget.` : `${num(kcal - g.kcal * n)} over budget.`}</small></div>
      <div class="ledger-row"><span><i class="dot hit"></i>Protein</span><b>${Math.round(p / n)}<small> g / ${g.p} g a day</small></b>
        <small>Target hit on ${count("p", g.p)} of ${n} days, minimum (${g.pMin} g) on ${count("p", g.pMin)}.</small></div>
      <div class="ledger-row"><span><i class="dot fb hit"></i>Fibre</span><b>${Math.round(fb / n)}<small> g / ${g.fb} g a day</small></b>
        <small>Target hit on ${count("fb", g.fb)} of ${n} days, minimum (${g.fbMin} g) on ${count("fb", g.fbMin)}.</small></div>
      ${vsMaint}`;
  }

  function renderWeeks(g) {
    const cur = mondayOf(todayKey());
    const rows = [];
    for (let i = 0; i < 8; i++) {
      const start = shiftKey(cur, -7 * i);
      const logged = weekDays(start).filter(d => d.n && d.k !== todayKey());
      if (!logged.length) continue;
      const n = logged.length, avg = k => logged.reduce((s, d) => s + d[k], 0) / n;
      const wk = Object.keys(weights).filter(k => k >= start && k <= shiftKey(start, 6)).sort();
      const prev = Object.keys(weights).filter(k => k < start).sort().pop();
      const w = wk.length ? weights[wk[wk.length - 1]] : null;
      const base = prev ? weights[prev] : wk.length > 1 ? weights[wk[0]] : null;
      const dw = w != null && base != null ? w - base : null;
      rows.push(`<tr data-week="${start}">
        <th>${rangeLabel(start)}<small>${n} day${n > 1 ? "s" : ""}</small></th>
        <td class="${avg("kcal") > g.kcal ? "over" : ""}">${num(avg("kcal"))}</td>
        <td class="${lvl(avg("p"), g.pMin, g.p)}">${Math.round(avg("p"))}</td>
        <td class="${lvl(avg("fb"), g.fbMin, g.fb)}">${Math.round(avg("fb"))}</td>
        <td>${dw == null ? (w != null ? kgf(w) : "–") : `${dw <= 0 ? "−" : "+"}${kgf(Math.abs(dw))}`}</td></tr>`);
    }
    $("#weeksTable").innerHTML = rows.length ? `<table class="weeks"><thead><tr><th></th><td>kcal/day</td><td>Protein g</td><td>Fibre g</td><td>Weight kg</td></tr></thead><tbody>${rows.join("")}</tbody></table>`
      : `<p class="muted">Weeks you log will appear here.</p>`;
  }

  function drawWeightChart(pl) {
    const pts = Object.keys(weights).sort().map(k => ({ t: parseKey(k).getTime(), kg: weights[k] }));
    const box = $("#weightChart");
    if (!pts.length) {
      box.innerHTML = `<p class="chart-empty">Log your weight once or twice a week, same time of day, to see your trend here.</p>`;
      $("#weightNote").textContent = "";
      return;
    }
    // projection from the latest weigh-in
    const last = pts[pts.length - 1];
    let proj = [];
    if (pl && profile && pl.goal !== "maintain") {
      const pr = Plan.project({ ...profile, weightKg: last.kg });
      proj = pr.points.slice(0, 13).map(p => ({ t: last.t + p.w * 7 * 864e5, kg: p.kg }));
      const done = new Date(last.t + pr.weeks * 7 * 864e5);
      $("#weightNote").textContent = pr.weeks
        ? `On plan, you’d reach ${kgf(pl.target)} kg around ${shortDate(done)} (${pr.weeks} weeks from your last weigh-in). The dashed line shows the next 12 weeks.`
        : "";
    } else $("#weightNote").textContent = "";
    const all = pts.concat(proj);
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
    if (pts.length > 1) svg += `<polyline class="wline" points="${pts.map(p => `${x(p.t)},${y(p.kg)}`).join(" ")}"/>`;
    pts.forEach(p => { svg += `<circle class="wdot" cx="${x(p.t)}" cy="${y(p.kg)}" r="3.5"><title>${shortDate(new Date(p.t))}: ${kgf(p.kg)} kg</title></circle>`; });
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
  function renderFoods() {
    const q = $("#foodSearch").value.trim();
    const sms = q ? meals.filter(m => m.name.toLowerCase().includes(q.toLowerCase())) : meals;
    $("#savedMealsBox").hidden = !!q && !sms.length;
    $("#savedMealsList").innerHTML = sms.length ? sms.map(sm => {
      const t = mealTotals(sm.items);
      return `<button class="result" data-sm="${sm.id}">${esc(sm.name)}<small>${num(t.kcal)} kcal, protein ${Math.round(t.p)} g, fibre ${Math.round(t.fb)} g: ${esc(sm.items.map(e => e.name).join(", "))}</small></button>`;
    }).join("") : `<p class="muted small">Save a meal you eat often, like your usual breakfast, and log it with one tap. Tap “Save” next to a meal on Today, or create one here.</p>`;
    const list = q ? Parser.search(q, 60) : [...foods].sort((a, b) => (a.src === "db") - (b.src === "db") || a.name.localeCompare(b.name));
    $("#foodList").innerHTML = list.length ? list.map(f => `
      <button class="result" data-food="${f.id}">
        ${esc(f.name)}${f.src !== "db" ? `<span class="tag">mine</span>` : ""}
        <small>${esc(foodLine(f))}</small></button>`).join("")
      : `<p class="muted">No match for “${esc(q)}”. Search online or add it as your own food.</p>`;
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
      const pr = Plan.project(profile);
      const done = new Date(Date.now() + pr.weeks * 7 * 864e5);
      const goalLine = pl.goal === "lose"
        ? `Losing about <b>${r1(pl.pace)} kg a week</b>, you’d reach <b>${kgf(pl.target)} kg</b> around ${shortDate(done)}, ${pr.weeks} weeks away.`
        : pl.goal === "gain" ? `Gaining about <b>${r1(pl.pace)} kg a week</b> toward <b>${kgf(pl.target)} kg</b>, around ${shortDate(done)}.`
        : `You’re aiming to <b>stay at ${kgf(profile.weightKg)} kg</b>.`;
      $("#planSummary").innerHTML = `<div class="plan-card">
        <div class="who">${profile.sex === "male" ? "Male" : "Female"}, ${profile.age} years, ${Math.round(profile.heightCm)} cm, ${kgf(profile.weightKg)} kg, ${ACT_NAME[profile.activity].toLowerCase()}</div>
        <div class="plan-ladder">
          <div class="rung"><span>Maintenance, to stay at this weight</span><b>${num(pl.maintenance)}</b></div>
          <div class="rung main"><span>Your daily target</span><b>${num(pl.kcal)}</b></div>
        </div>
        <div class="nutri-grid">
          <div><span>Protein a day</span><b>${pl.protein} g</b><small>Minimum ${pl.proteinMin} g</small></div>
          <div><span>Fibre a day</span><b>${pl.fibre} g</b><small>Minimum ${pl.fibreMin} g</small></div>
          <div><span>BMI</span><b>${r1(pl.bmi)}</b><small>${pl.category}</small></div>
        </div>
        <p>${profile.training ? `Protein is set for <b>${TRAIN_NAME[profile.training].toLowerCase()}</b>${pl.goal === "lose" ? " while losing weight" : ""}.` : `<b>Tell me if you work out</b> (Update my details) to get the right protein target.`}</p>
        <p>${goalLine}</p>
        <p>BMI ${r1(pl.bmi)} is <b>${pl.category.toLowerCase()}</b> for Asian Indians. A healthy weight for your height is ${kgf(pl.healthy[0])} to ${kgf(pl.healthy[1])} kg.</p>
        ${pl.limited ? `<p>Your target is held at <b>${num(pl.kcal)} kcal</b>, the safe minimum for you, so the pace is a little slower than you chose.</p>` : ""}
      </div>`;
      $("#editProfileBtn").textContent = "Update my details";
    }
    const g = goals();
    $("#manualGoals").checked = !!settings.manual;
    for (const [id, k] of [["#goalKcal", "kcal"], ["#goalP", "p"], ["#goalC", "c"], ["#goalF", "f"], ["#goalFb", "fb"]]) {
      $(id).value = g[k];
      $(id).disabled = !settings.manual && !!profile;
    }
  }

  function render() {
    $("#nextDay").disabled = day >= todayKey();
    $("#dateLabel").textContent = dayLabel(day);
    if (view === "today") renderToday();
    if (view === "progress") renderProgress();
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

  // ---------- onboarding ----------
  let ob = null;
  function startOnboarding() {
    ob = {
      i: 0, hUnit: "cm",
      d: Object.assign({ sex: null, age: null, heightCm: null, weightKg: null, activity: null, training: null, targetKg: null, pace: 0.5 }, profile || {})
    };
    const lw = latestWeight();
    if (lw) ob.d.weightKg = lw.kg;
    $("#onboard").hidden = false;
    document.body.style.overflow = "hidden";
    renderOb();
  }
  function obSteps() {
    const d = ob.d;
    const losing = d.targetKg != null && d.weightKg != null && d.targetKg < d.weightKg - 0.4;
    return ["sex", "age", "height", "weight", "activity", "training", "goal", "pace", "result"].filter(s => s !== "pace" || losing);
  }
  function finishOnboarding() {
    const d = ob.d;
    const first = !profile;
    profile = { sex: d.sex, age: +d.age, heightCm: +d.heightCm, weightKg: +d.weightKg, activity: d.activity, training: d.training || "none", targetKg: +d.targetKg, pace: +d.pace || 0.5 };
    const lw = latestWeight();
    if (!lw || Math.abs(lw.kg - profile.weightKg) > 0.05) weights[todayKey()] = profile.weightKg;
    settings.manual = false;
    save();
    $("#onboard").hidden = true;
    document.body.style.overflow = "";
    ob = null;
    render();
    toast(first ? `Plan ready: ${num(plan().kcal)} kcal a day` : `Plan updated: ${num(plan().kcal)} kcal a day`);
  }

  function renderOb() {
    const d = ob.d;
    if (d.targetKg == null && d.weightKg >= 30 && d.heightCm >= 120) d.targetKg = Plan.suggestTarget(d);
    const steps = obSteps();
    const step = steps[ob.i];
    const n = steps.length - 1;
    const el = $("#onboard");
    const top = `<div class="ob-top">
        ${ob.i > 0 ? `<button class="ob-back" data-ob="back">Back</button>` : (profile ? `<button class="ob-back" data-ob="close">Cancel</button>` : `<button class="ob-back" data-ob="skip">Skip for now</button>`)}
        <span class="ob-step">${step === "result" ? "Your plan" : `Step ${ob.i + 1} of ${n}`}</span>
      </div>
      <div class="ob-bar"><i style="width:${(ob.i / n) * 100}%"></i></div>`;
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
      body = `<h1>How active is a normal week?</h1><p class="lede">If you’re between two, pick the lower one. Most people overestimate this.</p>
        <div class="ob-choices">${Plan.ACTIVITY.map(a => `<button class="ob-choice" data-set="activity" data-val="${a.id}" aria-pressed="${d.activity === a.id}"><b>${a.name}</b><span>${a.desc}</span></button>`).join("")}</div>`;
      valid = !!d.activity;
    }
    if (step === "training") {
      body = `<h1>Do you work out?</h1><p class="lede">This sets your protein target. Muscle needs more protein when you train, and more again while you’re eating less.</p>
        <div class="ob-choices">${Plan.TRAINING.map(a => `<button class="ob-choice" data-set="training" data-val="${a.id}" aria-pressed="${d.training === a.id}"><b>${a.name}</b><span>${a.desc}</span></button>`).join("")}</div>`;
      valid = !!d.training;
    }
    if (step === "goal") {
      const [lo, hi] = Plan.healthyRange(d.heightCm);
      if (d.targetKg == null) d.targetKg = Plan.suggestTarget(d);
      const t = +d.targetKg, kg = +d.weightKg;
      const diff = kg - t;
      // weight scale graphic: 40 kg span around the relevant range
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
      const max = Plan.maxPace(d.weightKg);
      body = `<h1>How fast do you want to lose it?</h1>
        <p class="lede">Slower is easier to keep up and protects muscle. The fastest pace is capped at 1% of your weight a week.</p>
        <div class="ob-choices">${Plan.PACES.map(p => {
          const ok = p.kg <= Math.max(0.25, max);
          const c = Plan.compute({ ...d, pace: p.kg });
          const pr = Plan.project({ ...d, pace: p.kg });
          return `<button class="ob-choice" data-set="pace" data-val="${p.kg}" aria-pressed="${+d.pace === p.kg}" ${ok ? "" : "disabled style='opacity:.35'"}>
            <b>${p.name}: ${p.kg} kg a week</b>
            <span>${ok ? `${num(c.kcal)} kcal a day, about ${pr.weeks} weeks. ${p.desc}.` : "Too fast for your current weight."}${ok && c.limited ? " Held at your safe minimum." : ""}</span></button>`;
        }).join("")}</div>`;
      valid = !!d.pace;
    }
    if (step === "result") {
      const c = Plan.compute(d);
      const pr = Plan.project(d);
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
          ${c.limited ? ` Your target is held at ${num(c.kcal)} kcal, the safe minimum for you.` : ""}</p></div>`;
      valid = true;
      nextLabel = profile ? "Save plan" : "Start tracking";
    }

    el.innerHTML = `<div class="onboard-inner">${top}${body}<div class="ob-foot"><button class="ob-next" data-ob="next" ${valid ? "" : "disabled"}>${nextLabel}</button></div></div>`;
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
    // re-render only the parts that depend on typed values, keeping focus in the input
    function softUpdate() {
      const ae = document.activeElement, id = ae && ae.id, pos = ae && ae.selectionStart;
      renderOb();
      if (id) { const e2 = document.getElementById(id); if (e2) { e2.focus({ preventScroll: true }); try { e2.setSelectionRange(pos, pos); } catch {} } }
    }
  }

  $("#onboard").addEventListener("click", ev => {
    if (!ob) return;
    const b = ev.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.set) {
      const k = b.dataset.set;
      ob.d[k] = isNaN(+b.dataset.val) ? b.dataset.val : +b.dataset.val;
      renderOb();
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
    sh.innerHTML = html;
    sh.hidden = false;
    $("#sheetBackdrop").hidden = false;
    sh.querySelectorAll("[data-close]").forEach(b => (b.onclick = closeSheet));
    return sh;
  }
  function closeSheet() { $("#sheet").hidden = true; $("#sheetBackdrop").hidden = true; $("#sheet").innerHTML = ""; }
  const head = title => `<h2><span>${esc(title)}</span><button class="close" data-close aria-label="Close">✕</button></h2>`;
  const mealOptions = sel => MEALS.map(([m, l]) => `<option value="${m}" ${m === sel ? "selected" : ""}>${l}</option>`).join("");
  function unitOptions(food, sel) {
    const units = [...new Set([...Object.keys(food.u), sel, "g"].filter(Boolean))];
    return units.map(u => `<option value="${u}" ${u === sel ? "selected" : ""}>${Parser.unitLabel(u, 2)}${food.u[u] ? ` (${fmt(food.u[u])} g each)` : ""}</option>`).join("");
  }

  function amountSheet({ title, food, qty, unit, size, meal: m, entry, onSave, onDelete, deleteLabel }) {
    const cur = { food, unit: unit || food.d, size: size || 1 };
    const startQty = qty ?? (cur.unit === food.d ? (food.dq || 1) : 1);
    const sh = openSheet(`${head(title)}
      <div class="food-title" id="amFood">${esc(food.name)}</div>
      <input type="search" id="amSwap" placeholder="Swap for another food…" style="margin-top:10px">
      <div id="amSwapRes" class="swap-res"></div>
      <div class="qty-row" style="margin-top:12px">
        <input type="number" id="amQty" inputmode="decimal" step="any" min="0" value="${fmt(startQty)}" aria-label="Amount">
        <select id="amUnit" aria-label="Unit">${unitOptions(food, cur.unit)}</select>
      </div>
      <div class="preview"><span id="amGrams"></span><b id="amKcal"></b></div>
      <label class="field"><span>Meal</span><select id="amMeal">${mealOptions(m)}</select></label>
      <div class="sheet-actions">
        ${onDelete ? `<button class="btn danger" id="amDel">${deleteLabel || "Delete"}</button>` : ""}
        <button class="btn primary" id="amSave">${entry ? "Save" : "Add"}</button>
      </div>`);
    const update = () => {
      const q = parseFloat(sh.querySelector("#amQty").value) || 0;
      cur.unit = sh.querySelector("#amUnit").value;
      const g = Parser.grams(cur.food, q, cur.unit, Parser.WEIGHT[cur.unit] ? 1 : cur.size);
      const f = cur.food, k = g / 100;
      sh.querySelector("#amGrams").textContent = `${Math.round(g)} g, protein ${r1(f.p * k)} g, fibre ${r1((f.fb || 0) * k)} g`;
      sh.querySelector("#amKcal").textContent = `${num(f.kcal * k)} kcal`;
      return { g, q };
    };
    sh.querySelector("#amQty").oninput = update;
    sh.querySelector("#amUnit").onchange = update;
    sh.querySelector("#amSwap").oninput = ev => {
      const res = Parser.search(ev.target.value, 8);
      sh.querySelector("#amSwapRes").innerHTML = res.map(f =>
        `<button class="result" data-food="${f.id}">${esc(f.name)}<small>${esc(foodLine(f))}</small></button>`).join("");
    };
    sh.querySelector("#amSwapRes").onclick = ev => {
      const b = ev.target.closest("[data-food]"); if (!b) return;
      const f = foodById(b.dataset.food);
      cur.food = f;
      if (!Parser.WEIGHT[cur.unit] && !f.u[cur.unit]) { cur.unit = f.d; sh.querySelector("#amQty").value = fmt(f.dq || 1); }
      sh.querySelector("#amFood").textContent = f.name;
      sh.querySelector("#amUnit").innerHTML = unitOptions(f, cur.unit);
      sh.querySelector("#amSwap").value = "";
      sh.querySelector("#amSwapRes").innerHTML = "";
      update();
    };
    sh.querySelector("#amSave").onclick = () => {
      const { g, q } = update();
      if (!(g > 0)) return toast("Enter an amount above zero");
      onSave({ food: cur.food, qty: q, unit: cur.unit, size: Parser.WEIGHT[cur.unit] ? 1 : cur.size, meal: sh.querySelector("#amMeal").value });
      closeSheet();
    };
    if (onDelete) sh.querySelector("#amDel").onclick = () => { onDelete(); closeSheet(); };
    update();
  }

  function openEntry(id) {
    const list = entriesOf(day);
    const e = list.find(x => x.id === id);
    if (!e) return;
    const food = foodById(e.foodId) || { id: e.foodId, name: e.name, ...e.per, u: e.u, d: e.d, dq: 1 };
    amountSheet({
      title: "Edit item", food, qty: e.qty, unit: e.unit, size: e.size, meal: e.meal, entry: e,
      onSave: ({ food: f, qty, unit, size, meal: m }) => {
        if (f.id !== e.foodId) learn(e.raw, f);
        const ne = makeEntry(f, qty, unit, size, m, e.raw);
        ne.id = e.id; ne.t = e.t;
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
      title: `Add to ${dayLabel(day).toLowerCase()}`, food: f, unit: f.d, meal: mealForNow(),
      onSave: ({ food, qty, unit, size, meal: m }) => {
        const e = makeEntry(food, qty, unit, size, m, "");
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

  // ---------- saved meal sheets ----------
  const itemLines = items => items.map(e => `<div class="sm-item"><span>${esc(e.name)}<small>${esc(amountLabel(e))}</small></span><b>${num(e.kcal)}</b></div>`).join("");
  const totalLine = items => { const t = mealTotals(items); return `${num(t.kcal)} kcal, protein ${Math.round(t.p)} g, fibre ${Math.round(t.fb)} g`; };
  const MEAL_NAME = Object.fromEntries(MEALS);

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
      const same = findSavedMeal(name);
      if (same && !confirm(`Replace your saved meal “${same.name}”?`)) return;
      meals = meals.filter(x => x !== same);
      meals.push({ id: "m-" + uid(), name, items: items.map(template) });
      save(); closeSheet(); render();
      toast(`Saved “${name}”`);
    };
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
      items = []; const miss = [];
      for (const raw of Parser.split(sh.querySelector("#nmText").value)) {
        const it = Parser.parseItem(raw);
        if (!it.query) continue;
        const m = Parser.match(it.query, learned);
        if (m.food) items.push(makeEntry(m.food, it.qty, it.unit, it.size, "breakfast", raw)); else miss.push(raw.trim());
      }
      sh.querySelector("#nmPrev").innerHTML = itemLines(items);
      sh.querySelector("#nmNote").textContent = (items.length ? totalLine(items) + ". " : "") + (miss.length ? `Not found: ${miss.join(", ")}. Add them as your own food first, or leave them out.` : "");
    };
    sh.querySelector("#nmText").oninput = parse;
    sh.querySelector("#nmSave").onclick = () => {
      const name = sh.querySelector("#nmName").value.trim();
      if (!name) return toast("Give the meal a name");
      if (!items.length) return toast("Add at least one food");
      const same = findSavedMeal(name);
      if (same && !confirm(`Replace your saved meal “${same.name}”?`)) return;
      meals = meals.filter(x => x !== same);
      meals.push({ id: "m-" + uid(), name, items: items.map(template) });
      save(); closeSheet(); render();
      toast(`Saved “${name}”`);
    };
  }

  // ---------- custom / manual foods ----------
  function addCustomFood({ name, aliases, unit, grams, kcal, p, c, f, fb = 0, src }) {
    const g = grams > 0 ? grams : 100;
    const k = 100 / g;
    const food = {
      id: "c-" + uid(), name, aliases: aliases || [], kcal: r1(kcal * k), p: r1(p * k), c: r1(c * k), f: r1(f * k), fb: r1(fb * k),
      u: { [unit]: g }, d: unit, dq: 1, src: src || "custom"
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
        food = { id: "manual-" + uid(), name: nm, kcal: spec.kcal * k, p: spec.p * k, c: spec.c * k, f: spec.f * k, fb: spec.fb * k, u: { [unit]: g }, d: unit, dq: 1 };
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
  function onlineSheet({ query = "", qty, unit, meal: m, raw, pendingId } = {}) {
    const sh = openSheet(`${head("Search online")}
      <p class="muted small">Searches Open Food Facts, a free food database. Best for packaged products.</p>
      <form id="oForm" class="qty-row"><input type="search" id="oQ" value="${esc(query)}" placeholder="e.g. amul paneer"><button class="btn primary" style="flex:0 0 auto">Search</button></form>
      <div id="oRes" style="margin-top:10px"></div>`);
    const run = async () => {
      const q = sh.querySelector("#oQ").value.trim();
      if (!q) return;
      const box = sh.querySelector("#oRes");
      box.innerHTML = `<p class="muted">Searching…</p>`;
      try {
        const url = "https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=25" +
          "&fields=product_name,brands,nutriments,serving_quantity,serving_size&search_terms=" + encodeURIComponent(q);
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();
        const items = (data.products || []).filter(p => p.product_name && p.nutriments && p.nutriments["energy-kcal_100g"] != null);
        if (!items.length) { box.innerHTML = `<p class="muted">No results for “${esc(q)}”. Try fewer words, or enter the calories yourself.</p>`; return; }
        box.innerHTML = items.map((p, i) => `<button class="result" data-i="${i}">${esc(p.product_name)}${p.brands ? `, ${esc(p.brands.split(",")[0])}` : ""}
          <small>${Math.round(p.nutriments["energy-kcal_100g"])} kcal per 100 g${p.serving_size ? `, serving ${esc(p.serving_size)}` : ""}</small></button>`).join("");
        box.onclick = ev => {
          const b = ev.target.closest("[data-i]"); if (!b) return;
          const p = items[+b.dataset.i], n = p.nutriments;
          const sq = parseFloat(p.serving_quantity) > 0 ? parseFloat(p.serving_quantity) : 100;
          const name = p.product_name + (p.brands ? ` (${p.brands.split(",")[0].trim()})` : "");
          const per = x => r1(parseFloat(x) || 0);
          const food = addCustomFood({
            name, aliases: raw ? [Parser.parseItem(raw).query] : [], unit: "serving", grams: sq, src: "online",
            kcal: per(n["energy-kcal_100g"]) * sq / 100, p: per(n.proteins_100g) * sq / 100,
            c: per(n.carbohydrates_100g) * sq / 100, f: per(n.fat_100g) * sq / 100, fb: per(n.fiber_100g) * sq / 100
          });
          if (raw) learn(raw, food);
          save();
          const u = unit && (Parser.WEIGHT[unit] || food.u[unit]) ? unit : "serving";
          amountSheet({
            title: "How much?", food, qty: qty ?? 1, unit: u, meal: m || meal,
            onSave: ({ food: f, qty: q2, unit: u2, size, meal: m2 }) => {
              entriesOf(day).push(makeEntry(f, q2, u2, size, m2, raw || ""));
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
  async function exportData() {
    const data = JSON.stringify({ app: "calorie-tracker", version: 3, exported: new Date().toISOString(), settings, profile, weights, log, custom, learned, meals }, null, 1);
    const fname = `thali-backup-${todayKey()}.json`;
    const file = new File([data], fname, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Thali backup" }); return; } catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = fname;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function importData(file) {
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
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
        if (!profile && d.profile) profile = d.profile;
        if (d.settings) settings = Object.assign({}, settings, d.settings);
        buildFoods(); migrateFibre(); save(); render();
        toast("Backup imported");
      } catch { toast("That file isn’t a Thali backup"); }
    };
    rd.readAsText(file);
  }

  // ---------- events ----------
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
    };
    input.addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); $("#addForm").requestSubmit(); }
    });
    $("#mealSwitch").onclick = ev => { const b = ev.target.closest("[data-meal]"); if (b) { meal = b.dataset.meal; renderMealSwitch(); } };
    $("#recentChips").onclick = ev => {
      const b = ev.target.closest("[data-quick]"); if (!b) return;
      const src = $("#recentChips").quick[+b.dataset.quick];
      const e = calc({ ...structuredClone(src), id: uid(), meal, t: Date.now() });
      entriesOf(day).push(e);
      save(); render();
      toast(`Added ${e.name}, ${num(e.kcal)} kcal`, "Undo", () => { log[day] = entriesOf(day).filter(x => x.id !== e.id); save(); render(); });
    };
    $("#meals").onclick = ev => {
      const sv = ev.target.closest("[data-save]"); if (sv) return saveMealSheet(sv.dataset.save);
      const b = ev.target.closest(".entry"); if (b) openEntry(b.dataset.id);
    };
    $("#savedChips").onclick = ev => {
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
    $("#historyList").onclick = ev => { const b = ev.target.closest("[data-day]"); if (b) { day = b.dataset.day; setView("today"); } };
    $("#foodSearch").oninput = renderFoods;
    $("#foodList").onclick = ev => { const b = ev.target.closest("[data-food]"); if (b) openFoodAdd(b.dataset.food); };
    $("#addCustomBtn").onclick = customFoodSheet;
    $("#onlineBtn").onclick = () => onlineSheet({ query: $("#foodSearch").value.trim(), meal });
    $("#weighForm").onsubmit = ev => {
      ev.preventDefault();
      const kg = parseFloat($("#weighInput").value);
      if (!(kg >= 30 && kg <= 300)) return toast("Enter your weight in kg");
      weights[todayKey()] = r1(kg);
      if (profile) profile.weightKg = r1(kg);
      $("#weighInput").value = "";
      save(); render();
      toast(profile && !settings.manual ? `Logged ${kgf(kg)} kg. Plan updated to ${num(plan().kcal)} kcal a day` : `Logged ${kgf(kg)} kg`);
    };
    $("#editProfileBtn").onclick = startOnboarding;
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
    $("#exportBtn").onclick = exportData;
    $("#importFile").onchange = ev => { if (ev.target.files[0]) importData(ev.target.files[0]); ev.target.value = ""; };
    $("#resetBtn").onclick = () => {
      if (!confirm("Erase all your logged food, weights, plan and custom foods on this phone?")) return;
      if (!confirm("This can’t be undone. Export a backup first if you’re unsure. Erase everything?")) return;
      ["log", "custom", "learned", "settings", "profile", "weights", "meals", "skippedSetup"].forEach(k => localStorage.removeItem("ct." + k));
      log = {}; custom = []; learned = {}; weights = {}; profile = null; pending = []; meals = [];
      settings = Object.assign({ manual: false }, DEFAULT_GOALS);
      buildFoods(); render(); toast("All data erased");
      startOnboarding();
    };
    $("#sheetBackdrop").onclick = closeSheet;
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") closeSheet(); });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") { meal = mealForNow(); render(); }
    });
  }

  // ---------- start ----------
  buildFoods();
  migrateFibre();
  initThali();
  bind();
  render();
  if (!profile && !store.get("skippedSetup", false)) startOnboarding();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // for testing in the browser console
  window.CT = { addText, Parser, Plan, goals, get log() { return log; }, get meals() { return meals; }, setProfile(p) { profile = p; weights[todayKey()] = p.weightKg; save(); render(); } };
})();
