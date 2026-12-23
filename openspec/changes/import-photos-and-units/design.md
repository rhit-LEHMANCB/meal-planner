# Design

- **Closest volume.** A missing volume is worked out from the food's volume closest in size, because spoon and cup weights differ a little; the exact unit always wins. 26 of 623 USDA foods with several volumes disagree by more than 25%, so results for those are approximate.
- **Weight written in the note.** Read live from the note, so saved recipes benefit and an edit takes effect at once. A note part counts only when it is nothing but a weight. For cans, packages and other containers, or with "each", it is per item; otherwise it is the whole amount.
- **Typed grams win.** Grams the user typed for an amount the food does not cover beat a written weight (it may be a drained weight). AI estimates do not.
- **Printed nutrition is display only.** The model copies it; it is bounded, never saved and never used in a calculation.
- **5 MB together.** The request limit is 6 MB, and photos shrunk to 1600 px are well under 1 MB each.
