# Thali calorie tracker

A personal calorie tracker for vegetarian, mostly South Indian food. It runs in the phone's browser, uses no AI and needs no account. Type what you ate ("3 idli, sambar, chutney") and it adds the calories from a built-in food list.

## What it does
Everything runs on the phone with plain rules and formulas: no AI, no API keys, no account. Only two optional features use the internet: online food search and the barcode lookup (both Open Food Facts).

- **Plan:** maintenance calories, daily target, protein and fibre (target and minimum), and the date you'd reach your goal.
- **Real maintenance:** after 14+ days of food logs and weigh-ins, compares what you ate with how your weight trend moved, shows that next to the formula with a confidence note, and blends it into the target and goal date (switch in Plan).
- **Today:**
  - a thali that fills as you eat
  - protein, fibre, carbs, fat and maintenance
  - day pills for planned big or light days, fasts and the eating window
- **Logging:**
  - type it, or tap "Often" and "Recent" foods
  - quick add (calories with optional macros)
  - repeat yesterday or any past day, or a single meal
  - a portion helper with katori, cup, spoon, piece or grams, and a sensible default per food
  - saved meals
- **Fill the gap:** the top 3 foods or saved meals for the calories left and the protein and fibre still missing, one tap to log. On fasting days only vrat foods are suggested.
- **Nutrients:**
  - B12, iron, calcium and vitamin D bars, with a warning after 3 low days in a row (it stays quiet for nutrients you supplement)
  - protein per meal, flagged when lopsided
  - glycemic load per food and per meal, with lower-GL swaps
- **Planning:**
  - **Calorie banking:** plan a wedding, festival or light day, and the difference is spread over the rest of the week.
  - **Plan a meal** (eating out or festivals): a preview of what the meal does to today's targets before you log it.
  - **Fasting days:** Ekadashi, Navratri and others, with their own target, plus an intermittent-fasting window.
- **Recipes:** list a whole pot's ingredients (raw dal, rice and flour are used) and the number of servings to get nutrition per serving, saved as a food and a meal.
- **Progress:**
  - smoothed weight trend with plateau detection and a gentle suggestion
  - week view and week-by-week averages
- **Insights:**
  - consistency score and streaks
  - weekly report with one tip
  - month heatmap (tap a day to see it)
  - top foods over 30 days
  - meal timing (late nights, long gaps)
  - vitamins and minerals over 7 days
- **Barcode scanner:**
  - the camera reads EAN-13/UPC codes on the phone, or you can type the number
  - the product is looked up online once, then remembered, so later scans work offline
  - non-vegetarian products are refused
- **Reminders:**
  - banners in the app for meals not yet logged, and for weigh-in day
  - notifications while Thali is open or recently used
  - an "Add to Calendar" file with repeating alerts that arrive even when Thali is closed
- **Look:** Glass: smoky see-through cards over a painted green fjord at first light, one warm orange accent, system font. A calorie gauge fills as you eat (warm white, amber from 85%, red at your target) and the protein, fibre, carbs and fat tiles turn green when met and red when over.
- **Data safety:**
  - automatic copies kept on the phone (daily by default; the newest 10 are kept), restorable from Plan
  - one-tap "Share backup file" to Files or iCloud Drive
  - import and export, and CSV export (food log and daily totals)
- **Foods:** about 270 vegetarian foods. They include tiffin items, rice dishes, curries, chutneys, chaat, dairy, festival and restaurant plates, vrat food and raw cooking ingredients.

### What iPhone can't do
- **Notifications:**
  - Web apps on iPhone (iOS 16.4+) can show notifications only when added to the Home Screen.
  - They can't schedule them for later; that would need a push server, which this app deliberately doesn't have.
  - Use **Add to Calendar** for reminders that arrive when Thali is closed.
- **Barcode scanning:**
  - Scanning needs camera permission and works best in good light, with the barcode filling most of the frame.
  - Typing the number always works.

