<script lang="ts">
	import { enhance } from '$app/forms';
	import PhotoInput from '$lib/components/PhotoInput.svelte';
	import type { LabelNotice } from '$lib/domain/label-import';
	import { PHOTO_MAX_BYTES } from '$lib/domain/photo-size';

	let {
		left,
		limit,
		notices,
		failure,
		labelName = '',
		foodForm,
		reading = $bindable(false)
	}: {
		/** Label reads left today, and the daily limit. */
		left: number;
		limit: number;
		/** What to check from the last successful read (maybe nothing); unset before any read. */
		notices?: LabelNotice[];
		/** Why the last read failed. */
		failure?: string;
		/** The name the last read filled, so the next label can replace it. */
		labelName?: string;
		/** The food form, whose typed values are sent along so that a read can keep them. */
		foodForm?: HTMLFormElement;
		/** True while a photo is being read. */
		reading?: boolean;
	} = $props();

	let preparing = $state(false);
	/** A problem found here, without an answer from the server. */
	let localProblem = $state('');
	const problem = $derived(localProblem || failure);
</script>

<section aria-labelledby="label-photo-title" class="card flex flex-col gap-4 p-7">
	<div>
		<h2 id="label-photo-title" class="font-display text-xl font-bold">Fill from a label photo</h2>
		<p class="hint mt-1">
			Take or choose a photo of a US Nutrition Facts label. The numbers fill the form below, and
			nothing is saved until you choose Save food.
		</p>
	</div>

	<form
		method="POST"
		action="?/read"
		enctype="multipart/form-data"
		class="flex flex-col gap-3"
		use:enhance={({ formData, cancel }) => {
			localProblem = '';
			// The host refuses very large uploads before the app can explain why.
			if ((formData.get('photo') as File).size > PHOTO_MAX_BYTES) {
				localProblem = 'That photo is larger than 5 MB. Try a smaller one.';
				return cancel();
			}
			if (foodForm) for (const [key, value] of new FormData(foodForm)) formData.append(key, value);
			reading = true;
			return async ({ result, update }) => {
				// The default for an error is the error page, which would lose what was typed.
				if (result.type === 'error') {
					localProblem =
						'The label could not be read right now. Check your connection and try again, or type the values in.';
				} else await update({ reset: false });
				reading = false;
			};
		}}
	>
		<input type="hidden" name="labelName" value={labelName} />
		<div class="flex flex-col gap-1.5">
			<label class="label" for="label-photo">Photo of the label</label>
			<PhotoInput id="label-photo" describedby="label-photo-help" bind:preparing />
			<span id="label-photo-help" class="hint">
				JPEG, PNG or WebP, up to 5 MB. Large photos are shrunk before upload. The photo is only
				read, never stored.
			</span>
		</div>
		<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
			<button class="btn btn-secondary min-h-11" type="submit" disabled={reading || preparing}>
				{preparing ? 'Preparing photo…' : reading ? 'Reading label…' : 'Read label'}
			</button>
			<span class="hint" data-testid="labels-left">{left} of {limit} label reads left today.</span>
		</div>
	</form>

	{#if problem}
		<div role="alert" class="notice notice-error" data-label-failure>{problem}</div>
	{/if}
	<!-- Always present, so screen readers announce what appears in it. -->
	<div role="status" class="flex flex-col gap-2.5" data-label-notices>
		{#if notices}
			{#if !problem}
				<div class="notice notice-ok">
					<strong>Filled from the label.</strong> Compare each value with the package before saving.
				</div>
			{/if}
			<!-- These stay after a later read fails: the numbers they are about are still in the form. -->
			{#each notices as notice (notice.kind)}
				<div class="notice notice-warn" data-notice={notice.kind}>{notice.text}</div>
			{/each}
		{/if}
	</div>
</section>
