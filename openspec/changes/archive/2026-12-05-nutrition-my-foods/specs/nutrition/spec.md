## ADDED Requirements

### Requirement: Totals cover every label nutrient

The system SHALL compute every label nutrient the same way as calories: per recipe serving, per planned entry and per day. A total for a nutrient SHALL be marked partial when any counted ingredient or entry has a food without a known value for it, and SHALL count only the known values.

#### Scenario: Sodium partly known

- **WHEN** a day holds 100 g of a food with 500 mg sodium per 100 g and 100 g of a food with no sodium value
- **THEN** the day's sodium is 500 mg, marked partial

#### Scenario: All known

- **WHEN** every counted food has a fiber value
- **THEN** the fiber total is not marked partial

### Requirement: The Nutrition page shows label nutrient totals

The Nutrition page SHALL show, for today when the week holds today and as the week's daily average over days with entries, the total of each label nutrient beyond calories and macros, with its unit and a partial marker where needed. Goals SHALL remain for calories, protein, carbs and fat only.

#### Scenario: Today's extras

- **WHEN** today holds a logged protein bar with 300 mg sodium and 2 g saturated fat
- **THEN** the page shows sodium 300 mg and saturated fat 2 g among today's nutrients, with no goal for them

#### Scenario: Weekly average of extras

- **WHEN** Monday has 1,000 mg sodium and Tuesday 2,000 mg and no other day has entries
- **THEN** the weekly average sodium is 1,500 mg

### Requirement: Log entries keep every nutrient

The system SHALL fix all label nutrients of a log entry when it is logged, keeping unknown ones unknown. Later changes or deletion of the food or recipe SHALL NOT change the entry.

#### Scenario: Food deleted after logging

- **WHEN** a user logs 1 protein bar (300 mg sodium) and later deletes the food
- **THEN** the log entry still counts 230 kcal and 300 mg sodium
