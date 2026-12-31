<script lang="ts">
	import { formatNutrient } from '$lib/domain/format';
	import { EXTRA_NUTRIENTS } from '$lib/domain/nutrients';
	import type { Macros } from '$lib/domain/nutrition';

	let {
		macros,
		basis,
		hideUnknown = false,
		title = 'Nutrition Facts'
	}: {
		/** Values for the basis shown, extras included. */
		macros: Macros;
		/** What the values are for, e.g. "per serving (60 g)". */
		basis: string;
		/** Leave out nutrients nothing knows (recipes); a food shows them as not given. */
		hideUnknown?: boolean;
		title?: string;
	} = $props();

	interface Line {
		label: string;
		value: string | null;
		partial: boolean;
		indent: number;
		bold: boolean;
	}

	const lines = $derived.by((): Line[] => {
		const extra = (key: (typeof EXTRA_NUTRIENTS)[number]['key']) => {
			const n = EXTRA_NUTRIENTS.find((e) => e.key === key)!;
			const e = macros.extras?.[key];
			return {
				label: n.label,
				value: e ? formatNutrient(e.value, n.unit) : null,
				partial: e?.partial ?? false,
				indent: n.parent === null ? 0 : n.parent === 'sugarsG' ? 2 : 1,
				bold: false
			};
		};
		const core = (label: string, value: number, unit: string): Line => ({
			label,
			value: formatNutrient(value, unit),
			partial: false,
			indent: 0,
			bold: true
		});
		const all: Line[] = [
			core('Total fat', macros.fatG, 'g'),
			extra('satFatG'),
			extra('transFatG'),
			extra('cholesterolMg'),
			extra('sodiumMg'),
			core('Total carbohydrate', macros.carbsG, 'g'),
			extra('fiberG'),
			extra('sugarsG'),
			extra('addedSugarsG'),
			core('Protein', macros.proteinG, 'g'),
			extra('vitaminDUg'),
			extra('calciumMg'),
			extra('ironMg'),
			extra('potassiumMg')
		];
		return hideUnknown ? all.filter((l) => l.value !== null) : all;
	});
</script>

<section
	aria-label={title}
	class="max-w-[360px] rounded-xl border-2 border-ink bg-white p-4 text-ink"
	data-facts-panel
>
	<h3 class="font-display text-2xl leading-none font-bold">{title}</h3>
	<p class="mt-1 border-b-8 border-ink pb-1 text-sm wrap-anywhere">{basis}</p>
	<div class="flex items-baseline justify-between border-b-4 border-ink py-1">
		<span class="text-lg font-bold">Calories</span>
		<span class="font-display text-3xl font-bold" data-nutrient="Calories"
			>{formatNutrient(macros.kcal, 'kcal').replace(' kcal', '')}</span
		>
	</div>
	<dl class="text-sm">
		{#each lines as line (line.label)}
			<div
				class="flex justify-between gap-3 border-b border-[#c9d2c6] py-1"
				style="padding-left: {line.indent * 1}rem"
			>
				<dt class={line.bold ? 'font-bold' : ''}>{line.label}</dt>
				<dd data-nutrient={line.label}>
					{#if line.value === null}<span class="text-muted">not given</span
						>{:else}{line.value}{#if line.partial}<span
								class="text-[#7a4a06]"
								title="Some ingredients or foods do not give this value">&nbsp;*</span
							>{/if}{/if}
				</dd>
			</div>
		{/each}
	</dl>
	{#if lines.some((l) => l.partial)}
		<p class="mt-2 text-xs text-muted">* Partial: some foods do not give this value.</p>
	{/if}
</section>
