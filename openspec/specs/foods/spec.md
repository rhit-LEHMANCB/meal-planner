# foods Specification

## Purpose
Gives each user a set of foods to plan and later track: shared reference foods visible to everyone plus custom foods a user creates for themselves, each with nutrition per 100 g and the units it can be measured in.

## Requirements

### Requirement: Users can search foods

The system SHALL let a signed-in user search foods by words in the name, ignoring letter case, across shared foods and the user's own custom foods. A word SHALL also match its singular or plural form ending in "s" or "es". It SHALL return at most 20 results: the user's own foods first, then foods whose name starts with the first word, then shorter names first, then by name.

#### Scenario: Search finds a custom food

- **WHEN** a user who created "Greek yogurt" searches "yog"
- **THEN** "Greek yogurt" is listed

#### Scenario: No match

- **WHEN** a user searches "greek yogurt" and no food matches
- **THEN** the Food tab says no foods match and offers to create "Greek yogurt"

#### Scenario: Plural matches singular

- **WHEN** a user searches "eggs" and the shared food "Egg, whole, raw, fresh" exists
- **THEN** that food is listed

#### Scenario: Name starting with the word ranks first

- **WHEN** a user searches "rice" and shared foods "Rice, white, long-grain, cooked" and "Crackers, rice" exist
- **THEN** "Rice, white, long-grain, cooked" is listed before "Crackers, rice"

### Requirement: Users can create a custom food

The system SHALL let a user create a custom food from the Food tab with a name (1 to 120 characters) and kcal, protein, carbs and fat per 100 g. Each number SHALL be 0 or more, with kcal at most 900 and each macro at most 100. In the same step, the food SHALL be added to the slot with the amount and unit given.

#### Scenario: Create and add

- **WHEN** a user creates "Greek yogurt" with 97 kcal, 9 g protein, 4 g carbs and 5 g fat per 100 g, amount 170 g, for Monday breakfast
- **THEN** the food is saved as theirs, Monday breakfast shows "Greek yogurt 170 g", and a later search for "greek" finds it

#### Scenario: Invalid numbers

- **WHEN** a user submits a custom food with a negative protein value
- **THEN** nothing is saved and the dialog shows an error next to that field

### Requirement: A food's units are grams plus its own units

The system SHALL offer grams for every food, plus each unit defined for that food (for example "each" or "cup"). The default unit SHALL be grams.

#### Scenario: Food with an extra unit

- **WHEN** a user picks a food that has an "each" unit
- **THEN** the unit choices are g and each

#### Scenario: Custom food

- **WHEN** a user picks a custom food they created
- **THEN** the only unit choice is g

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
