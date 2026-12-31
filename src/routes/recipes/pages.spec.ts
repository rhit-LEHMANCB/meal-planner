// Renders the recipe screens on the server with sample data, so their states are checked
// without needing a signed-in browser session.
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import RecipeForm from '$lib/components/RecipeForm.svelte';
import ListPage from './+page.svelte';
import DetailPage from './[id]/+page.svelte';

const html = (component: unknown, props: Record<string, unknown>) =>
	render(component as never, { props: props as never }).body;

const summary = (over: Record<string, unknown> = {}) => ({
	id: '11111111-1111-4111-8111-111111111111',
	title: 'Turkey Chili',
	servings: 6,
	totalMinutes: 55,
	sourceUrl: 'https://www.example.com/chili',
	createdAt: new Date(),
	ingredientCount: 9,
	...over
});

describe('recipe list', () => {
	it('invites a new user to add their first recipe', () => {
		const out = html(ListPage, { data: { q: '', total: 0, recipes: [] } });
		expect(out).toContain('You have no recipes yet');
		expect(out).toContain('Add your first recipe');
		expect(out).toContain('href="/recipes/import"');
		expect(out).not.toContain('Search by title');
	});

	it('shows cards with servings, time, ingredient count and source host', () => {
		const out = html(ListPage, { data: { q: '', total: 1, recipes: [summary()] } });
		expect(out).toContain('Turkey Chili');
		expect(out).toContain('6 servings · 55 min');
		expect(out).toContain('9 ingredients · example.com');
		expect(out).toContain('/recipes/11111111-1111-4111-8111-111111111111');
		expect(out).toContain('Import recipe');
		expect(out).toContain('href="/recipes/import"');
	});

	it('says when a search matches nothing and offers to clear it', () => {
		const out = html(ListPage, { data: { q: 'pizza', total: 3, recipes: [] } });
		expect(out).toContain('No recipes match');
		expect(out).toContain('Clear search');
	});

	it('reports the match count for a search', () => {
		const out = html(ListPage, { data: { q: 'chili', total: 9, recipes: [summary()] } });
		expect(out).toContain('Showing 1 of 9');
	});

	it('escapes recipe text instead of rendering it as markup', () => {
		const out = html(ListPage, {
			data: { q: '', total: 1, recipes: [summary({ title: '<img src=x onerror=alert(1)>' })] }
		});
		expect(out).not.toContain('<img src=x');
		expect(out).toContain('&lt;img');
	});
});

