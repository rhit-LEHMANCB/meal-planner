<script lang="ts">
	import { resolve } from '$app/paths';
	import NutritionFactsPanel from '$lib/components/NutritionFactsPanel.svelte';
	import { servingLabel } from '$lib/domain/food-form';
	import { macrosForGrams } from '$lib/domain/nutrition';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const food = $derived(data.food);
	const basisGrams = $derived(food.servingGrams ?? 100);
	const macros = $derived(macrosForGrams(food, basisGrams));
	const basis = $derived(
		food.servingGrams
			? `per serving${food.servingName ? ` (${servingLabel(food.servingName)}, ${food.servingGrams} g)` : ` (${food.servingGrams} g)`}`
			: 'per 100 g'
	);
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

	let dialog = $state<HTMLDialogElement>();
</script>

<svelte:head><title>{food.name}</title></svelte:head>

<div class="flex max-w-[1000px] flex-col gap-6 break-words">
	<a class="text-sm font-medium text-herb" href={resolve('/foods')}>‹ My foods</a>

	<header class="flex flex-wrap items-start gap-4">
		<div class="flex min-w-0 flex-[1_1_320px] flex-col gap-2 wrap-anywhere">
			<h1 class="font-display text-4xl leading-tight font-bold">{food.name}</h1>
			<p class="text-sm text-muted">
				{food.own ? 'Your food' : 'Shared food from USDA FoodData Central (read-only)'}
			</p>
		</div>
		<div class="flex flex-wrap gap-2">
			{#if food.own}
				<a class="btn btn-secondary min-h-11" href={resolve('/foods/[id]/edit', { id: food.id })}
					>Edit</a
				>
				<button
					type="button"
					class="btn min-h-11 border border-danger bg-white text-danger-ink"
					onclick={() => dialog?.showModal()}>Delete</button
				>
			{:else}
				<form method="POST" action="?/copy">
					<button type="submit" class="btn btn-primary min-h-11 px-5">Copy to my foods</button>
				</form>
			{/if}
		</div>
	</header>

	<div class="flex flex-wrap items-start gap-6">
		<NutritionFactsPanel {macros} {basis} />
		<section
			aria-labelledby="units-title"
			class="card flex min-w-0 flex-[1_1_260px] flex-col gap-2 p-6"
		>
			<h2 id="units-title" class="font-display text-xl font-bold">Units</h2>
			<ul class="text-sm wrap-anywhere" data-units>
				<li class="border-t border-[#e3e9df] py-2">g (grams)</li>
				{#each food.units as unit (unit.unit)}
					<li class="border-t border-[#e3e9df] py-2">1 {unit.unit} = {unit.grams} g</li>
				{/each}
			</ul>
			{#if !food.servingGrams}
				<p class="text-xs text-muted">Values are per 100 g.</p>
			{/if}
		</section>
	</div>
</div>

{#if food.own && data.usage}
	{@const usage = data.usage}
	<dialog
		bind:this={dialog}
		aria-labelledby="delete-title"
		class="m-auto w-full max-w-[440px] rounded-2xl bg-white p-7 backdrop:bg-ink/55"
	>
		<form method="POST" action="?/delete" class="flex flex-col gap-4">
			<h2 id="delete-title" class="font-display text-2xl font-bold">Delete this food?</h2>
			<p class="leading-relaxed wrap-anywhere text-[#3f5247]">
				"{food.name}" and its units will be removed.
			</p>
			{#if usage.recipeRows + usage.plannedEntries + usage.savedMeals + usage.logEntries > 0}
				<ul class="list-disc pl-5 leading-relaxed text-[#3f5247]" data-usage>
					{#if usage.recipeRows > 0}
						<li>
							{plural(usage.recipeRows, 'recipe ingredient', 'recipe ingredients')} will no longer be
							linked to a food (their amounts stay).
						</li>
					{/if}
					{#if usage.plannedEntries > 0}
						<li>
							{plural(usage.plannedEntries, 'planned entry', 'planned entries')} will be removed.
						</li>
					{/if}
					{#if usage.savedMeals > 0}
						<li>
							It will be removed from {plural(usage.savedMeals, 'saved meal', 'saved meals')}.
						</li>
					{/if}
					{#if usage.logEntries > 0}
						<li>
							{usage.logEntries === 1
								? '1 log entry keeps its numbers.'
								: `${usage.logEntries} log entries keep their numbers.`}
						</li>
					{/if}
				</ul>
			{/if}
			<p class="leading-relaxed text-[#3f5247]">This cannot be undone.</p>
			<div class="flex flex-wrap justify-end gap-3">
				<button type="button" class="btn btn-secondary" onclick={() => dialog?.close()}
					>Cancel</button
				>
				<button type="submit" class="btn btn-danger">Delete food</button>
			</div>
		</form>
	</dialog>
{/if}
