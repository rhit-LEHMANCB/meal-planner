# Spec Delta

## Purpose

Lets users save foods and recipes they often eat together under one name, and add them all to the plan or the food log in one step.

## ADDED Requirements

### Requirement: Users can create a saved meal

The system SHALL let a user create a saved meal from a form with a name (required, at most 120 characters) and 1 to 30 ordered items. An item SHALL be either a food the user can see, with an amount greater than 0 and one of the units offered for that food, or one of the user's recipes with a whole number of servings from 1 to 99. Names need not be unique. A form that fails validation SHALL save nothing, keep what was typed and show an error at each wrong field.

#### Scenario: Create a meal of foods

- **WHEN** a user names a meal "Usual breakfast", adds Egg 2 each and Bread 1 slice, and saves
- **THEN** My meals lists "Usual breakfast" with both items in that order

#### Scenario: Meal with a recipe

- **WHEN** a user adds 1 serving of their recipe "Granola" to a meal and saves
- **THEN** the meal lists Granola with 1 serving

#### Scenario: No name

- **WHEN** a user saves a meal without a name
- **THEN** nothing is saved, the items stay in the form and an error shows at the name

#### Scenario: No items

- **WHEN** a user saves a meal with a name and no items
- **THEN** nothing is saved and the form says to add at least one item

#### Scenario: Invalid amount

- **WHEN** a user enters 0 as an item's amount and saves
- **THEN** nothing is saved and an error shows at that item

#### Scenario: Someone else's food or recipe

- **WHEN** a request to save a meal names another user's food or recipe
- **THEN** nothing is saved and that item is reported as not available

### Requirement: The number of saved meals is limited

The system SHALL allow at most 100 saved meals per user and SHALL refuse to create more with a message that names the limit.

#### Scenario: At the limit

- **WHEN** a user with 100 saved meals creates another
- **THEN** nothing is saved and the message says that 100 is the most a user can have

### Requirement: Users can save a plan slot as a meal

The system SHALL offer "Save as meal" on every plan slot that has entries. It SHALL ask for a name and create a saved meal from all the slot's entries in their order: a food with its amount and unit, a cook with the servings eaten at that meal, and a leftover as that many servings of its recipe. The plan SHALL not change.

#### Scenario: Save a breakfast

- **WHEN** Tuesday breakfast holds Egg 2 each and Bread 1 slice and the user saves it as "Usual breakfast"
- **THEN** a saved meal with those two items exists and Tuesday breakfast is unchanged

#### Scenario: Slot with a cook

- **WHEN** a slot holds a cook of 6 servings of chili with 2 eaten and the user saves it as a meal
- **THEN** the meal holds 2 servings of chili

#### Scenario: Slot with a leftover

- **WHEN** a slot holds 1 leftover serving of chili and the user saves it as a meal
- **THEN** the meal holds 1 serving of chili

#### Scenario: Empty slot

- **WHEN** a slot has no entries
- **THEN** it does not offer "Save as meal"

### Requirement: Users manage their meals on a My meals page

The system SHALL show a My meals page, linked from the main menu, that lists the user's saved meals by name with each one's items and calories. With no meals it SHALL explain what a saved meal is and link to creating one.

#### Scenario: List

- **WHEN** a user with two saved meals opens My meals
- **THEN** both are listed by name with their items and calories

#### Scenario: Empty

- **WHEN** a user with no saved meals opens My meals
- **THEN** the page explains saved meals and links to creating one

### Requirement: Meal calories come from current foods

The system SHALL compute a meal's calories from the current data of its foods and recipes wherever a meal is shown, and SHALL mark the total as partial when any item has no weight or incomplete nutrition.

#### Scenario: Total

- **WHEN** a meal holds an item of 140 kcal and an item of 80 kcal
- **THEN** it shows 220 kcal

#### Scenario: Food edited later

- **WHEN** a user changes the calories of a food that a meal uses
- **THEN** the meal's calories follow the change

#### Scenario: Partial

- **WHEN** a meal holds a recipe with an unlinked ingredient
- **THEN** its calories are marked partial

### Requirement: Users can edit a saved meal

The system SHALL let the owner change a meal's name and add, change, reorder and remove its items, under the same rules as creating one. Days already planned or logged SHALL not change.

#### Scenario: Change an item

- **WHEN** a user changes Egg from 2 to 3 in a meal already planned on Tuesday
- **THEN** the meal holds 3 and Tuesday still holds 2

#### Scenario: Reorder

- **WHEN** a user moves the second item up and saves
- **THEN** the items are shown and later added in the new order

### Requirement: Users can delete a saved meal

The system SHALL let the owner delete a meal after a confirmation. Planned and logged entries that came from it SHALL stay.

