## MODIFIED Requirements

### Requirement: Unlinked rows get a suggested food

When the add or edit form shows a row with a name and no linked food, the system SHALL suggest the best match from a food search on that name, marked as a suggestion. When fewer than three foods contain all of the name's words, the search SHALL also consider foods with some of them; such a food SHALL be suggested only when its leading name part is the name's last word and it has at least half the words. The user SHALL accept, change or dismiss it. A suggestion SHALL NOT be saved unless accepted, and rows the user has linked or cleared SHALL NOT get suggestions.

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
