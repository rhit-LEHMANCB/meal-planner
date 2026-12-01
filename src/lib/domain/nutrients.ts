// The label nutrients beyond calories, protein, carbs and fat. One list drives the columns, the
// food form, the math, the Nutrition Facts panel and the USDA seed. Pure.

export const EXTRA_NUTRIENTS = [
	{
		key: 'satFatG',
		label: 'Saturated fat',
		unit: 'g',
		column: 'sat_fat_g',
		usdaId: '1258',
		max100: 100,
		parent: 'fatG'
	},
	{
		key: 'transFatG',
		label: 'Trans fat',
		unit: 'g',
		column: 'trans_fat_g',
		usdaId: '1257',
		max100: 100,
		parent: 'fatG'
	},
	{
		key: 'cholesterolMg',
		label: 'Cholesterol',
		unit: 'mg',
		column: 'cholesterol_mg',
		usdaId: '1253',
		max100: 5000,
		parent: null
	},
	{
		key: 'sodiumMg',
		label: 'Sodium',
		unit: 'mg',
		column: 'sodium_mg',
		usdaId: '1093',
		max100: 40000,
		parent: null
	},
	{
		key: 'fiberG',
		label: 'Dietary fiber',
		unit: 'g',
		column: 'fiber_g',
		usdaId: '1079',
		max100: 100,
		parent: 'carbsG'
	},
	{
		key: 'sugarsG',
		label: 'Total sugars',
		unit: 'g',
		column: 'sugars_g',
		usdaId: '2000',
		max100: 100,
		parent: 'carbsG'
	},
	{
		key: 'addedSugarsG',
		label: 'Added sugars',
		unit: 'g',
		column: 'added_sugars_g',
		usdaId: '1235',
		max100: 100,
		parent: 'sugarsG'
	},
	{
		key: 'vitaminDUg',
		label: 'Vitamin D',
		unit: 'µg',
		column: 'vitamin_d_ug',
		usdaId: '1114',
		max100: 2000,
		parent: null
	},
	{
		key: 'calciumMg',
		label: 'Calcium',
		unit: 'mg',
		column: 'calcium_mg',
		usdaId: '1087',
		max100: 40000,
		parent: null
	},
	{
		key: 'ironMg',
		label: 'Iron',
		unit: 'mg',
		column: 'iron_mg',
		usdaId: '1089',
		max100: 1000,
		parent: null
	},
	{
		key: 'potassiumMg',
		label: 'Potassium',
		unit: 'mg',
		column: 'potassium_mg',
		usdaId: '1092',
		max100: 40000,
		parent: null
	}
] as const;

export type ExtraNutrient = (typeof EXTRA_NUTRIENTS)[number];
export type ExtraKey = ExtraNutrient['key'];

/** Extra nutrient values; null or missing means unknown (never 0). */
export type Extras = Partial<Record<ExtraKey, number | null>>;

/** Summed extras: absent when no contributor knew it, `partial` when some did not. */
export type ExtraTotals = Partial<Record<ExtraKey, { value: number; partial: boolean }>>;

export const EXTRA_KEYS: ExtraKey[] = EXTRA_NUTRIENTS.map((n) => n.key);

export const extraByKey = (key: ExtraKey): ExtraNutrient =>
	EXTRA_NUTRIENTS.find((n) => n.key === key)!;
