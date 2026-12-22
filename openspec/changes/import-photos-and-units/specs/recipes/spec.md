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

### Requirement: Unlinked rows get a suggested food

When the add or edit form shows a row with a name and no linked food, the system SHALL suggest the best match from a food search on that name, marked as a suggestion. When fewer than three foods contain all of the name's words, the search SHALL also consider foods with some of them; such a food SHALL be suggested only when its leading name part is the name's last word and it has at least half the words. Words that only name a mixture (blend, mix, seasoning, spice, rub, herbs) SHALL NOT count as such a match, and a spice blend or seasoning SHALL match only seasonings and spice mixes, never a single spice or another food whose name mentions seasoning, except the user's own foods with all of its words. The same foods SHALL be offered to AI matching, except that when a row is a bare count, its name is exactly a common ingredient and that ingredient's plain food can weigh it, shared foods that cannot weigh it SHALL be left out unless the row states a size of its own. The plain food SHALL be marked for the AI as the usual choice when the row's name is exactly a common ingredient and the user has no food of their own that matches better. Neither SHALL apply when anything else on the row may ask for a form, part or variety of the food (such as cooked, canned, skin on, zest or whole wheat); how it is cut and what it is for do not count. The user SHALL accept, change or dismiss it. A suggestion SHALL NOT be saved unless accepted, and rows the user has linked or cleared SHALL NOT get suggestions.

#### Scenario: Accept a suggestion

- **WHEN** the edit form suggests "Onions, raw" for the row "1 yellow onion" and the user accepts it and saves
- **THEN** the row is linked to "Onions, raw"

#### Scenario: Ignored suggestion is not saved

- **WHEN** the form suggests a food for a row and the user saves without accepting it
- **THEN** the row is saved with no food

#### Scenario: No suggestion found

- **WHEN** no food matches a row's name
- **THEN** the row shows no suggestion and offers a food search

#### Scenario: Plain food suggested

- **WHEN** the form shows rows "medium ripe avocados", "200 g spaghetti" and "kosher salt"
- **THEN** it suggests "Avocados, raw, all commercial varieties", "Pasta, dry, enriched" and "Salt, table"

#### Scenario: Fewer words

- **WHEN** the form shows a row "italian parsley" and no food contains both words
- **THEN** it suggests "Parsley, fresh"

#### Scenario: Weak partial match not suggested

- **WHEN** the form shows a row "vanilla bean paste" and the only foods with some of its words do not lead with "paste"
- **THEN** the row shows no suggestion

#### Scenario: Spice blend that is not in the list

- **WHEN** a row is "Southwest spice blend" and no seasoning in the list has the word "Southwest"
- **THEN** the row shows no suggestion, and AI matching is offered no food for it

#### Scenario: Count keeps its weight when AI matches

- **WHEN** AI matching runs on a row "6 flour tortillas" and a branded tortilla with no unit weight is also in the list
- **THEN** the branded food is not offered, and the row's weight comes from the chosen food's tortilla unit

#### Scenario: Variety keeps every food

- **WHEN** AI matching runs on a row "3 Roma tomatoes"
- **THEN** every found food is offered and none is marked as the usual choice

#### Scenario: Usual food marked

- **WHEN** AI matching runs on a row "2 large eggs"
- **THEN** the plain raw egg is marked as the usual choice, and it is not for "2 eggs" with the note "hard-boiled"

#### Scenario: Own food comes first

- **WHEN** AI matching runs on a row "6 flour tortillas" and the user has their own "Flour tortillas" food
- **THEN** the user's food is offered first and no shared food is marked as the usual choice
