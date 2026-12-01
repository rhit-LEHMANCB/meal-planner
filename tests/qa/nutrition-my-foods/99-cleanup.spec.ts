import { test, expect, open, clearWeeks, clearLogs, cleanupRecipes, mondayOf, todayUtc, ALL_WEEKS, deleteFoodsByPrefix } from './support';

test.describe.configure({ mode: 'serial' });

test('Cleanup: qa- plan entries, log entries, recipes and foods (both QA accounts)', async ({ page, other, browser }) => {
	test.setTimeout(400_000);
	await clearLogs(page, [...ALL_WEEKS, mondayOf(todayUtc())]);
	await clearWeeks(page, ALL_WEEKS);
	await cleanupRecipes(browser);
	const mine = await deleteFoodsByPrefix(page, 'qa-');
	await deleteFoodsByPrefix(page, 'Broccoli, raw (copy)');
	const theirs = await deleteFoodsByPrefix(other, 'qa-');
	console.log(`DELETED foods: user ${mine}, other ${theirs}`);
	await open(page, '/foods?q=qa-');
	await expect(page.locator('ul.card li').filter({ hasText: /^\s*qa-/ })).toHaveCount(0);
	await open(page, '/recipes?q=qa-');
	await expect(page.getByRole('link', { name: /^qa-/ })).toHaveCount(0);
});
