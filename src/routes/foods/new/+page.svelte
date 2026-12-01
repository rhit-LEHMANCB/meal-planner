<script lang="ts">
	import { resolve } from '$app/paths';
	import FoodFormPage from '$lib/components/FoodFormPage.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<FoodFormPage
	title="Add food"
	backHref={resolve('/foods')}
	backLabel="Back to my foods"
	values={form?.values ?? data.values}
	errors={form?.errors}
	submitLabel="Save food"
/>
