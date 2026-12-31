<script lang="ts">
	import { resolve } from '$app/paths';
	import MealForm from '$lib/components/meals/MealForm.svelte';
	import { formatKcal } from '$lib/domain/format';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	let dialog = $state<HTMLDialogElement>();
</script>

<svelte:head><title>{data.meal.name}</title></svelte:head>

<div class="flex max-w-[800px] flex-col gap-6 break-words">
	<a class="text-sm font-medium text-herb" href={resolve('/meals')}>‹ My meals</a>
	<header class="flex flex-wrap items-start gap-4">
		<div class="min-w-0 flex-[1_1_320px] wrap-anywhere">
			<h1 class="font-display text-4xl leading-tight font-bold">{data.meal.name}</h1>
			{#if data.meal.items.length > 0}
				<p class="mt-1.5 text-[15px] text-muted">
					{formatKcal(data.meal.kcal)} kcal{data.meal.partial ? ' · partial' : ''} as saved
				</p>
			{/if}
		</div>
		<button
			type="button"
			class="btn min-h-11 border border-danger bg-white text-danger-ink"
			onclick={() => dialog?.showModal()}>Delete</button
		>
	</header>
	{#key data.meal.id}
		<MealForm meal={data.meal} recipes={data.recipes} />
	{/key}
</div>

<dialog
	bind:this={dialog}
	aria-labelledby="delete-title"
	class="m-auto w-full max-w-[440px] rounded-2xl bg-white p-7 backdrop:bg-ink/55"
>
	<form method="POST" action="?/delete" class="flex flex-col gap-4">
		<h2 id="delete-title" class="font-display text-2xl font-bold">Delete this meal?</h2>
		<p class="leading-relaxed wrap-anywhere text-[#3f5247]">
			"{data.meal.name}" will be removed from My meals. Days you already planned or logged keep
			their entries.
		</p>
		<div class="flex flex-wrap justify-end gap-3">
			<button type="button" class="btn btn-secondary" onclick={() => dialog?.close()}>Cancel</button
			>
			<button type="submit" class="btn btn-danger">Delete meal</button>
		</div>
	</form>
</dialog>
