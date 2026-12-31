<script lang="ts">
	import { resolve } from '$app/paths';
	import { formatKcal } from '$lib/domain/format';
	import { itemLabel } from '$lib/domain/meals';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>My meals</title></svelte:head>

<div class="flex max-w-[900px] flex-col gap-6 break-words">
	<header class="flex flex-wrap items-center gap-4">
		<div class="flex-[1_1_280px]">
			<h1 class="font-display text-4xl leading-tight font-bold">My meals</h1>
			<p class="mt-1.5 text-[15px] text-muted">
				Foods and recipes you often eat together. Add them all to your plan or log in one step.
			</p>
		</div>
		<a class="btn btn-primary min-h-11 px-5" href={resolve('/meals/new')}>New meal</a>
	</header>

	{#if data.meals.length === 0}
		<section
			class="flex flex-col gap-3 rounded-2xl border border-dashed border-[#aeb9ab] bg-white p-7"
		>
			<p data-testid="meals-empty">You have no saved meals yet.</p>
			<p class="text-sm text-muted">
				Save something you eat often, like your usual breakfast. You can also choose “Save as meal”
				under any meal on your plan.
			</p>
			<div>
				<a class="btn btn-primary min-h-11 px-5" href={resolve('/meals/new')}
					>Create your first meal</a
				>
			</div>
		</section>
	{:else}
		<ul class="card divide-y divide-[#e3e9df] p-2">
			{#each data.meals as meal (meal.id)}
				<li>
					<a
						class="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg px-3 py-2.5 hover:bg-herb-tint"
						href={resolve('/meals/[id]', { id: meal.id })}
						data-meal={meal.id}
					>
						<span class="min-w-0 flex-[1_1_260px] wrap-anywhere">
							<span class="block font-bold">{meal.name}</span>
							<span class="block text-sm text-muted">
								{meal.items.length ? meal.items.map(itemLabel).join(', ') : 'No items left'}
							</span>
						</span>
						{#if meal.items.length}
							<span class="text-sm text-muted"
								>{formatKcal(meal.kcal)} kcal{meal.partial ? ' · partial' : ''}</span
							>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</div>
