// Micronutrients, glycemic index, food groups, swaps, workouts and written tips.
// No AI anywhere: fixed tables plus plain rules in app.js.
//
// MICRO values are per 100 g as eaten: [vitamin B12 µg, iron mg, calcium mg, vitamin D µg, glycemic index].
//   Sources: IFCT 2017 / INDB 2024 for Indian foods, USDA FoodData Central otherwise. Recipes are estimated
//   from their ingredients. Plant foods have no B12. Toned/double toned milk assumes FSSAI "+F" vitamin D fortification.
//   GI values: International GI tables (Atkinson et al., Diabetes Care 2021) and Indian studies; null = too little carbohydrate to matter.
// Targets (ICMR-NIN 2020 Nutrient Requirements for Indians): the minimum is the average requirement (EAR),
//   the target is the recommended allowance (RDA). Vitamin D 600 IU (15 µg) assumes little sunlight.
const Nutr = (() => {
  const MICRO = {
    "Toor dal (raw)": [0, 3.9, 73, 0, 29], "Moong dal (raw)": [0, 3.9, 75, 0, 31], "Chana dal (raw)": [0, 5.3, 56, 0, 11],
    "Urad dal (raw)": [0, 3.8, 154, 0, 43], "Masoor dal (raw)": [0, 7.5, 56, 0, 26], "Rice (raw)": [0, 0.8, 10, 0, 72],
    "Wheat flour (atta)": [0, 4, 34, 0, 60], "Milld high protein atta": [0, 5, 80, 0, 40], "Rava (semolina)": [0, 1.2, 17, 0, 66], "Besan (gram flour)": [0, 4.9, 45, 0, 35],
    "Ragi flour": [0, 3.9, 344, 0, 68], "Rice flour": [0, 0.4, 10, 0, 75], "Poha (raw)": [0, 8, 20, 0, 64],
    "Brinjal": [0, 0.3, 9, 0, null], "Drumstick": [0, 0.4, 30, 0, null], "Okra": [0, 0.6, 82, 0, null], "Green beans": [0, 1, 37, 0, null],
    "Cabbage": [0, 0.5, 40, 0, null], "Cauliflower": [0, 0.4, 22, 0, null], "Spinach (raw)": [0, 2.7, 99, 0, null],
    "Bottle gourd": [0, 0.2, 26, 0, null], "Pumpkin": [0, 0.8, 21, 0, 75], "Fresh coconut (grated)": [0, 2.4, 14, 0, null],
    // tiffin
    "Idli": [0, 0.6, 15, 0, 69], "Rava idli": [0.05, 0.8, 25, 0, 68], "Plain dosa": [0, 0.8, 15, 0, 77],
    "Masala dosa": [0, 0.8, 18, 0, 72], "Onion dosa": [0, 0.9, 18, 0, 72], "Ghee roast dosa": [0, 0.8, 14, 0, 74],
    "Rava dosa": [0, 1, 20, 0, 75], "Set dosa": [0, 0.8, 16, 0, 75], "Neer dosa": [0, 0.4, 6, 0, 80],
    "Pesarattu": [0, 2.2, 30, 0, 45], "Adai": [0, 2, 35, 0, 50], "Uttapam": [0, 1, 20, 0, 70], "Appam": [0, 0.5, 10, 0, 75],
    "Idiyappam": [0, 0.4, 5, 0, 75], "Puttu": [0, 0.6, 8, 0, 70], "Paddu": [0, 0.8, 15, 0, 70], "Upma": [0, 0.9, 15, 0, 66],
    "Poha": [0, 2.5, 12, 0, 64], "Pongal": [0, 0.9, 15, 0, 60], "Medu vada": [0, 1.8, 40, 0, 55], "Masala vada": [0, 2.2, 45, 0, 45],
    "Sambar vada": [0, 1.2, 30, 0, 50], "Curd vada": [0.15, 1, 70, 0.05, 45],
    // breads
    "Chapati": [0, 2.5, 30, 0, 62], "Chapati (50 g atta)": [0, 2.7, 23, 0, 62], "Milld protein chapati": [0, 3.3, 53, 0, 40], "Milld protein chapati (50 g atta)": [0, 3.3, 53, 0, 40], "Milld protein chapati (35 g atta)": [0, 3.3, 53, 0, 40], "Tandoori roti": [0, 2.5, 28, 0, 65], "Puri": [0, 2, 25, 0, 70], "Parotta": [0, 1.2, 20, 0, 75],
    "Bread": [0, 2.5, 40, 0, 75], "Brown bread": [0, 2.8, 60, 0, 69], "Bun": [0, 2, 40, 0, 75],
    // rice
    "White rice (cooked)": [0, 0.2, 10, 0, 73], "Brown rice (cooked)": [0, 0.4, 10, 0, 68], "Basmati rice (cooked)": [0, 0.2, 10, 0, 58], "Curd rice": [0.15, 0.2, 60, 0.05, 50],
    "Sambar rice": [0, 0.7, 20, 0, 65], "Rasam rice": [0, 0.4, 12, 0, 70], "Bisi bele bath": [0, 0.9, 22, 0, 60],
    "Lemon rice": [0, 0.4, 12, 0, 68], "Tamarind rice": [0, 0.8, 18, 0, 68], "Tomato rice": [0, 0.5, 12, 0, 68],
    "Coconut rice": [0, 0.5, 10, 0, 68], "Vegetable pulao": [0, 0.5, 15, 0, 65], "Veg biryani": [0.02, 0.6, 20, 0, 65],
    "Veg fried rice": [0, 0.5, 15, 0, 70], "Khichdi": [0, 1, 20, 0, 55],
    // gravies and sides
    "Sambar": [0, 1.1, 30, 0, 40], "Rasam": [0, 0.4, 10, 0, 40], "Vegetable kurma": [0, 0.7, 25, 0, 40], "Vegetable curry": [0, 0.8, 30, 0, 40],
    "Poriyal / thoran": [0, 0.8, 35, 0, 40], "Lady's finger curry": [0, 0.8, 96, 0, 40], "Beans curry": [0, 1.2, 45, 0, 40], "Cabbage curry": [0, 0.7, 54, 0, 40], "Cauliflower curry": [0, 0.6, 30, 0, 40], "Carrot curry": [0, 0.5, 41, 0, 40], "Beetroot curry": [0, 1.0, 24, 0, 64], "Brinjal curry": [0, 0.5, 19, 0, 40], "Potato curry (low oil)": [0, 0.9, 19, 0, 78], "Bottle gourd curry": [0, 0.4, 40, 0, 40], "Pumpkin curry": [0, 1.1, 32, 0, 75], "Ash gourd curry": [0, 0.7, 32, 0, 40], "Ridge gourd curry": [0, 0.7, 33, 0, 40], "Snake gourd curry": [0, 0.5, 38, 0, 40], "Bitter gourd curry": [0, 0.6, 30, 0, 40], "Chow chow curry": [0, 0.5, 26, 0, 40], "Raw banana curry": [0, 0.7, 15, 0, 45], "Capsicum curry": [0, 0.5, 19, 0, 40], "Spinach curry": [0, 4.9, 182, 0, 40], "Mushroom curry": [0, 0.9, 14, 0, 40], "Broccoli curry": [0, 0.9, 55, 0, 40], "Ivy gourd curry": [0, 0.6, 51, 0, 40], "Cluster beans curry": [0, 1.3, 140, 0, 40], "Broad beans curry": [0, 1.0, 58, 0, 40], "Radish curry": [0, 0.6, 48, 0, 40], "Yam curry": [0, 0.7, 56, 0, 51], "Colocasia curry": [0, 0.7, 49, 0, 55], "Drumstick curry": [0, 0.6, 40, 0, 40], "Green peas curry": [0, 1.6, 32, 0, 48], "Methi curry": [0, 3.2, 633, 0, 40],
    "Kootu": [0, 1, 35, 0, 35], "Avial": [0.03, 0.6, 30, 0, 40], "Potato fry": [0, 0.7, 10, 0, 75],
    "Potato masala": [0, 0.5, 12, 0, 75], "Mor kuzhambu": [0.1, 0.3, 50, 0, 35], "Kara kuzhambu": [0, 0.9, 25, 0, 40],
    "Dal (cooked)": [0, 1.5, 20, 0, 30], "Paneer butter masala": [0.2, 0.8, 120, 0.1, 30],
    "Paneer butter masala (restaurant)": [0.25, 0.8, 130, 0.2, 30], "Paneer bhurji": [0.4, 0.9, 250, 0.1, 30],
    "Palak paneer": [0.2, 1.8, 180, 0.1, 30], "Keerai masiyal": [0, 2.5, 100, 0, 30], "Channa masala": [0, 2, 45, 0, 33],
    "Gobi manchurian": [0, 1, 25, 0, 65], "Veg noodles": [0, 0.8, 15, 0, 60], "Instant noodles": [0, 2, 20, 0, 60], "Pasta": [0.05, 0.8, 30, 0, 50],
    // chutneys and accompaniments
    "Coconut chutney": [0, 1.2, 15, 0, 35], "Tomato chutney": [0, 0.7, 15, 0, 35], "Mint / coriander chutney": [0, 2, 60, 0, 30],
    "Peanut chutney": [0, 1.5, 35, 0, 20], "Idli podi": [0, 6, 150, 0, 40], "Pickle": [0, 1.5, 30, 0, 30], "Papad": [0, 4.5, 50, 0, 50],
    "Raita": [0.3, 0.2, 110, 0.05, 35], "Green salad": [0, 0.4, 20, 0, 20],
    // dairy
    "Milk (toned)": [0.4, 0.1, 120, 0.5, 37], "Milk (full cream)": [0.4, 0.1, 150, 0.1, 37], "Milk (double toned)": [0.4, 0.1, 125, 0.5, 37],
    "Milk (skim)": [0.45, 0.1, 125, 0.5, 32], "Curd": [0.35, 0.2, 120, 0.05, 36], "Greek yogurt": [0.75, 0.1, 110, 0, 20], "Hung curd": [0.6, 0.2, 170, 0.05, 30],
    "Buttermilk": [0.15, 0.1, 60, 0, 35], "Sweet lassi": [0.25, 0.1, 90, 0, 50], "Paneer": [0.8, 0.3, 350, 0.2, null],
    "Low fat paneer": [0.9, 0.3, 400, 0.1, null], "Cheese slice": [1, 0.3, 600, 0.3, null], "Butter": [0.2, 0, 24, 1, null],
    "Ghee": [0, 0, 0, 0, null], "Fresh cream": [0.2, 0, 65, 0.4, null], "Khoa": [0.8, 0.5, 650, 0.2, 40],
    "Badam milk": [0.3, 0.3, 110, 0.3, 45], "Milkshake": [0.3, 0.2, 100, 0.2, 50], "Ice cream": [0.4, 0.1, 130, 0.2, 55],
    // protein
    "Whey protein powder": [2, 1.5, 450, 0, null], "Soy chunks (dry)": [0, 13, 300, 0, 25], "Tofu": [0, 2.7, 350, 0, null],
    "Sundal": [0, 2, 40, 0, 28], "Chickpeas (boiled)": [0, 2.9, 49, 0, 28], "Moong sprouts": [0, 0.9, 13, 0, 25],
    "Rajma (boiled)": [0, 2.9, 35, 0, 24], "Peanut butter": [0, 1.9, 45, 0, 14], "Protein bar": [0.5, 3, 150, 0.5, 40],
    // breakfast staples
    "Oats (dry)": [0, 4.3, 54, 0, 55], "Oats porridge": [0.2, 0.7, 70, 0.2, 55], "Oats with water": [0, 0.8, 9, 0, 58],
    "Overnight oats": [0.26, 1.6, 123, 0.33, 50], "Yogabar protein oats": [0.1, 4, 100, 0, 50], "Masala oats (packet)": [0, 3.5, 40, 0, 65], "Oats upma": [0, 1.2, 15, 0, 55],
    "Oats idli": [0, 1.2, 20, 0, 55], "Oats dosa": [0, 1.2, 20, 0, 58], "Steel cut oats (dry)": [0, 4, 50, 0, 52],
    "Oat milk": [0.4, 0.3, 120, 1, 69], "Ragi malt": [0.1, 0.8, 70, 0.1, 65], "Ragi mudde": [0, 1.4, 120, 0, 70],
    "Cornflakes": [1, 7, 10, 0, 81], "Muesli": [0.3, 4, 60, 0, 57], "Veg sandwich": [0.05, 1.5, 50, 0, 65],
    // snacks
    "Bajji": [0, 1.5, 30, 0, 60], "Pakoda": [0, 2.5, 40, 0, 55], "Bonda": [0, 1.2, 25, 0, 65], "Murukku": [0, 2.5, 50, 0, 70],
    "Mixture": [0, 3.5, 50, 0, 55], "Banana chips": [0, 1.2, 10, 0, 60], "Samosa": [0, 1.5, 25, 0, 65], "Puffs": [0, 1.2, 20, 0, 70],
    "Pani puri": [0, 1.5, 25, 0, 65], "Masala puri": [0, 1.5, 30, 0, 60], "Samosa chaat": [0.05, 1.5, 40, 0, 60],
    "Bhel puri": [0, 2.5, 25, 0, 70], "Sev puri": [0, 2, 30, 0, 70], "Dahi puri": [0.15, 1.2, 60, 0, 60], "Corn chaat": [0, 0.6, 5, 0, 55],
    "Churumuri": [0, 3, 20, 0, 80], "Puffed rice": [0, 6.6, 23, 0, 90], "Biscuit": [0, 2.5, 40, 0, 70], "Rusk": [0, 2, 40, 0, 75],
    "Popcorn": [0, 2, 10, 0, 65], "Makhana": [0, 1.4, 60, 0, 45], "Roasted chana": [0, 5, 58, 0, 25],
    // sweets
    "Payasam": [0.2, 0.3, 90, 0.1, 55], "Sweet pongal": [0, 1.5, 25, 0, 70], "Kesari": [0, 0.6, 15, 0, 70], "Mysore pak": [0, 1.5, 25, 0, 60],
    "Ladoo": [0, 2, 30, 0, 65], "Jalebi": [0, 0.8, 10, 0, 80], "Gulab jamun": [0.2, 0.6, 70, 0, 75], "Rasgulla": [0.2, 0.2, 80, 0, 70],
    "Barfi": [0.3, 1, 150, 0, 60], "Holige": [0, 1.5, 25, 0, 65], "Eggless cake": [0.1, 1, 50, 0, 60], "Chocolate": [0.4, 2.3, 190, 0, 45], "Amul chocolate": [0, 12, 60, 0, 23],
    // vegetables
    "Potato (boiled)": [0, 0.3, 5, 0, 78], "Sweet potato": [0, 0.6, 30, 0, 63], "Sweet corn": [0, 0.5, 3, 0, 52], "Cucumber": [0, 0.3, 16, 0, null],
    "Carrot": [0, 0.3, 33, 0, 39], "Tomato": [0, 0.3, 10, 0, null], "Onion": [0, 0.2, 23, 0, null], "Broccoli": [0, 0.7, 47, 0, null],
    "Mushrooms": [0.04, 0.5, 3, 0.2, null], "Green peas": [0, 1.5, 25, 0, 48], "Vegetable soup": [0, 0.4, 15, 0, 45],
    // fruit
    "Banana": [0, 0.3, 5, 0, 51], "Small banana (elaichi)": [0, 0.4, 6, 0, 55], "Apple": [0, 0.1, 6, 0, 36], "Orange": [0, 0.1, 40, 0, 43],
    "Mango": [0, 0.2, 11, 0, 51], "Papaya": [0, 0.3, 20, 0, 60], "Guava": [0, 0.3, 18, 0, 25], "Grapes": [0, 0.4, 10, 0, 59],
    "Watermelon": [0, 0.2, 7, 0, 76], "Muskmelon": [0, 0.2, 9, 0, 65], "Pineapple": [0, 0.3, 13, 0, 59], "Pomegranate": [0, 0.3, 10, 0, 35],
    "Chikoo": [0, 0.8, 21, 0, 55], "Jackfruit": [0, 0.2, 24, 0, 50], "Custard apple": [0, 0.6, 10, 0, 54], "Pear": [0, 0.2, 9, 0, 38],
    "Kiwi": [0, 0.3, 34, 0, 50], "Strawberries": [0, 0.4, 16, 0, 40], "Dates": [0, 1, 64, 0, 42], "Raisins": [0, 1.9, 50, 0, 64],
    "Fruit salad": [0, 0.3, 12, 0, 50],
    // dry fruits
    "Dry fruit mix": [0, 2.5, 100, 0, 40], "Dried figs": [0, 2, 162, 0, 61], "Dried apricots": [0, 2.7, 55, 0, 30], "Prunes": [0, 0.9, 43, 0, 29],
    "Dried cranberries": [0, 0.5, 10, 0, 64], "Black raisins": [0, 2.5, 50, 0, 64], "Dry dates": [0, 1.2, 70, 0, 45],
    "Dry coconut": [0, 3.3, 26, 0, null], "Dry fruit laddu": [0, 2, 80, 0, 45],
    // nuts and seeds
    "Almonds": [0, 3.7, 269, 0, null], "Cashews": [0, 6.7, 37, 0, 25], "Walnuts": [0, 2.9, 98, 0, null], "Peanuts": [0, 4.6, 92, 0, 14],
    "Pistachios": [0, 3.9, 105, 0, null], "Mixed nuts": [0, 3.5, 120, 0, null], "Chia seeds": [0, 7.7, 631, 0, null],
    "Flax seeds": [0, 5.7, 255, 0, null], "Hazelnuts": [0, 4.7, 114, 0, null], "Sunflower seeds": [0, 5.3, 78, 0, 20], "Pumpkin seeds": [0, 8.8, 46, 0, null],
    // tea and coffee
    "Tea with milk & sugar": [0.1, 0.05, 30, 0.1, 60], "Tea with zero-cal sweetener": [0.1, 0.05, 30, 0.1, 40], "Black / green tea": [0, 0, 0, 0, null],
    "Black coffee": [0, 0, 2, 0, null], "Black coffee with sugar": [0, 0, 2, 0, 65], "Filter coffee with sugar": [0.2, 0.05, 60, 0.15, 55],
    "Filter coffee with zero-cal sweetener": [0.2, 0.05, 60, 0.15, 37], "Cold coffee": [0.3, 0.1, 90, 0.2, 50], "Zero-calorie sweetener": [0, 0, 0, 0, null],
    "Health drink with milk": [0.6, 1.5, 130, 0.6, 60],
    // other drinks
    "Water": [0, 0, 0, 0, null], "Coconut water": [0, 0.3, 24, 0, 55], "Fruit juice": [0, 0.2, 10, 0, 50], "Sugarcane juice": [0, 0.3, 10, 0, 43],
    "Lemon juice with sugar": [0, 0.1, 5, 0, 60], "Soft drink": [0, 0, 2, 0, 63], "Diet soda": [0, 0, 0, 0, null],
    // oil, sugar and spreads
    "Cooking oil": [0, 0, 0, 0, null], "Sugar": [0, 0.1, 1, 0, 65], "Jaggery": [0, 2.6, 80, 0, 84], "Honey": [0, 0.4, 6, 0, 61],
    "Jam": [0, 0.5, 20, 0, 51], "Ketchup": [0, 0.4, 15, 0, 55], "Eggless mayonnaise": [0, 0.1, 10, 0, null],
    // festival, weddings and eating out
    "South Indian meals (restaurant)": [0.05, 0.7, 35, 0.02, 62], "Mini meals": [0.05, 0.7, 35, 0.02, 62], "Sadya (leaf feast)": [0.05, 0.8, 35, 0.02, 62],
    "Wedding breakfast": [0, 0.9, 20, 0, 68], "Veg biryani (restaurant)": [0.05, 0.6, 30, 0, 65], "Masala dosa (restaurant)": [0, 0.8, 18, 0, 72],
    "Parotta with kurma (restaurant)": [0, 1, 22, 0, 70], "Adhirasam": [0, 2, 20, 0, 70], "Badusha": [0, 1, 15, 0, 70],
    "Kozhukattai": [0, 1, 15, 0, 65], "Unniyappam": [0, 1.5, 20, 0, 70], "Karanji": [0, 1.5, 30, 0, 65],
    // fasting (vrat) food
    "Sabudana khichdi": [0, 0.8, 15, 0, 70], "Sabudana vada": [0, 1, 15, 0, 70], "Samak rice (cooked)": [0, 1.5, 8, 0, 50],
    "Kuttu puri": [0, 2, 25, 0, 55], "Makhana kheer": [0.3, 0.3, 110, 0.3, 45], "Fruit chaat": [0, 0.3, 15, 0, 50],
    "Rajgira laddu": [0, 4, 120, 0, 65], "Vrat aloo": [0, 0.5, 10, 0, 75], "Sweet potato chaat": [0, 0.6, 30, 0, 60]
  };

  // Food groups, by section of FOOD_DB: the first food of each section starts a group.
  const GROUP_START = {
    "Idli": "tiffin", "Chapati": "bread", "White rice (cooked)": "rice", "Basmati rice (cooked)": "rice", "Sambar": "curry", "Coconut chutney": "condiment",
    "Milk (toned)": "dairy", "Whey protein powder": "protein", "Oats (dry)": "breakfast", "Bajji": "snack", "Pani puri": "chaat",
    "Puffed rice": "lightsnack", "Payasam": "sweet", "Potato (boiled)": "veg", "Banana": "fruit", "Dry fruit mix": "dryfruit",
    "Almonds": "nut", "Tea with milk & sugar": "hotdrink", "Water": "drink", "Cooking oil": "fat",
    "South Indian meals (restaurant)": "outside", "Adhirasam": "sweet", "Sabudana khichdi": "vrat", "Toor dal (raw)": "ingredient", "Brinjal": "veg", "Fresh coconut (grated)": "ingredient"
  };
  const GROUP_OVERRIDE = {
    "Raita": "side", "Green salad": "side", "Butter": "fat", "Ghee": "fat", "Fresh cream": "fat", "Khoa": "fat",
    "Ice cream": "sweet", "Milkshake": "drink", "Biscuit": "snack", "Rusk": "snack", "Popcorn": "lightsnack",
    "Zero-calorie sweetener": "fat", "Water": "water", "Moong sprouts": "protein", "Fruit salad": "fruit",
    "Sweet corn": "veg", "Vegetable soup": "side", "Badam milk": "drink", "Sweet lassi": "drink", "Buttermilk": "drink",
    "Health drink with milk": "drink", "Oat milk": "drink"
  };
  const GROUP = {};
  let g = "other";
  for (const row of FOOD_DB) {
    if (GROUP_START[row[0]]) g = GROUP_START[row[0]];
    GROUP[row[0]] = GROUP_OVERRIDE[row[0]] || g;
  }
  const FESTIVAL = FOOD_DB.filter(r => GROUP[r[0]] === "outside" || ["Adhirasam", "Badusha", "Kozhukattai", "Unniyappam", "Karanji", "Payasam", "Mysore pak", "Ladoo", "Gulab jamun"].includes(r[0])).map(r => r[0]);
  const VRAT_OK = new Set(["vrat", "fruit", "dryfruit", "nut", "dairy", "hotdrink", "drink", "water"]);

  // Glycemic load of an amount: GI x available carbohydrate (carbs minus fibre) / 100
  function gl(per, grams) {
    if (!per || per.gi == null) return 0;
    return per.gi * Math.max(0, (per.c || 0) - (per.fb || 0)) * grams / 10000;
  }
  // one portion: low up to 10, medium 11 to 19, high 20 and up (Brand-Miller, Sydney GI service)
  const glLevel = v => (v < 10.5 ? "low" : v < 19.5 ? "medium" : "high");
  // one meal: an app rule, roughly two high-GL portions make a high meal
  const mealGlLevel = v => (v <= 25 ? "low" : v <= 45 ? "medium" : "high");

  // Swaps for high-GL foods: [from, to, why]. Both must be food names above.
  const SWAPS = [
    ["White rice (cooked)", "Brown rice (cooked)", "Brown or red rice, or half the rice with an extra katori of dal"],
    ["Plain dosa", "Pesarattu", "Moong dal dosa: lower GI and twice the protein"],
    ["Masala dosa", "Adai", "Lentil adai keeps you full longer"],
    ["Set dosa", "Pesarattu", "Moong dal dosa: lower GI and more protein"],
    ["Rava dosa", "Oats dosa", "Oats dosa has more fibre"],
    ["Neer dosa", "Adai", "Lentil adai has a much lower GI"],
    ["Idli", "Oats idli", "Oats idli, or add an extra katori of sambar"],
    ["Upma", "Oats upma", "Oats upma has more fibre"],
    ["Poha", "Pesarattu", "Moong dal dosa, or add peanuts and sprouts to the poha"],
    ["Appam", "Adai", "Lentil adai has a lower GI"],
    ["Idiyappam", "Adai", "Lentil adai has a lower GI"],
    ["Puri", "Chapati", "Chapati: whole wheat, no frying"],
    ["Parotta", "Chapati", "Chapati: whole wheat, far less fat"],
    ["Bread", "Brown bread", "Whole wheat bread"],
    ["Bun", "Brown bread", "Whole wheat bread"],
    ["Cornflakes", "Oats porridge", "Oats porridge: lower GI, more fibre"],
    ["Instant noodles", "Oats upma", "Oats upma has a lower GI and more fibre"],
    ["Veg fried rice", "Khichdi", "Dal in the rice lowers the GI"],
    ["Veg biryani", "Khichdi", "Dal in the rice lowers the GI"],
    ["Lemon rice", "Khichdi", "Dal in the rice lowers the GI"],
    ["Tamarind rice", "Khichdi", "Dal in the rice lowers the GI"],
    ["Tomato rice", "Khichdi", "Dal in the rice lowers the GI"],
    ["Coconut rice", "Khichdi", "Dal in the rice lowers the GI"],
    ["Rasam rice", "Sambar rice", "Sambar's dal slows the rice down"],
    ["Potato fry", "Poriyal / thoran", "A green vegetable poriyal"],
    ["Potato masala", "Vegetable kurma", "Mixed vegetable kurma"],
    ["Potato (boiled)", "Sweet potato", "Sweet potato has a lower GI"],
    ["Fruit juice", "Orange", "The whole fruit keeps its fibre"],
    ["Sugarcane juice", "Coconut water", "Tender coconut water"],
    ["Soft drink", "Buttermilk", "Spiced buttermilk"],
    ["Lemon juice with sugar", "Buttermilk", "Spiced buttermilk"],
    ["Sugar", "Zero-calorie sweetener", "A zero-calorie sweetener"],
    ["Tea with milk & sugar", "Tea with zero-cal sweetener", "The same tea with a zero-calorie sweetener"],
    ["Filter coffee with sugar", "Filter coffee with zero-cal sweetener", "The same coffee with a zero-calorie sweetener"],
    ["Watermelon", "Guava", "Guava has a far lower GI"],
    ["Puffed rice", "Roasted chana", "Roasted chana: low GI, high protein"],
    ["Churumuri", "Sundal", "Chana sundal: low GI, high protein"],
    ["Bhel puri", "Sundal", "Chana sundal: low GI, high protein"],
    ["Biscuit", "Roasted chana", "Roasted chana: low GI, high protein"],
    ["Rusk", "Roasted chana", "Roasted chana: low GI, high protein"],
    ["Jalebi", "Dates", "Two dates for the sweet craving"],
    ["Gulab jamun", "Dates", "Two dates for the sweet craving"],
    ["Kesari", "Dates", "Two dates for the sweet craving"],
    ["Sweet pongal", "Payasam", "A small katori of milk payasam"],
    ["Ladoo", "Dates", "Two dates for the sweet craving"],
    ["Mysore pak", "Dates", "Two dates for the sweet craving"],
    ["Rasgulla", "Dates", "Two dates for the sweet craving"],
    ["Ragi malt", "Buttermilk", "Spiced buttermilk"],
    ["Sabudana khichdi", "Samak rice (cooked)", "Samak (barnyard millet) is also allowed on fasts and has a lower GI"],
    ["Sabudana vada", "Makhana", "Roasted makhana"],
    ["Murukku", "Peanuts", "A handful of peanuts"],
    ["Mixture", "Peanuts", "A handful of peanuts"],
    ["Banana chips", "Makhana", "Roasted makhana"]
  ];

  // micronutrient targets
  function microTargets(sex) {
    return {
      b12: { name: "Vitamin B12", unit: "µg", min: 2, target: 2.5, dp: 1 },
      fe: { name: "Iron", unit: "mg", min: sex === "female" ? 15 : 11, target: sex === "female" ? 29 : 19, dp: 0 },
      ca: { name: "Calcium", unit: "mg", min: 800, target: 1000, dp: 0 },
      vd: { name: "Vitamin D", unit: "µg", min: 10, target: 15, dp: 1 }
    };
  }
  const MICRO_SOURCES = {
    b12: "Curd, milk, buttermilk, paneer and whey. Plant foods have none, so many vegetarians need a supplement. Ask your doctor.",
    fe: "Ragi, rajma, chana, soy chunks, poha, roasted chana, dates and greens. Add lemon or amla to help absorb it, and keep tea and coffee an hour away from meals.",
    ca: "Milk, curd, paneer, ragi, sesame (idli podi), tofu, greens and almonds.",
    vd: "Food has very little. 15 to 30 minutes of midday sun on arms and legs a few times a week, or a D3 supplement your doctor suggests."
  };

  // Written tips for the weekly report. app.js picks one by rule.
  const TIPS = {
    logging: "Log at least 5 days a week, even rough days. The weekly numbers, and your real maintenance estimate, need complete days.",
    protein: "Add one protein item to each meal: a katori of curd, sundal, paneer, dal, soy chunks or a scoop of whey. Aim for 20 to 40 g at each main meal.",
    fibre: "Swap in whole foods: chapati for parotta, whole fruit for juice, add a katori of poriyal or sundal, and keep a handful of roasted chana for snacks.",
    weekend: "Weekends were well above weekdays. Plan one treat meal instead of a whole treat day, and keep breakfast normal.",
    late: "A lot of your food came late at night. Try to finish dinner by 9 pm, or move some of it to an evening snack.",
    over: "You averaged over your target. The quiet extras add up: oil, ghee, chutney and rice portions. Measure them for a few days.",
    under: "You averaged well under target. Very low days are hard to keep up and can mean items aren't logged: coffee, oil, chutney.",
    b12: "Your B12 has been low. Daily curd, milk or buttermilk helps, but most vegetarians need a supplement. Ask your doctor.",
    lopsided: "Most of your protein came in one meal. Spread it over breakfast, lunch and dinner: muscle uses 20 to 40 g at a time best.",
    gl: "Several meals had a high glycemic load. Pair rice and dosa with dal, sambar or curd, and try the swap ideas on Today.",
    steady: "A steady week. Keep the same routine, and log your weight on the same morning each week."
  };

  const NONVEG = /\b(eggs?|omelett?e?s?|anda|chicken|mutton|lamb|goat|beef|pork|bacon|ham|fish|prawns?|shrimps?|crabs?|lobster|squid|tuna|salmon|sardines?|mackerel|meat|keema|kheema|seafood|gelatine?|anchov(y|ies)|turkey|duck|sausages?|salami|pepperoni)\b/i;

  return { MICRO, GROUP, FESTIVAL, VRAT_OK, gl, glLevel, mealGlLevel, SWAPS, microTargets, MICRO_SOURCES, TIPS, NONVEG };
})();
