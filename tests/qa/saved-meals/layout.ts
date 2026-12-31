// Layout checks for long names: sideways scrolling, boxes and text reaching past the box that
// holds them, text or controls covering each other, and short words or labels broken in two.
import type { Locator } from '@playwright/test';

export type Layout = {
	/** How far the page scrolls sideways, in px. */
	page: number;
	/** The week grid's own scroller (scrollWidth/clientWidth), which may scroll. */
	grid: string | null;
	problems: string[];
};

/** Measures everything visible in `root` (a page body, an open dialog or an open popover). */
export const measure = (root: Locator): Promise<Layout> =>
	root.evaluate((root: HTMLElement) => {
		const doc = document.documentElement;
		const problems = new Set<string>();
		// The only places meant to scroll sideways: the week grid and the nutrition week chart.
		const GRID = 'section[aria-label="Week grid"]';
		const SCROLLS = `${GRID}, div.overflow-x-auto[aria-hidden="true"]`;
		const describe = (e: Element) =>
			`${e.tagName.toLowerCase()} "${(e.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
		const shown = (e: Element) =>
			!e.closest('.sr-only, #svelte-announcer, option, svg *, script, style, noscript') &&
			e.checkVisibility({ visibilityProperty: true }) &&
			e.getClientRects().length > 0;
		const all = [root, ...root.querySelectorAll<HTMLElement>('*')].filter(shown) as HTMLElement[];
		const css = (e: Element) => getComputedStyle(e);
		const clipsX = (e: Element) => css(e).overflowX !== 'visible';
		const scrollsX = (e: Element) => ['auto', 'scroll'].includes(css(e).overflowX);
		const scrollsY = (e: Element) => ['auto', 'scroll'].includes(css(e).overflowY);
		const isBox = (e: Element) => !['inline', 'contents'].includes(css(e).display);
		/** A dialog, popover or other fixed layer: its position says nothing about its DOM parent. */
		const isLayer = (e: Element) => e === root || css(e).position === 'fixed';

		/** The part of `r` that is really on screen after every clipping ancestor. */
		const visiblePart = (r: DOMRect, from: Element) => {
			let { left, right, top, bottom } = r;
			for (let a: Element | null = from; a && a !== document.body; a = a.parentElement) {
				if (clipsX(a) || css(a).overflowY !== 'visible') {
					const b = a.getBoundingClientRect();
					left = Math.max(left, b.left);
					right = Math.min(right, b.right);
					top = Math.max(top, b.top);
					bottom = Math.min(bottom, b.bottom);
				}
				if (css(a).position === 'fixed') break;
			}
			return { left, right, top, bottom };
		};

		/** Whether `r` reaches past any box around it, up to the first scroller or layer. */
		const past = (r: DOMRect, from: Element | null, what: string) => {
			let checkY = true;
			for (let a = from; a; a = a.parentElement) {
				if (scrollsX(a) && !isLayer(a)) return;
				// A week grid title may use the padding beside it; its entry is the box that counts, and
				// the covering check below catches text that runs under the × button.
				const inTitle = a.matches('[data-testid="plan-entry"] > button span');
				if (isBox(a) && !inTitle) {
					const b = a.getBoundingClientRect();
					const over = Math.max(r.right - b.right, b.left - r.left);
					if (over > 1) return problems.add(`${what} +${Math.round(over)}px past ${describe(a)}`);
					if (scrollsY(a)) checkY = false;
					const overY = Math.max(r.bottom - b.bottom, b.top - r.top);
					if (checkY && overY > 4 && a !== document.body)
						return problems.add(`${what} +${Math.round(overY)}px below/above ${describe(a)}`);
				}
				if (isLayer(a)) return;
			}
		};

		let grid: string | null = null;
		for (const e of all) {
			const r = e.getBoundingClientRect();
			const inGrid = !!e.closest(SCROLLS) && !e.matches(SCROLLS);
			if (e.matches(GRID)) grid = `${e.scrollWidth}/${e.clientWidth}`;
			if (!inGrid && r.width > 1 && (r.right > doc.clientWidth + 0.5 || r.left < -0.5))
				problems.add(`past window: ${describe(e)} ${Math.round(r.left)}..${Math.round(r.right)}`);
			if (
				!e.matches('input, select, textarea, svg, body, ' + SCROLLS) &&
				(clipsX(e) || e.matches('fieldset, ul, ol, li, [role="tabpanel"]')) &&
				e.clientWidth > 0 &&
				e.scrollWidth > e.clientWidth + 1
			)
				problems.add(`scrolls sideways: ${describe(e)} ${e.scrollWidth}>${e.clientWidth}`);
			if (e !== root && !isLayer(e) && r.width > 1) past(r, e.parentElement, describe(e));
			if (
				e.matches('button, select, input:not([type=hidden], [type=radio], [type=checkbox])') &&
				(r.width < 24 || r.height < 20)
			)
				problems.add(
					`squashed control: ${describe(e)} ${Math.round(r.width)}x${Math.round(r.height)}`
				);
		}

		type Atom = {
			el: Element;
			control: boolean;
			label: string;
			r: { left: number; right: number; top: number; bottom: number };
		};
		const atoms: Atom[] = [];
		const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
		for (let n = walker.nextNode(); n; n = walker.nextNode()) {
			const parent = n.parentElement!;
			const text = n.nodeValue!;
			if (!text.trim() || parent.closest('select, textarea') || !shown(parent)) continue;
			const range = document.createRange();
			range.selectNodeContents(n);
			const label = `text "${text.trim().replace(/\s+/g, ' ').slice(0, 40)}"`;
			for (const r of range.getClientRects()) {
				if (r.width < 1) continue;
				past(r, parent, label);
				if (!parent.closest(SCROLLS) && (r.right > doc.clientWidth + 0.5 || r.left < -0.5))
					problems.add(`past window: ${label}`);
				const v = visiblePart(r, parent);
				if (v.right - v.left > 1 && v.bottom - v.top > 1)
					atoms.push({ el: parent, control: false, label, r: v });
			}
			// The account address in the menu is not a name; it is left out.
			if (text.includes('@')) continue;
			// Short words and labels ("free", "kcal", "Strawberries") must not be broken in two.
			for (const m of text.matchAll(/[^\s\-–—·,.;:/()"“”]{2,14}(?=$|[\s\-–—·,.;:/()"“”])/g)) {
				const before = text[m.index - 1];
				if (before && !/[\s\-–—·,.;:/()"“”]/.test(before)) continue;
				// Parts of a very long unbroken run (a web address, say) may wrap anywhere.
				const run =
					(text.slice(0, m.index).match(/\S*$/)?.[0] ?? '') +
					(text.slice(m.index).match(/^\S*/)?.[0] ?? '');
				if (run.length > 30) continue;
				range.setStart(n, m.index);
				range.setEnd(n, m.index + m[0].length);
				const tops = [...range.getClientRects()].filter((r) => r.width > 0).map((r) => r.top);
				if (tops.length > 1 && Math.max(...tops) - Math.min(...tops) > 6)
					problems.add(`word broken in two: "${m[0]}" in ${describe(parent)}`);
			}
		}
		for (const e of all)
			if (e.matches('button, input:not([type=hidden]), select, textarea, a.btn'))
				atoms.push({
					el: e,
					control: true,
					label: `control ${describe(e)} ${e.getAttribute('aria-label') ?? e.id}`,
					r: visiblePart(e.getBoundingClientRect(), e.parentElement!)
				});

		const layer = (e: Element) => {
			for (let a: Element | null = e; a && a !== root; a = a.parentElement)
				if (['fixed', 'sticky'].includes(css(a).position)) return a;
			return null;
		};
		const layers = atoms.map((a) => layer(a.el));
		for (let i = 0; i < atoms.length; i++)
			for (let j = i + 1; j < atoms.length; j++) {
				const a = atoms[i];
				const b = atoms[j];
				const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
				const h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
				if (w <= 2 || h <= 5 || layers[i] !== layers[j]) continue;
				if ((a.control && a.el.contains(b.el)) || (b.control && b.el.contains(a.el))) continue;
				// The plan entry's × button sits on the edit button's padding by design. Text that
				// runs under the × is still reported.
				const entryOf = (x: Atom) => x.el.closest('[data-testid="plan-entry"]');
				const isEdit = (x: Atom) =>
					x.control && x.el.matches('[data-testid="plan-entry"] > button');
				const isRemove = (x: Atom) => !!x.el.closest('[data-testid="plan-entry"] > form');
				if (entryOf(a) === entryOf(b) && ((isEdit(a) && isRemove(b)) || (isEdit(b) && isRemove(a))))
					continue;
				problems.add(`covers: ${a.label} / ${b.label} (${Math.round(w)}x${Math.round(h)})`);
			}

		return {
			page: doc.scrollWidth - doc.clientWidth,
			grid,
			problems: [...problems].slice(0, 12)
		};
	});
