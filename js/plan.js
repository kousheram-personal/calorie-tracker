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

  const PACES = [
    { kg: 0.25, name: "Gentle", desc: "Easy to stick to" },
    { kg: 0.5, name: "Steady", desc: "Recommended" },
    { kg: 0.75, name: "Faster", desc: "Needs discipline" },
    { kg: 1, name: "Aggressive", desc: "Short term only" }
  ];

  const TRAINING = [
    { id: "strength", name: "Strength training", desc: "Weights or bodyweight workouts, 2 or more days a week." },
    { id: "cardio", name: "Cardio or sport", desc: "Running, cycling, swimming, badminton, yoga… most weeks." },
    { id: "none", name: "No regular workouts", desc: "Walking and daily life only." }
  ];
  const PROTEIN_PER_KG = { strength: [1.6, 2.0], cardio: [1.4, 1.6], none: [1.2, 1.6] };  // [not losing, losing]
  const PROTEIN_MIN_PER_KG = 0.83;
  const FIBRE_PER_1000 = 20, FIBRE_MIN = 25;

  const KCAL_PER_KG = 7700;

  const maintenance = p => {
    const [a, b, c, d] = EER[p.sex][p.activity];
    return a + b * p.age + c * p.heightCm + d * p.weightKg;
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

  // Core calculation for one moment in time
  function compute(p) {
    const maint = maintenance(p);
    const rest = restingKcal(p);
    const floor = Math.max(rest, p.sex === "male" ? 1500 : 1200);
    const target = p.targetKg ?? p.weightKg;
    let goal = "maintain";
    if (target < p.weightKg - 0.4) goal = "lose";
    else if (target > p.weightKg + 0.4) goal = "gain";

    let kcal = maint, pace = 0, limited = false;
    if (goal === "lose") {
      const want = Math.min(p.pace || 0.5, Math.max(0.25, maxPace(p.weightKg)));
      kcal = maint - want * KCAL_PER_KG / 7;
      if (kcal < floor) { kcal = floor; limited = true; }
      pace = (maint - kcal) * 7 / KCAL_PER_KG;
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
      goal, maintenance: r10(maint), resting: r10(rest), floor: r10(floor), kcal, pace, limited,
      protein, proteinMin, fibre, fibreMin: FIBRE_MIN, carbs, fat, bmi: bmi(p.weightKg, p.heightCm), category: bmiCategory(bmi(p.weightKg, p.heightCm)),
      healthy: healthyRange(p.heightCm), target
    };
  }

  const fibreFor = kcal => Math.max(FIBRE_MIN, Math.round(kcal / 1000 * FIBRE_PER_1000));

  // Week-by-week projection; the plan is re-run at each new weight (as the app does when you log weight)
  function project(p) {
    const start = compute(p);
    if (start.goal === "maintain") return { weeks: 0, points: [{ w: 0, kg: p.weightKg }] };
    let kg = p.weightKg, w = 0;
    const points = [{ w: 0, kg }];
    const target = start.target;
    while (w < 156 && (start.goal === "lose" ? kg > target + 0.05 : kg < target - 0.05)) {
      const c = compute({ ...p, weightKg: kg });
      if (c.pace <= 0) break;
      kg = start.goal === "lose" ? Math.max(target, kg - c.pace) : Math.min(target, kg + c.pace);
      w++;
      points.push({ w, kg });
    }
    return { weeks: w, points };
  }

  return { compute, project, maintenance, restingKcal, bmi, bmiCategory, healthyRange, suggestTarget, maxPace, fibreFor, ACTIVITY, TRAINING, PACES, KCAL_PER_KG, FIBRE_MIN };
})();
