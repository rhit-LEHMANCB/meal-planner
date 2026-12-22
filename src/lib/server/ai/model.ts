import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { env } from '$env/dynamic/private';
import type { Photo } from './photo';

// Reading recipes and labels is cheap structured extraction. Move up a tier only for messy photos.
const MODEL = 'claude-haiku-5-5';

// Built on first use because the key is a runtime secret. Retries are ours (see askTool).
let client: Anthropic | undefined;
export const getClient = () =>
	(client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 45_000 }));

/**
 * The API gave no answer. `photo-unreadable`: it refused this photo. `reachedModel` says whether the
 * model processed a request (and so whether it cost anything).
 */
export class ModelError extends Error {
	constructor(
		readonly reason: 'unavailable' | 'photo-unreadable',
		readonly reachedModel: boolean
	) {
		super(`Model request failed: ${reason}`);
	}
}

/** Errors worth one more try, and whether the failed request reached the model. */
const classify = (error: unknown): { retry: boolean; reached: boolean } => {
	if (error instanceof Anthropic.APIConnectionTimeoutError) return { retry: true, reached: true };
	if (error instanceof Anthropic.APIConnectionError) return { retry: true, reached: false };
	if (error instanceof Anthropic.RateLimitError) return { retry: true, reached: false };
	if (error instanceof Anthropic.APIError) {
		if (error.status === 529) return { retry: true, reached: false };
		if ((error.status ?? 0) >= 500) return { retry: true, reached: true };
	}
	return { retry: false, reached: false };
};

export const photoBlock = ({ mediaType, data }: Photo): Anthropic.ImageBlockParam => ({
	type: 'image',
	source: { type: 'base64', media_type: mediaType, data: Buffer.from(data).toString('base64') }
});

/** Number limits, which strict tools do not accept. Answers are checked in code anyway. */
const NOT_IN_STRICT = ['minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum'];

/**
 * A tool whose input the API makes follow the schema. Without `strict` the model sometimes leaves
 * out required fields, such as a recipe's whole ingredient list. Limit: 16 nullable fields.
 */
export const strictTool = (
	name: string,
	description: string,
	schema: z.ZodType
): Anthropic.Tool => {
	const input = z.toJSONSchema(schema, {
		override: ({ jsonSchema }) => {
			for (const key of NOT_IN_STRICT) delete (jsonSchema as Record<string, unknown>)[key];
		}
	});
	delete input.$schema;
	return {
		name,
		description,
		strict: true,
		input_schema: input as Anthropic.Tool.InputSchema
	};
};

export interface AskOptions {
	/** Tests only. */
	client?: Pick<Anthropic, 'messages'>;
	/** Tests only: replaces the pause before the retry. */
	wait?: (ms: number) => Promise<void>;
}

export interface AskRequest {
	/** What is being done, for the error log ("Recipe extraction"). */
	what: string;
	system: string;
	tool: Anthropic.Tool;
	maxTokens: number;
	content: Anthropic.ContentBlockParam[];
	/** 1 turns off the retry on transient errors. */
	attempts?: 1 | 2;
}

/**
 * Asks the model to answer with one forced tool call and returns the tool's input, or null when it
 * refused or made no call. Retries once, only on transient API errors. Throws ModelError.
 */
export const askTool = async (
	request: AskRequest,
	options: AskOptions = {}
): Promise<{ input: unknown; truncated: boolean } | null> => {
	const api = options.client ?? getClient();
	const wait = options.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
	let reachedModel = false;

	for (let attempt = 1; ; attempt++) {
		let response: Anthropic.Message;
		try {
			response = await api.messages.create({
				model: MODEL,
				max_tokens: request.maxTokens,
				system: request.system,
				tools: [request.tool],
				// Haiku 5.5 accepts a forced tool call; it then answers with the call and skips thinking.
				tool_choice: { type: 'tool', name: request.tool.name },
				messages: [{ role: 'user', content: request.content }]
			});
		} catch (error) {
			// The API refuses some photos (too large once encoded, or too many pixels); retrying cannot
			// help. Other 400s (billing, a malformed request) stay "unavailable".
			if (
				request.content.some((block) => block.type === 'image') &&
				error instanceof Anthropic.APIError &&
				(error.status === 413 || (error.status === 400 && /image/i.test(error.message)))
			) {
				throw new ModelError('photo-unreadable', false);
			}
			const { retry, reached } = classify(error);
			reachedModel ||= reached;
			if (retry && attempt < (request.attempts ?? 2)) {
				await wait(1000);
				continue;
			}
			// The error class and status explain a bad key or an outage; the request is never logged.
			console.error(
				`${request.what} failed:`,
				(error as Error)?.constructor?.name,
				error instanceof Anthropic.APIError ? error.status : ''
			);
			throw new ModelError('unavailable', reachedModel);
		}

		if (response.stop_reason === 'refusal') return null;
		const toolUse = response.content.find((block) => block.type === 'tool_use');
		return toolUse
			? { input: toolUse.input, truncated: response.stop_reason === 'max_tokens' }
			: null;
	}
};
