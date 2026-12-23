## MODIFIED Requirements

### Requirement: An amount's weight in grams

The system SHALL convert an amount to grams with, in order: the weight units mg, g, kg, oz and lb; for an ingredient row, a weight written in its note; for a counted ingredient row that names a size, the linked food's unit of that size; a unit defined for the linked food (an amount with no unit uses the food's "each" unit); for a counted ingredient row, the linked food's unit for one item that the row's name ends with ("flour tortillas" and a tortilla unit), unless the row states a size of its own (such as large, big, jumbo, giant, mini, bite-size, burrito-size or a measured size like 10-inch; how the item is cut is not its size) or the unit is a whole cut of meat or fish such as a fillet; a volume worked out from the food's volume unit closest in size; or, for an ingredient row, the weight in grams entered on that row. A weight written in a note SHALL count once per item for containers such as cans and packages or when marked "each", and otherwise as the weight of the whole amount. The size of the package an amount is taken from SHALL NOT count as its weight, and a size in a note SHALL count only when it stands alone. A weight the user typed on a row whose amount the food's units do not cover SHALL win over a written weight or size. An amount none of these covers SHALL have no weight.

#### Scenario: Weight unit

- **WHEN** a row is "1 lb ground turkey" linked to a turkey food
- **THEN** its weight is 453.6 g

#### Scenario: Food unit

- **WHEN** a row is "2 cup rice" linked to a food whose cup unit is 185 g
- **THEN** its weight is 370 g

#### Scenario: Count with an each unit

- **WHEN** a row is "2 onions" with no unit, linked to a food whose each unit is 110 g
- **THEN** its weight is 220 g

#### Scenario: Grams entered on the row

- **WHEN** a row is "1 bunch cilantro" linked to a food with no bunch unit and the row's weight is 60 g
- **THEN** its weight is 60 g

#### Scenario: Volume worked out from another

- **WHEN** a row is "2 tbsp flour" linked to a food whose only volume is a cup of 125 g
- **THEN** its weight is about 15.6 g

#### Scenario: Weight written in the recipe

- **WHEN** a row is "2 cans beans" with the note "15 oz, drained", linked to a food whose can unit is 254 g
- **THEN** its weight is about 850 g

#### Scenario: Note that is not a weight

- **WHEN** a row's note is "cut into 2 oz pieces"
- **THEN** the note does not change its weight

#### Scenario: Package an amount comes from

- **WHEN** a row is "3 tbsp tomato paste" with the note "6 oz can"
- **THEN** its weight comes from the food's volume, not from the can

#### Scenario: How to cut it is not a size

- **WHEN** a row is "1 onion" with the note "small dice"
- **THEN** its weight is the food's each unit

#### Scenario: Named size

- **WHEN** a row is "2 large eggs" linked to a food with each 44 g and large 50 g
- **THEN** its weight is 100 g

#### Scenario: Count of the item a unit names

- **WHEN** a row is "6 flour tortillas" linked to a food with no each unit and a tortilla unit of 32 g
- **THEN** its weight is 192 g

#### Scenario: Large item without its own weight

- **WHEN** a row is "6 large flour tortillas" linked to that food
- **THEN** the unit does not give its weight, and the row can carry a weight in grams

#### Scenario: Weight of each item

- **WHEN** a user pastes the line "2 (6 oz) salmon fillets" and links the row to a food
- **THEN** the note reads "6 oz each" and its weight is about 340 g

### Requirement: Users can log food off the plan

The system SHALL let a user log a food with a positive amount and a unit (grams or one of the units offered for the food), or one of their recipes with a positive number of servings, to any day of the shown week with an optional meal slot. The entry's calories and macros SHALL be fixed when it is logged. A food whose amount has no weight SHALL NOT be logged.

#### Scenario: Log a food

- **WHEN** a user logs 1 each of an apple food (each = 182 g, 52 kcal per 100 g) on Tuesday
- **THEN** Tuesday's logged part rises by 95 kcal and the entry is listed under Tuesday

#### Scenario: Log a recipe

- **WHEN** a user logs 1.5 servings of a 400 kcal-per-serving recipe on Wednesday
- **THEN** Wednesday's logged part rises by 600 kcal

#### Scenario: Snapshot at log time

- **WHEN** a user logs a recipe and later adds an ingredient to that recipe
- **THEN** the log entry keeps the calories it had when logged

#### Scenario: Invalid amount

- **WHEN** a user logs 0 g of a food
- **THEN** nothing is saved and the form shows that the amount must be more than 0