describe('recipe detail', () => {
	const recipe = {
		id: '11111111-1111-4111-8111-111111111111',
		title: 'Turkey Chili',
		servings: 1,
		totalMinutes: 90,
		sourceUrl: 'https://www.example.com/chili',
		ingredients: [
			{
				rawText: '1 lb turkey',
				quantity: 1,
				unit: 'lb',
				name: 'turkey',
				note: null,
				status: 'parsed'
			},
			{ rawText: '1 onion', quantity: 1, unit: null, name: 'onion', note: null, status: 'parsed' }
		],
		instructions: ['Brown the turkey.', 'Simmer.'],
		createdAt: new Date()
	};

	it('shows meta, ingredients and steps in order, and a safe external link', () => {
		const out = html(DetailPage, { data: { recipe } });
		expect(out).toContain('1 serving');
		expect(out).toContain('1 h 30 min');
		expect(out.indexOf('1 lb turkey')).toBeLessThan(out.indexOf('1 onion'));
		expect(out.indexOf('Brown the turkey.')).toBeLessThan(out.indexOf('Simmer.'));
		expect(out).toContain('target="_blank"');
		expect(out).toContain('rel="noopener noreferrer"');
		expect(out).toContain('example.com ↗');
	});

	it('says how many saved meals the recipe is in before deleting', () => {
		const out = (savedMealCount: number) =>
			html(DetailPage, { data: { recipe: { ...recipe, savedMealCount } } }).replace(/\s+/g, ' ');
		expect(out(1)).toContain('1 saved meal, and will be removed from it.');
		expect(out(2)).toContain('2 saved meals, and will be removed from them.');
		expect(out(0)).not.toContain('saved meal');
	});

	it('includes the delete confirmation with a delete action and a cancel', () => {
		const out = html(DetailPage, { data: { recipe } });
		expect(out).toContain('Delete this recipe?');
		expect(out).toContain('action="?/delete"');
		expect(out).toContain('Cancel');
	});

	it('handles a recipe with no ingredients, steps, time or link', () => {
		const out = html(DetailPage, {
			data: {
				recipe: {
					...recipe,
					ingredients: [],
					instructions: [],
					totalMinutes: null,
					sourceUrl: null
				}
			}
		});
		expect(out).toContain('No ingredients yet');
		expect(out).toContain('No steps yet');
		expect(out).not.toContain('target="_blank"');
	});

	const per = { kcal: 412.4, proteinG: 31.6, carbsG: 20.2, fatG: 9 };

	it('shows nutrition per serving and which ingredients count', () => {
		const out = html(DetailPage, {
			data: {
				recipe,
				nutrition: {
					perServing: per,
					counted: 2,
					total: 2,
					partial: false,
					estimated: 0,
					rows: [true, true]
				}
			}
		});
		expect(out).toContain('Nutrition per serving');
		expect(out).toMatch(/data-nutrient="Calories">(<!--[^>]*-->)*412</);
		expect(out).toContain('32 g');
		expect(out).not.toContain('data-nutrition="partial"');
		expect(out.match(/data-counts="true"/g)).toHaveLength(2);
	});

	it('says how many ingredients have no nutrition', () => {
		const out = html(DetailPage, {
			data: {
				recipe,
				nutrition: {
					perServing: per,
					counted: 1,
					total: 2,
					partial: true,
					estimated: 0,
					rows: [true, false]
				}
			}
		});
		expect(out).toContain('1 of 2 ingredients have no nutrition');
		expect(out).toContain('No nutrition');
	});

	it('shows a Nutrition Facts panel with known extras, partial markers, and no unknowns', () => {
		const out = html(DetailPage, {
			data: {
				recipe,
				nutrition: {
					perServing: {
						...per,
						extras: {
							sodiumMg: { value: 600, partial: false },
							fiberG: { value: 2.4, partial: true }
						}
					},
					counted: 2,
					total: 2,
					partial: false,
					estimated: 0,
					rows: [true, true]
				}
			}
		});
		expect(out).toContain('Nutrition Facts');
		expect(out).toMatch(/data-nutrient="Sodium">(<!--[^>]*-->)*600 mg/);
		expect(out).toMatch(/data-nutrient="Dietary fiber">(<!--[^>]*-->)*2.4 g/);
		expect(out).toContain('* Partial: some foods do not give this value.');
		expect(out).not.toContain('Added sugars');
		expect(out).not.toContain('not given');
	});

	it('says how many weights are AI estimates', () => {
		const out = html(DetailPage, {
			data: {
				recipe,
				nutrition: {
					perServing: per,
					counted: 2,
					total: 2,
					partial: false,
					estimated: 2,
					rows: [true, true]
				}
			}
		});
		expect(out).toContain('Includes 2 AI-estimated weights');
	});

	it('says there is no nutrition yet when nothing is linked', () => {
		const zero = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
		const out = html(DetailPage, {
			data: {
				recipe,
				nutrition: {
					perServing: zero,
					counted: 0,
					total: 2,
					partial: true,
					estimated: 0,
					rows: [false, false]
				}
			}
		});
		expect(out).toContain('No nutrition yet');
		expect(out).not.toContain('data-nutrition="per-serving"');
	});

	it('never links to a source that is not a web address', () => {
		const out = html(DetailPage, {
			data: { recipe: { ...recipe, sourceUrl: 'javascript:alert(1)' } }
		});
		expect(out).not.toContain('javascript:');
	});
});

