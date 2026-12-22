<script lang="ts">
	import type { Snippet } from 'svelte';
	import { enhance } from '$app/forms';
	import FoodFields from '$lib/components/FoodFields.svelte';
	import type { FoodFormValues } from '$lib/domain/food-form';

	let {
		title,
		backHref,
		backLabel,
		values,
		errors,
		submitLabel,
		action,
		locked = false,
		formElement = $bindable(),
		children
	}: {
		title: string;
		backHref: string;
		backLabel: string;
		values: FoodFormValues;
		errors?: Record<string, string | undefined>;
		submitLabel: string;
		/** The form's named action, when the page has more than one. */
		action?: string;
		/** Blocks the form while something else is about to replace its values. */
		locked?: boolean;
		formElement?: HTMLFormElement;
		/** Shown between the title and the form. */
		children?: Snippet;
	} = $props();

	let busy = $state(false);
</script>

<svelte:head><title>{title}</title></svelte:head>

<div class="flex max-w-[900px] flex-col gap-6">
	<div>
		<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolve() output -->
		<a class="text-sm font-medium text-herb" href={backHref}>‹ {backLabel}</a>
		<h1 class="mt-2 font-display text-4xl leading-tight font-bold">{title}</h1>
	</div>
	{@render children?.()}
	<form
		bind:this={formElement}
		method="POST"
		{action}
		inert={locked}
		aria-busy={locked}
		class="card flex flex-col gap-5 p-7 {locked ? 'opacity-60' : ''}"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update({ reset: false });
				busy = false;
			};
		}}
	>
		{#if errors && Object.keys(errors).length > 0}
			<div role="alert" class="notice notice-error">Fix the highlighted fields and save again.</div>
		{/if}
		{#key values}
			<FoodFields {values} {errors} />
		{/key}
		<div class="flex flex-wrap justify-end gap-3">
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- callers pass resolve() output -->
			<a class="btn btn-secondary min-h-11" href={backHref}>Cancel</a>
			<button type="submit" class="btn btn-primary min-h-11 px-5" disabled={busy}
				>{submitLabel}</button
			>
		</div>
	</form>
</div>
