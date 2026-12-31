# Spec Delta

## MODIFIED Requirements

### Requirement: Users can delete their foods

The system SHALL let a user delete their own food after a confirmation that says how many recipe rows, planned entries, saved meals and log entries use it. Deleting SHALL, in one step, remove the food and its units, unlink recipe rows (keeping their amounts and grams), remove planned food entries of it, remove it from saved meals, and keep log entries with their numbers.

#### Scenario: Delete a used food

- **WHEN** a food is used by 2 recipe rows, 1 planned entry and 3 log entries and the user confirms deleting it
- **THEN** the confirmation named those counts, the recipe rows have no food, the planned entry is gone, the 3 log entries still show their calories, and the food no longer appears in search

#### Scenario: Delete a food in a saved meal

- **WHEN** a food is in 1 saved meal with one other item and the user confirms deleting it
- **THEN** the confirmation said it is in 1 saved meal, and that meal keeps the other item

#### Scenario: Cancel

- **WHEN** a user cancels the delete confirmation
- **THEN** nothing changes
