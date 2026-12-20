// Energy needs and weight plan.
//
// Maintenance calories: Estimated Energy Requirement (EER) equations from the
//   National Academies "Dietary Reference Intakes for Energy" (2023), adults 19+.
//   They were derived from doubly labelled water measurements of total energy expenditure,
//   replacing the older "BMR x activity factor" approach. Coefficients as published by
//   Health Canada (DRI tables: equations to estimate energy requirement).
// Resting energy (safety floor only): Mifflin-St Jeor, the most accurate resting equation in reviews.
// Body weight categories: Asian Indian cut-offs (Misra et al. consensus, 2009):
//   overweight from BMI 23, obesity from BMI 25.
// Weight change: ~7,700 kcal per kg for the early phase. Weight loss slows as weight falls
//   (Hall et al., Lancet 2011), so the plan is recalculated every time a new weight is logged.
// Protein (per kg of reference weight = current weight, capped at the weight for BMI 25):
//   minimum 0.83 g/kg, the ICMR-NIN 2020 RDA for Indian adults.
//   target: strength training 1.6 g/kg, where muscle gain plateaus in the Morton et al. 2018
//   meta-analysis (BJSM, 49 trials), raised to 2.0 g/kg in a calorie deficit to protect muscle
//   (ISSN position stand 2017: 1.4-2.0 g/kg for exercising people, higher when dieting).
//   cardio or sport 1.4 (1.6 when losing); no regular exercise 1.2 (1.6 when losing).
// Fibre: target 20 g per 1,000 kcal eaten (ICMR-NIN 2020: 40 g per 2,000 kcal);
//   minimum 25 g a day (WHO 2023 carbohydrate guideline, naturally occurring fibre).
// Adaptive maintenance: energy balance. Over the last 4 weeks, average intake minus the change in body
//   stores (weight trend slope x 7,700 kcal/kg) is what you actually burn. It is blended with the formula
//   by how much data there is, and kept within 30% of the formula to guard against missed logging.
// Weight trend: exponentially smoothed moving average (10% a day), so one salty dinner doesn't move the line.
const Plan = (() => {
  const EER = {
    male: {
      inactive: [753.07, -10.83, 6.50, 14.10],
      low: [581.47, -10.83, 8.30, 14.94],
      active: [1004.82, -10.83, 6.52, 15.91],
      very: [-517.88, -10.83, 15.61, 19.11]
    },
    female: {
      inactive: [584.90, -7.01, 5.72, 11.71],
      low: [575.77, -7.01, 6.60, 12.14],
      active: [710.25, -7.01, 6.54, 12.34],
      very: [511.83, -7.01, 9.07, 12.56]
    }
  };

  const ACTIVITY = [
    { id: "inactive", name: "Mostly sitting", desc: "Desk job and daily chores, little planned exercise." },
    { id: "low", name: "Lightly active", desc: "Daily life plus about an hour of brisk walking, or a gym session, most days." },
    { id: "active", name: "Active", desc: "Daily life plus around two hours of moderate activity, like a long walk and a workout." },
    { id: "very", name: "Very active", desc: "Hard training or physical work for two hours or more a day." }
  ];

  // You choose the pace; nothing is capped except an absolute 800 kcal floor (the bottom of
  // medically supervised very-low-calorie diets). Faster paces get warnings instead:
  //   fast:    over 1% of body weight a week (the usual upper guideline), a deficit over 25% of maintenance,
  //            or eating below your resting burn
  //   extreme: under 1,500 kcal (men) / 1,200 kcal (women), or over 1.5% of body weight a week
  const PACES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
  const HARD_FLOOR = 800;

  const TRAINING = [
    { id: "strength", name: "Strength training", desc: "Weights or bodyweight workouts, 2 or more days a week." },
    { id: "cardio", name: "Regular exercise", desc: "Running, cycling, swimming, badminton, yoga… most weeks." },
    { id: "none", name: "No regular workouts", desc: "Walking and daily life only." }
  ];
  const PROTEIN_PER_KG = { strength: [1.6, 2.0], cardio: [1.4, 1.6], none: [1.2, 1.6] };  // [not losing, losing]
  const PROTEIN_MIN_PER_KG = 0.83;
  const FIBRE_PER_1000 = 20, FIBRE_MIN = 25;

  const KCAL_PER_KG = 7700;

  // Build-your-week activity. Each part adds to the physical activity level (PAL = daily burn / resting burn):
  //   base 1.25: sleep, sitting, self-care and ~2,000 incidental steps.
  //   steps: ~32 kcal net per 1,000 steps above 2,000 for an average adult, about 0.019 PAL each.
  //   type of day: extra standing and moving beyond the steps already counted.
  //   workouts: (METs - 1.3 sitting) x hours / 24, spread over the week (Compendium of Physical Activities 2024).
  // The 2023 EER equations are given for four PAL bands (inactive <1.4, low 1.4-1.6, active 1.6-1.9,
  // very active 1.9+); a mixed week is placed between the two nearest bands by straight-line blending.
  const DAYS = [
    { id: "sit", name: "Sitting most of the day", desc: "Desk or IT job, studying, driving.", add: 0 },
    { id: "home", name: "Housework and cooking", desc: "Homemaker: cooking, cleaning, washing, looking after family.", add: 0.12 },
    { id: "feet", name: "On your feet most of the day", desc: "Shop, teaching, nursing, salon.", add: 0.2 },
    { id: "labour", name: "Physical work", desc: "Farm, construction, delivery, loading.", add: 0.45 }
  ];
  const STEPS = [[2, "Under 3k"], [4, "3–5k"], [6, "5–7k"], [8, "7–9k"], [10.5, "9–12k"], [14, "12k+"]];
  // workouts: pick every kind you do, each with its own length and how often
  const WTYPES = [
    { id: "strength", name: "Strength training", desc: "Gym weights, bodyweight, bands", met: 5 },
    { id: "cardio", name: "Cardio", desc: "Running, cycling, swimming, HIIT, skipping", met: 7 },
    { id: "sports", name: "Sports", desc: "Badminton, cricket, football, tennis", met: 6 },
    { id: "yoga", name: "Yoga or stretching", desc: "Yoga, pilates, mobility", met: 2.8 }
  ];
  const WT_MIN = [20, 30, 45, 60, 90, 120];
  const WT_DAYS = [[0.5, "Now and then"], [1, "1×"], [2, "2×"], [3, "3×"], [4, "4×"], [5, "5×"], [6, "6×"], [7, "Daily"]];
  const WMIN = [0, 30, 45, 60, 90, 120];   // older single-workout answers, still read for saved profiles
  const WINT = [
    { id: "light", name: "Light", desc: "Yoga, stretching, easy walk", met: 3 },
    { id: "mod", name: "Moderate", desc: "Gym weights, cycling, brisk walk", met: 5 },
    { id: "hard", name: "Hard", desc: "Running, HIIT, sports, swimming", met: 8 }
  ];
  const BANDS = [["inactive", 1.25], ["low", 1.5], ["active", 1.75], ["very", 2.1]];

  function pal(a) {
    if (!a) return null;
    const day = DAYS.find(x => x.id === a.day);
    let v = 1.25 + (day ? day.add : 0) + 0.019 * Math.max(0, (a.steps || 2) - 2);
    const burn = (met, min, days) => (met - 1.3) * (min / 60) / 24 * Math.min(7, days || 0) / 7;
    if (a.w) {
      for (const [id, x] of Object.entries(a.w)) {
        const t = WTYPES.find(y => y.id === id);
        if (t && x.min && x.days) v += burn(t.met, x.min, x.days);
      }
    } else {
      const w = WINT.find(x => x.id === a.wInt);
      if (a.wMin > 0 && w) v += burn(w.met, a.wMin, a.wDays);
    }
    return Math.min(2.3, v);
  }
  const workoutsDone = a => !!a.w && Object.values(a.w).every(x => x.min && x.days);
  const legacyDone = a => !a.w && a.wMin != null && (a.wMin === 0 || (!!a.wDays && !!a.wInt));
  const actComplete = a => !!a && !!a.day && a.steps != null && (workoutsDone(a) || legacyDone(a));
  const activityId = a => { const v = pal(a); return v < 1.4 ? "inactive" : v < 1.6 ? "low" : v < 1.9 ? "active" : "very"; };
  // protein level from the workouts: strength 2+ days a week counts as strength training;
  // at least one session a week of anything but yoga counts as regular exercise
  function trainingFor(a) {
    if (!a || !a.w) return null;
    const d = id => (a.w[id] && a.w[id].days) || 0;
    if (d("strength") >= 2) return "strength";
    if (d("strength") + d("cardio") + d("sports") >= 1) return "cardio";
    return "none";
  }
  function describeAct(a) {
    const day = DAYS.find(x => x.id === a.day), st = STEPS.find(x => x[0] === a.steps);
    let wk;
    if (a.w) {
      const parts = WTYPES.filter(t => a.w[t.id]).map(t => {
        const x = a.w[t.id];
        return `${t.name.toLowerCase()} ${x.min} min ${x.days === 0.5 ? "now and then" : x.days === 7 ? "daily" : `${x.days}×/wk`}`;
      });
      wk = parts.length ? parts.join(" + ") : "no workouts";
    } else {
      const w = WINT.find(x => x.id === a.wInt);
      wk = a.wMin > 0 ? `${a.wMin} min ${w ? w.name.toLowerCase() + " " : ""}workouts ${a.wDays}×/wk` : "no workouts";
    }
    return [day && day.name.toLowerCase(), st && `${st[1]} steps`, wk].filter(Boolean).join(", ");
  }

  const eerFor = (p, id) => {
    const t = EER[p.sex] || EER.female;
    const [a, b, c, d] = t[id] || t.low;   // unknown values fall back, never crash
    return a + b * p.age + c * p.heightCm + d * p.weightKg;
  };
  const maintenance = p => {
    if (!actComplete(p.act)) return eerFor(p, p.activity);
    const v = Math.max(BANDS[0][1], Math.min(BANDS[3][1], pal(p.act)));
    let i = 0;
    while (i < 2 && v > BANDS[i + 1][1]) i++;
    const [lo, plo] = BANDS[i], [hi, phi] = BANDS[i + 1];
    const f = (v - plo) / (phi - plo);
    return eerFor(p, lo) * (1 - f) + eerFor(p, hi) * f;
  };
  const restingKcal = p => 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "male" ? 5 : -161);
  const bmi = (kg, cm) => kg / Math.pow(cm / 100, 2);
  const weightAtBmi = (b, cm) => b * Math.pow(cm / 100, 2);

  function bmiCategory(b) {
    if (b < 18.5) return "Underweight";
    if (b < 23) return "Healthy";
    if (b < 25) return "Overweight";
    return "Obese";
  }
  function healthyRange(cm) {
    return [Math.ceil(weightAtBmi(18.5, cm) * 2) / 2, Math.floor(weightAtBmi(22.9, cm) * 2) / 2];
  }
  function suggestTarget(p) {
    const [lo, hi] = healthyRange(p.heightCm);
    if (p.weightKg > hi) return hi;
    if (p.weightKg < lo) return lo;
    return Math.round(p.weightKg * 2) / 2;
  }
  // fastest safe pace: 1% of body weight per week
  const maxPace = kg => Math.floor(kg * 0.01 * 4) / 4;

  const r10 = n => Math.round(n / 10) * 10;

  // Core calculation for one moment in time.
  // opts.delta: correction to the formula's maintenance from your own logs (adaptive)
  // opts.activity: use another activity level (workouts counted separately)
  function compute(p, opts = {}) {
    const q = opts.activity ? { ...p, activity: opts.activity, act: null } : p;
    const maint = maintenance(q) + (opts.delta || 0);
    const rest = restingKcal(p);
    const sexMin = p.sex === "male" ? 1500 : 1200;
    const floor = Math.max(rest, sexMin);
    const target = p.targetKg ?? p.weightKg;
    let goal = "maintain";
    if (target < p.weightKg - 0.4) goal = "lose";
    else if (target > p.weightKg + 0.4) goal = "gain";

    let kcal = maint, pace = 0, limited = false, risk = "ok";
    if (goal === "lose") {
      const want = p.pace || 0.5;
      kcal = maint - want * KCAL_PER_KG / 7;
      if (kcal < HARD_FLOOR) { kcal = HARD_FLOOR; limited = true; }
      pace = (maint - kcal) * 7 / KCAL_PER_KG;
      const pct = pace / p.weightKg * 100;
      if (kcal < sexMin || pct > 1.5) risk = "extreme";
      else if (kcal < rest || pct > 1 || maint - kcal > maint * 0.25) risk = "fast";
    } else if (goal === "gain") {
      kcal = maint + 250;
      pace = 250 * 7 / KCAL_PER_KG;
    }
    kcal = r10(kcal);

    const refKg = Math.min(p.weightKg, weightAtBmi(25, p.heightCm));
    const perKg = PROTEIN_PER_KG[p.training] || PROTEIN_PER_KG.none;
    const protein = Math.round(refKg * perKg[goal === "lose" ? 1 : 0]);
    const proteinMin = Math.round(refKg * PROTEIN_MIN_PER_KG);
    const fibre = Math.max(FIBRE_MIN, Math.round(kcal / 1000 * FIBRE_PER_1000));
    const fat = Math.round(kcal * 0.25 / 9);
    const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));

    return {
      goal, maintenance: r10(maint), resting: r10(rest), floor: r10(floor), kcal, pace, limited, risk, hardFloor: HARD_FLOOR, sexMin,
      protein, proteinMin, fibre, fibreMin: FIBRE_MIN, carbs, fat, bmi: bmi(p.weightKg, p.heightCm), category: bmiCategory(bmi(p.weightKg, p.heightCm)),
      healthy: healthyRange(p.heightCm), target
    };
  }

  const fibreFor = kcal => Math.max(FIBRE_MIN, Math.round(kcal / 1000 * FIBRE_PER_1000));

  // Week-by-week projection; the plan is re-run at each new weight (as the app does when you log weight)
  function project(p, opts = {}) {
    const start = compute(p, opts);
    if (start.goal === "maintain") return { weeks: 0, points: [{ w: 0, kg: p.weightKg }] };
    let kg = p.weightKg, w = 0;
    const points = [{ w: 0, kg }];
    const target = start.target;
    while (w < 156 && (start.goal === "lose" ? kg > target + 0.05 : kg < target - 0.05)) {
      const c = compute({ ...p, weightKg: kg }, opts);
      if (c.pace <= 0) break;
      kg = start.goal === "lose" ? Math.max(target, kg - c.pace) : Math.min(target, kg + c.pace);
      w++;
      points.push({ w, kg });
    }
    return { weeks: w, points };
  }

  // ---------- smoothed weight trend ----------
  const DAY = 864e5;
  const dayNum = k => { const [y, m, d] = k.split("-").map(Number); return Date.UTC(y, m - 1, d) / DAY; };
  // weights: {"2026-12-19": 78.4}. Returns [{k, kg, trend}] in date order.
  function trend(weights) {
    const ks = Object.keys(weights).sort();
    let t = null, prev = null;
    return ks.map(k => {
      const kg = weights[k], n = dayNum(k);
      t = t == null ? kg : t + (1 - Math.pow(0.9, n - prev)) * (kg - t);
      prev = n;
      return { k, kg, trend: t };
    });
  }
  // trend value on a given day (carried forward from the last weigh-in on or before it)
  function trendAt(series, k) {
    let v = null;
    for (const s of series) { if (s.k <= k) v = s.trend; else break; }
    return v;
  }
  // Plateau: weigh-ins across the last 14+ days and the trend moved less than 0.25 kg.
  function plateau(series, todayK, goal) {
    if (goal === "maintain" || series.length < 4) return null;
    const now = dayNum(todayK);
    const recent = series.filter(s => now - dayNum(s.k) <= 21);
    const first = series[0];
    if (now - dayNum(first.k) < 14 || recent.length < 3) return null;
    const last = series[series.length - 1];
    if (now - dayNum(last.k) > 7) return null;            // no recent weigh-in: can't tell
    const back = series.filter(s => now - dayNum(s.k) >= 14).pop();
    if (!back) return null;
    const change = last.trend - back.trend;
    const days = dayNum(last.k) - dayNum(back.k);
    if (days < 14) return null;
    const stuck = goal === "lose" ? change > -0.25 : change < 0.25;
    return stuck ? { days, change, kg: last.trend } : null;
  }

  // ---------- adaptive maintenance ----------
  // days: [{k, kcal}] for complete logged days (not today), weights as above.
  function adaptive(days, weights, todayK, formula) {
    const now = dayNum(todayK);
    const win = days.filter(d => now - dayNum(d.k) >= 1 && now - dayNum(d.k) <= 28 && d.kcal >= Math.max(800, formula * 0.45));
    const ws = Object.keys(weights).sort().filter(k => now - dayNum(k) <= 31 && now - dayNum(k) >= 0);
    const span = ws.length > 1 ? dayNum(ws[ws.length - 1]) - dayNum(ws[0]) : 0;
    const need = [];
    if (win.length < 14) need.push(`${14 - win.length} more full day${14 - win.length === 1 ? "" : "s"} of food logs`);
    if (ws.length < 3) need.push(`${3 - ws.length} more weigh-in${3 - ws.length === 1 ? "" : "s"}`);
    else if (span < 14) need.push(`weigh-ins at least 14 days apart (${Math.round(span)} so far)`);
    const base = { ready: false, logged: win.length, weighIns: ws.length, span, need };
    if (need.length) return base;
    // least-squares slope of weight against day
    const xs = ws.map(dayNum), ys = ws.map(k => weights[k]);
    const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
    let sxy = 0, sxx = 0;
    xs.forEach((x, i) => { sxy += (x - mx) * (ys[i] - my); sxx += (x - mx) ** 2; });
    const slope = sxx ? sxy / sxx : 0;                     // kg a day
    const intake = win.reduce((a, d) => a + d.kcal, 0) / win.length;
    const raw = intake - slope * KCAL_PER_KG;
    const est = Math.min(formula * 1.3, Math.max(formula * 0.7, raw));
    const score = Math.min(win.length / 28, 1) * 0.5 + Math.min(ws.length / 8, 1) * 0.25 + Math.min(span / 28, 1) * 0.25;
    const confidence = score >= 0.8 ? "high" : score >= 0.6 ? "medium" : "low";
    const weight = { high: 0.85, medium: 0.65, low: 0.4 }[confidence];
    return { ...base, ready: true, intake, slopeWeek: slope * 7, raw, est, clamped: est !== raw, confidence, weight,
      blended: formula + weight * (est - formula) };
  }

  return { compute, project, trend, trendAt, plateau, adaptive, maintenance, restingKcal, bmi, bmiCategory, healthyRange, suggestTarget, maxPace, fibreFor, ACTIVITY, TRAINING, DAYS, STEPS, WMIN, WINT, WTYPES, WT_MIN, WT_DAYS, pal, actComplete, activityId, describeAct, trainingFor, PACES, KCAL_PER_KG, FIBRE_MIN };
})();
