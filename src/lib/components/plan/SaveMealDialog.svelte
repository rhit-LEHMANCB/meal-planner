<script lang="ts">
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { MEAL_LIMITS } from '$lib/domain/meals';
	import { dayName, SLOT_LABELS, type Slot } from '$lib/domain/plan';

	let {
		target,
		onsaved,
		onclose
	}: {
		/** The slot to save; the dialog is open while this is set. */
		target: { date: string; slot: Slot } | null;
		onsaved: (name: string) => void;
		onclose: () => void;
	} = $props();

	let dialog: HTMLDialogElement;
	let name = $state('');
	let errors = $state<Record<string, string>>({});
	let busy = $state(false);

	const where = $derived(
		target ? `${dayName(target.date)} ${SLOT_LABELS[target.slot].toLowerCase()}` : ''
	);

	$effect(() => {
		if (target && !dialog.open) {
			name = '';
			errors = {};
			busy = false;
			dialog.showModal();
		}
	});

	const submit: SubmitFunction = () => {
		busy = true;
		errors = {};
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'success') {
				onsaved(name.trim());
				dialog.close();
				await update();
			} else if (result.type === 'failure') {
				errors = (result.data?.errors as Record<string, string> | undefined) ?? {
					form: 'That did not work. Try again.'
				};
			} else {
				await update();
			}
		};
	};
</script>

<dialog
	bind:this={dialog}
	aria-labelledby="save-meal-title"
	class="m-auto w-[calc(100%-32px)] max-w-[460px] rounded-2xl bg-white p-7 break-words backdrop:bg-ink/55"
	{onclose}
>
	{#if target}
		<form
			method="POST"
			action="?/saveMeal"
			class="flex flex-col gap-4"
			novalidate
			use:enhance={submit}
		>
			<input type="hidden" name="date" value={target.date} />
			<input type="hidden" name="slot" value={target.slot} />
			<h2 id="save-meal-title" class="font-display text-2xl font-bold">Save {where} as a meal</h2>
			{#if errors.form}
				<div role="alert" class="notice notice-error">{errors.form}</div>
			{/if}
			<label class="flex flex-col gap-1.5">
				<span class="label">Name</span>
				<input
					class="input min-h-11"
					name="name"
					maxlength={MEAL_LIMITS.nameMax}
					placeholder="Usual breakfast"
					autocomplete="off"
					bind:value={name}
					aria-invalid={errors.name ? 'true' : undefined}
					aria-describedby={errors.name ? 'save-meal-name-error' : undefined}
				/>
				{#if errors.name}<span id="save-meal-name-error" class="field-error">{errors.name}</span
					>{/if}
			</label>
			<p class="hint">
				Everything in this slot is saved. Your plan does not change. Edit the meal later in My
				meals.
			</p>
			<div class="flex flex-wrap justify-end gap-3">
				<button type="button" class="btn btn-secondary min-h-11" onclick={() => dialog.close()}
					>Cancel</button
				>
				<button type="submit" class="btn btn-primary min-h-11" disabled={busy}>Save meal</button>
			</div>
		</form>
	{/if}
</dialog>
