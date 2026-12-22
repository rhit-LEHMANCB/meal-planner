# Tasks

## 1. Serving amounts in the food form

- [ ] 1.1 `food-form.ts`: parse the serving name's amount, weigh the unit as serving size / amount, keep "2/3 cup" in `servingName`, make unknown plural units singular, and round-trip through `foodToFormValues`. Verify specs for every new `foods` scenario ("2/3 cup", "2 cookies", "1 1/2 cups", "½ cup", reopened unchanged, a food saved earlier as "cup" at 55 g) and that the existing specs pass.
- [ ] 1.2 Show the serving through one helper on `/foods` and `/foods/[id]`, and update the form's help text. Verify page specs for "1 bar, 60 g" and "2/3 cup, 55 g".
- [ ] 1.3 Extend `my-foods.integration.spec.ts` with a "2/3 cup" food created, reopened and saved unchanged. Verify it passes on the Neon `dev` branch.

## 2. Label limit

- [ ] 2.1 `schema.ts`: `label_count` and `label_day` on `import_usage`; run `npm run db:generate`. Verify `npm run check:migrations` passes, and apply it to the Neon `dev` branch.
- [ ] 2.2 `import-usage.ts`: `reserveLabel`, `refundLabel`, `labelsLeftToday`, limit 20. Verify `import-usage.integration.spec.ts` on `dev`: the 21st read is refused, parallel reservations cannot pass the limit, a new UTC day resets it, a refund gives one back, and recipe import and matching counts do not change.

## 3. Reading a label

- [ ] 3.1 Move the photo checks to `ai/photo.ts` and the client, error classification and retry loop to `ai/model.ts`. Verify the recipe import and matching specs pass with only import paths changed.
- [ ] 3.2 `ai/label-schema.ts` and `ai/label-extract.ts`: the `save_label` tool, prompt and field-by-field salvage. Verify specs with a fake client: full label, bad fields, keys in `lessThan` or `unreadable` forced to null, refusal, retry, and `reachedModel`. Verify that no log line contains photo data.
- [ ] 3.3 `src/lib/domain/label-import.ts`: label to form values, notices and failures. Verify a spec for each `label-import` scenario on names, blanks, "less than", volume, columns, mismatch, non-US and no label.
- [ ] 3.4 `ai/label-import.ts`: the per-user flow (photo checks, spacing, reserve, model, refund). Verify specs for the order of checks and that a refused file, the spacing and the daily limit never call the model.

## 4. Add food page

- [ ] 4.1 Extract the shrinking photo input into a component used by `/recipes/import`. Verify the recipe import page specs pass.
- [ ] 4.2 `/foods/new`: `read` and `save` actions, the reads left in `load`, and typed values echoed on failure. Verify route specs: signed out, success saves nothing, each failure's message and status, typed values kept, and save as before.
- [ ] 4.3 The "Fill from a label photo" panel with its notices, busy state and count, announced to screen readers. Verify component specs for each notice and for the food form's fields being sent with the photo.
- [ ] 4.4 Reword the AI rule in `CLAUDE.md` and `openspec/config.yaml`, and document label import in `CLAUDE.md` (limit, mL rule, serving amounts, helpers). Verify the text matches the code.

## 5. Integration checks

- [ ] 5.1 Run `npm run lint`, `npm run check`, `npm test` (with `TEST_DATABASE_URL` on the Neon `dev` branch), `npm run build`, `npm run check:server` and `npm run check:migrations`. Verify all pass.
