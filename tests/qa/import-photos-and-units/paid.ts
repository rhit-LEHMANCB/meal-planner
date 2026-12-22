// Shared by the paid specs: each spends exactly one AI import, submits once and never retries.
import { existsSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { aiLeft, sleep } from '../ai-recipe-import/support';

export const CARD = process.env.QA_CARD_BACK ?? '';
export const hasCard = () => CARD !== '' && existsSync(CARD);

export const submitOnce = async (page: Page, button: 'Import text' | 'Import photos') => {
	const started = Date.now();
	await page.getByRole('button', { name: button }).click();
	const review = page.getByRole('region', { name: 'Imported recipe' });
	const alert = page.getByRole('alert').first();
	await expect(review.or(alert)).toBeVisible({ timeout: 120_000 });
	console.log(`NOTE import answered after ${Math.round((Date.now() - started) / 1000)} s`);
	// Not textContent() alone: it would wait for an alert that a successful review does not have.
	const problem = (await alert.count()) ? await alert.textContent() : '';
	expect(await review.isVisible(), problem ?? '').toBe(true);
};

export const readyCounter = async (page: Page) => {
	await sleep(11_000);
	return aiLeft(page);
};

export const notices = async (page: Page) =>
	(
		await page.getByRole('complementary', { name: 'Source' }).getByRole('status').innerText()
	).replace(/\s+/g, ' ');

export const previewText = async (page: Page) =>
	(await page.getByRole('region', { name: 'Nutrition preview' }).innerText()).replace(/\s+/g, ' ');
