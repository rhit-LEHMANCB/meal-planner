## ADDED Requirements

### Requirement: The recipe page shows a Nutrition Facts panel

The recipe page SHALL show a Nutrition Facts panel per serving with calories, protein, carbs and fat and every other label nutrient that any counted ingredient's food knows, each marked partial when some counted ingredient's food lacks it. Nutrients no counted food knows SHALL be left out.

#### Scenario: Panel with sodium

- **WHEN** a 2-serving recipe uses 4 bar of a food whose bar is 60 g with 500 mg sodium per 100 g
- **THEN** the panel shows 600 mg sodium per serving

#### Scenario: Partly known nutrient

- **WHEN** a recipe's linked foods know fiber for one ingredient and not for another
- **THEN** the panel shows the fiber of the known one, marked partial

#### Scenario: Unknown everywhere

- **WHEN** no linked food knows added sugars
- **THEN** the panel does not list added sugars
