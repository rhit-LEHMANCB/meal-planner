<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import type { SubmitFunction } from '@sveltejs/kit';
	import NewFoodDialog from '$lib/components/NewFoodDialog.svelte';
	import type { MealFormErrors, MealItemField } from '$lib/domain/meal-form';
	import { MEAL_LIMITS, type Meal } from '$lib/domain/meals';

	interface FoodOption {
		id: string;
		name: string;
		own: boolean;
		units: string[];
	}

	interface Row {
		key: number;
		kind: 'food' | 'recipe';
		ref: string;
		name: string;
		amount: string;
		unit: string;
		units: string[];
		errors: Partial<Record<MealItemField, string>>;
	}

	let {
		meal,
		recipes
	}: {
		/** The meal to edit; a new one without it. */
		meal?: Meal;
		recipes: { id: string; title: string }[];
	} = $props();

	let nextKey = 0;
	const startRows = (): Row[] =>
		(meal?.items ?? []).map((item) =>
			item.kind === 'food'
				? {
						key: nextKey++,
						kind: 'food',
						ref: item.foodId,
						name: item.name,
						amount: String(item.amount),
						unit: item.unit,
						units: item.units,
						errors: {}
					}
				: {
						key: nextKey++,
						kind: 'recipe',
						ref: item.recipeId,
						name: item.name,
						amount: String(item.servings),
						unit: '',
						units: [],
						errors: {}
					}
		);

	let name = $state(untrack(() => meal?.name ?? ''));
	let rows = $state<Row[]>(untrack(startRows));
	let errors = $state<Record<string, string>>({});
	let busy = $state(false);
	let status = $state('');
	let list = $state<HTMLOListElement>();

	let query = $state('');
	let foods = $state<FoodOption[] | null>(null);
	let searching = $state(false);
	let searchFailed = $state(false);
	let recipeId = $state('');

	const full = $derived(rows.length >= MEAL_LIMITS.itemsMax);
	const hasErrors = $derived(
		Object.keys(errors).length > 0 || rows.some((r) => Object.keys(r.errors).length > 0)
	);

	const search = async () => {
		const q = query.trim();
		if (!q) return;
		searching = true;
		searchFailed = false;
		try {
			const response = await fetch(`${resolve('/plan/foods')}?q=${encodeURIComponent(q)}`);
			if (!response.ok) searchFailed = true;
			else if (q === query.trim())
				foods = ((await response.json()) as { foods: FoodOption[] }).foods;
		} catch {
			searchFailed = true;
		} finally {
			searching = false;
		}
	};

	const add = async (row: Omit<Row, 'key' | 'errors'>) => {
		if (full) return;
		rows.push({ ...row, key: nextKey++, errors: {} });
		delete errors.items;
		status = `Added ${row.name}.`;
		await tick();
		// Straight to the amount, the one thing left to fill in.
		const input = list?.querySelector<HTMLInputElement>('li:last-child input[name="itemAmount"]');
		input?.focus();
		input?.select();
	};

	const addFood = (food: FoodOption) => {
		foods = null;
		query = '';
		// A food's own unit ("each", "slice") is what people count breakfast in; grams otherwise.
		const unit = food.units.includes('each') ? 'each' : 'g';
		void add({
			kind: 'food',
			ref: food.id,
			name: food.name,
			amount: unit === 'g' ? '' : '1',
			unit,
			units: food.units
		});
	};

	const addRecipe = () => {
		const recipe = recipes.find((r) => r.id === recipeId);
		if (!recipe) return;
		recipeId = '';
		void add({
			kind: 'recipe',
			ref: recipe.id,
			name: recipe.title,
			amount: '1',
			unit: '',
			units: []
		});
	};

	const move = async (index: number, by: -1 | 1) => {
		const to = index + by;
		if (to < 0 || to >= rows.length) return;
		const [row] = rows.splice(index, 1);
		rows.splice(to, 0, row);
		status = `Moved ${row.name} to ${to + 1} of ${rows.length}.`;
		await tick();
		const item = list?.querySelector(`[data-row="${row.key}"]`);
		// At either end the pressed button is disabled, so focus the other one.
		const button =
			item?.querySelector<HTMLButtonElement>(`[data-move="${by}"]:not(:disabled)`) ??
			item?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)');
		button?.focus();
	};

	const removeRow = async (index: number) => {
		const [row] = rows.splice(index, 1);
		status = `Removed ${row.name}.`;
		await tick();
		const next = list?.querySelectorAll<HTMLButtonElement>('[data-remove]');
		(
			next?.[Math.min(index, next.length - 1)] ?? document.getElementById('meal-food-search')
		)?.focus();
	};

	const submit: SubmitFunction = () => {
		busy = true;
		const sent = rows.map((r) => r.key);
		return async ({ result, update }) => {
			busy = false;
			if (result.type !== 'failure') return update({ reset: false });
			const failure = result.data as Partial<MealFormErrors> | undefined;
			errors = failure?.errors ?? { form: 'The meal could not be saved. Try again.' };
			for (const row of rows) row.errors = failure?.itemErrors?.[sent.indexOf(row.key)] ?? {};
			await tick();
			document.querySelector<HTMLElement>('[data-meal-form] [aria-invalid="true"]')?.focus();
		};
	};
