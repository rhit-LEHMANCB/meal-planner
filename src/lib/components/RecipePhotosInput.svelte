<script lang="ts">
	import { PHOTOS_TOTAL_MAX_BYTES, RECIPE_PHOTOS_MAX } from '$lib/domain/photo-size';
	import { shrinkPhoto } from '$lib/photo-resize';

	let {
		id,
		describedby,
		preparing = $bindable(false)
	}: {
		id: string;
		describedby?: string;
		/** True while chosen photos are being shrunk; do not send the form until it is done. */
		preparing?: boolean;
	} = $props();

	let input: HTMLInputElement;
	let photos = $state.raw<File[]>([]);
	let problem = $state<string | null>(null);

	/** The file input is what the form sends, so it always holds every photo kept so far. */
	const keep = (files: File[]) => {
		const transfer = new DataTransfer();
		for (const file of files) transfer.items.add(file);
		input.files = transfer.files;
		photos = files;
		problem =
			files.length > 1 && files.reduce((sum, f) => sum + f.size, 0) > PHOTOS_TOTAL_MAX_BYTES
				? 'These photos are larger than 5 MB together. Remove one or use smaller ones.'
				: null;
		input.setCustomValidity(problem ?? '');
	};

	/** Adds the picked photos to those already chosen: a phone camera gives one at a time. */
	const onPick = async () => {
		const picked = [...(input.files ?? [])];
		if (picked.length === 0) {
			keep(photos); // The picker was cancelled, which clears the input in some browsers.
			return;
		}
		const room = RECIPE_PHOTOS_MAX - photos.length;
		preparing = true;
		try {
			const added: File[] = [];
			for (const file of picked.slice(0, room)) added.push(await shrinkPhoto(file));
			keep([...photos, ...added]);
			if (picked.length > room) problem ??= `Only ${RECIPE_PHOTOS_MAX} photos can be added.`;
		} finally {
			preparing = false;
		}
	};
</script>

<input
	bind:this={input}
	{id}
	name="photo"
	class="input py-2.5"
	type="file"
	accept="image/jpeg,image/png,image/webp"
	multiple
	required
	disabled={preparing}
	aria-describedby={describedby}
	onchange={onPick}
/>
{#if photos.length > 0}
	<ul class="flex flex-col gap-1" aria-label="Chosen photos">
		{#each photos as photo, i (photo)}
			<li class="flex items-center justify-between gap-2 text-sm">
				<span class="min-w-0 truncate">Photo {i + 1}: {photo.name}</span>
				<button
					type="button"
					class="btn btn-secondary min-h-11 px-3"
					aria-label="Remove photo {i + 1}"
					disabled={preparing}
					onclick={() => keep(photos.filter((p) => p !== photo))}>Remove</button
				>
			</li>
		{/each}
	</ul>
	{#if photos.length < RECIPE_PHOTOS_MAX}
		<span class="hint">Choose again to add another photo.</span>
	{/if}
{/if}
{#if problem}<span class="field-error" role="alert">{problem}</span>{/if}