#### Scenario: Delete

- **WHEN** a user confirms deleting a meal that was added to Tuesday
- **THEN** it is no longer listed and Tuesday's entries are unchanged

#### Scenario: Cancel

- **WHEN** a user cancels the confirmation
- **THEN** nothing changes

### Requirement: Users can add a saved meal to a plan slot

The system SHALL let a user pick a saved meal in the plan's Add dialog, showing its items and calories, and add it to the slot. Each item SHALL become an ordinary separate entry, in order, after the entries already there, that can be edited and removed on its own.

#### Scenario: Add a meal of foods

- **WHEN** a user adds "Usual breakfast" (Egg 2 each, Bread 1 slice) to Thursday breakfast
- **THEN** two food entries appear there, Thursday's calories rise by the meal's total, and the week's grocery list includes both amounts

#### Scenario: Change one day

- **WHEN** a user then removes Bread from Thursday breakfast
- **THEN** Egg stays and the saved meal still holds both items

#### Scenario: No saved meals

- **WHEN** a user with no saved meals opens the Meal tab
- **THEN** it says so and links to creating one

### Requirement: Recipe servings in a meal use leftovers first

When a meal is added to the plan, each recipe item SHALL be drawn from a leftover batch of that recipe that was cooked before the slot, is not thrown out, is not past its eat-by on the slot's day and has enough free servings for the whole item, choosing the soonest eat-by. When no batch qualifies, the system SHALL plan a cook of exactly the item's servings with none spare.

#### Scenario: Leftovers cover it

- **WHEN** Sunday's granola batch has 3 free servings and a meal with 1 serving of granola is added to Monday
- **THEN** Monday gets a leftover of 1 serving, 2 stay free, and the grocery list gains nothing for granola

#### Scenario: Nothing cooked yet

- **WHEN** no batch of granola was cooked before the slot
- **THEN** a cook of 1 serving, all eaten at that meal, is planned

#### Scenario: Batch too small

- **WHEN** the only batch has 1 free serving and the item needs 2
- **THEN** a cook of 2 servings is planned and the batch keeps its free serving

#### Scenario: Batch past its eat-by

- **WHEN** the only batch with free servings is past its eat-by on the slot's day
- **THEN** a cook is planned instead

#### Scenario: Two batches

- **WHEN** two batches qualify, with eat-by Wednesday and Friday
- **THEN** the servings come from the one to eat by Wednesday

### Requirement: Adding a meal is all or nothing

The system SHALL add every item of a meal or none of them, on the plan and in the log. When an item cannot be added, for example because its food no longer has the saved unit, the message SHALL name the item. A meal with no items SHALL not be addable. Concurrent requests SHALL never plan more servings from a batch than it has free.

#### Scenario: Unit no longer exists

- **WHEN** a meal holds Protein bar 1 bar, that food no longer has the unit "bar", and the user adds the meal
- **THEN** no entry is added and the message names Protein bar and says to fix the meal

#### Scenario: Last serving taken at the same time

- **WHEN** two requests add a meal that needs the last free serving of a batch at the same moment
- **THEN** one draws the leftover, the other plans a cook, and the batch is not over-drawn

#### Scenario: Empty meal

- **WHEN** a meal's only food was deleted
- **THEN** the meal is still listed as having no items and cannot be added or logged

### Requirement: Users can log a saved meal

The system SHALL let a user log a saved meal from the Nutrition page's quick log to a day of the shown week with an optional meal slot. Each item SHALL become its own log entry with its numbers fixed when logged. Logging SHALL not change the plan or leftovers.

#### Scenario: Log a meal

- **WHEN** a user logs "Usual breakfast" with two items to Wednesday
- **THEN** Wednesday lists two log entries and its logged calories rise by the meal's total

#### Scenario: Leftovers untouched

- **WHEN** a user logs a meal with 1 serving of granola while a batch has 3 free
- **THEN** the batch still has 3 free

#### Scenario: Delete one entry

- **WHEN** a user deletes one of those log entries
- **THEN** the other stays

### Requirement: Saved meals are private to their owner

The system SHALL show and change saved meals only for their owner. Another user's meal SHALL look exactly like one that does not exist, and signed-out visitors SHALL be sent to sign in.

#### Scenario: Another user's meal address

- **WHEN** a user opens, edits or deletes a meal that belongs to someone else by its address
- **THEN** they get the same not-found page as for a missing meal and nothing changes

#### Scenario: Another user's meal on the plan or log

- **WHEN** a request to add or log a meal names another user's meal
- **THEN** nothing is added and it is reported as no longer available

#### Scenario: Signed-out visitor

- **WHEN** a signed-out visitor opens My meals
- **THEN** they are sent to the sign-in page
