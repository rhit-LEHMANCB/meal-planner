<script lang="ts">
	import { resolve } from '$app/paths';
	import FoodFormPage from '$lib/components/FoodFormPage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

{#if data.plannedEntries > 0}
	<p class="notice notice-warn mb-4 max-w-[900px]">
		This food is on {data.plannedEntries}
		{data.plannedEntries === 1 ? 'planned entry' : 'planned entries'}. If you remove a unit an entry
		uses, that entry adds no nutrition until you change its unit.
	</p>
{/if}
<FoodFormPage
	title="Edit food"
	backHref={resolve('/foods/[id]', { id: data.id })}
	backLabel="Back to the food"
	values={form?.values ?? data.values}
	errors={form?.errors}
	submitLabel="Save changes"
/>
