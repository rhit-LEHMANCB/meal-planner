# Spec Delta

## MODIFIED Requirements

### Requirement: Users can create a custom food

The system SHALL let a user create a food of their own with a name (1 to 120 characters), a serving size in grams (above 0, at most 5,000) with an optional serving name that may start with an amount ("2/3 cup"), and the label's values per serving, or values per 100 g. Calories, protein, carbs and fat SHALL be required; the other label nutrients SHALL be optional. Values SHALL be stored per 100 g. The serving name SHALL become a unit weighing the serving size divided by its amount. The form SHALL open from My foods and from "New food" in the plan's Food tab, the recipe food search and the quick log; from the plan, the new food SHALL also be added to the slot.

#### Scenario: Create and add

- **WHEN** a user creates "Greek yogurt" with 97 kcal, 9 g protein, 4 g carbs and 5 g fat per 100 g from the plan's Food tab, amount 170 g, for Monday breakfast
- **THEN** the food is saved as theirs, Monday breakfast shows "Greek yogurt 170 g", and a later search for "greek" finds it

#### Scenario: Entered per serving

- **WHEN** a user creates "Protein bar" with serving "1 bar" of 60 g and per serving 230 kcal, 20 g protein, 25 g carbs, 8 g fat and 300 mg sodium
- **THEN** it is stored per 100 g as 383.3 kcal, 33.3 g protein, 41.7 g carbs, 13.3 g fat and 500 mg sodium, and "bar" is one of its units at 60 g

#### Scenario: Serving of part of a unit

- **WHEN** a user creates "Granola" with serving name "2/3 cup" and serving size 55 g
- **THEN** "cup" is one of its units at 82.5 g, and its page shows the serving as 2/3 cup, 55 g

#### Scenario: Serving of several pieces

- **WHEN** a user creates "Cookies" with serving name "2 cookies" and serving size 30 g
- **THEN** "cookie" is one of its units at 15 g

#### Scenario: Reopened unchanged

- **WHEN** a user opens "Granola" to edit and saves it without changes
- **THEN** its serving, values and units are the same as before

#### Scenario: Food saved before this rule

- **WHEN** a food was saved earlier with "cup" as its serving at 55 g
- **THEN** it keeps "cup" at 55 g until its owner changes it

#### Scenario: Older unit named after the whole serving

- **WHEN** a food saved earlier has the serving "½ cup" at 55 g and a unit "½ cup", and its owner changes the serving size to 60 g
- **THEN** the unit "½ cup" weighs 60 g and no other unit is added

#### Scenario: Invalid numbers

- **WHEN** a user submits a food with a negative protein value
- **THEN** nothing is saved and the form shows an error next to that field

#### Scenario: Part larger than its whole

- **WHEN** a user enters 10 g saturated fat with 8 g total fat, or 30 g sugars with 25 g carbs, per serving
- **THEN** nothing is saved and the form says the part cannot exceed its total

#### Scenario: Unknown is not zero

- **WHEN** a user leaves fiber blank
- **THEN** the food's fiber is unknown, and its panel shows fiber as not given rather than 0 g
