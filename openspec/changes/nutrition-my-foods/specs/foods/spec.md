## MODIFIED Requirements

### Requirement: Users can create a custom food

The system SHALL let a user create a food of their own with a name (1 to 120 characters), a serving size in grams (above 0, at most 5,000) with an optional serving name, and the label's values per serving, or values per 100 g. Calories, protein, carbs and fat SHALL be required; the other label nutrients SHALL be optional. Values SHALL be stored per 100 g. The form SHALL open from My foods and from "New food" in the plan's Food tab, the recipe food search and the quick log; from the plan, the new food SHALL also be added to the slot.

#### Scenario: Create and add

- **WHEN** a user creates "Greek yogurt" with 97 kcal, 9 g protein, 4 g carbs and 5 g fat per 100 g from the plan's Food tab, amount 170 g, for Monday breakfast
- **THEN** the food is saved as theirs, Monday breakfast shows "Greek yogurt 170 g", and a later search for "greek" finds it

#### Scenario: Entered per serving

- **WHEN** a user creates "Protein bar" with serving "1 bar" of 60 g and per serving 230 kcal, 20 g protein, 25 g carbs, 8 g fat and 300 mg sodium
- **THEN** it is stored per 100 g as 383.3 kcal, 33.3 g protein, 41.7 g carbs, 13.3 g fat and 500 mg sodium, and "bar" is one of its units at 60 g

#### Scenario: Invalid numbers

- **WHEN** a user submits a food with a negative protein value
- **THEN** nothing is saved and the form shows an error next to that field

#### Scenario: Part larger than its whole

- **WHEN** a user enters 10 g saturated fat with 8 g total fat, or 30 g sugars with 25 g carbs, per serving
- **THEN** nothing is saved and the form says the part cannot exceed its total

#### Scenario: Unknown is not zero

- **WHEN** a user leaves fiber blank
- **THEN** the food's fiber is unknown, and its panel shows fiber as not given rather than 0 g

### Requirement: A food's units are grams plus its own units

The system SHALL offer grams for every food, plus each unit defined for that food (for example "each" or "cup"). The default unit SHALL be grams. A user SHALL be able to add, change and remove the units of their own foods, each with a name (1 to 20 characters, not "g", unique per food) and a weight above 0 g.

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

## ADDED Requirements

### Requirement: Users manage their foods on a My foods page

The system SHALL show a signed-in user a My foods page listing their own foods by name, with a search, and a page per food with its Nutrition Facts panel per serving (or per 100 g when no serving is set) and its units. Shared foods SHALL have the same page, read-only. Signed-out visitors SHALL be redirected to sign-in.

#### Scenario: List own foods

- **WHEN** a user with foods "Protein bar" and "Granola" opens My foods
- **THEN** both are listed with their calories per serving, and no shared or other users' foods are listed

#### Scenario: Shared food page

- **WHEN** a user opens the page of the shared food "Broccoli, raw"
- **THEN** it shows the panel and units with no edit or delete controls

#### Scenario: Empty

- **WHEN** a user with no foods opens My foods
- **THEN** the page invites them to add their first food

### Requirement: Users can edit their foods

The system SHALL let a user change any field and unit of their own food under the same rules as creating it. Planned meals and recipes using it SHALL reflect the change the next time they are shown; log entries SHALL keep their numbers.

#### Scenario: Edit calories

- **WHEN** a user changes "Granola" from 450 to 420 kcal per 100 g
- **THEN** a recipe using 100 g of it shows 30 kcal less, and an earlier log entry of it is unchanged

### Requirement: Users can delete their foods

The system SHALL let a user delete their own food after a confirmation that says how many recipe rows, planned entries and log entries use it. Deleting SHALL, in one step, remove the food and its units, unlink recipe rows (keeping their amounts and grams), remove planned food entries of it, and keep log entries with their numbers.

#### Scenario: Delete a used food

- **WHEN** a food is used by 2 recipe rows, 1 planned entry and 3 log entries and the user confirms deleting it
- **THEN** the confirmation named those counts, the recipe rows have no food, the planned entry is gone, the 3 log entries still show their calories, and the food no longer appears in search

#### Scenario: Cancel

- **WHEN** a user cancels the delete confirmation
- **THEN** nothing changes

### Requirement: Users can copy a shared food

The system SHALL let a user copy a shared food into their own foods with the same name followed by " (copy)", all its nutrients and its units. The copy SHALL be independent of the original.

#### Scenario: Copy and adjust

- **WHEN** a user copies "Broccoli, raw" and changes the copy's calories
- **THEN** the copy is theirs and editable, and "Broccoli, raw" is unchanged

### Requirement: Foods carry the US label nutrients

The system SHALL store per 100 g, for every food, calories, protein, carbs and fat, and when known saturated fat, trans fat, cholesterol, sodium, fiber, total sugars, added sugars, vitamin D, calcium, iron and potassium. Shared USDA foods SHALL carry the extras USDA publishes for them; extras USDA does not publish SHALL be unknown.

#### Scenario: USDA extras

- **WHEN** a user opens the shared food "Broccoli, raw"
- **THEN** its panel shows its USDA fiber, sodium, potassium and other published values, and added sugars as not given

### Requirement: Other users' foods stay private when managed

The system SHALL let only a food's owner view its page, edit, delete or copy it. Another user's food SHALL behave exactly like a food that does not exist, and shared foods SHALL NOT be editable or deletable by anyone.

#### Scenario: Another user's food page

- **WHEN** a user opens the address of another user's food
- **THEN** they see the same not-found page as for a missing food

#### Scenario: Edit a shared food

- **WHEN** a user submits an edit or delete for a shared food
- **THEN** nothing changes and the response is not-found
