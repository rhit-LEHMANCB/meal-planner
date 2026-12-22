# Spec Delta

## MODIFIED Requirements

### Requirement: Imports are rate limited per user

The system SHALL refuse an import that a user starts less than 10 seconds after their previous import, of any source, or their previous label read, with a message to wait. A refused attempt SHALL NOT count as an AI import.

#### Scenario: Two imports in quick succession

- **WHEN** a user starts an import and starts another 3 seconds later
- **THEN** the second is refused with a message to wait a few seconds, and the model is not called

#### Scenario: Import right after a label read

- **WHEN** a user reads a food label and starts a recipe import 3 seconds later
- **THEN** the import is refused with a message to wait a few seconds, and the model is not called
