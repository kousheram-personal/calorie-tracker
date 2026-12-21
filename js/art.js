// Food icons and meal pictures: cream line drawings with a saffron detail, kept in one sprite (no image files, works offline).
const Art = (() => {
  "use strict";
  // Line icons on a 40 x 40 grid: cream strokes (currentColor) with one saffron detail (A) or a green leaf (G).
  const A = "#f2b544", G = "#5fd38a";
  const acc = (d, c = A) => `<path d="${d}" stroke="${c}"/>`;
  const dot = (x, y, r = 1.2, c = A) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="none"/>`;
  const katori = `<path d="M7 19h26q-1.5 11-13 11T7 19z"/>`;
  const plateL = `<path d="M5 28h30"/>`;
  const mound = `<path d="M9 26q1-12 11-12t11 12"/><path d="M5 26h30q-2 6-15 6T5 26z"/>`;
  const glass = `<path d="M13 8h14l-2 24h-10z"/>`;
  const steam = `<path d="M16 13q-1.5-2 0-4M23 13q-1.5-2 0-4"/>`;

  const ICONS = {
    idli: `<path d="M7 24q6-8 12 0z"/><path d="M21 24q6-8 12 0z"/>${plateL}${acc("M10 31h20")}`,
    dosa: `<path d="M5 26L32 12l3 5L9 30z"/>${acc("M11 25l18-9")}`,
    vada: `<circle cx="20" cy="20" r="11"/>${acc("M20 16.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 1 1 0-7z")}`,
    chapati: `<circle cx="20" cy="20" r="12"/>${dot(15, 16)}${dot(24, 15, 1)}${dot(25, 24, 1.4)}${dot(15, 25, 1)}${dot(20, 20, .9)}`,
    puri: `<path d="M8 25q0-13 12-13t12 13z"/><path d="M5 28h30"/>${acc("M14 19q4-3 9-2")}`,
    rice: `${mound}${acc("M15 21h2M21 18h2M20 23h2")}`,
    biryani: `${mound}${steam}${dot(15, 21)}${dot(22, 19)}${acc("M24 23l3-2", G)}`,
    bowl: `${katori}<path d="M11 19q9-7 18 0"/>${acc("M16 16.5h2M22 15.5h1.5")}`,
    sambar: `${katori}<path d="M25 19l6-10"/>${acc("M10 22.5q5 2 10 0t10 0")}`,
    dal: `${katori}${acc("M10 22.5q10 3 20 0")}${dot(17, 15)}${dot(23, 15)}`,
    curry: `${katori}${steam}${acc("M10 22.5q10 3 20 0")}`,
    green: `${katori}${acc("M15 16q2-8 10-9q-1 8-10 9z", G)}${acc("M17 14l5-4", G)}`,
    rasam: `${katori}${acc("M10 22.5q5 2 10 0t10 0")}${dot(15, 16, 1)}${dot(25, 16, 1)}${dot(20, 14, 1)}`,
    chutney: `<path d="M10 21h20q-1 8-10 8t-10-8z"/>${acc("M13 24h14")}${acc("M18 18q1-5 6-6q0 5-6 6z", G)}`,
    curd: `${katori}<path d="M14 18q6-5 12 0"/>${acc("M10 22.5q10 2 20 0")}`,
    payasam: `${katori}<path d="M25 19l7-11"/>${dot(15, 23)}${dot(20, 24)}${dot(24, 22.5)}`,
    milk: `${glass}${acc("M14 15h12")}`,
    lassi: `${glass}<path d="M23 4l-3 11"/>${acc("M14 15h12")}`,
    juice: `${glass}${acc("M25 8a4 4 0 1 1 6 3z")}${acc("M14 14h12")}`,
    water: `${glass}${acc("M20 15q-4 5 0 8q4-3 0-8z")}`,
    coffee: `<path d="M14 9h12l-1.5 16h-9z"/><path d="M8 27h24q-2 5-12 5T8 27z"/>${acc("M14.6 13h10.8")}`,
    tea: `<path d="M9 17h19v5a9.5 9 0 0 1-19 0z"/><path d="M28 19h2a3 3 0 0 1 0 6h-2.6"/>${steam}${acc("M10 21h17")}`,
    banana: `<path d="M10 12q1 16 18 17q4 0 5-2q-3 .6-6-.2Q14 24 12 12z"/>${acc("M10 12l2-1")}`,
    apple: `<path d="M20 14q-6-4-10 1q-3 6 2 12q4 5 8 2q4 3 8-2q5-6 2-12q-4-5-10-1z"/><path d="M20 14q0-4 2-6"/>${acc("M22 11q4-3 7-1q-3 3-7 1z", G)}`,
    mango: `<path d="M14 11q12-2 14 10q1 11-9 11q-8-1-9-9q-1-8 4-12z"/>${acc("M17 10q2-4 7-4q-2 4-7 4z", G)}`,
    fruit: `<circle cx="15" cy="17" r="4"/><circle cx="24" cy="17" r="4"/><circle cx="19.5" cy="24.5" r="4"/>${acc("M20 13q1-4 4-6", G)}`,
    nuts: `<path d="M12 27q-3-9 5-15q4 8-5 15z"/><path d="M22 30q-2-9 7-14q3 9-7 14z"/>${acc("M15 24q0-5 2-9M25 26q0-4 3-7")}`,
    dates: `<path d="M9 17q2-6 9-3q3 3-1 8q-6 4-8-5z"/><path d="M21 27q1-7 8-5q4 3 0 8q-6 3-8-3z"/>${acc("M12 17q2-2 4-1M24 25q2-1 4 0")}`,
    laddu: `<circle cx="14" cy="25" r="6"/><circle cx="26" cy="25" r="6"/><circle cx="20" cy="15" r="6"/>${dot(18, 13, .9)}${dot(22, 16, .9)}${dot(13, 24, .9)}${dot(27, 26, .9)}`,
    jamun: `${katori}${acc("M15 19a4 4 0 1 1 0-.1z")}${acc("M25 19a4 4 0 1 1 0-.1z")}`,
    samosa: `<path d="M8 29L20 9l12 20z"/>${acc("M14 24h12")}`,
    chaat: `<circle cx="13" cy="20" r="4"/><circle cx="23" cy="19" r="4"/><circle cx="18" cy="25" r="3.5"/>${plateL}${dot(21, 15, 1)}${dot(11, 16, 1)}`,
    murukku: `<path d="M20 20m-2 0a2 2 0 1 1 4 0a4 4 0 1 1-8 0a6 6 0 1 1 12 0a8 8 0 1 1-16 0"/>${dot(20, 20, 1.2)}`,
    puffed: `${katori}<ellipse cx="14" cy="16" rx="2.4" ry="1.4"/><ellipse cx="20" cy="14" rx="2.4" ry="1.4"/><ellipse cx="26" cy="16" rx="2.4" ry="1.4"/>${acc("M10 22.5q10 2 20 0")}`,
    paneer: `<rect x="9" y="12" width="9" height="9" rx="1.5"/><rect x="21" y="12" width="9" height="9" rx="1.5"/><rect x="15" y="23" width="9" height="9" rx="1.5"/>${acc("M11 15h3")}`,
    whey: `<rect x="11" y="13" width="18" height="19" rx="3"/><path d="M13 8h14v5H13z"/>${acc("M15 21h10M15 25h6")}`,
    oats: `${katori}<ellipse cx="15" cy="16" rx="2" ry="1.1"/><ellipse cx="21" cy="15" rx="2" ry="1.1"/><ellipse cx="26" cy="16.5" rx="2" ry="1.1"/>${acc("M10 22.5q10 2 20 0")}`,
    bread: `<path d="M11 31V18q-4-1-3-6q2-4 12-4t12 4q1 5-3 6v13z"/>${acc("M15 19v8M25 19v8")}`,
    veg: `<path d="M11 29L26 14l3 3L14 32z"/>${acc("M27 13l2-5M29 15l5-2", G)}${acc("M17 24l2 2M21 20l2 2")}`,
    salad: `${katori}${acc("M13 18q1-5 6-6q0 5-6 6zM21 18q2-5 7-5q-1 5-7 5z", G)}${dot(20, 22, 1.4)}`,
    oil: `<path d="M17 6h6v5l3 4v16a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2V15l3-4z"/>${acc("M20 19q-3 4 0 6q3-2 0-6z")}`,
    icecream: `<path d="M13 19l7 14 7-14"/><path d="M12 19a8 8 0 0 1 16 0z"/>${acc("M16 23l5 4M23 23l-4 4")}`,
    thali: `<circle cx="20" cy="20" r="13"/>${acc("M14 16a2.5 2.5 0 1 1 0 .1zM24 15a2.5 2.5 0 1 1 0 .1zM19 25a2.5 2.5 0 1 1 0 .1z")}`,
    vrat: `${katori}<circle cx="15" cy="15" r="1.6"/><circle cx="20" cy="14" r="1.6"/><circle cx="25" cy="15" r="1.6"/>${acc("M10 22.5q10 2 20 0")}`,
    grain: `<path d="M20 33V9"/>${acc("M20 13q-4-1-5-5q4 0 5 5zM20 13q4-1 5-5q-4 0-5 5zM20 20q-4-1-5-5q4 0 5 5zM20 20q4-1 5-5q-4 0-5 5zM20 27q-4-1-5-5q4 0 5 5zM20 27q4-1 5-5q-4 0-5 5z")}`,
    pot: `<path d="M8 17h24v9a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z"/><path d="M5 17h30"/><path d="M17 13h6"/>${acc("M15 10q-1.5-2 0-4M25 10q-1.5-2 0-4")}`,
    plate: `<ellipse cx="20" cy="22" rx="14" ry="8"/>${acc("M11 22a9 5 0 1 1 18 0")}`,
    quick: `${acc("M22 7L12 22h7l-2 11 10-15h-7z")}`
  };

  // which drawing a food gets: by name first, then by food group
  const BY_NAME = [
    [/pani puri|sev puri|dahi puri|bhel|chaat|churumuri|papdi/i, "chaat"],
    [/idli/i, "idli"],
    [/dosa|pesarattu|adai|uttapam|appam|\bneer\b|crepe/i, "dosa"],
    [/biryani|pulao|fried rice|bisibele|khichdi|lemon rice|tamarind rice|tomato rice|coconut rice|jeera rice/i, "biryani"],
    [/puffed|pori|murmura|makhana|popcorn/i, "puffed"],
    [/puri|poori|bhatura|bhature/i, "puri"],
    [/chapati|roti|phulka|paratha|parotta|naan|kulcha|thepla|wrap|kothu/i, "chapati"],
    [/vada|bonda|bajji|pakoda|pakora|cutlet|bhaji/i, "vada"],
    [/samosa|puff|kachori|spring roll/i, "samosa"],
    [/murukku|mixture|chips|biscuit|namkeen|chakli|sev\b|cookie|rusk|khakhra/i, "murukku"],
    [/curd rice|sambar rice|rasam rice/i, "rice"],
    [/rice|sadam|annam|pongal/i, "rice"],
    [/rasam/i, "rasam"],
    [/sambar|kuzhambu|kulambu/i, "sambar"],
    [/\bdal\b|dhal|kootu|paruppu|moong|toor/i, "dal"],
    [/palak|spinach|keerai|saag|methi/i, "green"],
    [/chutney|podi|pickle|thokku/i, "chutney"],
    [/payasam|kheer|halwa|kesari|custard/i, "payasam"],
    [/jamun|rasgulla|rasmalai/i, "jamun"],
    [/laddu|ladoo|mysore pak|burfi|barfi|jalebi|adhirasam|badusha|sweet|peda|chikki|mithai|kozhukattai|unniyappam|karanji/i, "laddu"],
    [/ice cream|kulfi/i, "icecream"],
    [/lassi|buttermilk|chaas|mor\b|neer mor/i, "lassi"],
    [/curd|yogurt|yoghurt|raita|dahi/i, "curd"],
    [/coffee/i, "coffee"],
    [/\btea\b|chai|green tea/i, "tea"],
    [/juice|sharbat|nimbu|lemonade|smoothie/i, "juice"],
    [/coconut water|water/i, "water"],
    [/milk|badam|horlicks|boost|bournvita|shake/i, "milk"],
    [/banana/i, "banana"],
    [/apple/i, "apple"],
    [/mango/i, "mango"],
    [/almond|cashew|walnut|peanut|pista|groundnut|nuts|seeds/i, "nuts"],
    [/dates|raisin|fig|anjeer|apricot|dry fruit|prune/i, "dates"],
    [/paneer|tofu|soya chunk/i, "paneer"],
    [/whey|protein bar|protein powder/i, "whey"],
    [/oats|muesli|cornflakes|granola|porridge/i, "oats"],
    [/bread|toast|sandwich|bun|pav/i, "bread"],
    [/salad|sprout|sundal|cucumber/i, "salad"],
    [/\boil\b|ghee|butter|cream/i, "oil"],
    [/meals|thali|sadya|leaf feast/i, "thali"],
    [/sabudana|samak|kuttu|rajgira|vrat/i, "vrat"],
    [/upma|poha|aval|rava|semiya|sevai|idiyappam|puttu/i, "bowl"],
    [/kurma|korma|curry|masala|gravy|kadai|kofta|chole|chana|rajma|avial|poriyal|thoran|sabzi|subzi|aloo|gobi|manchurian/i, "curry"]
  ];
  const BY_GROUP = {
    tiffin: "bowl", bread: "chapati", rice: "rice", curry: "curry", condiment: "chutney", dairy: "curd", protein: "paneer",
    breakfast: "oats", snack: "vada", chaat: "chaat", lightsnack: "puffed", sweet: "laddu", veg: "veg", fruit: "fruit",
    dryfruit: "dates", nut: "nuts", hotdrink: "tea", drink: "juice", water: "water", fat: "oil", outside: "thali",
    vrat: "vrat", ingredient: "grain", side: "salad", recipe: "pot"
  };
  const memo = new Map();
  function keyFor(food) {
    if (!food) return "plate";
    if (food.foodId === "quick" || food.id === "quick") return "quick";
    const id = food.id || food.foodId || food.name;
    if (memo.has(id)) return memo.get(id);
    let k = null;
    if (food.src === "recipe" || food.group === "recipe") k = "pot";
    if (!k) for (const [re, key] of BY_NAME) if (re.test(food.name)) { k = key; break; }
    if (!k) k = BY_GROUP[food.group] || "plate";
    memo.set(id, k);
    return k;
  }
  // each drawing sits on a soft round tile, coloured by food family
  const TINT = {
    cream: "idli dosa vada chapati puri bowl bread murukku samosa vrat grain plate",
    peach: "sambar dal curry rasam biryani chaat pot",
    mint: "rice thali salad veg green chutney",
    sky: "milk lassi juice water coffee tea curd",
    pink: "laddu jamun payasam icecream",
    sun: "banana apple mango fruit nuts dates oil quick puffed",
    lilac: "paneer whey oats"
  };
  const TINT_OF = {};
  for (const [t, keys] of Object.entries(TINT)) for (const k of keys.split(" ")) TINT_OF[k] = t;
  const icon = (food, cls = "") => {
    const k = keyFor(food);
    return `<span class="fib t-${TINT_OF[k] || "cream"} ${cls}" aria-hidden="true"><svg viewBox="0 0 40 40"><use href="#fi-${k}"/></svg></span>`;
  };

  // meal pictures: line drawings on a 40 x 40 grid, same style as the food icons
  const SCENES = {
    breakfast: `<path d="M6 29h28"/>${acc("M11 29a9 9 0 0 1 18 0")}<path d="M20 9v4M9 14l3 3M31 14l-3 3"/>`,
    lunch: `${acc("M20 14a6 6 0 1 1 0 12a6 6 0 1 1 0-12z")}<path d="M20 6v3M20 31v3M6 20h3M31 20h3M10 10l2 2M30 10l-2 2M10 30l2-2M30 30l-2-2"/>`,
    snack: `<path d="M10 16h17l-2 15h-13z"/><path d="M27 19h2.5a3 3 0 0 1 0 6H26"/>${steam}${acc("M11 20h15")}`,
    dinner: `${acc("M23 8a12 12 0 1 0 9 19a10 10 0 1 1-9-19z")}<path d="M10 9v3M8.5 10.5h3M30 30v2M29 31h2"/>`
  };
  const wrap = v => `<g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${v}</g>`;
  const scene = m => `<svg class="scene" viewBox="0 0 40 40" aria-hidden="true">${wrap(SCENES[m] || "")}</svg>`;

  // one hidden sprite with every food drawing
  function inject() {
    if (document.getElementById("food-art")) return;
    const s = `<svg id="food-art" width="0" height="0" style="position:absolute" aria-hidden="true">${
      Object.entries(ICONS).map(([k, v]) => `<symbol id="fi-${k}" viewBox="0 0 40 40">${wrap(v)}</symbol>`).join("")}</svg>`;
    document.body.insertAdjacentHTML("afterbegin", s);
  }
  return { ICONS, TINT_OF, keyFor, icon, scene, inject };
})();