## How the numbers are calculated
- **Maintenance:** 2023 National Academies energy equations (Dietary Reference Intakes for Energy), derived from doubly labelled water data. Coefficients as published by Health Canada.
- **Activity mix:** you pick your type of day (desk, housework, on your feet, physical work), daily steps and workouts (minutes, days a week, intensity). These add up to an activity level (PAL), and maintenance is blended between the two nearest equation levels.
- **Safety floor:** never below resting energy (Mifflin-St Jeor) or 1,200 kcal for women / 1,500 kcal for men.
- **BMI categories:** Asian Indian cut-offs (overweight from 23, obesity from 25).
- **Pace:** your choice of 0.25 to 2 kg a week, about 7,700 kcal per kg. No cap, but warnings: "fast" over 1% of body weight a week, a cut over 25% of maintenance, or below resting burn; "very aggressive" under 1,200 / 1,500 kcal or over 1.5% a week. Hard floor 800 kcal. The plan recalculates at every weigh-in because loss slows as weight falls (Hall et al., 2011).
- **Workouts:** pick every kind you do (strength, cardio, sports, yoga), each with minutes and how often, including "now and then". Protein follows: strength 2+ days a week gets the strength level.
- **Protein:** minimum 0.83 g/kg (ICMR-NIN 2020 RDA). Target 1.6 g/kg with strength training (Morton et al., BJSM 2018), 2.0 g/kg while losing weight; 1.4/1.6 for cardio; 1.2/1.6 without workouts. Weight above BMI 25 isn't counted.
- **Fibre:** target 20 g per 1,000 kcal (ICMR-NIN 2020: 40 g per 2,000 kcal), minimum 25 g a day (WHO 2023).
- **Food values:** Indian Nutrient Databank (2024, built on IFCT 2017), with USDA values for deep-fried items. INDB does not correct for frying oil, so it overstates those.

- **Real maintenance:**
  - the average intake over up to 28 logged days, minus the weight-trend slope × 7,700 kcal/kg
  - needs 14+ logged days and 3+ weigh-ins spread over 14+ days
  - kept within ±30% of the formula, and blended with it by confidence
- **Weight trend:** an exponentially smoothed average (10% a day). A plateau means the trend moved less than 0.25 kg over 14+ days.
- **Vitamins and minerals:** ICMR-NIN 2020 average requirement as the minimum, RDA as the target.
- **Glycemic load:** GI × available carbs (carbs minus fibre) / 100. Per portion: low under 10, high 20 and up.

## Files
- `index.html`, `style.css`, `glass.css`: the app (`glass.css` is the Glass look layered over `style.css`)
- `fonts/`: Inter and Bebas Neue (SIL Open Font License), bundled so the app works offline
- `js/foods.js`: food list (per 100 g, plus default portion) and fibre. Includes MILL'd high-protein atta chapati and low-oil single-vegetable curries (250 g raw vegetable, 1 tsp oil, 40 g onion, tadka; 1 katori = 100 g)
- `js/nutrients.js`: B12, iron, calcium, vitamin D and GI per food, food groups, swaps, tips
- `js/parser.js`: reads typed text into amount, unit and food
- `js/plan.js`: energy, weight plan, weight trend, plateau and real-maintenance maths
- `js/art.js`: line-drawn food icons and meal pictures (inline SVG, no image files)
- `js/app.js`: everything on screen at start
- `js/insights.js`: Insights tab, loaded the first time it opens
- `js/tools.js`: banking, meal planner, recipes, fasting, CSV, backups, calendar reminders and the barcode scanner, loaded on first use
- `sw.js`, `manifest.webmanifest`, `icons/`: home-screen install and offline use

## Data
Stored only on the phone (localStorage). Automatic copies go to IndexedDB on the phone. Use **Plan → Share backup file** now and then to keep a copy off the phone. Older saved data is migrated automatically (schema 4), and backups from older versions import fine.

## Run locally
```
python -m http.server 8000
```
Open http://localhost:8000

## Updating
After changing files, bump `VERSION` in `sw.js` so installed copies refresh.