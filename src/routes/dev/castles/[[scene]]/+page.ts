import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// Dev only: the Castles previews. In a production build `import.meta.env.DEV`
// is false, so the branch below is dropped and none of the preview code ships;
// the route just answers 404.
export const load: PageLoad = async ({ params }) => {
  if (import.meta.env.DEV) {
    const [{ default: Preview }, { scenes }] = await Promise.all([import('#lib/dev/CastlesPreview.svelte'), import('#lib/dev/castles-scenes.ts')]);
    const scene = params.scene ?? scenes[0].id;
    if (!scenes.some((s) => s.id === scene)) error(404, `No preview called “${scene}”.`);
    return { Preview, scene };
  }
  error(404, 'Not found');
};
