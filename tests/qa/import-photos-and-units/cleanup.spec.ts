// Removes what these specs create: log entries in the QA week, qa- recipes and qa-ipu- foods.
import { expect, test } from '@playwright/test';
import { credentials, deleteQaRecipes, open, PREFIX, signIn } from './support';

// Only on request: it must not run beside the specs whose data it deletes.
test.skip(!process.env.QA_CLEANUP, 'Set QA_CLEANUP=1 and run this file on its own.');
test.setTimeout(300_000);

test('cleanup', async ({ page }) => {
	await signIn(page, credentials().user);
	await open(page, '/nutrition?week=2032-02-02');
	const del = page.locator('[data-log] button[aria-label^="Delete "]');
	for (let n = await del.count(); n > 0; n--) {
		await del.first().click();
		await expect(del).toHaveCount(n - 1);
	}
	await deleteQaRecipes(page);
	for (let guard = 0; guard < 40; guard++) {
		await open(page, `/foods?q=${PREFIX}`);
		const link = page.getByRole('link', { name: new RegExp(PREFIX) }).first();
		if (!(await link.isVisible().catch(() => false))) break;
		await link.click();
		await page.getByRole('button', { name: 'Delete', exact: true }).click();
		await page.getByRole('button', { name: 'Delete food' }).click();
		await page.waitForURL(/\/foods(\?.*)?$/);
	}
	await expect(page.getByRole('link', { name: new RegExp(PREFIX) })).toHaveCount(0);
});
