// Test helper: the documented limits of strict tools, which the API answers with a 400 when broken.
import type Anthropic from '@anthropic-ai/sdk';
import { expect } from 'vitest';

const UNSUPPORTED = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf'];
const UNSUPPORTED_SHAPES = ['$schema', 'oneOf', 'not', 'maxItems'];

export const expectStrict = (tool: Anthropic.Tool) => {
	expect(tool.strict).toBe(true);
	let unions = 0;
	const visit = (node: unknown) => {
		if (!node || typeof node !== 'object') return;
		if (Array.isArray(node)) return node.forEach(visit);
		const schema = node as Record<string, unknown>;
		for (const key of [...UNSUPPORTED, ...UNSUPPORTED_SHAPES])
			expect(schema).not.toHaveProperty(key);
		if (schema.anyOf || Array.isArray(schema.type)) unions++;
		if (schema.type === 'object') {
			expect(schema.additionalProperties).toBe(false);
			expect(schema.required).toEqual(Object.keys(schema.properties as object));
		}
		Object.values(schema).forEach(visit);
	};
	visit(tool.input_schema);
	expect(unions).toBeLessThanOrEqual(16);
};
