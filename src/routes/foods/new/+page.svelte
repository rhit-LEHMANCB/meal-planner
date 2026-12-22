<script lang="ts">
	import { resolve } from '$app/paths';
	import FoodFormPage from '$lib/components/FoodFormPage.svelte';
	import LabelPhotoPanel from '$lib/components/LabelPhotoPanel.svelte';
	import type { LabelNotice } from '$lib/domain/label-import';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let foodForm = $state<HTMLFormElement>();
	let reading = $state(false);
	// The notices stay after a save that fails: the numbers they are about are still in the form.
	let kept = $state<LabelNotice[]>();
	const notices = $derived((form && 'notices' in form ? form.notices : undefined) ?? kept);
	$effect(() => {
		if (form && 'notices' in form) kept = form.notices;
	});
</script>

<FoodFormPage
	title="Add food"
	backHref={resolve('/foods')}
	backLabel="Back to my foods"
	values={form?.values ?? data.values}
	errors={form && 'errors' in form ? form.errors : undefined}
	submitLabel="Save food"
	action="?/save"
	locked={reading}
	bind:formElement={foodForm}
>
	<LabelPhotoPanel
		left={(form && 'labelsLeft' in form ? form.labelsLeft : undefined) ?? data.labelsLeft}
		limit={data.labelLimit}
		{notices}
		failure={form && 'labelFailure' in form ? form.labelFailure : undefined}
		{foodForm}
		bind:reading
	/>
</FoodFormPage>
