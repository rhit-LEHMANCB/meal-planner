# recipes Specification

## Purpose
Lets a signed-in user keep their own collection of recipes, with ingredients and steps, as the base for meal planning and grocery lists.

## Requirements

### Requirement: Users can create a recipe

The system SHALL let a signed-in user create a recipe with a title, a number of servings, an optional total time in minutes, an optional source link, ingredient rows and instruction steps. Each ingredient row SHALL have an optional amount, unit and note and a name. Title and servings SHALL be required.

#### Scenario: Create a complete recipe

- **WHEN** a user submits a title, 6 servings, 3 ingredient rows and 2 steps
- **THEN** the recipe is saved and the user sees its detail page with the ingredients and steps in the order entered

#### Scenario: Missing title

- **WHEN** a user submits the form with an empty title
- **THEN** nothing is saved and the form shows that the title is required

#### Scenario: Invalid servings

- **WHEN** a user enters 0, a negative number, a fraction or text for servings
- **THEN** nothing is saved and the form shows that servings must be a whole number of at least 1

#### Scenario: Invalid source link

- **WHEN** a user enters a source link that is not an http or https address
- **THEN** nothing is saved and the form shows that the link is not valid

#### Scenario: Invalid amount

- **WHEN** a user enters "a handful" or a negative number as an ingredient row's amount
- **THEN** nothing is saved and the form shows that the amount must be a number or a fraction such as 1/2, next to that row

#### Scenario: Row without a name

- **WHEN** a user fills in an amount and unit on a row but leaves its name empty
- **THEN** nothing is saved and the form shows that the row needs a name

### Requirement: Ingredients and steps keep their order

The system SHALL store ingredients as one row each with its amount, unit, name and note, and steps as one text each, and SHALL display and edit them in the order the user entered. Empty ingredient rows and blank step lines SHALL be dropped on save.

#### Scenario: Order is preserved

- **WHEN** a user saves ingredient rows named "flour", "eggs", "milk" in that order and reopens the recipe
- **THEN** they appear as flour, eggs, milk

#### Scenario: Blank lines dropped

- **WHEN** a user saves a recipe with an ingredient row whose fields are all empty, or a step list containing empty lines
- **THEN** the empty row and the empty lines are not saved

#### Scenario: Recipe with no ingredients

- **WHEN** a user saves a recipe with no ingredient rows
- **THEN** the recipe is saved and its detail page shows that it has no ingredients yet

### Requirement: Users can list and search their recipes

The system SHALL list the signed-in user's recipes, newest first, and SHALL let them filter by words in the title, ignoring letter case.

#### Scenario: List shows only own recipes

- **WHEN** two users each have recipes and one of them opens the recipe list
- **THEN** only that user's recipes appear

#### Scenario: Search by title

- **WHEN** a user searches for "chili" and has recipes "Turkey Chili" and "Lemon Pasta"
- **THEN** only "Turkey Chili" is listed

#### Scenario: Nothing found

- **WHEN** a search matches no recipes
- **THEN** the list says no recipes match and offers to clear the search

#### Scenario: No recipes yet

- **WHEN** a user with no recipes opens the list
- **THEN** the page invites them to add their first recipe

### Requirement: Users can view a recipe

The system SHALL show a recipe's title, servings, total time, source link, ingredients and steps to its owner.

#### Scenario: View detail

- **WHEN** a user opens one of their recipes
- **THEN** they see all its fields, and the source link opens in a new tab

### Requirement: Users can edit a recipe

The system SHALL let the owner change any field of a recipe, including adding, removing and reordering ingredient rows and steps and changing a row's amount, unit, name and note, under the same validation as creation.

#### Scenario: Edit title and steps

- **WHEN** a user changes the title and removes the second step and saves
- **THEN** the detail page shows the new title and the remaining steps in order

#### Scenario: Edit fails validation

- **WHEN** a user clears the title on the edit form and saves
- **THEN** nothing changes and the form shows that the title is required

#### Scenario: Reorder ingredients

- **WHEN** a user moves the third ingredient row to the top and saves
- **THEN** the recipe lists that ingredient first and the others in their previous order

### Requirement: Users can delete a recipe

The system SHALL let the owner delete a recipe after an explicit confirmation. Deleting SHALL remove the recipe and its ingredient lines. When the recipe is on the plan, the confirmation SHALL say how many planned meals use it, and deleting SHALL also remove those planned meals (cooks and leftovers) and the recipe's leftover batches.

#### Scenario: Confirm delete

- **WHEN** a user chooses Delete and confirms
- **THEN** the recipe no longer appears in the list or at its address

#### Scenario: Cancel delete

