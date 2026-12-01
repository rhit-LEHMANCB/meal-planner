import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import NutritionFactsPanel from './NutritionFactsPanel.svelte';

describe('NutritionFactsPanel', () => {
	const macros = {
		kcal: 230,
		proteinG: 20,
		carbsG: 25,
		fatG: 8,
		extras: {
			sodiumMg: { value: 300, partial: false },
			fiberG: { value: 3.25, partial: true }
		}
	};

	it('shows label values, partial markers and unknowns as not given', async () => {
		const screen = render(NutritionFactsPanel, { macros, basis: 'per serving (60 g)' });
		const value = (label: string) =>
			screen.container.querySelector(`[data-nutrient="${label}"]`)?.textContent?.trim();
		expect(value('Calories')).toBe('230');
		expect(value('Sodium')).toBe('300 mg');
		expect(value('Dietary fiber')).toMatch(/^3\.3 g\s\*$/);
		expect(value('Potassium')).toBe('not given');
		await expect.element(screen.getByText('per serving (60 g)')).toBeVisible();
	});

	it('hides nutrients nothing knows when asked', () => {
		const screen = render(NutritionFactsPanel, { macros, basis: 'x', hideUnknown: true });
		expect(screen.container.textContent).not.toContain('Potassium');
		expect(screen.container.textContent).not.toContain('not given');
		expect(screen.container.textContent).toContain('Sodium');
	});
});
