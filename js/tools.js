// Rarely used tools, loaded on first use: calorie banking, meal planner, recipe builder,
// fasting days, barcode scanner, reminders, CSV export. All rule-based; only the barcode lookup uses the internet.
window.Thali_tools = (() => {
  "use strict";

  // ---------- calorie banking ----------
  // A big day (wedding) or a light day is balanced across the other remaining days of that week,
  // so the weekly average stays on target. No day is pushed below your safe minimum.
  const BANK_LABELS = ["Wedding", "Festival", "Party", "Birthday", "Trip", "Light day"];
  function bankPlan(A, st) {
    const t = A.todayKey();
    const base = A.goals().kcal;
    const pl = A.plan();
    const floor = pl ? pl.floor : 1200;
    const diff = st.kcal - base;
    const taken = new Set(A.banks.map(b => b.day));
    const mon = A.mondayOf(st.day);
    const todayOk = A.daySum(t).kcal < base * 0.4;      // today only if it's barely started
    let days = Array.from({ length: 7 }, (_, i) => A.shiftKey(mon, i))
      .filter(k => (k > t || (k === t && todayOk)) && k !== st.day && !taken.has(k));
    let spill = false;
    if (days.length < 2) {
      spill = true;
      days = [1, 2, 3].map(i => A.shiftKey(st.day, i)).filter(k => !taken.has(k));
    }
    const each = days.length ? Math.round(-diff / days.length / 10) * 10 : 0;
    const deltas = {};
    let uncovered = 0;
    for (const k of days) {
      const cur = A.goalsFor(k).kcal;
      let d = each;
      if (d < 0 && cur + d < floor) { d = Math.min(0, floor - cur); uncovered += each - d; }
      if (d) deltas[k] = d;
    }
    return { base, diff, days, each, deltas, uncovered, floor, spill };
  }

  function bank(A, opts = {}) {
    const t = A.todayKey();
    const base = A.goals().kcal;
    const st = { label: opts.label || "Wedding", day: opts.day || A.shiftKey(t, 1), kcal: opts.kcal || base + 800 };
    const sh = A.openSheet(`${A.head("Plan a big or light day")}
      <p class="muted small" style="margin-top:0">Eat more on one day, a little less on the others, and the week still averages your target.</p>
      <div class="chips bank-labels">${BANK_LABELS.map(l => `<button class="chip" data-label="${l}" aria-pressed="${l === st.label}">${l}</button>`).join("")}</div>
      <div class="field-pair">
        <label class="field"><span>Which day</span><input type="date" id="bkDay" min="${t}" max="${A.shiftKey(t, 20)}" value="${st.day}"></label>
        <label class="field"><span>Planned kcal that day</span><input type="number" id="bkKcal" inputmode="numeric" step="50" value="${st.kcal}"></label>
      </div>
      <div id="bkPrev" class="bank-prev"></div>
      <div class="sheet-actions"><button class="btn primary" id="bkSave">Save plan</button></div>`);
    const draw = () => {
      const r = bankPlan(A, st);
      const word = r.diff >= 0 ? "over" : "under";
      const rows = r.days.map(k => {
        const d = r.deltas[k] || 0, cur = A.goalsFor(k).kcal;
        return `<div class="bp-row"><span>${A.esc(A.dayLabel(k))}</span><b>${A.num(cur + d)}</b><small>${d ? `${d > 0 ? "+" : "−"}${A.num(Math.abs(d))}` : "no change"}</small></div>`;
      }).join("");
      sh.querySelector("#bkPrev").innerHTML = `
        <div class="bp-row event"><span>${A.esc(st.label)}, ${A.esc(A.dayLabel(st.day))}</span><b>${A.num(st.kcal)}</b><small>${r.diff >= 0 ? "+" : "−"}${A.num(Math.abs(r.diff))} ${word} your ${A.num(r.base)}</small></div>
        ${r.days.length ? `<p class="muted small">${r.spill ? "Too few days left in that week, so it’s spread over the next 3 days:" : "Balanced across the rest of that week:"}</p>${rows}` : `<p class="muted small">No free days to balance it against.</p>`}
        ${r.uncovered < 0 ? `<p class="x-flag warn">Your safe minimum is ${A.num(r.floor)} kcal, so ${A.num(-r.uncovered)} kcal can’t be balanced. That’s about ${A.kgf(-r.uncovered / A.Plan.KCAL_PER_KG)} kg, so not a big deal for one celebration.</p>` : ""}
        ${st.kcal < r.floor ? `<p class="x-flag warn">${A.num(st.kcal)} kcal is under your safe minimum of ${A.num(r.floor)}. Fine for a fast now and then, but not as a habit.</p>` : ""}
        ${Math.abs(r.each) > 400 ? `<p class="x-flag warn">That’s ${A.num(Math.abs(r.each))} kcal a day. A smaller plan for the big day is easier to stick to.</p>` : ""}`;
      return r;
    };
    sh.querySelector(".bank-labels").onclick = ev => {
      const b = ev.target.closest("[data-label]"); if (!b) return;
      st.label = b.dataset.label;
      if (st.label === "Light day" && st.kcal >= base) { st.kcal = Math.max(bankPlan(A, st).floor, base - 400); sh.querySelector("#bkKcal").value = st.kcal; }
      if (st.label !== "Light day" && st.kcal < base) { st.kcal = base + 800; sh.querySelector("#bkKcal").value = st.kcal; }
      sh.querySelectorAll("[data-label]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
      draw();
    };
    sh.querySelector("#bkDay").onchange = ev => { if (ev.target.value >= t) { st.day = ev.target.value; draw(); } };
    sh.querySelector("#bkKcal").oninput = ev => { const v = parseFloat(ev.target.value); if (v > 0) { st.kcal = v; draw(); } };
    sh.querySelector("#bkSave").onclick = () => {
      if (A.banks.some(b => b.day === st.day)) return A.toast("That day already has a plan. Remove it under Plan first.");
      const r = draw();
      A.banks = [...A.banks, { id: "b-" + A.uid(), day: st.day, label: st.label, kcal: Math.round(st.kcal), base: r.base, deltas: r.deltas }];
      A.save();
      A.closeSheet(); A.render();
      A.toast(`Planned ${st.label}: ${A.num(st.kcal)} kcal`);
    };
    draw();
  }

  // ---------- plan this meal (eating out, festivals) ----------
  // Type or tap what you expect to eat; see what it does to today's numbers before logging.
  // Restaurant cooking uses more oil than home cooking: the toggle adds about 1 tsp (5 g) of oil per dish.
  const OIL_G = 5;
  const OILY = new Set(["tiffin", "bread", "rice", "curry", "snack", "chaat", "veg"]);
  function planMeal(A, opts = {}) {
    const t = A.todayKey(), k = A.day;
    const picks = A.Nutr.FESTIVAL.slice(0, 18);
    const sh = A.openSheet(`${A.head("Plan a meal")}
      <p class="muted small" style="margin-top:0">Eating out, a wedding or a festival? See what it does to ${A.esc(A.dayLabel(k).toLowerCase())} before you log it.</p>
      <div class="chips plan-picks">${picks.map(n => `<button class="chip" data-pick="${A.esc(n)}">${A.esc(n.replace(/ \(restaurant\)/, ""))}</button>`).join("")}</div>
      <textarea id="pmText" class="plain-ta" rows="3" placeholder="1 plate veg biryani, 2 gulab jamun, 1 glass sweet lassi">${A.esc(opts.text || "")}</textarea>
      <label class="check"><input type="checkbox" id="pmOil" checked> Restaurant cooking (adds 1 tsp oil to home-style dishes)</label>
      <label class="field"><span>Meal</span><select id="pmMeal">${A.mealOptions(opts.meal || A.mealForNow())}</select></label>
      <div id="pmPrev" class="plan-prev"></div>
      <div class="sheet-actions">
        <button class="btn" id="pmBank">Balance over the week</button>
        <button class="btn primary" id="pmLog">Log it</button>
      </div>`);
    let items = [];
    const ta = sh.querySelector("#pmText");
    const draw = () => {
      const mealName = sh.querySelector("#pmMeal").value;
      const r = A.parseLines(ta.value, mealName);
      const oil = sh.querySelector("#pmOil").checked;
      items = r.items.map(e => {
        // home-style dishes made in a restaurant; the "(restaurant)" plates already include it
        if (!oil || e.grams <= 0 || !OILY.has(A.Nutr.GROUP[e.name])) return e;
        const add = 100 / e.grams;
        e.per = { ...e.per, kcal: A.r1(e.per.kcal + 9 * OIL_G * add), f: A.r1(e.per.f + OIL_G * add) };
        e.raw = (e.raw ? e.raw + " " : "") + "(restaurant oil)";
        return A.calc(e);
      });
      const g = A.goalsFor(k), s = A.daySum(k);
      const m = A.mealTotals(items);
      const prev = sh.querySelector("#pmPrev");
      if (!items.length) {
        prev.innerHTML = r.miss.length ? `<p class="muted small">Not found: ${A.esc(r.miss.join(", "))}</p>` : "";
        return;
      }
      const after = s.kcal + m.kcal, left = g.kcal - after;
      const bar = (label, now, add, goal, unit) => {
        const w0 = Math.min(1, now / goal), w1 = Math.min(1 - w0, add / goal);
        const over = now + add > goal * 1.05;
        return `<div class="pm-bar"><div class="pm-lbl"><span>${label}</span><b>${A.num(now + add)}${unit} <small>of ${A.num(goal)}${unit}</small></b></div>
          <div class="pm-track"><i class="now" style="transform:scaleX(${w0})"></i><i class="add ${over ? "over" : ""}" style="transform:translateX(${w0 * 100}%) scaleX(${w1})"></i></div></div>`;
      };
      const gl = A.Nutr.mealGlLevel(m.gl);
      prev.innerHTML = `
        <div class="sm-items">${A.itemLines(items)}</div>
        ${r.miss.length ? `<p class="muted small">Not found: ${A.esc(r.miss.join(", "))}</p>` : ""}
        <div class="pm-sum"><b>${A.num(m.kcal)} kcal</b><span>protein ${Math.round(m.p)} g · fibre ${Math.round(m.fb)} g · <span class="gl gl-${gl}">GL ${gl}</span></span></div>
        ${bar("Calories", s.kcal, m.kcal, g.kcal, "")}
        ${bar("Protein", s.p, m.p, g.p, " g")}
        ${bar("Fibre", s.fb, m.fb, g.fb, " g")}
        <p class="x-note">${left >= 0 ? `You’d still have ${A.num(left)} kcal left ${A.esc(A.dayLabel(k).toLowerCase())}.`
          : `That’s ${A.num(-left)} kcal over ${A.esc(A.dayLabel(k).toLowerCase())}’s target. ${-left > 250 && k >= t ? "Tap “Balance over the week” to take it off the next few days." : "One day over is fine; the weekly average is what counts."}`}</p>`;
      sh.querySelector("#pmBank").hidden = !(left < -250 && k >= t);
      sh._left = left;
    };
    sh.querySelector(".plan-picks").onclick = ev => {
      const b = ev.target.closest("[data-pick]"); if (!b) return;
      const f = A.foods.find(x => x.name === b.dataset.pick);
      const line = `1 ${f ? A.Parser.unitLabel(f.d, 1) : ""} ${b.dataset.pick}`.replace(/\s+/g, " ");
      ta.value = ta.value.trim() ? ta.value.trim().replace(/,?$/, ", ") + line : line;
      draw();
    };
    ta.oninput = draw;
    sh.querySelector("#pmOil").onchange = draw;
    sh.querySelector("#pmMeal").onchange = draw;
    sh.querySelector("#pmLog").onclick = () => {
      if (!items.length) return A.toast("Add at least one dish");
      const mealName = sh.querySelector("#pmMeal").value;
      const added = items.map(e => ({ ...e, id: A.uid(), meal: mealName, t: A.entryTime(k, mealName) }));
      A.entriesOf(k).push(...added);
      A.save(k); A.closeSheet(); A.render(); A.undoToast(added, k);
    };
    sh.querySelector("#pmBank").onclick = () => {
      const total = A.daySum(k).kcal + A.mealTotals(items).kcal;
      A.closeSheet();
      bank(A, { label: "Party", day: k, kcal: Math.round(total / 10) * 10 });
    };
    draw();
  }

  // ---------- recipe builder ----------
  // Ingredients from the food list, the number of servings it makes: per-serving nutrition, saved as your own food.
  function recipe(A) {
    const sh = A.openSheet(`${A.head("Build a recipe")}
      <label class="field"><span>Name</span><input type="text" id="rcName" placeholder="Amma’s sambar" style="width:62%"></label>
      <label class="tray-label" for="rcText" style="margin-top:6px">Ingredients for the whole pot (raw dal, rice and flour are used)</label>
      <textarea id="rcText" class="plain-ta" rows="4" placeholder="1 cup toor dal, 2 tbsp oil, 2 tomato, 2 drumstick, 1 onion, 2 tbsp grated coconut"></textarea>
      <div class="field-pair">
        <label class="field"><span>Makes servings</span><input type="number" id="rcServ" inputmode="numeric" min="1" step="1" value="4"></label>
        <label class="field"><span>A serving is a</span><select id="rcUnit">${["katori", "bowl", "plate", "cup", "glass", "piece", "serving"].map(u => `<option value="${u}">${A.Parser.unitLabel(u, 1)}</option>`).join("")}</select></label>
      </div>
      <label class="field"><span>Cooked weight, if known (g)</span><input type="number" id="rcCooked" inputmode="numeric" placeholder="optional"></label>
      <div id="rcPrev"></div>
      <label class="check"><input type="checkbox" id="rcMeal" checked> Also add to saved meals</label>
      <div class="sheet-actions"><button class="btn primary" id="rcSave">Save recipe</button></div>`);
    let items = [], tot = null;
    const N = ["kcal", "p", "c", "f", "fb", "b12", "fe", "ca", "vd"];
    const draw = () => {
      const r = A.parseLines(sh.querySelector("#rcText").value, "lunch", true);
      items = r.items;
      const serv = Math.max(1, parseFloat(sh.querySelector("#rcServ").value) || 1);
      tot = { grams: 0, gl: 0 };
      for (const n of N) tot[n] = 0;
      for (const e of items) { tot.grams += e.grams; tot.gl += e.gl || 0; for (const n of N) tot[n] += e[n] || 0; }
      const cooked = parseFloat(sh.querySelector("#rcCooked").value);
      if (cooked > 0) tot.grams = cooked;
      const per = x => x / serv;
      sh.querySelector("#rcPrev").innerHTML = items.length ? `
        <div class="sm-items">${A.itemLines(items)}</div>
        ${r.miss.length ? `<p class="muted small">Not found: ${A.esc(r.miss.join(", "))}. Add them as your own food first, or leave them out.</p>` : ""}
        <div class="rc-card">
          <div class="rc-big"><b>${A.num(per(tot.kcal))}</b><span>kcal a serving</span></div>
          <div class="rc-grid">
            <span>Protein<b>${A.r1(per(tot.p))} g</b></span><span>Carbs<b>${A.r1(per(tot.c))} g</b></span>
            <span>Fat<b>${A.r1(per(tot.f))} g</b></span><span>Fibre<b>${A.r1(per(tot.fb))} g</b></span>
            <span>Iron<b>${A.r1(per(tot.fe))} mg</b></span><span>Calcium<b>${A.num(per(tot.ca))} mg</b></span>
          </div>
          <small class="muted">${A.num(per(tot.grams))} g a serving · whole pot ${A.num(tot.kcal)} kcal</small>
        </div>` : (r.miss.length ? `<p class="muted small">Not found: ${A.esc(r.miss.join(", "))}</p>` : "");
    };
    ["#rcText", "#rcServ", "#rcCooked"].forEach(id => (sh.querySelector(id).oninput = draw));
    sh.querySelector("#rcSave").onclick = () => {
      const name = sh.querySelector("#rcName").value.trim();
      if (!name) return A.toast("Give the recipe a name");
      if (!items.length) return A.toast("Add at least one ingredient");
      const serv = Math.max(1, parseFloat(sh.querySelector("#rcServ").value) || 1);
      const unit = sh.querySelector("#rcUnit").value;
      const g = Math.max(1, A.r1(tot.grams / serv));
      const s = {}; for (const n of N) s[n] = tot[n] / serv;
      // the weighted GI of the carbs, so glycemic load still works for the recipe
      const carbs = items.reduce((a, e) => a + Math.max(0, e.c - (e.fb || 0)), 0);
      const gi = carbs > 0 ? Math.round(items.reduce((a, e) => a + (e.per.gi || 55) * Math.max(0, e.c - (e.fb || 0)), 0) / carbs) : null;
      const food = A.addCustomFood({ name, unit, grams: g, ...s, gi, src: "recipe",
        extra: { recipe: { serv, items: items.map(e => ({ name: e.name, qty: e.qty, unit: e.unit, grams: e.grams })) } } });
      if (sh.querySelector("#rcMeal").checked) {
        const e = A.makeEntry(food, 1, unit, 1, "lunch", "");
        if (A.storeMeal(name, [e]) === false) { A.save(); A.render(); }
      } else { A.save(); A.closeSheet(); A.render(); A.toast(`Saved “${name}”, ${A.num(s.kcal)} kcal a ${A.Parser.unitLabel(unit, 1)}`); }
    };
    draw();
  }

  // ---------- fasting days ----------
  // A fast changes that day's target; vrat foods are suggested instead of grains.
  const LEVEL_SHARE = { water: 0, phal: 0.4, one: 0.6, vrat: 1 };
  function fast(A, opts = {}) {
    const t = A.todayKey();
    const st = { day: opts.day || (A.day >= t ? A.day : t), type: "ekadashi", level: "phal" };
    const base = () => A.goals().kcal;
    const kcalFor = () => Math.round(base() * LEVEL_SHARE[st.level] / 10) * 10;
    const sh = A.openSheet(`${A.head("Fasting day")}
      <p class="muted small" style="margin-top:0">The day gets its own target, and suggestions switch to vrat food.</p>
      <div class="chips" id="fsType">${Object.entries(A.FAST_TYPES).map(([k, v]) => `<button class="chip" data-type="${k}" aria-pressed="${k === st.type}">${v}</button>`).join("")}</div>
      <div class="seg tight" role="radiogroup" id="fsLevel">${Object.entries(A.FAST_LEVELS).map(([k, v]) => `<button role="radio" data-level="${k}" aria-checked="${k === st.level}">${v[0].toUpperCase() + v.slice(1)}</button>`).join("")}</div>
      <div class="field-pair">
        <label class="field"><span>Which day</span><input type="date" id="fsDay" min="${A.shiftKey(t, -7)}" max="${A.shiftKey(t, 60)}" value="${st.day}"></label>
        <label class="field"><span>Target kcal</span><input type="number" id="fsKcal" inputmode="numeric" step="50" value="${kcalFor()}"></label>
      </div>
      <p class="x-note" id="fsNote"></p>
      <div class="sheet-actions">${A.fasts[st.day] ? `<button class="btn danger" id="fsDel">Remove fast</button>` : ""}<button class="btn primary" id="fsSave">Save</button></div>`);
    const note = () => {
      const k = parseFloat(sh.querySelector("#fsKcal").value) || 0;
      sh.querySelector("#fsNote").textContent = st.level === "water"
        ? "Water only: drink plenty, and break the fast gently with fruit or buttermilk. Keep exercise light."
        : k < 1000 ? "A low day is fine now and then. Protein from milk, curd, paneer, makhana and nuts keeps you full."
          : "Vrat food can be heavy (sabudana, fried kuttu). Watch the portions, and pair it with curd or paneer for protein.";
    };
    sh.querySelector("#fsType").onclick = ev => {
      const b = ev.target.closest("[data-type]"); if (!b) return;
      st.type = b.dataset.type;
      sh.querySelectorAll("[data-type]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
    };
    sh.querySelector("#fsLevel").onclick = ev => {
      const b = ev.target.closest("[data-level]"); if (!b) return;
      st.level = b.dataset.level;
      sh.querySelectorAll("[data-level]").forEach(x => x.setAttribute("aria-checked", String(x === b)));
      sh.querySelector("#fsKcal").value = kcalFor(); note();
    };
    sh.querySelector("#fsDay").onchange = ev => { if (ev.target.value) st.day = ev.target.value; };
    sh.querySelector("#fsKcal").oninput = note;
    sh.querySelector("#fsSave").onclick = () => {
      const kcal = Math.max(0, Math.round(parseFloat(sh.querySelector("#fsKcal").value) || 0));
      A.fasts[st.day] = { type: st.type, level: st.level, kcal };
      A.save(st.day); A.closeSheet(); A.render();
      A.toast(`${A.FAST_TYPES[st.type]} on ${A.dayLabel(st.day).toLowerCase()}: ${A.num(kcal)} kcal`);
    };
    const del = sh.querySelector("#fsDel");
    if (del) del.onclick = () => { delete A.fasts[st.day]; A.save(st.day); A.closeSheet(); A.render(); A.toast("Fast removed"); };
    note();
  }

  // ---------- CSV export ----------
  const cell = v => { const s = v == null ? "" : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const rowsToCsv = rows => rows.map(r => r.map(cell).join(",")).join("\r\n");
  function csv(A, kind = "log") {
    const days = Object.keys(A.log).filter(k => A.log[k].length).sort();
    let rows;
    if (kind === "days") {
      rows = [["date", "target_kcal", "kcal", "protein_g", "carbs_g", "fat_g", "fibre_g", "b12_ug", "iron_mg", "calcium_mg", "vitd_ug", "glycemic_load", "weight_kg", "fast"]];
      const all = new Set([...days, ...Object.keys(A.weights)]);
      for (const k of [...all].sort()) {
        const s = A.daySum(k), g = A.goalsFor(k), f = A.fasts[k];
        rows.push([k, g.kcal, s.kcal, A.r1(s.p), A.r1(s.c), A.r1(s.f), A.r1(s.fb), A.r2(s.b12), A.r1(s.fe), Math.round(s.ca), A.r2(s.vd), A.r1(s.gl),
          A.weights[k] ?? "", f ? `${A.FAST_TYPES[f.type]} (${A.FAST_LEVELS[f.level]})` : ""]);
      }
    } else {
      rows = [["date", "time", "meal", "food", "amount", "grams", "kcal", "protein_g", "carbs_g", "fat_g", "fibre_g", "b12_ug", "iron_mg", "calcium_mg", "vitd_ug", "glycemic_load"]];
      for (const k of days) for (const e of A.log[k]) {
        rows.push([k, e.t ? new Date(e.t).toTimeString().slice(0, 5) : "", A.MEAL_NAME[e.meal] || e.meal, e.name, A.amountLabel(e), e.grams, e.kcal, e.p, e.c, e.f, e.fb, e.b12, e.fe, e.ca, e.vd, e.gl]);
      }
    }
    if (rows.length < 2) return A.toast("Nothing logged yet");
    // BOM so Excel and Numbers open the ½ and ’ characters correctly
    return A.shareFile(`thali-${kind === "days" ? "daily-totals" : "food-log"}-${A.todayKey()}.csv`, "\ufeff" + rowsToCsv(rows), "text/csv");
  }

  // ---------- saved copies (automatic backups kept on this phone) ----------
  function backups(A) {
    const sh = A.openSheet(`${A.head("Saved copies")}
      <p class="muted small" style="margin-top:0">Automatic copies of all your data, kept on this phone. Share one to Files or iCloud Drive to keep it safe off the phone.</p>
      <div id="bkList"><p class="muted">Loading…</p></div>
      <div class="sheet-actions"><button class="btn" id="bkNow">Make a copy now</button></div>`);
    const fmtSize = n => (n > 1e6 ? (n / 1e6).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1e3)) + " KB");
    let list = [];
    const draw = async () => {
      const box = sh.querySelector("#bkList");
      try { list = await A.listBackups(); } catch { box.innerHTML = `<p class="muted">This browser can’t keep automatic copies (private browsing?). Use “Share backup file” instead.</p>`; return; }
      box.innerHTML = list.length ? list.map(b => `<div class="bk-row">
          <div><b>${new Date(b.id).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</b>
          <small>${b.entries} items · ${fmtSize(b.size)}${b.reason !== "auto" ? ` · ${A.esc(b.reason)}` : ""}</small></div>
          <button class="link-btn" data-share="${b.id}">Share</button><button class="link-btn dim" data-restore="${b.id}">Restore</button>
        </div>`).join("") : `<p class="muted">No copies yet. The first one is made automatically, or tap below.</p>`;
    };
    sh.querySelector("#bkList").onclick = async ev => {
      const s = ev.target.closest("[data-share]"), r = ev.target.closest("[data-restore]");
      const b = list.find(x => x.id === +(s || r)?.dataset[s ? "share" : "restore"]);
      if (!b) return;
      if (s) return A.shareFile(`thali-backup-${A.keyOf(new Date(b.id))}.json`, b.json, "application/json");
      if (!confirm(`Replace everything on this phone with the copy from ${new Date(b.id).toLocaleString()}? Your current data is saved as a copy first.`)) return;
      try {
        await A.saveBackup("before restore");
        A.loadSnapshot(JSON.parse(b.json));
        A.closeSheet(); A.toast("Copy restored");
      } catch { A.toast("That copy couldn’t be read"); }
    };
    sh.querySelector("#bkNow").onclick = async () => {
      try { await A.saveBackup("manual"); A.toast("Copy saved"); draw(); A.render(); } catch { A.toast("Couldn’t save a copy here"); }
    };
    draw();
  }

  // ---------- calendar reminders (.ics with alerts: works even when Thali is closed) ----------
  function ics(A) {
    const r = A.rem();
    const t = A.parseKey(A.shiftKey(A.todayKey(), 1));
    const ymd = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
    const hm = s => s.replace(":", "") + "00";
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
    const ev = (uid, title, start, rule, desc) => [
      "BEGIN:VEVENT", `UID:${uid}@thali.local`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, "DURATION:PT5M", `RRULE:${rule}`,
      `SUMMARY:${title}`, `DESCRIPTION:${desc}`, "TRANSP:TRANSPARENT",
      "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${title}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT"];
    let lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Thali//Reminders//EN", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Thali"];
    for (const m of ["breakfast", "lunch", "dinner"]) {
      lines = lines.concat(ev(`thali-${m}`, `Log ${A.MEAL_NAME[m].toLowerCase()} in Thali`, `${ymd(t)}T${hm(r[m])}`, "FREQ=DAILY", "Open Thali and add what you ate."));
    }
    if (r.weigh >= 0) {
      const d = new Date(t); while (d.getDay() !== +r.weigh) d.setDate(d.getDate() + 1);
      const day = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"][+r.weigh];
      lines = lines.concat(ev("thali-weigh", "Weigh-in for Thali", `${ymd(d)}T073000`, `FREQ=WEEKLY;BYDAY=${day}`, "Before breakfast, after the bathroom. Log it in Progress."));
    }
    lines.push("END:VCALENDAR");
    A.toast("Open the file and tap Add All to put the reminders in Calendar");
    return A.shareFile("thali-reminders.ics", lines.join("\r\n") + "\r\n", "text/calendar");
  }

  // ---------- barcode scanner ----------
  // The camera reads EAN-13 / UPC-A codes on the phone itself: the browser's BarcodeDetector when there is one,
  // otherwise the small decoder below. Only the product lookup uses the internet (Open Food Facts), and a product
  // is remembered after the first scan, so scanning it again works offline.
  const LW = ["3211", "2221", "2122", "1411", "1132", "1231", "1114", "1312", "1213", "3112"].map(x => [...x].map(Number));
  const GW = LW.map(w => [...w].reverse());
  const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
  function digitOf(runs, table) {
    const sum = runs[0] + runs[1] + runs[2] + runs[3];
    const w = runs.map(x => x * 7 / sum);
    let best = -1, err = 9;
    table.forEach((p, d) => { const e = Math.abs(w[0] - p[0]) + Math.abs(w[1] - p[1]) + Math.abs(w[2] - p[2]) + Math.abs(w[3] - p[3]); if (e < err) { err = e; best = d; } });
    return err < 1.8 ? { d: best, err } : null;
  }
  const checksumOk = c => {
    let s = 0;
    for (let i = 0; i < 12; i++) s += +c[i] * (i % 2 ? 3 : 1);
    return (10 - s % 10) % 10 === +c[12];
  };
  // one row of grey values -> a 13-digit code, or null
  function decodeRow(g) {
    const n = g.length;
    if (n < 95) return null;
    // threshold halfway between the local darkest and lightest, so shadows and glare across the pack don't matter;
    // flat areas (the white quiet zone) count as light
    const win = Math.max(8, n >> 4);
    let lo = 255, hi = 0;
    for (let i = 0; i < n; i++) { if (g[i] < lo) lo = g[i]; if (g[i] > hi) hi = g[i]; }
    if (hi - lo < 40) return null;
    const minC = (hi - lo) * 0.35;
    const d = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      let mn = 255, mx = 0;
      for (let k = Math.max(0, i - win), e = Math.min(n, i + win + 1); k < e; k++) { const v = g[k]; if (v < mn) mn = v; if (v > mx) mx = v; }
      d[i] = mx - mn < minC ? 1 : g[i] - (mn + mx) / 2;
    }
    const runs = [], col = [];
    let cur = d[0] < 0 ? 1 : 0, edge = 0;
    for (let i = 1; i < n; i++) {
      const c = d[i] < 0 ? 1 : 0;
      if (c !== cur) {
        const x = i - 1 + d[i - 1] / (d[i - 1] - d[i]);                  // where the brightness crosses the threshold
        runs.push(x - edge); col.push(cur); edge = x; cur = c;
      }
    }
    runs.push(n - edge); col.push(cur);
    for (const dir of [1, -1]) {
      const R = dir === 1 ? runs : [...runs].reverse(), C = dir === 1 ? col : [...col].reverse();
      for (let i = 1; i + 59 <= R.length; i++) {
        if (!C[i]) continue;
        let tot = 0;
        for (let k = 0; k < 59; k++) tot += R[i + k];
        const u = tot / 95;
        if (R[i - 1] < u * 2.5) continue;                                   // quiet zone before the code
        const g1 = [R[i], R[i + 1], R[i + 2]];
        if (g1.some(x => x < u * 0.4 || x > u * 1.9)) continue;               // start guard 1-1-1
        let code = "", par = "", ok = true;
        for (let d = 0; d < 6 && ok; d++) {
          const rr = R.slice(i + 3 + 4 * d, i + 7 + 4 * d);
          const l = digitOf(rr, LW), gg = digitOf(rr, GW);
          const pick = l && (!gg || l.err <= gg.err) ? (par += "L", l) : gg ? (par += "G", gg) : null;
          if (!pick) ok = false; else code += pick.d;
        }
        if (!ok) continue;
        const mid = R.slice(i + 27, i + 32);
        if (mid.some(x => x < u * 0.4 || x > u * 1.9)) continue;
        for (let d = 0; d < 6 && ok; d++) {
          const r = digitOf(R.slice(i + 32 + 4 * d, i + 36 + 4 * d), LW);
          if (!r) ok = false; else code += r.d;
        }
        if (!ok) continue;
        const first = PARITY.indexOf(par);
        if (first < 0) continue;
        const full = first + code;
        if (checksumOk(full)) return full;
      }
    }
    return null;
  }

  function scan(A) {
    const sh = A.openSheet(`${A.head("Scan a barcode")}
      <div class="scan-box"><video id="scVideo" playsinline muted></video><div class="scan-aim"></div><p id="scMsg">Starting the camera…</p></div>
      <form id="scForm" class="qty-row" style="margin-top:12px"><input type="text" id="scCode" inputmode="numeric" pattern="[0-9]*" placeholder="Or type the number under the bars"><button class="btn primary" style="flex:0 0 auto">Look up</button></form>
      <div id="scRes"></div>`);
    const video = sh.querySelector("#scVideo"), msg = sh.querySelector("#scMsg"), res = sh.querySelector("#scRes");
    let stream = null, raf = 0, busy = false, last = "", seen = 0, stopped = false;
    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { willReadFrequently: true });
    const stop = () => { stopped = true; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; };
    const detector = "BarcodeDetector" in window ? (() => { try { return new window.BarcodeDetector({ formats: ["ean_13", "upc_a", "ean_8"] }); } catch { return null; } })() : null;
    let lastT = 0;
    const tick = async t => {
      if (stopped) return;
      if (!video.isConnected) return stop();                            // sheet closed
      raf = requestAnimationFrame(tick);
      if (busy || t - lastT < 120 || video.readyState < 2) return;       // about 8 frames a second is plenty
      lastT = t; busy = true;
      try {
        let code = null;
        if (detector) {
          const found = await detector.detect(video);
          code = found[0] && found[0].rawValue;
        } else {
          const vw = video.videoWidth, vh = video.videoHeight;
          const w = Math.min(720, vw), h = Math.round(vh * w / vw);
          canvas.width = w; canvas.height = h;
          ctx.drawImage(video, 0, 0, w, h);
          for (const f of [0.5, 0.44, 0.56, 0.38, 0.62]) {
            const row = ctx.getImageData(0, Math.round(h * f), w, 1).data;
            const g = new Uint8Array(w);
            for (let x = 0; x < w; x++) g[x] = (row[x * 4] * 77 + row[x * 4 + 1] * 150 + row[x * 4 + 2] * 29) >> 8;
            code = decodeRow(g);
            if (code) break;
          }
        }
        // two matching reads in a row before trusting it
        if (code) { if (code === last) seen++; else { last = code; seen = 1; } }
        if (code && (seen >= 2 || detector)) { stop(); if (navigator.vibrate) navigator.vibrate(30); lookup(code); }
      } catch {}
      busy = false;
    };
    const start = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { msg.textContent = "No camera here. Type the number instead."; return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stopped || !video.isConnected) return stop();
        video.srcObject = stream;
        await video.play();
        msg.textContent = "Hold the barcode inside the frame";
        raf = requestAnimationFrame(tick);
      } catch (e) {
        msg.textContent = e && e.name === "NotAllowedError" ? "Camera access is off. Allow it in Settings, or type the number." : "Couldn’t start the camera. Type the number instead.";
      }
    };
    const lookup = async code => {
      code = String(code).replace(/\D/g, "");
      sh.querySelector("#scCode").value = code;
      if (code.length === 12) code = "0" + code;                          // UPC-A
      if (code.length !== 13 && code.length !== 8) { res.innerHTML = `<p class="x-flag warn">A barcode number has 8, 12 or 13 digits.</p>`; return; }
      const known = A.foods.find(f => f.barcode === code);
      if (known) return pickAmount(known);
      if (!navigator.onLine) {
        res.innerHTML = `<p class="x-flag warn">You’re offline. Products you’ve scanned before work offline, but ${code} is new. Try again when you’re online, or enter the calories from the pack.</p>
          <div class="sheet-actions"><button class="btn" data-sc="manual">Enter calories</button><button class="btn primary" data-sc="retry">Try again</button></div>`;
        return wire(code);
      }
      res.innerHTML = `<p class="muted">Looking up ${code}…</p>`;
      try {
        const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 9000);
        const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,brands,nutriments,serving_quantity,serving_size,ingredients_analysis_tags,categories`, { signal: ctl.signal });
        clearTimeout(timer);
        const data = r.ok || r.status === 404 ? await r.json() : null;
        const p = data && data.product;
        if (!p || data.status === 0 || !p.product_name) {
          res.innerHTML = `<p class="x-flag warn">${code} isn’t in Open Food Facts yet. Enter the calories from the pack and Thali will remember them.</p>
            <div class="sheet-actions"><button class="btn primary" data-sc="manual">Enter calories</button></div>`;
          return wire(code);
        }
        if (!A.isVegProduct(p)) { res.innerHTML = `<p class="x-flag warn">${A.esc(p.product_name)} isn’t vegetarian, so Thali won’t add it.</p>`; return; }
        if (!p.nutriments || p.nutriments["energy-kcal_100g"] == null) {
          res.innerHTML = `<p class="x-flag warn">Found ${A.esc(p.product_name)}, but without calories. Enter them from the pack.</p>
            <div class="sheet-actions"><button class="btn primary" data-sc="manual">Enter calories</button></div>`;
          return wire(code, p.product_name);
        }
        const food = A.offFood(p, "", { barcode: code });
        A.save();
        pickAmount(food);
      } catch {
        res.innerHTML = `<p class="x-flag warn">Couldn’t reach the online database. Check the connection and try again, or enter the calories from the pack.</p>
          <div class="sheet-actions"><button class="btn" data-sc="manual">Enter calories</button><button class="btn primary" data-sc="retry">Try again</button></div>`;
        wire(code);
      }
    };
    const wire = (code, name = "") => {
      res.onclick = ev => {
        const b = ev.target.closest("[data-sc]"); if (!b) return;
        if (b.dataset.sc === "retry") lookup(code);
        if (b.dataset.sc === "manual") { stop(); A.manualSheet({ name, meal: A.meal }); }
      };
    };
    const pickAmount = food => {
      stop();
      A.amountSheet({
        title: food.name, food, qty: 1, unit: food.d, meal: A.meal,
        onSave: ({ food: f, qty, unit, size, meal, t }) => {
          A.entriesOf(A.day).push(A.makeEntry(f, qty, unit, size, meal, "", t));
          A.save(); A.render(); A.toast(`Added ${f.name}`);
        }
      });
    };
    sh.querySelector("#scForm").onsubmit = ev => { ev.preventDefault(); const c = sh.querySelector("#scCode").value; if (c.trim()) lookup(c); };
    start();
  }

  return { bank, plan: planMeal, recipe, fast, csv, backups, ics, scan, _rowsToCsv: rowsToCsv, _decodeRow: decodeRow };
})();
