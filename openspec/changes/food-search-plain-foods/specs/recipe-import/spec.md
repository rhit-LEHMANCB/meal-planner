## MODIFIED Requirements

### Requirement: Imports match ingredients to foods with AI

After an import is parsed, from any source including links with structured recipe data, the system SHALL offer the AI up to 8 candidate foods per ingredient row, found by searching foods the user can see, and SHALL link each row to the candidate the AI chooses, or to none. When fewer than three foods contain all of a row's name words, the candidates SHALL also include foods with some of them. At most the first 100 rows SHALL be matched.

#### Scenario: Rows matched

- **WHEN** a user imports a recipe with "1 lb ground turkey" and "1 yellow onion"
- **THEN** the review shows the turkey row linked to a turkey food and the onion row linked to an onion food, both marked "AI match"

#### Scenario: Matched foods shown

- **WHEN** the user views the review of an import whose rows were matched
- **THEN** each matched row shows its food marked "AI match" with controls to change or clear it, and no calories or macros come from anything but the linked foods

#### Scenario: Structured-data link matched too

- **WHEN** a user imports a link with schema.org Recipe data
- **THEN** its rows are matched the same way, and the import still does not count toward the daily AI import limit

#### Scenario: No candidates

- **WHEN** no food matches a row's name
- **THEN** the row has no food

#### Scenario: Plain foods offered

- **WHEN** a user imports a recipe with "1 cup whole milk" and "1 tsp kosher salt"
- **THEN** the milk row's candidates include "Milk, whole, 3.25% milkfat, with added vitamin D" first and the salt row's include "Salt, table" first