describe('recipe form', () => {
	const values = {
		title: 'Chili',
		servings: '4',
		totalMinutes: '',
		sourceUrl: 'example.com/chili',
		ingredients: [
			{
				raw: '1 can (15 oz) beans, drained',
				amount: '1',
				unit: 'can',
				name: 'beans',
				note: '15 oz, drained'
			},
			{ raw: '', amount: '2', unit: 'scoop', name: 'protein', note: '' },
			{ raw: 'Salt to taste', amount: '', unit: '', name: 'Salt', note: 'to taste' }
		],
		steps: 'Cook.'
	};

	it('refills what was typed, one labelled row per ingredient', () => {
		const out = html(RecipeForm, { values, submitLabel: 'Save recipe', cancelHref: '/recipes' });
		expect(out).toContain('value="Chili"');
		expect(out).toContain('Amount, row 1');
		expect(out).toContain('Name, row 3');
		expect(out).toContain('value="beans"');
		expect(out).toContain('value="15 oz, drained"');
		expect(out).toContain('As written: 1 can (15 oz) beans, drained');
		expect(out.indexOf('value="beans"')).toBeLessThan(out.indexOf('value="protein"'));
		expect(out).toContain('Save recipe');
	});

	it('shows a status chip per row and a spare empty row', () => {
		const out = html(RecipeForm, { values, submitLabel: 'Save', cancelHref: '/recipes' });
		expect([...out.matchAll(/data-status="(\w+)"/g)].map((m) => m[1])).toEqual([
			'parsed',
			'check',
			'skipped'
		]);
		expect(out).toContain('Name, row 4');
		expect(out).not.toContain('Name, row 5');
		expect(out).toContain('Paste ingredient lines');
	});

	it('gives an empty form three rows to type into', () => {
		const out = html(RecipeForm, {
			values: { ...values, ingredients: [] },
			submitLabel: 'Save',
			cancelHref: '/recipes'
		});
		expect(out).toContain('Name, row 3');
		expect(out).not.toContain('Name, row 4');
		expect(out).not.toContain('data-status');
	});

	it('shows a row error next to that row', () => {
		const out = html(RecipeForm, {
			values,
			errors: {
				ingredients: 'Fix the highlighted ingredients.',
				rows: { 1: { amount: 'Use a number or a fraction such as 1/2.' } }
			},
			submitLabel: 'Save',
			cancelHref: '/recipes'
		});
		expect(out).toContain('Fix the highlighted ingredients.');
		expect(out).toContain('Use a number or a fraction such as 1/2.');
		expect(out.indexOf('value="protein"')).toBeLessThan(out.indexOf('Use a number or a fraction'));
	});

	it('can post to a named action with its own cancel label', () => {
		const out = html(RecipeForm, {
			values,
			submitLabel: 'Save to recipe shelf',
			cancelHref: '/recipes',
			cancelLabel: 'Discard',
			action: '?/save'
		});
		expect(out).toContain('action="?/save"');
		expect(out).toContain('Discard');
	});

	it('shows each error next to its field and marks the field invalid', () => {
		const out = html(RecipeForm, {
			values,
			errors: { sourceUrl: 'That link does not look right. Start it with http:// or https://.' },
			submitLabel: 'Save recipe',
			cancelHref: '/recipes'
		});
		expect(out).toContain('That link does not look right');
		expect(out).toContain('aria-invalid="true"');
		expect(out).toContain('Fix the highlighted fields');
	});

	it('shows no error banner for a clean form', () => {
		const out = html(RecipeForm, { values, submitLabel: 'Save', cancelHref: '/recipes' });
		expect(out).not.toContain('Fix the highlighted fields');
		expect(out).not.toContain('aria-invalid');
	});
});
