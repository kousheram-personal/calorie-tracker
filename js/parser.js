// Turns free text like "2 eggs, 1 cup rice and dal" into structured items,
// and matches each item against the food list. No AI: plain rules + fuzzy matching.
const Parser = (() => {
  const WORD_NUM = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, fifteen: 15, twenty: 20, half: 0.5, quarter: 0.25, couple: 2,
    few: 3, dozen: 12, single: 1, double: 2, a: 1, an: 1
  };

  const UNIT_ALIASES = {
    g: ["g", "gm", "gms", "gram", "grams", "gr", "grm"],
    kg: ["kg", "kgs", "kilo", "kilos", "kilogram", "kilograms"],
    ml: ["ml", "mls", "milliliter", "milliliters", "millilitre", "millilitres"],
    l: ["l", "ltr", "liter", "liters", "litre", "litres"],
    oz: ["oz", "ounce", "ounces"],
    lb: ["lb", "lbs", "pound", "pounds"],
    cup: ["cup", "cups", "mug", "mugs"],
    tbsp: ["tbsp", "tbsps", "tablespoon", "tablespoons", "tbs", "tbl", "spoon", "spoons", "spoonful"],
    tsp: ["tsp", "tsps", "teaspoon", "teaspoons"],
    slice: ["slice", "slices"],
    piece: ["piece", "pieces", "pc", "pcs", "nos", "whole", "unit", "units", "item", "items"],
    bowl: ["bowl", "bowls"],
    katori: ["katori", "katoris", "katori's"],
    plate: ["plate", "plates", "plateful"],
    glass: ["glass", "glasses"],
    scoop: ["scoop", "scoops"],
    can: ["can", "cans", "tin", "tins"],
    bottle: ["bottle", "bottles"],
    packet: ["packet", "packets", "pack", "packs", "pkt", "pkts", "sachet", "sachets", "bag", "bags"],
    handful: ["handful", "handfuls", "fistful"],
    serving: ["serving", "servings", "portion", "portions", "helping", "helpings"],
    bar: ["bar", "bars"],
    square: ["square", "squares"],
    cube: ["cube", "cubes"],
    fillet: ["fillet", "fillets"],
    shot: ["shot", "shots"],
    peg: ["peg", "pegs"],
    pint: ["pint", "pints"],
    cone: ["cone", "cones"],
    smallcup: ["smallcup", "smallcups"],
    tumbler: ["tumbler", "tumblers", "davara"]
  };
  const UNIT_LOOKUP = {};
  for (const [unit, list] of Object.entries(UNIT_ALIASES)) list.forEach(a => (UNIT_LOOKUP[a] = unit));

  // Units that are pure weight/volume: grams = qty * factor
  const WEIGHT = { g: 1, kg: 1000, ml: 1, l: 1000, oz: 28.35, lb: 453.6 };
  // Fallback grams per unit when a food doesn't define the unit
  const GENERIC = {
    cup: 240, glass: 250, bowl: 200, katori: 150, plate: 300, tbsp: 15, tsp: 5, handful: 30,
    scoop: 30, can: 330, bottle: 500, packet: 50, slice: 30, square: 10, bar: 50, cube: 20,
    fillet: 120, shot: 30, peg: 30, pint: 568, cone: 70, tumbler: 150, smallcup: 60
  };
  const SIZE = { small: 0.7, mini: 0.5, medium: 1, regular: 1, normal: 1, large: 1.3, big: 1.3, jumbo: 1.6, huge: 1.6 };
  const FILLER = new Set([
    "i", "had", "ate", "eaten", "eat", "have", "having", "some", "of", "the", "my", "for", "approx",
    "approximately", "about", "around", "roughly", "just", "also", "plus", "x", "along", "today",
    "breakfast", "lunch", "dinner", "snack", "snacks", "in", "morning", "evening", "night", "then"
  ]);

  const UNIT_LABEL = {
    g: "g", kg: "kg", ml: "ml", l: "L", oz: "oz", lb: "lb", tbsp: "tbsp", tsp: "tsp",
    cup: "cup", slice: "slice", piece: "piece", bowl: "bowl", katori: "katori", plate: "plate",
    glass: "glass", scoop: "scoop", can: "can", bottle: "bottle", packet: "packet",
    handful: "handful", serving: "serving", bar: "bar", square: "square", cube: "cube",
    fillet: "fillet", shot: "shot", peg: "peg", pint: "pint", cone: "cone", tumbler: "tumbler", smallcup: "small cup"
  };
  const NO_PLURAL = new Set(["g", "kg", "ml", "l", "oz", "lb", "tbsp", "tsp"]);

  function unitLabel(unit, qty) {
    const base = UNIT_LABEL[unit] || unit;
    if (NO_PLURAL.has(unit) || qty === 1 || qty < 1) return base;
    if (/(ss|sh|ch|x)$/.test(base)) return base + "es";
    return base + "s";
  }

  function parseNum(t) {
    if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
    if (/^\.\d+$/.test(t)) return parseFloat(t);
    const fr = t.match(/^(\d+)\/(\d+)$/);
    if (fr && +fr[2] !== 0) return +fr[1] / +fr[2];
    if (t === "½") return 0.5;
    if (t === "¼") return 0.25;
    if (t === "¾") return 0.75;
    return null;
  }

  // Split a whole message into separate food items
  let protectedPhrases = []; // food names like "mac and cheese" that must not be split
  function split(text) {
    let s = " " + String(text || "").toLowerCase()
      .replace(/\b(0|zero|no)[\s-]*(cal|cals|calorie|calories|kcal)\b/g, "zerocal")
      .replace(/sugar[\s-]*free/g, "sugar free")
      .replace(/\b(small|little|chinna)\s+(cup|cups|katori|katoris|bowl|bowls)\b/g, "smallcup") + " ";
    for (const p of protectedPhrases) {
      if (s.includes(p)) s = s.split(p).join(p.replace(/ (and|with) /g, " $1_ "));
    }
    return s
      .split(/\n|,|;|\+|&|\band\b|\bwith\b|\bthen\b|\balso\b/)
      .map(s => s.trim())
      .filter(Boolean);
  }

  // Food names that contain numbers ("gobi 65") must not be read as a quantity
  let digitPhrases = [];
  const pct = s => s.replace(/(\d)\s*%\s*/g, "$1 "); // "amul 90% dark chocolate" reads as "amul 90 dark chocolate"
  const glue = p => p.replace(/\s+(\d+)\s*/g, "n$1"); // "chapati 50 g atta" and "chapati 50g atta" read the same
  function protectDigits(s) {
    for (const p of digitPhrases) if (s.includes(p)) s = s.split(p).join(glue(p));
    return s;
  }

  // Parse one item: quantity, unit, size and the remaining food words
  function parseItem(chunk) {
    let s = protectDigits(pct(chunk.toLowerCase()))
      .replace(/½/g, " ½ ").replace(/¼/g, " ¼ ").replace(/¾/g, " ¾ ")
      .replace(/(\d)\s*\/\s*(\d)/g, "$1/$2")
      .replace(/(^|[^a-z\d])(\d+)([a-z]+)/g, "$1$2 $3") // 200g -> 200 g, 2x -> 2 x (not inside names like "chapatin50g")
      .replace(/\bx(\d)/g, "x $1")            // x2 -> x 2
      .replace(/[^a-z0-9./½¼¾\s]/g, " ");
    let tokens = s.split(/\s+/).filter(Boolean);
    let qty = null, unit = null, size = 1, sizeWord = null;

    // 1. numeric quantity anywhere ("2 eggs", "rice 200 g", "eggs x2")
    for (let i = 0; i < tokens.length; i++) {
      let v = parseNum(tokens[i]);
      if (v === null) continue;
      if (tokens[i + 1] && /^\d+\/\d+$/.test(tokens[i + 1])) { v += parseNum(tokens[i + 1]); tokens.splice(i + 1, 1); }
      qty = v;
      tokens.splice(i, 1);
      if (tokens[i] && UNIT_LOOKUP[tokens[i]]) { unit = UNIT_LOOKUP[tokens[i]]; tokens.splice(i, 1); }
      break;
    }

    // 2. word quantity ("two eggs", "half cup", "a bowl of dal")
    if (qty === null) {
      for (let i = 0; i < tokens.length; i++) {
        const t = tokens[i];
        if (!(t in WORD_NUM)) continue;
        if ((t === "a" || t === "an") && i !== 0 && !FILLER.has(tokens[i - 1])) continue;
        qty = WORD_NUM[t];
        tokens.splice(i, 1);
        // "half a cup", "a dozen"
        if (tokens[i] === "a" || tokens[i] === "an") tokens.splice(i, 1);
        if (tokens[i] && tokens[i] in WORD_NUM && tokens[i] !== "a" && tokens[i] !== "an") {
          qty *= WORD_NUM[tokens[i]]; tokens.splice(i, 1);
        }
        if (tokens[i] && UNIT_LOOKUP[tokens[i]]) { unit = UNIT_LOOKUP[tokens[i]]; tokens.splice(i, 1); }
        break;
      }
    }

    // 3. size words
    tokens = tokens.filter(t => {
      if (t in SIZE) { size *= SIZE[t]; if (SIZE[t] !== 1) sizeWord = t; return false; }
      return true;
    });

    // 4. filler words, leftover "a"/"an"
    tokens = tokens.filter(t => !FILLER.has(t) && t !== "a" && t !== "an");

    // 5. a unit word elsewhere ("cup of tea") - but keep it if it's the last word ("protein bar")
    if (!unit) {
      for (let i = 0; i < tokens.length - 1; i++) {
        if (UNIT_LOOKUP[tokens[i]]) { unit = UNIT_LOOKUP[tokens[i]]; tokens.splice(i, 1); break; }
      }
    }

    return { raw: chunk.trim(), qty, unit, size, sizeWord, query: tokens.join(" ").trim() };
  }

  // grams for a food given a parsed amount
  function grams(food, qty, unit, size) {
    // no amount typed: use the food's default portion (e.g. 3 tbsp chutney, 1 katori sambar)
    const q = qty == null ? ((!unit || unit === food.d) ? (food.dq || 1) : 1) : qty;
    if (unit && WEIGHT[unit]) return q * WEIGHT[unit];
    let per;
    if (unit) per = food.u[unit] ?? ((unit === "piece" || unit === "serving") ? food.u[food.d] : GENERIC[unit]);
    if (per == null) per = food.u[food.d];
    if (per == null) per = 100;
    return q * per * (size || 1);
  }

  // ---------- Matching ----------
  function stem(w) {
    if (w.length <= 3) return w;
    if (/ies$/.test(w)) return w.slice(0, -3) + "y";
    if (/ie$/.test(w)) return w.slice(0, -2) + "y";
    if (/(oes|ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
    if (/[^s]s$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function norm(s) {
    return String(s).toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean).map(stem).join(" ");
  }
  function lev(a, b) {
    if (a === b) return 0;
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    let prev = Array.from({ length: n + 1 }, (_, j) => j);
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }
  function sim(a, b) { return 1 - lev(a, b) / Math.max(a.length, b.length); }

  let index = [];
  function buildIndex(foods) {
    index = [];
    protectedPhrases = [];
    digitPhrases = [];
    for (const f of foods) {
      for (const raw of [f.name, ...f.aliases]) {
        const r = " " + raw.toLowerCase().trim() + " ";
        if (/ (and|with) /.test(r.trim()) && !/ (and|with) $|^ (and|with) /.test(r)) protectedPhrases.push(r);
      }
      for (const raw of [f.name, ...f.aliases]) {
        const r = raw.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
        if (/[a-z]\s+\d/.test(r)) digitPhrases.push(r);
      }
      const keys = new Set([f.name, ...f.aliases].map(a => norm(protectDigits(a.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()))).filter(Boolean));
      for (const k of keys) index.push({ key: k, tokens: k.split(" "), food: f });
    }
  }

  function scoreKey(q, qt, e) {
    const k = e.key;
    if (q === k) return 1000;
    if ((" " + q + " ").includes(" " + k + " ")) return 500 + k.length * 5;          // query contains the key
    if ((" " + k + " ").includes(" " + q + " ")) return 400 - (k.length - q.length); // key contains the query
    let hit = 0;
    for (const t of qt) {
      if (e.tokens.includes(t)) hit++;
      else if (t.length >= 4 && e.tokens.some(kt => kt.length >= 4 && sim(t, kt) >= 0.8)) hit += 0.7;
    }
    if (hit) return 300 * hit / Math.max(qt.length, e.tokens.length);
    const s = sim(q, k);
    return s >= 0.7 ? s * 300 : 0;
  }

  // returns { food, score, alts: [food...] }
  function match(query, learned) {
    const q = norm(protectDigits(pct(String(query).toLowerCase())));
    if (!q) return { food: null, score: 0, alts: [] };
    if (learned && learned[q]) {
      const hit = index.find(e => e.food.id === learned[q]);
      if (hit) return { food: hit.food, score: 2000, alts: [] };
    }
    const qt = q.split(" ");
    const best = new Map();
    for (const e of index) {
      const sc = scoreKey(q, qt, e);
      if (sc > 0 && sc > (best.get(e.food.id)?.sc || 0)) best.set(e.food.id, { sc, food: e.food });
    }
    const ranked = [...best.values()].sort((a, b) => b.sc - a.sc);
    const top = ranked[0];
    const ok = top && top.sc >= 150;
    return {
      food: ok ? top.food : null,
      score: top ? top.sc : 0,
      alts: ranked.slice(ok ? 1 : 0, ok ? 6 : 5).map(r => r.food)
    };
  }

  function search(query, limit = 30) {
    const q = norm(protectDigits(pct(String(query).toLowerCase())));
    if (!q) return [];
    const qt = q.split(" ");
    const best = new Map();
    for (const e of index) {
      const sc = scoreKey(q, qt, e);
      if (sc > 0 && sc > (best.get(e.food.id)?.sc || 0)) best.set(e.food.id, { sc, food: e.food });
    }
    return [...best.values()].sort((a, b) => b.sc - a.sc).slice(0, limit).map(r => r.food);
  }

  return { split, parseItem, grams, buildIndex, match, search, norm, unitLabel, WEIGHT, UNIT_LABEL };
})();
