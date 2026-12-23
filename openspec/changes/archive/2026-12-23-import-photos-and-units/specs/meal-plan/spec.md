## MODIFIED Requirements

### Requirement: Users can add a food

The system SHALL let a user add a food to a slot with a positive amount and a unit. The unit SHALL be grams or one of the units offered for that food (see the foods capability). The entry SHALL show the food's name and the amount with its unit.

#### Scenario: Add a food in grams

- **WHEN** a user adds Greek yogurt with amount 170 and unit g to Monday breakfast
- **THEN** Monday breakfast shows "Greek yogurt" with "170 g"

#### Scenario: Unit the food does not have

- **WHEN** a request adds a food with a unit that is neither g nor one of the units offered for that food
- **THEN** nothing is saved and an error is shown