- **WHEN** a user chooses Delete and cancels
- **THEN** the recipe is unchanged

#### Scenario: Delete a recipe that is on the plan

- **WHEN** a recipe is used by 3 planned meals and the user chooses Delete
- **THEN** the confirmation says it is on 3 planned meals, and confirming removes the recipe, those 3 meals and its leftover batches from the plan and the leftovers page

### Requirement: Recipes are private to their owner

The system SHALL allow only a recipe's owner to read, change or delete it. A request for another user's recipe SHALL behave exactly like a request for a recipe that does not exist.

#### Scenario: Another user's recipe address

- **WHEN** a user opens the address of a recipe owned by someone else
- **THEN** they see the same not-found page as for a missing recipe

#### Scenario: Edit or delete another user's recipe

- **WHEN** a user submits an edit or delete for a recipe owned by someone else
- **THEN** the recipe is unchanged and the response is not-found

#### Scenario: Signed-out access

- **WHEN** a visitor without a session requests any recipe page
- **THEN** they are redirected to the sign-in page

### Requirement: Editing keeps ingredient details

The system SHALL keep each ingredient row's amount, unit, name and note through an edit unless the user changes them. Changing other fields, reordering rows, or adding and removing other rows SHALL NOT alter a row's stored details.

#### Scenario: Edit the title of an imported recipe

- **WHEN** a user opens an imported recipe whose rows have amounts, units and notes, changes only the title and saves
- **THEN** every ingredient row still has the same amount, unit, name and note

#### Scenario: Change one row

- **WHEN** a user changes one row's amount from 1 to 2 and saves
- **THEN** that row has amount 2 and its line on the detail page shows 2, and every other row is unchanged

#### Scenario: Reorder keeps details

- **WHEN** a user moves a row with amount 2, unit "tbsp" and note "divided" to another position and saves
- **THEN** the row has the same amount, unit, name and note in its new position

### Requirement: Ingredient rows show their status

The system SHALL show a status chip on every ingredient row in the add and edit forms: "Parsed" when the amount is understood and its unit, if it has one, is recognized (a count such as "2 eggs" needs no unit), "Check" when the amount is missing or unreadable or the unit is not recognized, and "No amount" for rows such as "salt to taste". The status SHALL follow the row's current fields.

#### Scenario: Chip follows edits

- **WHEN** a user changes a row's unit from "cup" to "scoop"
- **THEN** the row's chip changes from "Parsed" to "Check" after saving

### Requirement: Several ingredient lines can be added at once

The system SHALL let a user paste several ingredient lines into the add and edit forms and turn them into rows, one per non-blank line, split into amount, unit, name and note by the built-in line parser without using AI.

#### Scenario: Paste lines

- **WHEN** a user pastes "1 lb ground turkey", "2 tbsp chili powder" and "Salt to taste" and chooses to add them
- **THEN** three rows are added after the existing rows, with amount 1 and unit lb, amount 2 and unit tbsp, and no amount with a "No amount" chip

### Requirement: Older plain-text ingredients are pre-filled when edited

The system SHALL show ingredients that were saved as plain lines, before rows existed, as rows pre-filled by the built-in line parser when the recipe is opened for editing. The stored recipe SHALL NOT change until the user saves.

#### Scenario: Edit an older recipe

- **WHEN** a user opens the edit form of a recipe whose ingredient lines were saved as plain text, such as "1 cup rice"
- **THEN** the row shows amount 1, unit cup and name "rice", and the recipe is unchanged until they save

#### Scenario: Cancel editing an older recipe

- **WHEN** a user opens the edit form of such a recipe and cancels
- **THEN** its ingredients are stored exactly as before

### Requirement: Ingredient rows can be linked to a food

The system SHALL let a user link each ingredient row on the recipe add and edit forms to a food they can see (shared or their own), change the link or clear it, by searching foods by name. The link SHALL be saved with the recipe and kept through edits that do not change it, like the row's other details.

#### Scenario: Link a row

- **WHEN** a user searches "chicken breast" on a row, picks a shared chicken breast food and saves
- **THEN** the row is linked to that food and the edit form shows it on the next visit

#### Scenario: Clear a link

- **WHEN** a user clears a row's linked food and saves
- **THEN** the row has no food and no longer counts toward the recipe's nutrition

#### Scenario: Another user's custom food

- **WHEN** a save names another user's custom food on a row
- **THEN** nothing is saved and the row shows that the food was not found

### Requirement: Unlinked rows get a suggested food

