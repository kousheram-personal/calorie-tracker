// Insights screen. Loaded only when the Insights tab is first opened.
// Everything here is plain arithmetic and fixed rules on your own logs: no AI, no network.
window.Thali_insights = (() => {
  "use strict";
  const st = { week: null, month: null, top: "kcal", memo: new Map() };
  const dow = k => (new Date(k + "T12:00").getDay() + 6) % 7;    // 0 = Monday
  const within = (kcal, goal) => kcal >= goal * 0.8 && kcal <= goal * 1.05;

  // results are cached by data version, so re-opening the tab doesn't recompute anything
  function cached(A, key, fn) {
    const k = `${key}|${A.verAll}|${A.todayKey()}`;
    if (!st.memo.has(k)) { st.memo.set(k, fn()); if (st.memo.size > 60) st.memo.delete(st.memo.keys().next().value); }
    return st.memo.get(k);
  }
  const navBtn = (attr, val, label, dir, disabled) =>
    `<button class="nav-btn light" ${attr}="${val}" aria-label="${label}" ${disabled ? "disabled" : ""}><svg viewBox="0 0 24 24"><path d="${dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}"/></svg></button>`;

  // ---------- weekly report ----------
  function weekReport(A, start) {
    const w = A.weekSum(start);
    const n = w.n, done = w.done;
    const today = A.todayKey();
    const elapsed = w.days.filter(d => d.k < today).length;
    if (!n) return { n, elapsed };
    const gs = done.map(d => A.goalsFor(d.k));
    const avgK = w.tot.kcal / n, avgT = gs.reduce((a, g) => a + g.kcal, 0) / n;
    const pHit = done.filter((d, i) => d.p >= gs[i].p).length;
    const pMin = done.filter((d, i) => d.p >= gs[i].pMin).length;
    const fbMin = done.filter((d, i) => d.fb >= gs[i].fbMin).length;
    let big = null;
    for (const d of done) for (const [m, v] of Object.entries(d.m)) if (!big || v.kcal > big.kcal) big = { k: d.k, meal: m, kcal: v.kcal };
    if (big) big.items = (A.log[big.k] || []).filter(e => e.meal === big.meal).sort((a, b) => b.kcal - a.kcal).slice(0, 3).map(e => e.name);
    const wd = done.filter(d => dow(d.k) < 5), we = done.filter(d => dow(d.k) >= 5);
    const avg = list => list.reduce((a, d) => a + d.kcal, 0) / list.length;
    const split = wd.length && we.length ? { wd: avg(wd), we: avg(we), diff: avg(we) - avg(wd) } : null;
    // inputs for the tip rules
    const late = done.reduce((a, d) => a + Object.entries(d.h).filter(([h]) => +h >= 21.5).reduce((x, [, v]) => x + v, 0), 0) / Math.max(1, w.tot.kcal);
    const lopsided = done.filter(d => d.p >= 30 && Math.max(...Object.values(d.m).map(m => m.p)) / d.p > 0.5).length;
    const highGl = done.reduce((a, d) => a + Object.values(d.m).filter(m => A.Nutr.mealGlLevel(m.gl) === "high").length, 0);
    const mt = A.microTargets();
    const supp = A.settings.supp || {};
    const b12Low = !supp.b12 && w.tot.b12 / n < mt.b12.min;
    const half = Math.ceil(n / 2);
    // first matching rule wins: the order is the priority
    const rules = [
      ["logging", elapsed - n >= 3, `You logged ${n} of the ${elapsed} days so far.`],
      ["protein", pHit < half, `Protein target hit on ${pHit} of ${n} days.`],
      ["fibre", fbMin < half, `Fibre minimum reached on ${fbMin} of ${n} days.`],
      ["weekend", split && split.diff > 300, split ? `Weekend days averaged ${A.num(split.diff)} kcal more than weekdays.` : ""],
      ["late", late > 0.2, `${Math.round(late * 100)}% of your calories came after 9:30 pm.`],
      ["over", avgK > avgT * 1.1, `Average ${A.num(avgK)} kcal against a ${A.num(avgT)} target.`],
      ["under", avgK < avgT * 0.75, `Average ${A.num(avgK)} kcal, well under the ${A.num(avgT)} target.`],
      ["b12", b12Low, `B12 averaged ${A.r1(w.tot.b12 / n)} µg a day; the minimum is ${mt.b12.min} µg.`],
      ["lopsided", lopsided >= half, `On ${lopsided} days, one meal held over half the protein.`],
      ["gl", highGl >= 3, `${highGl} meals had a high glycemic load.`],
      ["steady", true, `Calories, protein and fibre all on track.`]
    ];
    const [tipId, , why] = rules.find(r => r[1]);
    return { n, elapsed, avgK, avgT, pHit, pMin, fbMin, big, split, tip: { id: tipId, text: A.Nutr.TIPS[tipId], why }, gs, done };
  }

  function renderReport(A, r) {
    if (!r.n) return `<p class="muted">${r.elapsed ? "No complete days logged this week." : "The report starts once the first day of the week is complete."}</p>`;
    const pct = Math.min(1.25, r.avgK / r.avgT);
    const dots = r.done.map((d, i) => `<i class="dot ${A.lvl(d.p, r.gs[i].pMin, r.gs[i].p)}" title="${A.dayLabel(d.k)}: ${Math.round(d.p)} g"></i>`).join("");
    const big = r.big ? `<div class="rp-row"><span>Biggest meal</span><b>${A.num(r.big.kcal)}<small> kcal</small></b>
        <small>${A.esc(A.dayLabel(r.big.k))}, ${A.MEAL_NAME[r.big.meal].toLowerCase()}: ${A.esc(r.big.items.join(", "))}</small></div>` : "";
    const split = r.split ? (() => {
      const mx = Math.max(r.split.wd, r.split.we);
      return `<div class="rp-row"><span>Weekdays and weekend</span><b>${r.split.diff >= 0 ? "+" : "−"}${A.num(Math.abs(r.split.diff))}<small> kcal on weekend days</small></b>
        <div class="pair-bars"><div><i style="transform:scaleX(${r.split.wd / mx})"></i><span>Mon–Fri ${A.num(r.split.wd)}</span></div>
        <div><i class="we" style="transform:scaleX(${r.split.we / mx})"></i><span>Sat–Sun ${A.num(r.split.we)}</span></div></div></div>`;
    })() : `<div class="rp-row"><span>Weekdays and weekend</span><b>–</b><small>Needs at least one logged weekday and one weekend day.</small></div>`;
    return `<div class="rp-hero">
        <div><span>Average a day</span><b>${A.num(r.avgK)}</b><small>target ${A.num(r.avgT)} · ${r.n} full day${r.n > 1 ? "s" : ""}</small></div>
        <div class="bullet" aria-hidden="true"><i class="${r.avgK > r.avgT * 1.05 ? "over" : ""}" style="transform:scaleX(${pct / 1.25})"></i><span class="tgt" style="left:${100 / 1.25}%"></span></div>
      </div>
      <div class="rp-row"><span>Protein target</span><b>${r.pHit}<small> of ${r.n} days</small></b><div class="rp-dots">${dots}</div>
        <small>Minimum reached on ${r.pMin} of ${r.n} days.</small></div>
      ${big}${split}
      <div class="tip"><span class="tip-k">This week’s tip</span><p>${A.esc(r.tip.text)}</p><small>Why: ${A.esc(r.tip.why)}</small></div>`;
  }

  // ---------- consistency score and streaks ----------
  function scoreFor(A, start) {
    const w = A.weekSum(start), today = A.todayKey();
    const elapsed = w.days.filter(d => d.k < today).length;
    if (!elapsed) return null;
    const n = w.n, done = w.done, gs = done.map(d => A.goalsFor(d.k));
    const frac = (f) => (n ? done.filter((d, i) => f(d, gs[i])).length / n : 0);
    const end = A.shiftKey(start, 6);
    const weighed = Object.keys(A.weights).some(k => k >= start && k <= end);
    const parts = [
      ["Logged", 30, Math.min(1, n / elapsed), `${n} of ${elapsed} days`],
      ["Calories on target", 30, frac((d, g) => within(d.kcal, g.kcal)), `${Math.round(frac((d, g) => within(d.kcal, g.kcal)) * n)} days within 80 to 105%`],
      ["Protein", 20, (frac((d, g) => d.p >= g.pMin) + frac((d, g) => d.p >= g.p)) / 2, `minimum on ${Math.round(frac((d, g) => d.p >= g.pMin) * n)}, target on ${Math.round(frac((d, g) => d.p >= g.p) * n)}`],
      ["Fibre", 10, frac((d, g) => d.fb >= g.fbMin), `minimum on ${Math.round(frac((d, g) => d.fb >= g.fbMin) * n)} days`],
      ["Weigh-in", 10, weighed ? 1 : 0, weighed ? "done" : "not this week"]
    ];
    return { score: Math.round(parts.reduce((a, [, w2, f]) => a + w2 * f, 0)), parts };
  }
  function streaks(A) {
    const t = A.todayKey();
    let log = 0;
    let k = A.daySum(t).n ? t : A.shiftKey(t, -1);
    while (A.daySum(k).n) { log++; k = A.shiftKey(k, -1); }
    let tgt = 0;
    k = A.shiftKey(t, -1);
    for (;;) { const s = A.daySum(k); if (!s.n || !within(s.kcal, A.goalsFor(k).kcal)) break; tgt++; k = A.shiftKey(k, -1); }
    let best = 0, run = 0;
    for (let i = 365; i >= 0; i--) { if (A.daySum(A.shiftKey(t, -i)).n) { run++; best = Math.max(best, run); } else run = 0; }
    return { log, tgt, best };
  }
  function renderScore(A, sc, sk) {
    const R = 34, C = 2 * Math.PI * R;
    const ring = sc ? `<svg class="score-ring" viewBox="0 0 84 84" aria-hidden="true"><circle cx="42" cy="42" r="${R}" class="tr"/><circle cx="42" cy="42" r="${R}" class="fg"
        stroke-dasharray="${C * sc.score / 100} ${C}" transform="rotate(-90 42 42)"/></svg>` : "";
    return `<div class="score">
      <div class="score-main">${ring}<div class="score-num"><b>${sc ? sc.score : "–"}</b><small>week score</small></div></div>
      <div class="streaks">
        <div><b>${sk.log}</b><span>day${sk.log === 1 ? "" : "s"} logged in a row</span></div>
        <div><b>${sk.tgt}</b><span>day${sk.tgt === 1 ? "" : "s"} on target in a row</span></div>
        <div><b>${sk.best}</b><span>longest logging run</span></div>
      </div></div>
      ${sc ? `<div class="score-parts">${sc.parts.map(([l, w, f, note]) => `<div class="sp"><span>${l}<small>${note}</small></span><div class="sp-bar"><i style="transform:scaleX(${f})"></i></div><b>${Math.round(w * f)}<small>/${w}</small></b></div>`).join("")}</div>` : ""}`;
  }

  // ---------- calendar heatmap ----------
  function heatClass(s, goal) {
    if (!s.n) return "none";
    const r = s.kcal / goal;
    return r < 0.8 ? "under" : r <= 1.05 ? "near" : r <= 1.25 ? "over" : "far";
  }
  function renderMonth(A, ym) {
    const [y, m] = ym.split("-").map(Number);
    const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate();
    const lead = (first.getDay() + 6) % 7, t = A.todayKey();
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push(`<span class="hm-blank"></span>`);
    for (let d = 1; d <= daysIn; d++) {
      const k = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const s = A.daySum(k), cls = k > t ? "future" : heatClass(s, A.goalsFor(k).kcal);
      cells.push(`<button class="hm ${cls} ${k === t ? "today" : ""}" data-hd="${k}" ${k > t ? "disabled" : ""} aria-label="${A.dayLabel(k)}${s.n ? `: ${A.num(s.kcal)} kcal` : ""}">${d}</button>`);
    }
    const label = first.toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const thisMonth = ym >= t.slice(0, 7);
    return `<div class="week-head">${navBtn("data-mo", -1, "Previous month", -1)}<h2>${label}</h2>${navBtn("data-mo", 1, "Next month", 1, thisMonth)}</div>
      <div class="hm-grid">${["M", "T", "W", "T", "F", "S", "S"].map(x => `<span class="hm-dow">${x}</span>`).join("")}${cells.join("")}</div>
      <p class="hm-key"><i class="hm under"></i>under 80% <i class="hm near"></i>on target <i class="hm over"></i>up to 25% over <i class="hm far"></i>more</p>`;
  }
  function daySheet(A, k) {
    const s = A.daySum(k), g = A.goalsFor(k);
    const list = A.log[k] || [];
    const sh = A.openSheet(`${A.head(A.dayLabel(k))}
      <div class="preview"><span>target ${A.num(g.kcal)} · protein ${Math.round(s.p)} g · fibre ${Math.round(s.fb)} g</span><b>${A.num(s.kcal)} kcal</b></div>
      ${s.n ? A.MEALS.filter(([m]) => s.m[m]).map(([m, l]) => `<div class="sm-item"><span>${l}<small>${A.esc(list.filter(e => e.meal === m).map(e => e.name).join(", "))}</small></span><b>${A.num(s.m[m].kcal)}</b></div>`).join("") : `<p class="muted">Nothing logged that day.</p>`}
      <div class="sheet-actions"><button class="btn primary" id="hdOpen">Open this day</button></div>`);
    sh.querySelector("#hdOpen").onclick = () => { A.closeSheet(); A.goDay(k); };
  }

  // ---------- top foods (30 days) ----------
  function topFoods(A) {
    const t = A.todayKey(), agg = new Map();
    let tot = { kcal: 0, p: 0, fb: 0 }, days = 0;
    for (let i = 0; i < 30; i++) {
      const k = A.shiftKey(t, -i), list = A.log[k] || [];
      if (list.length) days++;
      for (const e of list) {
        const a = agg.get(e.name) || { name: e.name, kcal: 0, p: 0, fb: 0, n: 0 };
        a.kcal += e.kcal; a.p += e.p; a.fb += e.fb || 0; a.n++;
        agg.set(e.name, a);
        tot.kcal += e.kcal; tot.p += e.p; tot.fb += e.fb || 0;
      }
    }
    return { list: [...agg.values()], tot, days };
  }
  function renderTop(A, tf) {
    if (!tf.days) return `<p class="muted">Foods you log will be ranked here.</p>`;
    const key = st.top, unit = key === "kcal" ? "kcal" : "g";
    const top = [...tf.list].sort((a, b) => b[key] - a[key]).slice(0, 6);
    const share = top.reduce((a, f) => a + f[key], 0) / Math.max(1, tf.tot[key]);
    const max = top[0] ? top[0][key] : 1;
    return `<div class="seg" role="radiogroup">${[["kcal", "Calories"], ["p", "Protein"], ["fb", "Fibre"]].map(([k, l]) => `<button role="radio" data-top="${k}" aria-checked="${k === key}">${l}</button>`).join("")}</div>
      <p class="muted small">Over ${tf.days} logged days, these ${top.length} foods gave <b>${Math.round(share * 100)}%</b> of your ${key === "kcal" ? "calories" : key === "p" ? "protein" : "fibre"}.</p>
      ${top.map(f => `<div class="tf-row"><span>${A.esc(f.name)}<small>${f.n} time${f.n === 1 ? "" : "s"}</small></span>
        <div class="tf-bar"><i style="transform:scaleX(${f[key] / max})"></i></div><b>${A.num(f[key])}<small> ${unit}</small></b></div>`).join("")}`;
  }

  // ---------- meal timing (14 days) ----------
  function timing(A) {
    const t = A.todayKey(), hist = new Array(24).fill(0);
    let days = 0, firsts = [], lasts = [], lateDays = 0, gapDays = 0, lateK = 0, totK = 0;
    const win = A.settings.ifWin && A.settings.ifWin.on ? A.settings.ifWin : null;
    let outside = 0;
    for (let i = 1; i <= 14; i++) {
      const k = A.shiftKey(t, -i), list = A.log[k] || [];
      if (!list.length) continue;
      days++;
      const times = list.map(e => ({ h: A.hourOf(e, k), kcal: e.kcal })).sort((a, b) => a.h - b.h);
      for (const x of times) {
        hist[Math.min(23, Math.floor(x.h))] += x.kcal;
        totK += x.kcal;
        if (x.h >= 21.5) lateK += x.kcal;
        if (win) { const [a, b] = [win.start, win.end].map(s => { const [h, m] = s.split(":").map(Number); return h + m / 60; }); if (x.h < a || x.h > b) outside++; }
      }
      firsts.push(times[0].h); lasts.push(times[times.length - 1].h);
      if (times.filter(x => x.h >= 21.5).reduce((a, x) => a + x.kcal, 0) >= 300) lateDays++;
      // distinct eating moments (30 min apart) during the day; a gap over 6 h between them is long
      const moments = times.map(x => x.h).filter((h, j, arr) => j === 0 || h - arr[j - 1] > 0.5).filter(h => h >= 7 && h <= 21.5);
      for (let j = 1; j < moments.length; j++) if (moments[j] - moments[j - 1] > 6) { gapDays++; break; }
    }
    const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
    return { days, hist: hist.map(v => v / Math.max(1, days)), first: days ? avg(firsts) : 0, last: days ? avg(lasts) : 0, lateDays, gapDays, lateShare: lateK / Math.max(1, totK), outside, win };
  }
  const clock = h => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); const d = new Date(2000, 0, 1, hh, mm); return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }); };
  function renderTiming(A, tm) {
    if (tm.days < 3) return `<p class="muted">Needs 3 logged days. Times come from when you log, or the time you set on an item.</p>`;
    const W = 320, H = 96, max = Math.max(...tm.hist, 1), bw = W / 24;
    let svg = `<svg viewBox="0 0 ${W} ${H + 16}" role="img" aria-label="Average calories by hour of day">`;
    svg += `<rect class="late" x="${21.5 * bw}" y="0" width="${W - 21.5 * bw}" height="${H}"/>`;
    if (tm.win) { const p = s => { const [h, m] = s.split(":").map(Number); return (h + m / 60) * bw; }; svg += `<rect class="ifwin" x="${p(tm.win.start)}" y="${H - 3}" width="${p(tm.win.end) - p(tm.win.start)}" height="3"/>`; }
    tm.hist.forEach((v, h) => { if (v > 0) svg += `<rect class="bar" x="${h * bw + 1}" y="${H - v / max * (H - 6)}" width="${bw - 2}" height="${v / max * (H - 6)}" rx="1.5"><title>${clock(h)}: ${A.num(v)} kcal a day</title></rect>`; });
    [6, 9, 12, 15, 18, 21].forEach(h => { svg += `<text x="${h * bw}" y="${H + 12}" text-anchor="middle">${h > 12 ? h - 12 : h}${h >= 12 ? "pm" : "am"}</text>`; });
    svg += `</svg>`;
    const flags = [];
    if (tm.lateDays >= 3 || tm.lateShare > 0.2) flags.push(`<p class="x-flag warn">Late eating: 300 kcal or more after 9:30 pm on ${tm.lateDays} of ${tm.days} days (${Math.round(tm.lateShare * 100)}% of calories). Late, heavy dinners can disturb sleep.</p>`);
    if (tm.gapDays >= 3) flags.push(`<p class="x-flag warn">Long gaps: more than 6 hours between meals on ${tm.gapDays} days. Long gaps often end in a big, fast meal; a planned snack helps.</p>`);
    if (tm.win && tm.outside) flags.push(`<p class="x-flag warn">${tm.outside} item${tm.outside === 1 ? "" : "s"} eaten outside your ${tm.win.start}–${tm.win.end} eating window.</p>`);
    if (!flags.length) flags.push(`<p class="x-flag good">Regular timing: no late-night eating or long gaps stood out.</p>`);
    return `<div class="chart timing">${svg}</div>
      <div class="stats"><div><b>${clock(tm.first)}</b><span>first bite, on average</span></div><div><b>${clock(tm.last)}</b><span>last bite</span></div><div><b>${A.r1(tm.last - tm.first)} h</b><span>eating window</span></div></div>
      ${flags.join("")}`;
  }

  // ---------- vitamins & minerals (7 days) ----------
  function microWeek(A) {
    const t = A.todayKey(), mt = A.microTargets(), days = [];
    for (let i = 1; i <= 7; i++) { const s = A.daySum(A.shiftKey(t, -i)); if (s.n) days.push(s); }
    return Object.entries(mt).map(([k, tg]) => ({ k, ...tg, avg: days.length ? days.reduce((a, s) => a + s[k], 0) / days.length : 0, low: days.filter(s => s[k] < tg.min).length, n: days.length }));
  }
  function renderMicro(A, rows) {
    if (!rows[0].n) return `<p class="muted">Needs at least one complete day.</p>`;
    const supp = A.settings.supp || {};
    return rows.map(r => {
      const top = Math.max(r.target, r.avg, 0.001);
      const stt = supp[r.k] ? "supp" : r.avg >= r.target ? "hit" : r.avg >= r.min ? "min" : "low";
      return `<div class="mrow ${stt}"><span>${r.name}${supp[r.k] ? `<em>+ supplement</em>` : ""}<small>under the minimum on ${r.low} of ${r.n} days</small></span>
        <b>${r.avg.toFixed(r.dp)}<small> / ${r.target} ${r.unit}</small></b>
        <div class="nb-track"><i class="fill" style="transform:scaleX(${Math.min(1, r.avg / top)})"></i><i class="min" style="left:${r.min / top * 100}%"></i></div></div>`;
    }).join("") + `<p class="x-note">Daily averages over the last 7 logged days. ${A.esc(A.Nutr.MICRO_SOURCES.b12)}</p>`;
  }

  // ---------- screen ----------
  function render(A, el) {
    const t = A.todayKey();
    st.week ||= A.mondayOf(t);
    st.month ||= t.slice(0, 7);
    const thisWeek = st.week === A.mondayOf(t);
    const sc = cached(A, "score" + st.week, () => scoreFor(A, st.week));
    const sk = cached(A, "streaks", () => streaks(A));
    const rep = cached(A, "rep" + st.week, () => weekReport(A, st.week));
    const tf = cached(A, "top", () => topFoods(A));
    const tm = cached(A, "timing" + JSON.stringify(A.settings.ifWin || {}), () => timing(A));
    const mw = cached(A, "micro" + JSON.stringify(A.settings.supp || {}), () => microWeek(A));
    el.innerHTML = `
      <div class="week-head ins-week">${navBtn("data-wk", -7, "Previous week", -1)}<h2>${thisWeek ? "This week, " : ""}${A.rangeLabel(st.week)}</h2>${navBtn("data-wk", 7, "Next week", 1, thisWeek)}</div>
      ${renderScore(A, sc, sk)}
      <h2 class="section">Weekly report</h2><section class="report">${renderReport(A, rep)}</section>
      <h2 class="section">Calendar</h2><section class="heat">${cached(A, "month" + st.month, () => renderMonth(A, st.month))}</section>
      <h2 class="section">Top foods, last 30 days</h2><section class="topf">${renderTop(A, tf)}</section>
      <h2 class="section">Meal timing, last 14 days</h2><section>${renderTiming(A, tm)}</section>
      <h2 class="section">Vitamins and minerals, last 7 days</h2><section class="micro">${renderMicro(A, mw)}</section>`;
    el.onclick = ev => {
      const b = ev.target.closest("button");
      if (!b || b.disabled) return;
      if (b.dataset.wk) { st.week = A.shiftKey(st.week, +b.dataset.wk); render(A, el); }
      else if (b.dataset.mo) {
        const [y, m] = st.month.split("-").map(Number), d = new Date(y, m - 1 + +b.dataset.mo, 1);
        st.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        render(A, el);
      } else if (b.dataset.hd) daySheet(A, b.dataset.hd);
      else if (b.dataset.top) { st.top = b.dataset.top; render(A, el); }
    };
  }

  return { render, weekReport, scoreFor, streaks, timing, topFoods };
})();
