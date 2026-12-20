// Food icons and meal scenes: small coloured SVG drawings, kept in one sprite (no image files, works offline).
const Art = (() => {
  "use strict";
  const STEEL = "#cfd6d2", STEEL_D = "#a9b3ad", STEEL_L = "#eef1ef";
  const katori = (liquid, top = 18) => `
    <ellipse cx="20" cy="${top}" rx="15" ry="5.2" fill="${STEEL_D}"/>
    <path d="M5 ${top}q1 13 15 14q14-1 15-14z" fill="${STEEL}"/>
    <ellipse cx="20" cy="${top}" rx="13" ry="4" fill="${liquid}"/>`;
  const plate = (r = 16) => `<ellipse cx="20" cy="24" rx="${r + 2}" ry="${(r + 2) * 0.42}" fill="${STEEL_D}"/><ellipse cx="20" cy="23" rx="${r}" ry="${r * 0.4}" fill="${STEEL_L}"/>`;
  const glass = (fill, level = 14) => `
    <path d="M11 6h18l-2.4 28a2 2 0 0 1-2 1.8h-9.2a2 2 0 0 1-2-1.8z" fill="#e8f0f2" stroke="#b9c7cc" stroke-width="1.2"/>
    <path d="M${11 + level * 0.06 + 0.8} ${6 + level}h${18 - 1.6 - level * 0.12}l-1.6 ${28 - level - 0.5}a1.6 1.6 0 0 1-1.6 1.4h-8.2a1.6 1.6 0 0 1-1.6-1.4z" fill="${fill}"/>`;

  const ICONS = {
    idli: `${plate()}<ellipse cx="14" cy="20" rx="8" ry="4.6" fill="#e6e0cf"/><ellipse cx="14" cy="18.6" rx="8" ry="4.2" fill="#fbf9f1"/>
      <ellipse cx="26" cy="22.5" rx="8" ry="4.6" fill="#e6e0cf"/><ellipse cx="26" cy="21.1" rx="8" ry="4.2" fill="#fffdf6"/>`,
    dosa: `${plate()}<path d="M3 25c4-10 26-13 34-5c-6 5-26 9-34 5z" fill="#e0a144"/><path d="M5 24c6-7 22-10 30-5" stroke="#c07a22" stroke-width="1.3" fill="none"/>
      <path d="M9 24.5c5-3 13-5 20-4.4" stroke="#f2c77a" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
    vada: `${plate()}<ellipse cx="20" cy="21" rx="11" ry="6" fill="#b8732f"/><ellipse cx="20" cy="20" rx="10.5" ry="5.3" fill="#cf8a3c"/>
      <ellipse cx="20" cy="20" rx="3" ry="1.6" fill="${STEEL_L}"/><path d="M12 18.5q3-2 6-2.2M24 17q3 .4 5 2" stroke="#e8ad62" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
    chapati: `<ellipse cx="20" cy="22" rx="16" ry="11" fill="#d9ad66"/><ellipse cx="20" cy="21" rx="15.5" ry="10.3" fill="#eccb8e"/>
      <circle cx="14" cy="18" r="1.8" fill="#bf8a43"/><circle cx="24" cy="16" r="1.3" fill="#bf8a43"/><circle cx="27" cy="24" r="2" fill="#c99350"/>
      <circle cx="16" cy="26" r="1.2" fill="#bf8a43"/><circle cx="20" cy="21" r="1" fill="#c99350"/>`,
    puri: `${plate()}<ellipse cx="20" cy="19" rx="12" ry="8.5" fill="#d69a3e"/><ellipse cx="20" cy="17.5" rx="11" ry="7.2" fill="#f0be62"/>
      <path d="M13 15q5-4 12-1" stroke="#fbe0a4" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
    rice: `<path d="M3 30q17-9 34-6q-2 7-17 8q-11 0-17-2z" fill="#3f8a4c"/><path d="M5 29q15-7 30-5" stroke="#6fb57b" stroke-width="1" fill="none"/>
      <path d="M9 26q1-12 11-12q10 0 11 11q-11 4-22 1z" fill="#fbfaf3"/><path d="M13 20h2M18 17h2M22 21h2M17 23h2M25 18h1.5" stroke="#e4e0d2" stroke-width="1.3" stroke-linecap="round"/>`,
    biryani: `${katori("#e9b04c", 17)}<circle cx="14" cy="16.5" r="1.4" fill="#fff6dd"/><circle cx="19" cy="15" r="1.2" fill="#c2421f"/>
      <circle cx="24" cy="17.5" r="1.3" fill="#4f9a5c"/><circle cx="27" cy="15.8" r="1.1" fill="#fff6dd"/><circle cx="17" cy="18.6" r="1.1" fill="#f6dfa6"/>`,
    bowl: `${katori("#efc65a", 17)}<path d="M13 16h2M19 15h2M24 17h2M17 18.5h2" stroke="#d99f2e" stroke-width="1.2" stroke-linecap="round"/><circle cx="25" cy="15" r="1" fill="#4f9a5c"/>`,
    sambar: `${katori("#c9692c")}<circle cx="15" cy="17.5" r="1.4" fill="#f0b27a"/><circle cx="23" cy="19" r="1.2" fill="#4f9a5c"/><path d="M20 16.5h4" stroke="#8f3f14" stroke-width="1.6" stroke-linecap="round"/>`,
    dal: `${katori("#e8b42e")}<path d="M13 18q3-1.4 6 0M22 17.5q2.5-1 5 .2" stroke="#c88d12" stroke-width="1.1" fill="none" stroke-linecap="round"/><circle cx="25" cy="18.5" r=".9" fill="#4f9a5c"/>`,
    curry: `${katori("#d8862f")}<rect x="12" y="15.5" width="4" height="3.2" rx=".8" fill="#fff6e6"/><rect x="21" y="16.6" width="3.6" height="3" rx=".8" fill="#fff6e6"/><circle cx="26.5" cy="17" r="1" fill="#4f9a5c"/>`,
    green: `${katori("#5f9b3c")}<rect x="14" y="16" width="3.6" height="3" rx=".8" fill="#fff6e6"/><rect x="21" y="17" width="3.6" height="3" rx=".8" fill="#fff6e6"/>`,
    rasam: `${katori("#b8401f")}<circle cx="15" cy="17.5" r="1" fill="#4f9a5c"/><circle cx="24" cy="18.5" r="1" fill="#4f9a5c"/><circle cx="19" cy="19.5" r=".8" fill="#f0b27a"/>`,
    chutney: `${katori("#e9eed6", 20)}<circle cx="15" cy="19.5" r="1.1" fill="#5f9b3c"/><circle cx="22" cy="20.5" r="1" fill="#5f9b3c"/><circle cx="25" cy="19" r=".8" fill="#c2421f"/><circle cx="18" cy="21" r=".7" fill="#3a3a2c"/>`,
    curd: `${katori("#fbfbf6", 19)}<path d="M13 18.5q3 1.6 7 .4q4-1.2 7 .4" stroke="#e6e6dc" stroke-width="1.2" fill="none"/>`,
    payasam: `${katori("#f1dcae", 19)}<circle cx="15" cy="18.6" r="1.2" fill="#c98a3a"/><circle cx="23" cy="19.6" r="1.1" fill="#fff"/><path d="M19 18.2l2-.7" stroke="#e8b42e" stroke-width="1.4" stroke-linecap="round"/>`,
    milk: glass("#fdfdf8", 9),
    lassi: `${glass("#fbf4df", 8)}<path d="M14 14q6 3 12 0" stroke="#efe3bd" stroke-width="1.2" fill="none"/>`,
    juice: `${glass("#f2a43a", 10)}<circle cx="28" cy="8" r="4.5" fill="#f6c142"/><path d="M28 3.5v9" stroke="#e39b1c" stroke-width="1"/>`,
    water: `${glass("#bfe3ef", 12)}<path d="M15 22q2-2 4 0" stroke="#fff" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
    coffee: `<path d="M8 27h24q-1 6-12 6t-12-6z" fill="${STEEL_D}"/><path d="M6 26.5q0-2 2-2h24q2 0 2 2q-14 4-28 0z" fill="${STEEL}"/>
      <path d="M13 8h14l-1.6 18.5h-10.8z" fill="${STEEL}"/><path d="M13 8h14l-.3 3.5h-13.4z" fill="#ead7bd"/><ellipse cx="20" cy="8" rx="7" ry="1.6" fill="#a8703f"/>
      <path d="M15.5 12v12" stroke="#fff" stroke-opacity=".7" stroke-width="1.4" stroke-linecap="round"/>`,
    tea: `<path d="M11 9h18l-2.6 23a2 2 0 0 1-2 1.7h-8.8a2 2 0 0 1-2-1.7z" fill="#f1e7dc" stroke="#c9b9a6" stroke-width="1"/>
      <path d="M12.2 13h15.6l-2.1 18.6a1.5 1.5 0 0 1-1.5 1.3h-8.4a1.5 1.5 0 0 1-1.5-1.3z" fill="#b8732f"/><ellipse cx="20" cy="13" rx="7.8" ry="1.3" fill="#d79a5c"/>
      <path d="M17 4q-2 2 0 4M23 3q-2 2 0 4" stroke="#b9c2bd" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
    banana: `<path d="M8 12q2 16 20 17q5 0 7-3q-3 1-7 0q-13-3-16-15z" fill="#f2c232"/><path d="M8 12q2 16 20 17" stroke="#d9a516" stroke-width="1.2" fill="none"/>
      <path d="M7 10.5l2.2 1.8" stroke="#6b4b1f" stroke-width="2" stroke-linecap="round"/>`,
    apple: `<path d="M20 12c-4-3-12-2-12 8c0 8 6 14 12 12c6 2 12-4 12-12c0-10-8-11-12-8z" fill="#c8392b"/><path d="M13 16q-2 3-1 7" stroke="#e8695c" stroke-width="1.8" fill="none" stroke-linecap="round"/>
      <path d="M20 12q0-4 2-6" stroke="#6b4b1f" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M22 8q5-3 8 0q-4 3-8 0z" fill="#4f9a5c"/>`,
    mango: `<path d="M12 12q10-8 18 2q6 10-4 18q-10 6-15-4q-3-8 1-16z" fill="#f3a73a"/><path d="M14 14q6-6 13-1" stroke="#f9cd6a" stroke-width="2" fill="none" stroke-linecap="round"/>
      <path d="M23 7q4-4 9-1q-4 4-9 1z" fill="#4f9a5c"/>`,
    fruit: `<circle cx="16" cy="22" r="8.5" fill="#f08a2c"/><circle cx="25" cy="20" r="7.5" fill="#7cb342"/><circle cx="13.5" cy="19.5" r="2" fill="#f7b46a"/>
      <circle cx="22.5" cy="17.5" r="1.8" fill="#a5d06b"/><path d="M25 12.5q1-3 3-4" stroke="#6b4b1f" stroke-width="1.3" fill="none" stroke-linecap="round"/>`,
    nuts: `<ellipse cx="13" cy="22" rx="5" ry="7.5" transform="rotate(-25 13 22)" fill="#b5703a"/><ellipse cx="22" cy="18" rx="5" ry="7.5" transform="rotate(15 22 18)" fill="#c47f45"/>
      <ellipse cx="27" cy="26" rx="5" ry="7.5" transform="rotate(-60 27 26)" fill="#a8652f"/><path d="M21 13q1 4 0 9M12 17q0 5 2 9" stroke="#8a4e22" stroke-width=".9" fill="none"/>`,
    dates: `<ellipse cx="15" cy="20" rx="5.5" ry="9" transform="rotate(-20 15 20)" fill="#7a3b1c"/><ellipse cx="25" cy="21" rx="5.5" ry="9" transform="rotate(18 25 21)" fill="#8f4722"/>
      <path d="M13 14q-1 6 1 12M24 15q2 6 0 12" stroke="#a9592c" stroke-width="1" fill="none"/>`,
    laddu: `${plate(15)}<circle cx="15" cy="17" r="7" fill="#efa22c"/><circle cx="25" cy="19" r="7" fill="#f2ae3c"/>
      <g fill="#ffd27a"><circle cx="13" cy="15" r=".9"/><circle cx="17" cy="17" r=".8"/><circle cx="14" cy="19.5" r=".8"/><circle cx="24" cy="17" r=".9"/><circle cx="27" cy="20" r=".8"/><circle cx="23" cy="21.5" r=".8"/></g>`,
    jamun: `${katori("#d99a3a", 20)}<circle cx="15.5" cy="17" r="5" fill="#6e2a12"/><circle cx="24" cy="17.5" r="5" fill="#7b3216"/><circle cx="14" cy="15.4" r="1.4" fill="#a2522b"/><circle cx="22.5" cy="15.8" r="1.3" fill="#a2522b"/>`,
    samosa: `${plate()}<path d="M8 25l12-17l12 17z" fill="#d39a45" stroke="#b77a2d" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M20 8v17" stroke="#b77a2d" stroke-width="1"/><circle cx="15" cy="20" r=".9" fill="#f2c77a"/><circle cx="24" cy="18" r=".9" fill="#f2c77a"/>`,
    chaat: `${plate()}<circle cx="12" cy="20" r="5.5" fill="#e3a74a"/><circle cx="20" cy="17.5" r="5.5" fill="#eab159"/><circle cx="28" cy="20" r="5.5" fill="#e3a74a"/>
      <ellipse cx="20" cy="16" rx="2.6" ry="1.4" fill="#5f9b3c"/><ellipse cx="12" cy="18.5" rx="2.4" ry="1.2" fill="#c2421f"/><ellipse cx="28" cy="18.5" rx="2.4" ry="1.2" fill="#fbf4df"/>`,
    murukku: `<circle cx="20" cy="20" r="13" fill="#c98a3c"/><path d="M20 20m-2 0a2 2 0 1 1 4 0a4 4 0 1 1-8 0a6 6 0 1 1 12 0a8 8 0 1 1-16 0a10 10 0 1 1 20 0" stroke="#e7b469" stroke-width="2.2" fill="none" stroke-linecap="round"/>`,
    puffed: `${katori("#fbf7ea", 17)}<g fill="#fffdf6" stroke="#e8e0c8" stroke-width=".6"><ellipse cx="13" cy="14.5" rx="2.4" ry="1.4"/><ellipse cx="18" cy="13" rx="2.4" ry="1.4"/><ellipse cx="23" cy="14" rx="2.4" ry="1.4"/><ellipse cx="27" cy="15.5" rx="2.2" ry="1.3"/><ellipse cx="16" cy="16" rx="2.2" ry="1.3"/><ellipse cx="21" cy="16.4" rx="2.4" ry="1.3"/></g>`,
    paneer: `<path d="M6 18l9-4l9 4l-9 4z" fill="#fffbee"/><path d="M6 18v8l9 4v-8z" fill="#efe6cc"/><path d="M24 18v8l-9 4v-8z" fill="#e2d6b4"/>
      <path d="M20 22l7-3l7 3l-7 3z" fill="#fffbee"/><path d="M20 22v6l7 3v-6z" fill="#efe6cc"/><path d="M34 22v6l-7 3v-6z" fill="#e2d6b4"/>`,
    whey: `<rect x="11" y="10" width="18" height="24" rx="3" fill="#2f4a66"/><rect x="12" y="6" width="16" height="5" rx="1.5" fill="#1f3348"/>
      <rect x="14" y="17" width="12" height="9" rx="1.5" fill="#f2c232"/><path d="M16.5 21.5h7" stroke="#2f4a66" stroke-width="1.6" stroke-linecap="round"/>`,
    oats: `${katori("#e6cf9c", 17)}<g fill="#c9a865"><ellipse cx="14" cy="16" rx="1.8" ry="1"/><ellipse cx="19" cy="15" rx="1.8" ry="1"/><ellipse cx="24" cy="16.5" rx="1.8" ry="1"/><ellipse cx="17" cy="18" rx="1.6" ry=".9"/></g>
      <circle cx="26" cy="14.6" r="1.6" fill="#c8392b"/><circle cx="12" cy="17.5" r="1.2" fill="#7a3b9c"/>`,
    bread: `<path d="M9 14a6 6 0 0 1 4-8h14a6 6 0 0 1 4 8v18a2 2 0 0 1-2 2h-18a2 2 0 0 1-2-2z" fill="#c98a3c"/>
      <path d="M11 15a5 5 0 0 1 3-7h12a5 5 0 0 1 3 7v16a1.5 1.5 0 0 1-1.5 1.5h-15a1.5 1.5 0 0 1-1.5-1.5z" fill="#f6e2b6"/>`,
    veg: `<path d="M10 31l14-17q4-3 6 0q2 3-1 6z" fill="#ef8a2c"/><path d="M14 27l3-1.5M18 22.5l3-1.3M22 18l2.5-1" stroke="#c96d17" stroke-width="1.1" stroke-linecap="round"/>
      <path d="M28 13q1-7 5-8q-1 5-3 9zM27 12q-5-4-3-8q3 3 4 8z" fill="#4f9a5c"/>`,
    salad: `${katori("#7cb342", 18)}<circle cx="14" cy="16" r="2.4" fill="#c8392b"/><circle cx="25" cy="17.5" r="2.2" fill="#c8392b"/><path d="M18 15.5h5" stroke="#e9f2c8" stroke-width="2" stroke-linecap="round"/><circle cx="20" cy="19" r="1.3" fill="#f2c232"/>`,
    oil: `<path d="M20 5c5 8 10 13 10 19a10 10 0 0 1-20 0c0-6 5-11 10-19z" fill="#f2c232"/><path d="M15 23q0 5 4 7" stroke="#fbe58e" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    icecream: `<path d="M13 18h14l-7 17z" fill="#d79a5c"/><path d="M15 21l9 4M17 26l5 2.5M24 20l-8 6" stroke="#b9773a" stroke-width=".9"/>
      <circle cx="20" cy="13" r="7" fill="#f7c6d0"/><circle cx="15" cy="17" r="3.6" fill="#f7c6d0"/><circle cx="25" cy="17" r="3.6" fill="#f7c6d0"/><circle cx="20" cy="6.5" r="1.8" fill="#c8392b"/>`,
    thali: `<ellipse cx="20" cy="22" rx="18" ry="11" fill="${STEEL_D}"/><ellipse cx="20" cy="21" rx="17" ry="10" fill="${STEEL_L}"/>
      <ellipse cx="11" cy="17.5" rx="4.2" ry="2.6" fill="${STEEL}"/><ellipse cx="11" cy="17.2" rx="3.4" ry="2" fill="#c9692c"/>
      <ellipse cx="20" cy="15" rx="4.2" ry="2.6" fill="${STEEL}"/><ellipse cx="20" cy="14.7" rx="3.4" ry="2" fill="#e8b42e"/>
      <ellipse cx="29" cy="17.5" rx="4.2" ry="2.6" fill="${STEEL}"/><ellipse cx="29" cy="17.2" rx="3.4" ry="2" fill="#fbfbf6"/>
      <path d="M12 25q8-6 16 0q-8 3-16 0z" fill="#fbfaf3"/><ellipse cx="29" cy="25" rx="4.5" ry="2.4" fill="#eccb8e"/>`,
    vrat: `${katori("#f3ead6", 18)}<g fill="#fffdf6" stroke="#e1d6b8" stroke-width=".6"><circle cx="14" cy="16.6" r="2.2"/><circle cx="19" cy="15.6" r="2.2"/><circle cx="24" cy="16.8" r="2.2"/></g><circle cx="27" cy="15.2" r="1" fill="#4f9a5c"/>`,
    grain: `<path d="M10 34q-3-14 3-22h14q6 8 3 22z" fill="#d9b77a"/><path d="M13 12q7-4 14 0" stroke="#b8924f" stroke-width="2" fill="none" stroke-linecap="round"/>
      <ellipse cx="20" cy="11" rx="7" ry="2" fill="#f3e6c4"/><path d="M17 20h6M15.5 25h9" stroke="#b8924f" stroke-width="1.2" stroke-linecap="round"/>`,
    pot: `<path d="M8 17h24v9a8 8 0 0 1-8 8h-8a8 8 0 0 1-8-8z" fill="#b8732f"/><rect x="6" y="14" width="28" height="4" rx="2" fill="#8c5a2b"/>
      <path d="M15 10q2-3 0-6M21 10q2-3 0-6M27 10q2-3 0-6" stroke="#b9c2bd" stroke-width="1.3" fill="none" stroke-linecap="round"/><path d="M12 22v4" stroke="#d99a5c" stroke-width="1.6" stroke-linecap="round"/>`,
    plate: `${plate()}<circle cx="20" cy="21.5" r="5" fill="#e3e8e5"/>`,
    quick: `<circle cx="20" cy="20" r="14" fill="#fbe5ad"/><path d="M22 8l-9 14h7l-2 10l9-14h-7z" fill="#e2a11b"/>`
  };

  // which drawing a food gets: by name first, then by food group
  const BY_NAME = [
    [/pani puri|sev puri|dahi puri|bhel|chaat|churumuri|papdi/i, "chaat"],
    [/idli/i, "idli"],
    [/dosa|pesarattu|adai|uttapam|appam|neer|crepe/i, "dosa"],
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
    return `<span class="fib t-${TINT_OF[k] || "cream"} ${cls}" aria-hidden="true"><svg viewBox="3 4 34 33"><use href="#fi-${k}"/></svg></span>`;
  };

  // meal scenes, 64 x 44
  const SCENES = {
    breakfast: `<rect width="64" height="44" rx="12" fill="#fff1cf"/>
      <circle cx="22" cy="30" r="13" fill="#f5b52e"/><g stroke="#f5b52e" stroke-width="2.2" stroke-linecap="round"><path d="M22 10v4M8 17l3 2.6M36 17l-3 2.6M3 29h4M37 29h4"/></g>
      <path d="M0 32q16-6 32 0t32 0v12h-64z" fill="#7cb342"/><path d="M0 36q16-5 32 0t32-1v9h-64z" fill="#4f9a5c"/>
      <path d="M45 15h11l-1.3 15h-8.4z" fill="#cfd6d2"/><path d="M45 15h11l-.3 3h-10.4z" fill="#ead7bd"/><ellipse cx="50.5" cy="15" rx="5.5" ry="1.3" fill="#a8703f"/>
      <path d="M41 30h19q-1 4-9.5 4t-9.5-4z" fill="#a9b3ad"/><path d="M48 11q-1.5-1.5 0-3M53 11q-1.5-1.5 0-3" stroke="#a9b3ad" stroke-width="1.1" fill="none" stroke-linecap="round"/>`,
    lunch: `<rect width="64" height="44" rx="12" fill="#e3f1df"/>
      <path d="M4 33q26-22 58-12q-8 15-30 16q-18 1-28-4z" fill="#3f8a4c"/><path d="M6 32q26-14 54-11" stroke="#8cc98f" stroke-width="1.2" fill="none"/>
      <path d="M14 28l4-4M22 26l3-5M30 25l2-5M38 24l1-5" stroke="#6fb57b" stroke-width=".9"/>
      <path d="M18 30q1-11 10-11q9 0 10 10q-10 4-20 1z" fill="#fbfaf3"/>
      <ellipse cx="46" cy="22" rx="7" ry="2.6" fill="#a9b3ad"/><path d="M39 22q.5 6 7 6.5q6.5-.5 7-6.5z" fill="#cfd6d2"/><ellipse cx="46" cy="22" rx="6" ry="2" fill="#c9692c"/>
      <ellipse cx="11" cy="24" rx="5" ry="2" fill="#a9b3ad"/><path d="M6 24q.4 4.4 5 4.8q4.6-.4 5-4.8z" fill="#cfd6d2"/><ellipse cx="11" cy="24" rx="4.2" ry="1.5" fill="#e8b42e"/>`,
    snack: `<rect width="64" height="44" rx="12" fill="#fbe7d6"/>
      <path d="M14 12h14l-2 22a2 2 0 0 1-2 1.8h-6a2 2 0 0 1-2-1.8z" fill="#f1e7dc" stroke="#c9b9a6" stroke-width="1"/>
      <path d="M15 16h12l-1.7 17.8a1.5 1.5 0 0 1-1.5 1.3h-5.6a1.5 1.5 0 0 1-1.5-1.3z" fill="#b8732f"/>
      <path d="M18 8q-1.6 1.6 0 3.2M23 7q-1.6 1.6 0 3.2" stroke="#c9b9a6" stroke-width="1.1" fill="none" stroke-linecap="round"/>
      <circle cx="46" cy="27" r="11" fill="#c98a3c"/><path d="M46 27m-1.6 0a1.6 1.6 0 1 1 3.2 0a3.4 3.4 0 1 1-6.8 0a5.2 5.2 0 1 1 10.4 0a7 7 0 1 1-14 0" stroke="#e7b469" stroke-width="1.9" fill="none" stroke-linecap="round"/>`,
    dinner: `<rect width="64" height="44" rx="12" fill="#2f4a66"/>
      <g fill="#fff6d8"><circle cx="10" cy="9" r=".9"/><circle cx="20" cy="6" r=".7"/><circle cx="30" cy="11" r=".8"/><circle cx="56" cy="8" r=".8"/></g>
      <path d="M47 6a9 9 0 1 0 9 12a7 7 0 1 1-9-12z" fill="#f6e3a1"/>
      <path d="M14 33q9 6 18 0q-2-4-9-4t-9 4z" fill="#c2622b"/><path d="M14 33q9 3 18 0" stroke="#e08a45" stroke-width="1.2" fill="none"/>
      <path d="M23 29c-3-4-1-8 0-11c1 3 3 7 0 11z" fill="#f5b52e"/><path d="M23 28c-1.4-2-.6-4 0-5.5c.6 1.5 1.4 3.5 0 5.5z" fill="#fff1b8"/>
      <ellipse cx="23" cy="26" rx="9" ry="7" fill="#f5b52e" opacity=".18"/>`
  };
  const scene = m => `<svg class="scene" viewBox="0 0 64 44" aria-hidden="true">${SCENES[m] || ""}</svg>`;

  // one hidden sprite with every food drawing
  function inject() {
    if (document.getElementById("food-art")) return;
    const s = `<svg id="food-art" width="0" height="0" style="position:absolute" aria-hidden="true">${
      Object.entries(ICONS).map(([k, v]) => `<symbol id="fi-${k}" viewBox="0 0 40 40">${v}</symbol>`).join("")}</svg>`;
    document.body.insertAdjacentHTML("afterbegin", s);
  }
  return { ICONS, TINT_OF, keyFor, icon, scene, inject };
})();
