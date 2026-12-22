import { open } from '../helpers';
import { deleteOwnFoods, expect, ownFoodLinks, shot, test } from './support';

test('delete all qa-nlp- data', async ({ page, other }) => {
	test.setTimeout(180_000);
	await deleteOwnFoods(page);
	await expect(await ownFoodLinks(page)).toHaveCount(0);
	await expect(await ownFoodLinks(other)).toHaveCount(0);
	await open(page, '/plan?week=2031-10-06');
	await expect(page.getByText(/qa-nlp-/)).toHaveCount(0);
	await open(page, '/recipes?q=qa-');
	await expect(page.getByRole('link', { name: /qa-nlp-/ })).toHaveCount(0);
	await open(page, '/nutrition');
	await expect(page.getByText(/qa-nlp-/)).toHaveCount(0);
	await open(page, '/foods/new');
	console.log(await page.getByTestId('labels-left').textContent());
	await open(page, '/foods?q=qa-nlp');
	await shot(page, 'cleanup-my-foods');
});