When the add or edit form shows a row with a name and no linked food, the system SHALL suggest the best match from a food search on that name, marked as a suggestion. When fewer than three foods contain all of the name's words, the search SHALL also consider foods with some of them; such a food SHALL be suggested only when its leading name part is the name's last word and it has at least half the words. Words that only name a mixture (blend, mix, seasoning, spice, rub, herbs) SHALL NOT count as such a match, and a spice blend or seasoning SHALL match only seasonings and spice mixes, never a single spice or another food whose name mentions seasoning, except the user's own foods with all of its words. The same foods SHALL be offered to AI matching, except that when a row is a bare count, its name is exactly a common ingredient and that ingredient's plain food can weigh it, shared foods that cannot weigh it SHALL be left out. Every food SHALL be offered when the row states a size of its own or anything else on it may ask for a form, part or variety of the food (such as cooked, canned, skin on, zest or whole wheat); how it is cut and what it is for do not count. The user SHALL accept, change or dismiss it. A suggestion SHALL NOT be saved unless accepted, and rows the user has linked or cleared SHALL NOT get suggestions.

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
- **THEN** every found food is offered

#### Scenario: Own food is always offered

- **WHEN** AI matching runs on a row "6 flour tortillas" and the user has their own "Flour tortillas" food with no weight per tortilla
- **THEN** the user's food is still offered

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

### Requirement: The recipe page shows nutrition per serving and estimated weights

The system SHALL show on a recipe's detail page its calories, protein, carbs and fat per serving, and, when the recipe is partial, how many ingredients have no nutrition. Each ingredient row SHALL show whether it counts toward nutrition. When any counted row's weight is an AI estimate, the page SHALL say how many weights are estimates.

#### Scenario: Per serving shown

- **WHEN** a user opens a recipe whose rows are all linked with weights
- **THEN** the page shows kcal, protein, carbs and fat per serving and no partial note

#### Scenario: Partial note

- **WHEN** a user opens a recipe where 2 of 8 rows have no nutrition
- **THEN** the page shows the per-serving numbers and says 2 of 8 ingredients have no nutrition

#### Scenario: Estimated weights noted

- **WHEN** a user opens a recipe where 2 counted rows use AI-estimated weights
- **THEN** the page says the nutrition includes 2 estimated weights

### Requirement: Saved recipes can be matched with AI

The edit form SHALL offer "Match with AI", which matches the form's current rows the same way an import does, filling only rows that have no food and rows that have no weight where one is needed. Rows the user linked, cleared or gave a weight SHALL NOT change. Nothing SHALL be saved until the user saves the form. It SHALL use the same daily matching cap and the 10 second spacing between AI requests.

#### Scenario: Only open rows filled

- **WHEN** a user presses "Match with AI" on a recipe with 3 unlinked rows and 2 linked rows
- **THEN** the 3 unlinked rows get foods marked "AI match" and the 2 linked rows keep their foods

#### Scenario: Cleared row stays cleared

- **WHEN** a user cleared a row's food and then presses "Match with AI"
- **THEN** that row stays without a food

#### Scenario: Not saved until save

- **WHEN** a user presses "Match with AI" and then cancels the edit
- **THEN** the recipe is unchanged

#### Scenario: Cap reached

- **WHEN** a user at the daily matching cap presses "Match with AI"
- **THEN** no row changes and the form says AI matching is unavailable until tomorrow

### Requirement: AI weight estimates are marked on the forms

The add, edit and import review forms SHALL show a row whose weight is an AI estimate as "AI estimate: N g" in its grams field. Saving SHALL keep the marker until the user edits the weight.

#### Scenario: Estimate kept through a save

- **WHEN** a user saves an imported recipe with an AI-estimated 60 g row and opens it for editing
- **THEN** the row still shows "AI estimate: 60 g"

#### Scenario: Edited weight is the user's

- **WHEN** the user types 50 into that row's grams and saves
- **THEN** the row shows 50 g with no estimate marker

### Requirement: The recipe page shows a Nutrition Facts panel

The recipe page SHALL show a Nutrition Facts panel per serving with calories, protein, carbs and fat and every other label nutrient that any counted ingredient's food knows, each marked partial when some counted ingredient's food lacks it. Nutrients no counted food knows SHALL be left out.

#### Scenario: Panel with sodium

- **WHEN** a 2-serving recipe uses 4 bar of a food whose bar is 60 g with 500 mg sodium per 100 g
- **THEN** the panel shows 600 mg sodium per serving

#### Scenario: Partly known nutrient

- **WHEN** a recipe's linked foods know fiber for one ingredient and not for another
- **THEN** the panel shows the fiber of the known one, marked partial

#### Scenario: Unknown everywhere

- **WHEN** no linked food knows added sugars
- **THEN** the panel does not list added sugars
