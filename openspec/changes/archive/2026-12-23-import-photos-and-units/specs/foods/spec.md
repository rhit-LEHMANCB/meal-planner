## MODIFIED Requirements

### Requirement: A food's units are grams plus its own units

The system SHALL offer grams for every food, plus each unit defined for that food (for example "each" or "cup"). A food with a unit that is a volume SHALL also offer tsp, tbsp, cup and ml. The default unit SHALL be grams. A user SHALL be able to add, change and remove the units of their own foods, each with a name (1 to 20 characters, not "g", unique per food) and a weight above 0 g.

#### Scenario: Food with an extra unit

- **WHEN** a user picks a food that has an "each" unit
- **THEN** the unit choices are g and each

#### Scenario: Custom food

- **WHEN** a user picks a custom food they created without units or a serving name
- **THEN** the only unit choice is g

#### Scenario: Own unit used in a recipe

- **WHEN** a user's food has a unit "scoop" of 32 g and a recipe row "2 scoop protein powder" is linked to it
- **THEN** the row counts 64 g without asking for a weight

#### Scenario: Duplicate unit

- **WHEN** a user adds a second unit named "bar" to a food that has one
- **THEN** nothing is saved and the form says the unit already exists

#### Scenario: Food with one volume

- **WHEN** a user picks a food whose only unit is a cup of 125 g
- **THEN** the unit choices are g, cup, tsp, tbsp and ml, and 1 tbsp counts as about 7.8 g
