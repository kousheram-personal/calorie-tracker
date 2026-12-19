# Calorie Tracker

A personal calorie tracker that runs in the phone's browser. It uses no AI and needs no account: you type what you ate ("3 idli, sambar, filter coffee") and it adds up the calories from a built-in food list.

## Files
- `index.html`, `style.css`: the page
- `js/foods.js`: the food list (vegetarian, mostly South Indian), with values per 100 g. Edit it to add or adjust foods.
- `js/parser.js`: reads typed text and works out the quantity, unit and food
- `js/app.js`: the app (logging, history, custom foods, backup)
- `sw.js`, `manifest.webmanifest`, `icons/`: let it install to the home screen and work offline

## Data
Everything is stored on the phone (browser localStorage). Use **Settings → Export backup** regularly.
"Search online" uses Open Food Facts (free, no account) only when a food isn't found.

## Run locally
```
python -m http.server 8000
```
Then open http://localhost:8000

## Updating
After changing any file, increase `VERSION` in `sw.js` (e.g. `ct-v2`) so phones pick up the change.
