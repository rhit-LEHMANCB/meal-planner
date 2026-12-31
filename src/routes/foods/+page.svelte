<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatKcal } from '$lib/domain/format';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const perServing = (food: (typeof data.foods)[number]) =>
		food.servingGrams
			? `${formatKcal((food.kcalPer100g * food.servingGrams) / 100)} kcal per ${food.servingName ? `${food.servingName} (${food.servingGrams} g)` : `${food.servingGrams} g`}`
			: `${formatKcal(food.kcalPer100g)} kcal per 100 g`;
</script>

<svelte:head><title>My foods</title></svelte:head>

<div class="flex max-w-[900px] flex-col gap-6 break-words">
	<header class="flex flex-wrap items-center gap-4">
		<div class="flex-[1_1_280px]">
			<h1 class="font-display text-4xl leading-tight font-bold">My foods</h1>
			<p class="mt-1.5 text-[15px] text-muted">
				Foods you add with their Nutrition Facts. Shared USDA foods are in every search too.
			</p>
		</div>
		<a class="btn btn-primary min-h-11 px-5" href={resolve('/foods/new')}>Add food</a>
	</header>

	<form method="GET" class="flex gap-2" role="search">
		<label for="food-q" class="sr-only">Search my foods</label>
		<input
			id="food-q"
			name="q"
			type="search"
			class="input min-h-11 min-w-0 flex-1"
			value={data.q}
			placeholder="Search my foods"
		/>
		<button type="submit" class="btn btn-secondary min-h-11">Search</button>
	</form>

	{#if data.foods.length === 0}
		<section
			class="flex flex-col gap-3 rounded-2xl border border-dashed border-[#aeb9ab] bg-white p-7"
		>
			{#if data.q}
				<p>No foods of yours match "{data.q}".</p>
				<div><a class="font-bold text-herb" href={resolve('/foods')}>Clear the search</a></div>
			{:else}
				<p data-testid="foods-empty">You have no foods of your own yet.</p>
				<p class="text-sm text-muted">
					Add one from its package label, or open a shared food and copy it to adjust.
				</p>
				<div>
					<a class="btn btn-primary min-h-11 px-5" href={resolve('/foods/new')}
						>Add your first food</a
					>
				</div>
			{/if}
		</section>
	{:else}
		<ul class="card divide-y divide-[#e3e9df] p-2">
			{#each data.foods as food (food.id)}
				<li>
					<a
						class="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 hover:bg-herb-tint"
						href={resolve('/foods/[id]', { id: food.id })}
					>
						<span class="min-w-0 font-bold wrap-anywhere">{food.name}</span>
						<span class="min-w-0 text-sm wrap-anywhere text-muted">{perServing(food)}</span>
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>
