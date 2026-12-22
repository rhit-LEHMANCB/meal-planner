<script lang="ts">
	import {
		CORE_NUTRIENTS,
		EMPTY_FOOD_FORM,
		isWholeNameUnit,
		type FoodFormValues,
		type NutrientKey
	} from '$lib/domain/food-form';
	import { EXTRA_NUTRIENTS } from '$lib/domain/nutrients';

	let {
		values = EMPTY_FOOD_FORM,
		errors = {},
		idPrefix = 'food'
	}: {
		/** Starting values. Re-mount (with `{#key}`) to start over. */
		values?: FoodFormValues;
		/** Field errors by input name; unit rows by `unit-<index>`. */
		errors?: Record<string, string | undefined>;
		/** Keeps ids unique when the fields appear inside another form or dialog. */
		idPrefix?: string;
	} = $props();

	// The fields keep their own state from the starting values; the form posts them by name.
	const start = () => ({
		name: values.name,
		servingName: values.servingName,
		mode: values.mode,
		servingGrams: values.servingGrams,
		nums: { ...values.values } as Partial<Record<NutrientKey, string>>,
		// One spare row, so a unit can be added without scripting; blank rows are ignored.
		units: [...values.units, { name: '', grams: '' }].map((u, i) => ({ ...u, id: i })),
		extrasOpen: EXTRA_NUTRIENTS.some((n) => (values.values[n.key] ?? '') !== '' || errors[n.key])
	});
	const initial = start();
	// Every field is bound: a one-way value would be reset to its starting value on the next update.
	let name = $state(initial.name);
	let servingName = $state(initial.servingName);
	let mode = $state(initial.mode);
	let servingGrams = $state(initial.servingGrams);
	let nums = $state(initial.nums);
	let units = $state(initial.units);
	let nextUnit = initial.units.length;
	const extrasOpen = initial.extrasOpen;

	const addUnit = () => units.push({ name: '', grams: '', id: nextUnit++ });
	const removeUnit = (id: number) => (units = units.filter((u) => u.id !== id));

	/** A unit that is the serving itself ("½ cup" on older foods) weighs what the serving does. */
	const followServing = () => {
		if (!servingName.trim() || !(Number(servingGrams) > 0)) return;
		for (const u of units) if (isWholeNameUnit(servingName, u.name)) u.grams = servingGrams.trim();
	};

	/** A live per-100 g line while entering per serving. */
	const per100 = $derived.by(() => {
		const g = Number(servingGrams);
		if (mode !== 'serving' || !(g > 0)) return null;
		const show = (key: NutrientKey) => {
			const v = nums[key];
			return v && /^\d+(\.\d+)?$/.test(v) ? Math.round(((Number(v) * 100) / g) * 10) / 10 : null;
		};
		const kcal = show('kcal');
		return kcal === null
			? null
			: `Per 100 g: ${kcal} kcal, ${show('proteinG') ?? '–'} g protein, ${show('carbsG') ?? '–'} g carbs, ${show('fatG') ?? '–'} g fat`;
	});

	const id = (name: string) => `${idPrefix}-${name}`;
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-col gap-1.5">
		<label class="label" for={id('name')}>Name</label>
		<input
			id={id('name')}
			name="name"
			class="input"
			maxlength="120"
			bind:value={name}
			aria-invalid={errors.name ? 'true' : undefined}
			aria-describedby={errors.name ? id('name-error') : undefined}
		/>
		{#if errors.name}<span id={id('name-error')} class="field-error">{errors.name}</span>{/if}
	</div>

	<fieldset class="flex flex-col gap-2">
		<legend class="label mb-1">Numbers are</legend>
		<div class="flex flex-wrap gap-x-4">
			<label class="flex min-h-11 items-center gap-2"
				><input type="radio" name="mode" value="serving" bind:group={mode} /> Per serving, like a label</label
			>
			<label class="flex min-h-11 items-center gap-2"
				><input type="radio" name="mode" value="per100" bind:group={mode} /> Per 100 g</label
			>
		</div>
	</fieldset>

	<div class="flex flex-wrap gap-3">
		<div class="flex flex-[1_1_140px] flex-col gap-1.5">
			<label class="label" for={id('servingGrams')}
				>Serving size (g){mode === 'per100' ? ', optional' : ''}</label
			>
			<input
				id={id('servingGrams')}
				name="servingGrams"
				class="input"
				inputmode="decimal"
				bind:value={servingGrams}
				oninput={followServing}
				aria-invalid={errors.servingGrams ? 'true' : undefined}
				aria-describedby={errors.servingGrams ? id('servingGrams-error') : undefined}
			/>
			{#if errors.servingGrams}<span id={id('servingGrams-error')} class="field-error"
					>{errors.servingGrams}</span
				>{/if}
		</div>
		<div class="flex flex-[2_1_200px] flex-col gap-1.5">
			<label class="label" for={id('servingName')}>Serving name (optional)</label>
			<input
				id={id('servingName')}
				name="servingName"
				class="input"
				maxlength="24"
				placeholder="e.g. 1 bar, 2/3 cup"
				bind:value={servingName}
				aria-describedby={id('servingName-help')}
				aria-invalid={errors.servingName ? 'true' : undefined}
			/>
			<span id={id('servingName-help')} class="hint"
				>As on the label, e.g. 2/3 cup. The bar or cup becomes a unit you can plan and log in.</span
			>
			{#if errors.servingName}<span class="field-error">{errors.servingName}</span>{/if}
		</div>
	</div>

	<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
		{#each CORE_NUTRIENTS as n (n.key)}
			<div class="flex flex-col gap-1.5">
				<label class="text-[13px] font-bold text-muted" for={id(n.key)}>{n.label} ({n.unit})</label>
				<input
					id={id(n.key)}
					name={n.key}
					class="input min-h-11 px-3"
					inputmode="decimal"
					bind:value={nums[n.key]}
					aria-invalid={errors[n.key] ? 'true' : undefined}
					aria-describedby={errors[n.key] ? id(`${n.key}-error`) : undefined}
				/>
				{#if errors[n.key]}<span id={id(`${n.key}-error`)} class="field-error">{errors[n.key]}</span
					>{/if}
			</div>
		{/each}
	</div>
	{#if per100}<p class="text-[13px] text-muted" data-per100>{per100}</p>{/if}

	<details class="rounded-xl border border-line p-3" open={extrasOpen}>
		<summary class="min-h-11 cursor-pointer content-center font-bold"
			>More nutrients (optional)</summary
		>
		<p class="hint mt-1">
			Leave a value blank if the label does not give it; blank is not the same as 0.
		</p>
		<div class="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
			{#each EXTRA_NUTRIENTS as n (n.key)}
				<div class="flex flex-col gap-1.5">
					<label class="text-[13px] font-bold text-muted" for={id(n.key)}
						>{n.parent ? '— ' : ''}{n.label} ({n.unit})</label
					>
					<input
						id={id(n.key)}
						name={n.key}
						class="input min-h-11 px-3"
						inputmode="decimal"
						bind:value={nums[n.key]}
						aria-invalid={errors[n.key] ? 'true' : undefined}
						aria-describedby={errors[n.key] ? id(`${n.key}-error`) : undefined}
					/>
					{#if errors[n.key]}<span id={id(`${n.key}-error`)} class="field-error"
							>{errors[n.key]}</span
						>{/if}
				</div>
			{/each}
		</div>
	</details>

	<fieldset class="flex flex-col gap-2">
		<legend class="label mb-1">Units (optional)</legend>
		<span class="hint">Other ways you measure it, e.g. 1 scoop = 32 g. Grams always work.</span>
		{#if errors.units}<span class="field-error">{errors.units}</span>{/if}
		{#each units as unit, i (unit.id)}
			<div class="flex flex-wrap items-start gap-2" data-unit-row>
				<div class="flex flex-[2_1_140px] flex-col gap-1">
					<label class="sr-only" for={id(`unitName-${unit.id}`)}>Unit name, row {i + 1}</label>
					<input
						id={id(`unitName-${unit.id}`)}
						name="unitName"
						class="input min-h-11 px-3"
						placeholder="Unit, e.g. scoop"
						maxlength="20"
						bind:value={unit.name}
						aria-invalid={errors[`unit-${i}`] ? 'true' : undefined}
					/>
				</div>
				<div class="flex flex-[1_1_100px] flex-col gap-1">
					<label class="sr-only" for={id(`unitGrams-${unit.id}`)}
						>Grams in one unit, row {i + 1}</label
					>
					<input
						id={id(`unitGrams-${unit.id}`)}
						name="unitGrams"
						class="input min-h-11 px-3"
						placeholder="Grams"
						inputmode="decimal"
						bind:value={unit.grams}
					/>
				</div>
				<button
					type="button"
					class="btn btn-secondary min-h-11 px-3"
					aria-label="Remove unit {unit.name || i + 1}"
					onclick={() => removeUnit(unit.id)}>Remove</button
				>
				{#if errors[`unit-${i}`]}<span class="field-error w-full">{errors[`unit-${i}`]}</span>{/if}
			</div>
		{/each}
		<div>
			<button type="button" class="btn btn-secondary min-h-11" onclick={addUnit}>Add unit</button>
		</div>
	</fieldset>
</div>
