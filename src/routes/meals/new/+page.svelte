<script lang="ts">
	import { resolve } from '$app/paths';
	import MealForm from '$lib/components/meals/MealForm.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>New meal</title></svelte:head>

<div class="flex max-w-[800px] flex-col gap-6">
	<a class="text-sm font-medium text-herb" href={resolve('/meals')}>‹ My meals</a>
	<h1 class="font-display text-4xl leading-tight font-bold">New meal</h1>
	<MealForm recipes={data.recipes} />
</div>
