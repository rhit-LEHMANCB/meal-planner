<script lang="ts">
	import { resolve } from '$app/paths';
	import FoodFields from '$lib/components/FoodFields.svelte';
	import { EMPTY_FOOD_FORM } from '$lib/domain/food-form';
	import type { FoodNutrition } from '$lib/domain/nutrition';

	/** The created food, as food search returns it. */
	export interface CreatedFood {
		id: string;
		name: string;
		own: boolean;
		units: string[];
		nutrition?: FoodNutrition | null;
	}

	let {
		oncreated,
		label = 'New food',
		initialName = ''
	}: {
		oncreated: (food: CreatedFood) => void;
		/** The button text that opens the dialog. */
		label?: string;
		/** A name to start from, such as the search text. */
		initialName?: string;
	} = $props();

	let dialog = $state<HTMLDialogElement>();
	let errors = $state<Record<string, string>>({});
	let busy = $state(false);
	let failed = $state(false);
	let session = $state(0);
	let startName = $state('');

	/**
	 * Moves the dialog to <body>: it is often opened from inside another form (the recipe form),
	 * and a form cannot hold another form.
	 */
	const portal = (node: HTMLElement) => {
		document.body.appendChild(node);
		return { destroy: () => node.remove() };
	};

	const open = () => {
		errors = {};
		failed = false;
		startName = initialName;
		session++;
		dialog?.showModal();
	};

	const submit = async (event: SubmitEvent) => {
		event.preventDefault();
		busy = true;
		failed = false;
		try {
			const response = await fetch(resolve('/foods/quick'), {
				method: 'POST',
				body: new FormData(event.currentTarget as HTMLFormElement)
			});
			const result = (await response.json().catch(() => null)) as {
				food?: CreatedFood;
				errors?: Record<string, string>;
			} | null;
			if (response.ok && result?.food) {
				dialog?.close();
				oncreated(result.food);
			} else if (result?.errors) {
				errors = result.errors;
			} else failed = true;
		} catch {
			failed = true;
		} finally {
			busy = false;
		}
	};
</script>

<button type="button" class="btn btn-secondary min-h-11 px-3" onclick={open}>{label}</button>

<dialog
	use:portal
	bind:this={dialog}
	aria-labelledby="new-food-title"
	class="m-auto max-h-[90vh] w-full max-w-[720px] overflow-y-auto rounded-2xl bg-white p-6 backdrop:bg-ink/55"
>
	<form class="flex flex-col gap-4" onsubmit={submit} novalidate>
		<h2 id="new-food-title" class="font-display text-2xl font-bold">New food</h2>
		{#if Object.keys(errors).length > 0}
			<div role="alert" class="notice notice-error">Fix the highlighted fields.</div>
		{/if}
		{#if failed}
			<div role="alert" class="notice notice-error">The food could not be saved. Try again.</div>
		{/if}
		{#key session}
			<FoodFields idPrefix="new-food" values={{ ...EMPTY_FOOD_FORM, name: startName }} {errors} />
		{/key}
		<div class="flex flex-wrap justify-end gap-3">
			<button type="button" class="btn btn-secondary min-h-11" onclick={() => dialog?.close()}
				>Cancel</button
			>
			<button type="submit" class="btn btn-primary min-h-11 px-5" disabled={busy}
				>{busy ? 'Saving…' : 'Save food'}</button
			>
		</div>
	</form>
</dialog>
