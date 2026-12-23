# Import several photos and convert more units

## Why

A photo import of the back of a meal-kit card gave ingredients with no amounts, because the import takes one photo and the amounts are on the front. Nothing warned the user, and the weights were guesses made without the number of servings. Separately, a food with only a cup weight could not convert tablespoons, teaspoons or millilitres (2,501 of the 3,197 USDA foods with a volume had no tablespoon), and weights and sizes written in the recipe were ignored.

## What Changes

- A photo import takes up to 4 photos of one recipe and uses one AI import.
- The review warns when most ingredients have no amount, and compares its preview with nutrition printed in the source.
- AI weight estimates are told the recipe's servings, and its title when importing.
- Volumes convert into each other; a weight in a row's note ("1 can, 15 oz") and a named size ("2 large eggs") are used.
- Foods with a volume unit also offer tsp, tbsp, cup and ml in the plan and quick log.

## Capabilities

### Modified Capabilities

- `recipe-import`: several photos, missing-amounts warning, printed nutrition comparison, estimates in context.
- `nutrition`: how an amount becomes grams.
- `foods`: units offered for a food.
- `meal-plan`: units accepted for a food entry.
- `recipes`: when a row asks for grams.

## Impact

No schema change. Saved recipes with a note such as "15 oz", a size word or an unlisted volume get new nutrition numbers. Log entries keep theirs. The grocery list still adds amounts per unit and does not convert between units.
