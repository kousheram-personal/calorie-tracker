(() => {
  "use strict";

  // ---------- helpers ----------
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const r1 = n => Math.round(n * 10) / 10;
  const fmt = n => String(+(+n).toFixed(2));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const MEALS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["snack", "Snacks"], ["dinner", "Dinner"]];
  const MEAL_NAME = Object.fromEntries(MEALS);
  const SERVING_UNITS = ["piece", "serving", "katori", "bowl", "cup", "glass", "plate", "slice", "scoop", "tbsp", "tsp", "packet", "bar"];

  const store = {
    get(k, d) { try { const v = localStorage.getItem("ct." + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { localStorage.setItem("ct." + k, JSON.stringify(v)); }
  };

  // ---------- state ----------
  const DEFAULT_SETTINGS = { kcal: 2000, p: 100, c: 250, f: 65 };
  let settings = Object.assign({}, DEFAULT_SETTINGS, store.get("settings", {}));
  let log = store.get("log", {});          // { "2026-12-19": [entry, ...] }
  let custom = store.get("custom", []);    // user's own foods
  let learned = store.get("learned", {});  // typed text -> food id
  let pending = [];                        // items not found
  let foods = [];
  let day = todayKey();
  let view = "today";

  function save() {
    store.set("log", log);
    store.set("custom", custom);
    store.set("learned", learned);
    store.set("settings", settings);
  }

  function buildFoods() {
    const db = FOOD_DB.map(([name, al, kcal, p, c, f, u, d]) => ({
      id: "db-" + slug(name), name, aliases: al ? al.split("|") : [], kcal, p, c, f, u, d, src: "db"
    }));
    foods = [...custom, ...db];
    Parser.buildIndex(foods);
  }
  const foodById = id => foods.find(f => f.id === id);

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
  function mealForNow() {
    const h = new Date().getHours();
    if (h < 11) return "breakfast";
    if (h < 16) return "lunch";
    if (h < 19) return "snack";
    return "dinner";
  }
  const entriesOf = k => (log[k] ||= []);
  function totals(k) {
    const t = { kcal: 0, p: 0, c: 0, f: 0 };
    for (const e of log[k] || []) { t.kcal += e.kcal; t.p += e.p; t.c += e.c; t.f += e.f; }
    return t;
  }

  // ---------- entries ----------
  function makeEntry(food, qty, unit, size, meal, raw) {
    const q = qty == null ? 1 : qty;
    const u = unit || food.d;
    const e = {
      id: uid(), foodId: food.id, name: food.name, qty: q, unit: u, size: size || 1,
      grams: r1(Parser.grams(food, q, u, size)),
      per: { kcal: food.kcal, p: food.p, c: food.c, f: food.f }, u: food.u, d: food.d,
      meal, raw: raw || "", t: Date.now()
    };
    return calc(e);
  }
  function calc(e) {
    const k = e.grams / 100;
    e.kcal = Math.round(e.per.kcal * k);
    e.p = r1(e.per.p * k); e.c = r1(e.per.c * k); e.f = r1(e.per.f * k);
    return e;
  }
  function amountLabel(e) {
    if (Parser.WEIGHT[e.unit]) return `${fmt(e.qty)} ${Parser.unitLabel(e.unit, e.qty)}`;
    const sz = e.size && e.size !== 1 ? (e.size < 1 ? "small " : "large ") : "";
    return `${fmt(e.qty)} ${sz}${Parser.unitLabel(e.unit, e.qty)} · ${Math.round(e.grams)} g`;
  }
  function learn(rawText, food) {
    if (!rawText) return;
    const q = Parser.norm(Parser.parseItem(rawText).query);
    if (q) learned[q] = food.id;
  }

  function addText(text, meal) {
    const added = [];
    for (const raw of Parser.split(text)) {
      const it = Parser.parseItem(raw);
      if (!it.query) continue;
      const m = Parser.match(it.query, learned);
      if (m.food) {
        const e = makeEntry(m.food, it.qty, it.unit, it.size, meal, raw);
        entriesOf(day).push(e);
        added.push(e);
      } else {
        pending.push({ id: uid(), it, alts: m.alts, meal, day });
      }
    }
    save();
    render();
    if (added.length) {
      const kcal = added.reduce((s, e) => s + e.kcal, 0);
      const names = added.map(e => e.name).join(", ");
      toast(`Added ${names} · ${kcal} kcal`, "Undo", () => {
        const ids = new Set(added.map(e => e.id));
        log[day] = entriesOf(day).filter(e => !ids.has(e.id));
        save(); render();
      });
    }
    return added.length;
  }

  // ---------- rendering: today ----------
  const CIRC = 2 * Math.PI * 52;
  function renderSummary() {
    const t = totals(day);
    const goal = settings.kcal || 2000;
    const pct = Math.min(t.kcal / goal, 1);
    const ring = $("#ringFg");
    ring.style.strokeDasharray = CIRC;
    ring.style.strokeDashoffset = CIRC * (1 - pct);
    ring.classList.toggle("over", t.kcal > goal);
    $("#kcalEaten").textContent = Math.round(t.kcal);
    $("#kcalGoal").textContent = `of ${goal} kcal`;
    const left = goal - Math.round(t.kcal);
    $("#kcalLeft").textContent = Math.abs(left);
    $("#leftLabel").textContent = left >= 0 ? "kcal left" : "kcal over";
    $(".remaining").classList.toggle("over", left < 0);
    for (const [k, id] of [["p", "P"], ["c", "C"], ["f", "F"]]) {
      const g = settings[k] || 1;
      $("#bar" + id).style.width = Math.min(100, (t[k] / g) * 100) + "%";
      $("#val" + id).textContent = `${Math.round(t[k])} g`;
    }
  }

  function renderMeals() {
    const list = log[day] || [];
    if (!list.length) {
      $("#meals").innerHTML = `<div class="card empty">Nothing logged ${day === todayKey() ? "yet today" : "on this day"}.<br>Type what you ate above.</div>`;
      return;
    }
    $("#meals").innerHTML = MEALS.map(([m, label]) => {
      const items = list.filter(e => e.meal === m);
      if (!items.length) return "";
      const kcal = items.reduce((s, e) => s + e.kcal, 0);
      return `<div class="card">
        <div class="meal-head"><h2>${label}</h2><span>${kcal} kcal</span></div>
        ${items.map(e => `<button class="entry" data-id="${e.id}">
          <div class="name"><div>${esc(e.name)}</div><small>${esc(amountLabel(e))}</small></div>
          <div class="kcal">${e.kcal}</div></button>`).join("")}
      </div>`;
    }).join("");
  }

  function renderPending() {
    const mine = pending.filter(p => p.day === day);
    if (!mine.length) { $("#pending").innerHTML = ""; return; }
    $("#pending").innerHTML = `<div class="card pending">${mine.map(p => `
      <div class="pending-item" data-pid="${p.id}">
        <h3>Couldn’t find “${esc(p.it.raw)}”</h3>
        ${p.alts.length ? `<div class="muted">Did you mean:</div><div class="chips">${p.alts.map(f =>
          `<button class="chip accent" data-act="pick" data-food="${f.id}">${esc(f.name)}</button>`).join("")}</div>` : ""}
        <div class="row-gap">
          <button class="btn small" data-act="online">Search online</button>
          <button class="btn small" data-act="manual">Enter manually</button>
          <button class="btn small" data-act="dismiss">Dismiss</button>
        </div>
      </div>`).join("")}</div>`;
  }

  function renderQuick() {
    // frequent items from the last 30 days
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
      const unitTxt = Parser.WEIGHT[e.unit] ? `${fmt(e.qty)}${Parser.unitLabel(e.unit, e.qty)}` : fmt(e.qty);
      return `<button type="button" class="chip" data-quick="${i}">+ ${esc(unitTxt)} ${esc(e.name)}</button>`;
    }).join("");
    $("#recentChips").quick = top.map(t => t.e);
  }

  // ---------- rendering: history ----------
  function renderHistory() {
    const goal = settings.kcal || 2000;
    const t = todayKey();
    const days = [];
    for (let i = 13; i >= 0; i--) { const k = shiftKey(t, -i); days.push({ k, kcal: totals(k).kcal, n: (log[k] || []).length }); }
    const W = 320, H = 150, pad = 18, bw = (W - pad) / days.length;
    const max = Math.max(goal * 1.2, ...days.map(d => d.kcal));
    const y = v => H - 18 - (v / max) * (H - 30);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calories for the last 14 days">`;
    days.forEach((d, i) => {
      const x = pad + i * bw + 2, h = (H - 18) - y(d.kcal);
      if (d.kcal > 0) svg += `<rect class="bar-rect ${d.kcal > goal ? "over" : ""}" x="${x}" y="${y(d.kcal)}" width="${bw - 4}" height="${h}" rx="3"><title>${dayLabel(d.k)}: ${Math.round(d.kcal)} kcal</title></rect>`;
      svg += `<text x="${x + (bw - 4) / 2}" y="${H - 4}" text-anchor="middle">${parseKey(d.k).getDate()}</text>`;
    });
    svg += `<line class="goal-line" x1="${pad}" x2="${W}" y1="${y(goal)}" y2="${y(goal)}"/>`;
    svg += `<text x="0" y="${y(goal) + 3}">${goal >= 1000 ? r1(goal / 1000) + "k" : goal}</text></svg>`;
    $("#chart").innerHTML = svg;

    const last7 = days.slice(-7).filter(d => d.n);
    const avg = last7.length ? Math.round(last7.reduce((s, d) => s + d.kcal, 0) / last7.length) : 0;
    const logged = days.filter(d => d.n).length;
    const onTarget = days.filter(d => d.n && d.kcal <= goal).length;
    $("#stats").innerHTML = `
      <div><b>${avg || "–"}</b><span>avg kcal (7 days)</span></div>
      <div><b>${logged}/14</b><span>days logged</span></div>
      <div><b>${onTarget}</b><span>days within goal</span></div>`;

    const keys = Object.keys(log).filter(k => log[k].length).sort().reverse().slice(0, 90);
    $("#historyList").innerHTML = keys.length ? `<div class="card">${keys.map(k => {
      const tt = totals(k);
      return `<button class="day-row" data-day="${k}">
        <div>${dayLabel(k)}<small>${log[k].length} items · P ${Math.round(tt.p)} · C ${Math.round(tt.c)} · F ${Math.round(tt.f)}</small></div>
        <b class="${tt.kcal > goal ? "over" : ""}">${Math.round(tt.kcal)} kcal</b></button>`;
    }).join("")}</div>` : `<div class="card empty">No history yet.</div>`;
  }

  // ---------- rendering: foods ----------
  function foodLine(f) {
    const g = f.u[f.d] ?? 100;
    return `${Math.round(f.kcal * g / 100)} kcal per ${Parser.unitLabel(f.d, 1)} (${fmt(g)} g)`;
  }
  function renderFoods() {
    const q = $("#foodSearch").value.trim();
    let list = q ? Parser.search(q, 60) : [...foods].sort((a, b) => (a.src === "db") - (b.src === "db") || a.name.localeCompare(b.name));
    $("#foodList").innerHTML = list.length ? `<div class="card">${list.map(f => `
      <button class="result food-pick" data-food="${f.id}">
        ${esc(f.name)}${f.src !== "db" ? `<span class="tag">mine</span>` : ""}
        <small>${esc(foodLine(f))}</small></button>`).join("")}</div>`
      : `<div class="card empty">No match. Try “Search online” or add your own.</div>`;
  }

  // ---------- rendering: settings ----------
  function renderSettings() {
    $("#goalKcal").value = settings.kcal;
    $("#goalP").value = settings.p;
    $("#goalC").value = settings.c;
    $("#goalF").value = settings.f;
  }

  function render() {
    const isToday = view === "today";
    $("#dateLabel").textContent = isToday ? dayLabel(day) : { history: "History", foods: "Foods", settings: "Settings" }[view];
    $("#prevDay").style.visibility = isToday ? "visible" : "hidden";
    $("#nextDay").style.visibility = isToday ? "visible" : "hidden";
    $("#nextDay").disabled = day >= todayKey();
    if (isToday) { renderSummary(); renderPending(); renderMeals(); renderQuick(); }
    if (view === "history") renderHistory();
    if (view === "foods") renderFoods();
    if (view === "settings") renderSettings();
  }

  function setView(v) {
    view = v;
    document.querySelectorAll(".view").forEach(s => s.classList.toggle("active", s.id === "view-" + v));
    document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("active", b.dataset.view === v));
    window.scrollTo(0, 0);
    render();
  }

  // ---------- bottom sheet ----------
  function openSheet(html) {
    const sh = $("#sheet");
    sh.innerHTML = html;
    sh.hidden = false;
    $("#sheetBackdrop").hidden = false;
    sh.querySelectorAll("[data-close]").forEach(b => b.onclick = closeSheet);
    return sh;
  }
  function closeSheet() { $("#sheet").hidden = true; $("#sheetBackdrop").hidden = true; $("#sheet").innerHTML = ""; }
  const head = title => `<h2><span>${esc(title)}</span><button class="close" data-close aria-label="Close">✕</button></h2>`;
  const mealOptions = sel => MEALS.map(([m, l]) => `<option value="${m}" ${m === sel ? "selected" : ""}>${l}</option>`).join("");
  function unitOptions(food, sel) {
    const units = [...new Set([...Object.keys(food.u), sel, "g"].filter(Boolean))];
    return units.map(u => `<option value="${u}" ${u === sel ? "selected" : ""}>${Parser.unitLabel(u, 2)}${food.u[u] ? ` (${fmt(food.u[u])} g)` : ""}</option>`).join("");
  }

  // Shared "amount" sheet: used for editing an entry and for adding a food from the Foods tab
  function amountSheet({ title, food, qty, unit, size, meal, entry, onSave, onDelete }) {
    let cur = { food, qty, unit: unit || food.d, size: size || 1 };
    const sh = openSheet(`${head(title)}
      <div class="muted" id="amFood">${esc(food.name)}</div>
      <div class="row-gap"><input type="search" id="amSwap" placeholder="Change food…"></div>
      <div id="amSwapRes"></div>
      <div class="qty-row" style="margin-top:10px">
        <input type="number" id="amQty" inputmode="decimal" step="any" min="0" value="${fmt(qty ?? 1)}">
        <select id="amUnit">${unitOptions(food, cur.unit)}</select>
      </div>
      <div class="preview"><span id="amGrams"></span><b id="amKcal"></b></div>
      <label class="field"><span>Meal</span><select id="amMeal">${mealOptions(meal)}</select></label>
      <div class="sheet-actions">
        ${onDelete ? `<button class="btn danger" id="amDel">Delete</button>` : ""}
        <button class="btn primary" id="amSave">${entry ? "Save" : "Add"}</button>
      </div>`);
    const update = () => {
      cur.qty = parseFloat(sh.querySelector("#amQty").value) || 0;
      cur.unit = sh.querySelector("#amUnit").value;
      const g = Parser.grams(cur.food, cur.qty, cur.unit, Parser.WEIGHT[cur.unit] ? 1 : cur.size);
      const f = cur.food, k = g / 100;
      sh.querySelector("#amGrams").textContent = `${Math.round(g)} g · P ${r1(f.p * k)} C ${r1(f.c * k)} F ${r1(f.f * k)}`;
      sh.querySelector("#amKcal").textContent = `${Math.round(f.kcal * k)} kcal`;
      return g;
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
      if (!Parser.WEIGHT[cur.unit] && !f.u[cur.unit]) cur.unit = f.d;
      sh.querySelector("#amFood").textContent = f.name;
      sh.querySelector("#amUnit").innerHTML = unitOptions(f, cur.unit);
      sh.querySelector("#amSwap").value = "";
      sh.querySelector("#amSwapRes").innerHTML = "";
      update();
    };
    sh.querySelector("#amSave").onclick = () => {
      const g = update();
      if (!(g > 0)) return toast("Enter an amount");
      onSave({ food: cur.food, qty: cur.qty, unit: cur.unit, size: Parser.WEIGHT[cur.unit] ? 1 : cur.size, meal: sh.querySelector("#amMeal").value });
      closeSheet();
    };
    if (onDelete) sh.querySelector("#amDel").onclick = () => { onDelete(); closeSheet(); };
    update();
  }

  function openEntry(id) {
    const list = entriesOf(day);
    const e = list.find(x => x.id === id);
    if (!e) return;
    const food = foodById(e.foodId) || { id: e.foodId, name: e.name, ...e.per, u: e.u, d: e.d };
    amountSheet({
      title: "Edit item", food, qty: e.qty, unit: e.unit, size: e.size, meal: e.meal, entry: e,
      onSave: ({ food: f, qty, unit, size, meal }) => {
        if (f.id !== e.foodId) learn(e.raw, f);
        const ne = makeEntry(f, qty, unit, size, meal, e.raw);
        ne.id = e.id; ne.t = e.t;
        list[list.indexOf(e)] = ne;
        save(); render();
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
      title: "Add to " + dayLabel(day).toLowerCase(), food: f, qty: 1, unit: f.d, meal: mealForNow(),
      onSave: ({ food, qty, unit, size, meal }) => {
        const e = makeEntry(food, qty, unit, size, meal, "");
        entriesOf(day).push(e);
        save(); render();
        toast(`Added ${food.name} · ${e.kcal} kcal`);
      },
      onDelete: f.src !== "db" ? () => {
        if (!confirm(`Remove “${f.name}” from your foods? Logged items stay.`)) return;
        custom = custom.filter(c => c.id !== f.id);
        for (const k of Object.keys(learned)) if (learned[k] === f.id) delete learned[k];
        buildFoods(); save(); render();
      } : null
    });
    if (f.src !== "db") $("#amDel").textContent = "Remove food";
  }

  // ---------- custom / manual foods ----------
  function addCustomFood({ name, aliases, unit, grams, kcal, p, c, f, src }) {
    const g = grams > 0 ? grams : 100;
    const k = 100 / g;
    const food = {
      id: "c-" + uid(), name, aliases: aliases || [], kcal: r1(kcal * k), p: r1(p * k), c: r1(c * k), f: r1(f * k),
      u: { [unit]: g }, d: unit, src: src || "custom"
    };
    custom.push(food);
    buildFoods();
    return food;
  }

  function manualSheet({ name = "", qty = 1, meal, raw, pendingId } = {}) {
    const sh = openSheet(`${head("Enter food manually")}
      <label class="field"><span>Name</span><input type="text" id="mName" value="${esc(name)}" style="width:60%"></label>
      <div class="qty-row">
        <label class="field" style="flex:1"><span>Servings</span><input type="number" id="mQty" inputmode="decimal" step="any" value="${fmt(qty)}" style="width:80px"></label>
        <label class="field" style="flex:1"><span>Unit</span><select id="mUnit" style="width:110px">${SERVING_UNITS.map(u => `<option value="${u}">${Parser.unitLabel(u, 1)}</option>`).join("")}</select></label>
      </div>
      <p class="muted">Nutrition for ONE serving:</p>
      <label class="field"><span>Calories (kcal)</span><input type="number" id="mKcal" inputmode="decimal" step="any"></label>
      <label class="field"><span>Protein (g)</span><input type="number" id="mP" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="field"><span>Carbs (g)</span><input type="number" id="mC" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="field"><span>Fat (g)</span><input type="number" id="mF" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="field"><span>Weight of one serving (g)</span><input type="number" id="mG" inputmode="decimal" step="any" placeholder="optional"></label>
      <label class="check"><input type="checkbox" id="mSave" checked> Remember this food for next time</label>
      <label class="field"><span>Meal</span><select id="mMeal">${mealOptions(meal || mealForNow())}</select></label>
      <div class="sheet-actions"><button class="btn primary" id="mAdd">Add</button></div>`);
    sh.querySelector("#mAdd").onclick = () => {
      const v = id => parseFloat(sh.querySelector(id).value) || 0;
      const nm = sh.querySelector("#mName").value.trim();
      const kcal = v("#mKcal");
      if (!nm) return toast("Enter a name");
      if (!(kcal >= 0) || sh.querySelector("#mKcal").value === "") return toast("Enter the calories");
      const unit = sh.querySelector("#mUnit").value;
      const spec = { name: nm, unit, grams: v("#mG"), kcal, p: v("#mP"), c: v("#mC"), f: v("#mF") };
      let food;
      if (sh.querySelector("#mSave").checked) {
        const aliases = raw && Parser.norm(raw) !== Parser.norm(nm) ? [Parser.parseItem(raw).query] : [];
        food = addCustomFood({ ...spec, aliases });
        if (raw) learn(raw, food);
      } else {
        const g = spec.grams > 0 ? spec.grams : 100, k = 100 / g;
        food = { id: "manual-" + uid(), name: nm, kcal: kcal * k, p: spec.p * k, c: spec.c * k, f: spec.f * k, u: { [unit]: g }, d: unit };
      }
      const e = makeEntry(food, v("#mQty") || 1, unit, 1, sh.querySelector("#mMeal").value, raw || "");
      entriesOf(day).push(e);
      if (pendingId) pending = pending.filter(p => p.id !== pendingId);
      save(); closeSheet(); render();
      toast(`Added ${food.name} · ${e.kcal} kcal`);
    };
  }

  function customFoodSheet() {
    const sh = openSheet(`${head("Add my own food")}
      <label class="field"><span>Name</span><input type="text" id="cName" style="width:60%"></label>
      <label class="field"><span>Other names</span><input type="text" id="cAlias" placeholder="comma separated" style="width:60%"></label>
      <label class="field"><span>Serving unit</span><select id="cUnit">${SERVING_UNITS.map(u => `<option value="${u}">${Parser.unitLabel(u, 1)}</option>`).join("")}</select></label>
      <label class="field"><span>Weight of one serving (g)</span><input type="number" id="cG" inputmode="decimal" step="any" placeholder="optional"></label>
      <p class="muted">Nutrition for ONE serving:</p>
      <label class="field"><span>Calories (kcal)</span><input type="number" id="cKcal" inputmode="decimal" step="any"></label>
      <label class="field"><span>Protein (g)</span><input type="number" id="cP" inputmode="decimal" step="any"></label>
      <label class="field"><span>Carbs (g)</span><input type="number" id="cC" inputmode="decimal" step="any"></label>
      <label class="field"><span>Fat (g)</span><input type="number" id="cF" inputmode="decimal" step="any"></label>
      <div class="sheet-actions"><button class="btn primary" id="cAdd">Save food</button></div>`);
    sh.querySelector("#cAdd").onclick = () => {
      const v = id => parseFloat(sh.querySelector(id).value) || 0;
      const name = sh.querySelector("#cName").value.trim();
      if (!name) return toast("Enter a name");
      if (sh.querySelector("#cKcal").value === "") return toast("Enter the calories");
      const aliases = sh.querySelector("#cAlias").value.split(",").map(s => s.trim()).filter(Boolean);
      addCustomFood({ name, aliases, unit: sh.querySelector("#cUnit").value, grams: v("#cG"), kcal: v("#cKcal"), p: v("#cP"), c: v("#cC"), f: v("#cF") });
      save(); closeSheet(); render();
      toast(`Saved ${name}`);
    };
  }

  // ---------- online search (Open Food Facts, free, no account) ----------
  function onlineSheet({ query = "", qty, unit, meal, raw, pendingId } = {}) {
    const sh = openSheet(`${head("Search online")}
      <p class="muted">Searches Open Food Facts, a free food database. Best for packaged products.</p>
      <form id="oForm" class="qty-row"><input type="search" id="oQ" value="${esc(query)}" placeholder="e.g. amul paneer"><button class="btn primary">Search</button></form>
      <div id="oRes" style="margin-top:10px"></div>`);
    const run = async () => {
      const q = sh.querySelector("#oQ").value.trim();
      if (!q) return;
      const box = sh.querySelector("#oRes");
      box.innerHTML = `<div class="muted">Searching…</div>`;
      try {
        const url = "https://world.openfoodfacts.org/cgi/search.pl?search_simple=1&action=process&json=1&page_size=25" +
          "&fields=product_name,brands,nutriments,serving_quantity,serving_size&search_terms=" + encodeURIComponent(q);
        const res = await fetch(url);
        if (!res.ok) throw new Error(res.status);
        const data = await res.json();
        const items = (data.products || []).filter(p => p.product_name && p.nutriments && p.nutriments["energy-kcal_100g"] != null);
        if (!items.length) { box.innerHTML = `<div class="muted">No results. Try different words, or enter it manually.</div>`; return; }
        box.innerHTML = items.map((p, i) => `<button class="result" data-i="${i}">${esc(p.product_name)}${p.brands ? ` <span class="muted">· ${esc(p.brands.split(",")[0])}</span>` : ""}
          <small>${Math.round(p.nutriments["energy-kcal_100g"])} kcal per 100 g${p.serving_size ? ` · serving ${esc(p.serving_size)}` : ""}</small></button>`).join("");
        box.onclick = ev => {
          const b = ev.target.closest("[data-i]"); if (!b) return;
          const p = items[+b.dataset.i], n = p.nutriments;
          const sq = parseFloat(p.serving_quantity) > 0 ? parseFloat(p.serving_quantity) : 100;
          const name = p.product_name + (p.brands ? ` (${p.brands.split(",")[0].trim()})` : "");
          const per = x => r1(parseFloat(x) || 0);
          const food = addCustomFood({
            name, aliases: raw ? [Parser.parseItem(raw).query] : [], unit: "serving", grams: sq, src: "online",
            kcal: per(n["energy-kcal_100g"]) * sq / 100, p: per(n.proteins_100g) * sq / 100,
            c: per(n.carbohydrates_100g) * sq / 100, f: per(n.fat_100g) * sq / 100
          });
          if (raw) learn(raw, food);
          save();
          const u = unit && (Parser.WEIGHT[unit] || food.u[unit]) ? unit : "serving";
          amountSheet({
            title: "How much?", food, qty: qty ?? 1, unit: u, meal: meal || mealForNow(),
            onSave: ({ food: f, qty: q2, unit: u2, size, meal: m }) => {
              entriesOf(day).push(makeEntry(f, q2, u2, size, m, raw || ""));
              if (pendingId) pending = pending.filter(x => x.id !== pendingId);
              save(); render();
              toast(`Added ${f.name}`);
            }
          });
        };
      } catch (err) {
        box.innerHTML = `<div class="muted">Couldn’t reach the online database (are you offline?). You can enter the food manually instead.</div>`;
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
    toastTimer = setTimeout(() => (t.hidden = true), action ? 5000 : 2500);
  }

  // ---------- backup ----------
  async function exportData() {
    const data = JSON.stringify({ app: "calorie-tracker", version: 1, exported: new Date().toISOString(), settings, log, custom, learned }, null, 1);
    const fname = `calorie-backup-${todayKey()}.json`;
    const file = new File([data], fname, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: "Calorie tracker backup" }); return; } catch (e) { if (e.name === "AbortError") return; }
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
        // merge: keep everything, imported entries are added if not already present
        for (const [k, list] of Object.entries(d.log)) {
          const cur = entriesOf(k), ids = new Set(cur.map(e => e.id));
          for (const e of list) if (!ids.has(e.id)) cur.push(e);
        }
        const cids = new Set(custom.map(c => c.id));
        for (const c of d.custom || []) if (!cids.has(c.id)) custom.push(c);
        learned = Object.assign({}, d.learned || {}, learned);
        if (d.settings) settings = Object.assign({}, settings, d.settings);
        buildFoods(); save(); render();
        toast("Backup imported");
      } catch { toast("That file isn’t a valid backup"); }
    };
    rd.readAsText(file);
  }

  // ---------- events ----------
  function bind() {
    $("#mealSelect").value = mealForNow();
    $("#addForm").onsubmit = ev => {
      ev.preventDefault();
      const txt = $("#foodInput").value.trim();
      if (!txt) return;
      addText(txt, $("#mealSelect").value);
      $("#foodInput").value = "";
    };
    $("#foodInput").addEventListener("keydown", ev => {
      if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); $("#addForm").requestSubmit(); }
    });
    $("#recentChips").onclick = ev => {
      const b = ev.target.closest("[data-quick]"); if (!b) return;
      const src = $("#recentChips").quick[+b.dataset.quick];
      const e = calc({ ...structuredClone(src), id: uid(), meal: $("#mealSelect").value, t: Date.now() });
      entriesOf(day).push(e);
      save(); render();
      toast(`Added ${e.name} · ${e.kcal} kcal`, "Undo", () => { log[day] = entriesOf(day).filter(x => x.id !== e.id); save(); render(); });
    };
    $("#meals").onclick = ev => { const b = ev.target.closest(".entry"); if (b) openEntry(b.dataset.id); };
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
        toast(`Added ${f.name}. I’ll remember “${p.it.query}”.`);
      }
      if (act === "online") onlineSheet({ query: p.it.query, qty: p.it.qty, unit: p.it.unit, meal: p.meal, raw: p.it.raw, pendingId: p.id });
      if (act === "manual") manualSheet({ name: p.it.query.replace(/^\w/, c => c.toUpperCase()), qty: p.it.qty ?? 1, meal: p.meal, raw: p.it.raw, pendingId: p.id });
    };
    $("#prevDay").onclick = () => { day = shiftKey(day, -1); render(); };
    $("#nextDay").onclick = () => { if (day < todayKey()) { day = shiftKey(day, 1); render(); } };
    $("#dateLabel").onclick = () => { day = todayKey(); setView("today"); };
    document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => setView(b.dataset.view));
    $("#historyList").onclick = ev => { const b = ev.target.closest("[data-day]"); if (b) { day = b.dataset.day; setView("today"); } };
    $("#foodSearch").oninput = renderFoods;
    $("#foodList").onclick = ev => { const b = ev.target.closest("[data-food]"); if (b) openFoodAdd(b.dataset.food); };
    $("#addCustomBtn").onclick = customFoodSheet;
    $("#onlineBtn").onclick = () => onlineSheet({ query: $("#foodSearch").value.trim(), meal: mealForNow() });
    $("#settingsForm").onsubmit = ev => {
      ev.preventDefault();
      const n = (id, d) => Math.max(0, parseFloat($(id).value) || d);
      settings = { kcal: n("#goalKcal", 2000), p: n("#goalP", 0), c: n("#goalC", 0), f: n("#goalF", 0) };
      save(); toast("Goals saved");
    };
    $("#exportBtn").onclick = exportData;
    $("#importFile").onchange = ev => { if (ev.target.files[0]) importData(ev.target.files[0]); ev.target.value = ""; };
    $("#resetBtn").onclick = () => {
      if (!confirm("Erase ALL your logged food, custom foods and settings on this device?")) return;
      if (!confirm("Are you sure? This cannot be undone. (Export a backup first if unsure.)")) return;
      ["log", "custom", "learned", "settings"].forEach(k => localStorage.removeItem("ct." + k));
      log = {}; custom = []; learned = {}; settings = { ...DEFAULT_SETTINGS }; pending = [];
      buildFoods(); render(); toast("All data erased");
    };
    $("#sheetBackdrop").onclick = closeSheet;
    document.addEventListener("keydown", ev => { if (ev.key === "Escape") closeSheet(); });
    // Roll over to the new day if the app stays open past midnight
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") { $("#mealSelect").value = mealForNow(); render(); }
    });
  }

  // ---------- start ----------
  buildFoods();
  bind();
  render();
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  // ask the browser to keep our data (helps on iOS)
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // exposed for testing
  window.CT = { addText, Parser, get log() { return log; }, get day() { return day; } };
})();
