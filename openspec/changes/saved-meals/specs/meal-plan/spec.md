# Spec Delta

## MODIFIED Requirements

### Requirement: Adding happens in a dialog opened from a slot

The system SHALL open an Add dialog when the user chooses Add in a slot. The dialog SHALL name the slot (for example "Add to Tue dinner") and SHALL offer four tabs: Recipe (add a cook), Leftover (draw from a batch), Food (add or create a food) and Meal (add a saved meal). It SHALL be usable with the keyboard alone and SHALL close without saving on Cancel or Escape.

#### Scenario: Open the dialog

- **WHEN** a user chooses Add in Tuesday dinner
- **THEN** a dialog titled "Add to Tue dinner" opens with Recipe, Leftover, Food and Meal tabs

#### Scenario: Cancel

- **WHEN** a user opens the dialog, fills in fields and presses Escape
- **THEN** the dialog closes and the plan is unchanged
