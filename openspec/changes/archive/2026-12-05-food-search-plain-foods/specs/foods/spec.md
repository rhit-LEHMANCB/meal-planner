## MODIFIED Requirements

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
