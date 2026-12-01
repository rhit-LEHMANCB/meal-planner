import { requireUserId } from '$lib/server/auth';
import { getFoodStore } from '$lib/server/foods';

export const load = async ({ locals, url }) => {
	const userId = requireUserId(locals);
	const q = (url.searchParams.get('q') ?? '').slice(0, 120);
	return { q, foods: await getFoodStore().listOwn(userId, q) };
};
