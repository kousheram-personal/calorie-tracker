# Thali calorie tracker

A personal calorie tracker for vegetarian, mostly South Indian food. It runs in the phone's browser, uses no AI and needs no account. Type what you ate ("3 idli, sambar, chutney") and it adds the calories from a built-in food list.

## What it does
- **Plan:** asks sex, age, height, weight, activity and goal weight, and whether you work out, then works out maintenance calories, a daily target, protein and fibre (target and minimum), and the date you'd reach your goal.
- **Today:** a thali that fills around the rim as you eat, one colour per meal. Protein and fibre bars show the target and the minimum; also carbs, fat, and how today compares with maintenance.
- **Saved meals:** save a meal you repeat, then log it with one tap or by typing its name.
- **Progress:** this week day by day (calories, protein, fibre), week-by-week averages with weight change, weight log with trend and plan projection, 14-day calorie chart, and the real weekly pace implied by what you ate.
- **Foods:** about 225 foods, with fibre, including tiffin, oats, dry fruits, rice dishes, curries, chutneys, chaat, dairy, whey, tea and coffee variants. Search online (Open Food Facts) or add your own.

## How the numbers are calculated
- **Maintenance:** 2023 National Academies energy equations (Dietary Reference Intakes for Energy), derived from doubly labelled water data. Coefficients as published by Health Canada.
- **Safety floor:** never below resting energy (Mifflin-St Jeor) or 1,200 kcal for women / 1,500 kcal for men.
- **BMI categories:** Asian Indian cut-offs (overweight from 23, obesity from 25).
- **Pace:** 0.25 to 1 kg a week, capped at 1% of body weight. About 7,700 kcal per kg. The plan recalculates at every weigh-in because loss slows as weight falls (Hall et al., 2011).
- **Protein:** minimum 0.83 g/kg (ICMR-NIN 2020 RDA). Target 1.6 g/kg with strength training (Morton et al., BJSM 2018), 2.0 g/kg while losing weight; 1.4/1.6 for cardio; 1.2/1.6 without workouts. Weight above BMI 25 isn't counted.
- **Fibre:** target 20 g per 1,000 kcal (ICMR-NIN 2020: 40 g per 2,000 kcal), minimum 25 g a day (WHO 2023).
- **Food values:** Indian Nutrient Databank (2024, built on IFCT 2017), with USDA values for deep-fried items. INDB does not correct for frying oil, so it overstates those.

## Files
- `index.html`, `style.css`: the app
- `js/foods.js`: food list (per 100 g, plus default portion)
- `js/parser.js`: reads typed text into amount, unit and food
- `js/plan.js`: energy and weight-plan calculations
- `js/app.js`: everything else
- `sw.js`, `manifest.webmanifest`, `icons/`: home-screen install and offline use

## Data
Stored only on the phone (localStorage). Use **Plan → Export backup** regularly.

## Run locally
```
python -m http.server 8000
```
Open http://localhost:8000

## Updating
After changing files, bump `VERSION` in `sw.js` so installed copies refresh.