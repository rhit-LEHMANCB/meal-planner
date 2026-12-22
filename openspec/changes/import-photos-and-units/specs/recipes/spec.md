## MODIFIED Requirements

### Requirement: Rows can carry a weight in grams

When a linked row's amount cannot be converted to grams from a weight unit, a weight or size written in the row, or the food's units, the system SHALL ask for the row's weight in grams on the form. The weight SHALL be a number above 0 and at most 100,000, is optional, and SHALL be saved with the row. A linked row that does convert SHALL show the weight it counts as when the food's numbers are loaded.

#### Scenario: Weight asked for

- **WHEN** a row "1 bunch cilantro" is linked to a food with no bunch unit
- **THEN** the row shows a grams field and says it adds no nutrition until a weight is entered

#### Scenario: Weight not asked when the unit converts

- **WHEN** a row "200 g rice" is linked to a rice food
- **THEN** no grams field is shown

#### Scenario: Invalid weight

- **WHEN** a user enters -5 as a row's weight in grams
- **THEN** nothing is saved and the row shows that the weight must be more than 0

#### Scenario: Weight not asked when the note states it

- **WHEN** a row "1 can beans" with the note "15 oz" is linked to a food with no can unit
- **THEN** no grams field is shown and the row counts about 425 g
