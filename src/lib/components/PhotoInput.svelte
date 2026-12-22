<script lang="ts">
	import { shrinkPhoto } from '$lib/photo-resize';

	let {
		id,
		describedby,
		// eslint-disable-next-line no-useless-assignment -- bindable: the parent reads it
		preparing = $bindable(false)
	}: {
		id: string;
		describedby?: string;
		/** True while a chosen photo is being shrunk; do not send the form until it is done. */
		preparing?: boolean;
	} = $props();

	/** Replaces a large photo with a smaller JPEG before it is uploaded. */
	const onPhoto = async (event: Event) => {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		preparing = true;
		try {
			const smaller = await shrinkPhoto(file);
			if (smaller !== file) {
				const transfer = new DataTransfer();
				transfer.items.add(smaller);
				input.files = transfer.files;
			}
		} finally {
			preparing = false;
		}
	};
</script>

<input
	{id}
	name="photo"
	class="input py-2.5"
	type="file"
	accept="image/jpeg,image/png,image/webp"
	required
	aria-describedby={describedby}
	onchange={onPhoto}
/>
