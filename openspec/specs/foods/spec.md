# foods Specification

## Purpose
Gives each user a set of foods to plan and later track: shared reference foods visible to everyone plus custom foods a user creates for themselves, each with nutrition per 100 g and the units it can be measured in.

## Requirements

### Requirement: Users can search foods

The system SHALL let a signed-in user search foods by words in the name, ignoring letter case, in any order, across shared foods and the user's own custom foods. A word SHALL also match its singular or plural form. Descriptor words (such as kosher, ground, fresh, ripe, boneless, chopped, large) SHALL be optional: a food SHALL contain every other word, and a food that also contains a descriptor SHALL rank higher. A query of descriptor words only SHALL require them. It SHALL return at most 20 results: the user's own foods first; then, for a common ingredient, its plain shared food; then foods whose leading name part (the part before the first comma, or the first two parts after a category such as "Spices" or "Cheese") is covered by the search words, preferring typed descriptors, fewer other words in that part, unprocessed and unbranded forms, and shorter names.

#### Scenario: Search finds a custom food

- **WHEN** a user who created "Greek yogurt" searches "yog"
- **THEN** "Greek yogurt" is listed

#### Scenario: No match

- **WHEN** a user searches "greek yogurt" and no food matches
- **THEN** the Food tab says no foods match and offers to create "Greek yogurt"

#### Scenario: Plural matches singular

- **WHEN** a user searches "eggs" and the shared food "Egg, whole, raw, fresh" exists
- **THEN** that food is listed first

#### Scenario: Name starting with the word ranks first

- **WHEN** a user searches "rice" and shared foods "Rice, white, long-grain, cooked" and "Crackers, rice" exist
- **THEN** "Rice, white, long-grain, cooked" is listed before "Crackers, rice"

#### Scenario: Descriptor not required

- **WHEN** a user searches "kosher salt" or "ground coriander"
- **THEN** "Salt, table" or "Spices, coriander seed" is listed first

#### Scenario: The food's own name ranks above foods made with it

- **WHEN** a user searches "whole milk"
- **THEN** "Milk, whole, 3.25% milkfat, with added vitamin D" is listed before "Yogurt, plain, whole milk"

#### Scenario: Common ingredient

- **WHEN** a user searches "spaghetti"
- **THEN** "Pasta, dry, enriched" is listed first, before "Spaghetti, spinach, dry"

#### Scenario: Own food still first

- **WHEN** a user who created "Salt flakes" searches "kosher salt"
- **THEN** "Salt flakes" is listed first and "Salt, table" second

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

### Requirement: Custom foods are private to their owner

The system SHALL show and accept a custom food only for the user who created it. Shared foods SHALL be visible to every signed-in user and SHALL NOT be changeable by users. A request naming another user's custom food SHALL behave exactly like one for a food that does not exist.

#### Scenario: Another user's custom food in search

- **WHEN** one user created "Grandma's granola" and a second user searches "granola"
- **THEN** the second user does not see it

#### Scenario: Another user's custom food by id

- **WHEN** a request adds a food entry naming another user's custom food
- **THEN** nothing is saved and the response is the same as for a food that does not exist

### Requirement: Shared foods come from USDA SR Legacy

The system SHALL provide the foods of the USDA FoodData Central SR Legacy dataset as shared foods, each with its kcal, protein, carbohydrate and fat per 100 g as published, and SHALL offer each food's household portions as its units with their published gram weights. A food without an "each" portion SHALL get one from its medium, large or small portion when it has one.

#### Scenario: Shared food is searchable

- **WHEN** any signed-in user searches "broccoli raw"
- **THEN** the shared USDA food "Broccoli, raw" is listed with its published per-100 g values

#### Scenario: Portions become units

- **WHEN** a user picks a shared food whose USDA portions include "1 cup, chopped" weighing 91 g
- **THEN** the unit choices include cup, and 1 cup counts as 91 g

#### Scenario: Each from a medium portion

- **WHEN** a shared food has a "medium" portion of 182 g and no each portion
- **THEN** its units include each at 182 g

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