</script>

<form
	method="POST"
	action="?/save"
	class="flex flex-col gap-6"
	data-meal-form
	novalidate
	use:enhance={submit}
>
	{#if errors.form}
		<div role="alert" class="notice notice-error">{errors.form}</div>
	{:else if hasErrors}
		<div role="alert" class="notice notice-error">Fix the highlighted fields.</div>
	{/if}

	<div class="flex flex-col gap-1.5">
		<label class="label" for="meal-name">Name</label>
		<input
			id="meal-name"
			name="name"
			class="input min-h-11"
			maxlength={MEAL_LIMITS.nameMax}
			placeholder="Usual breakfast"
			autocomplete="off"
			bind:value={name}
			aria-invalid={errors.name ? 'true' : undefined}
			aria-describedby={errors.name ? 'meal-name-error' : undefined}
		/>
		{#if errors.name}<p id="meal-name-error" class="field-error">{errors.name}</p>{/if}
	</div>

	<section aria-labelledby="meal-items-title" class="card flex flex-col gap-4 p-5">
		<h2 id="meal-items-title" class="font-display text-xl font-bold">Items</h2>
		{#if rows.length === 0}
			<p class="text-sm text-muted">Nothing here yet. Add foods or recipes below.</p>
		{/if}
		<ol bind:this={list} class="flex flex-col gap-3" aria-label="Items in this meal">
			{#each rows as row, i (row.key)}
				<li
					class="flex flex-wrap items-start gap-3 border-t border-[#e3e9df] pt-3 first:border-0 first:pt-0"
					data-row={row.key}
				>
					<input type="hidden" name="itemKind" value={row.kind} />
					<input type="hidden" name="itemRef" value={row.ref} />
					<div class="min-w-0 flex-[1_1_200px] pt-2.5">
						<span class="font-bold break-words">{row.name}</span>
						{#if row.kind === 'recipe'}<span class="text-[13px] text-muted">recipe</span>{/if}
						{#if row.errors.item}<p class="field-error">{row.errors.item}</p>{/if}
					</div>
					<div class="flex w-24 flex-col gap-1">
						<input
							class="input min-h-11"
							name="itemAmount"
							inputmode={row.kind === 'recipe' ? 'numeric' : 'decimal'}
							autocomplete="off"
							bind:value={row.amount}
							aria-label={row.kind === 'recipe'
								? `Servings of ${row.name}`
								: `Amount of ${row.name}`}
							aria-invalid={row.errors.amount ? 'true' : undefined}
							aria-describedby={row.errors.amount ? `item-${row.key}-amount` : undefined}
						/>
						{#if row.errors.amount}
							<p id="item-{row.key}-amount" class="field-error">{row.errors.amount}</p>
						{/if}
					</div>
					<div class="flex w-28 flex-col gap-1">
						{#if row.kind === 'recipe'}
							<input type="hidden" name="itemUnit" value="" />
							<span class="pt-2.5 text-sm text-muted"
								>{row.amount.trim() === '1' ? 'serving' : 'servings'}</span
							>
						{:else}
							<select
								class="input min-h-11"
								name="itemUnit"
								bind:value={row.unit}
								aria-label="Unit of {row.name}"
								aria-invalid={row.errors.unit ? 'true' : undefined}
								aria-describedby={row.errors.unit ? `item-${row.key}-unit` : undefined}
							>
								{#if !row.units.includes(row.unit)}
									<option value={row.unit}>{row.unit} (gone)</option>
								{/if}
								{#each row.units as u (u)}<option value={u}>{u}</option>{/each}
							</select>
							{#if row.errors.unit}
								<p id="item-{row.key}-unit" class="field-error">{row.errors.unit}</p>
							{/if}
						{/if}
					</div>
					<div class="flex gap-1.5">
						<button
							type="button"
							class="btn btn-secondary min-h-11 w-11 px-0"
							data-move="-1"
							aria-label="Move {row.name} up"
							disabled={i === 0}
							onclick={() => move(i, -1)}>↑</button
						>
						<button
							type="button"
							class="btn btn-secondary min-h-11 w-11 px-0"
							data-move="1"
							aria-label="Move {row.name} down"
							disabled={i === rows.length - 1}
							onclick={() => move(i, 1)}>↓</button
						>
						<button
							type="button"
							class="btn btn-secondary min-h-11 w-11 px-0 text-lg"
							data-remove
							aria-label="Remove {row.name}"
							onclick={() => removeRow(i)}>×</button
						>
					</div>
				</li>
			{/each}
		</ol>
		<p class="sr-only" role="status">{status}</p>
		{#if errors.items}<p class="field-error" role="alert">{errors.items}</p>{/if}
	</section>

	<section aria-labelledby="meal-add-title" class="card flex flex-col gap-4 p-5">
		<h2 id="meal-add-title" class="font-display text-xl font-bold">Add an item</h2>
		{#if full}
			<p class="text-sm text-muted">A meal can have at most {MEAL_LIMITS.itemsMax} items.</p>
		{:else}
			<div class="flex flex-col gap-1.5">
				<label class="label" for="meal-food-search">Food</label>
				<div class="flex flex-wrap gap-2">
					<input
						id="meal-food-search"
						type="search"
						class="input min-h-11 min-w-0 flex-[1_1_180px]"
						placeholder="Search foods, e.g. egg"
						autocomplete="off"
						bind:value={query}
						onkeydown={(e) => {
							if (e.key === 'Enter') {
								e.preventDefault();
								void search();
							}
						}}
					/>
					<button
						type="button"
						class="btn btn-secondary min-h-11"
						disabled={searching}
						onclick={search}>Search</button
					>
					<NewFoodDialog initialName={query.trim()} oncreated={addFood} />
				</div>
				{#if searchFailed}
					<p class="field-error" role="alert">The search did not work. Try again.</p>
				{:else if foods && foods.length > 0}
					<ul class="flex max-h-64 flex-col gap-1 overflow-y-auto" aria-label="Foods found">
						{#each foods as food (food.id)}
							<li>
								<button
									type="button"
									class="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left hover:bg-herb-tint"
									onclick={() => addFood(food)}
								>
									<span class="min-w-0">{food.name}</span>
									{#if food.own}<span class="ml-2 text-xs text-muted">Yours</span>{/if}
								</button>
							</li>
						{/each}
					</ul>
				{:else if foods}
					<p class="text-sm text-muted" role="status">No foods match.</p>
				{/if}
			</div>
			{#if recipes.length > 0}
				<div class="flex flex-col gap-1.5">
					<label class="label" for="meal-recipe">Recipe</label>
					<div class="flex flex-wrap gap-2">
						<select
							id="meal-recipe"
							class="input min-h-11 min-w-0 flex-[1_1_180px]"
							bind:value={recipeId}
						>
							<option value="">Choose a recipe</option>
							{#each recipes as recipe (recipe.id)}
								<option value={recipe.id}>{recipe.title}</option>
							{/each}
						</select>
						<button
							type="button"
							class="btn btn-secondary min-h-11"
							disabled={!recipeId}
							onclick={addRecipe}>Add recipe</button
						>
					</div>
					<p class="hint">
						On the plan, a recipe uses leftovers you already have, or adds a cook of just these
						servings.
					</p>
				</div>
			{/if}
		{/if}
	</section>

	<div class="flex flex-wrap justify-end gap-3">
		<a class="btn btn-secondary min-h-11" href={resolve('/meals')}>Cancel</a>
		<button type="submit" class="btn btn-primary min-h-11 px-5" disabled={busy}
			>{busy ? 'Saving…' : 'Save meal'}</button
		>
	</div>
</form>
