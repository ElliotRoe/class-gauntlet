import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// Dev only: the brand art preview (hero, brand mark, favicons, share image,
// Game Mode tiles). In a production build `import.meta.env.DEV` is false, so the
// branch below is dropped and none of the preview ships; the route answers 404.
export const load: PageLoad = async () => {
  if (import.meta.env.DEV) {
    const { default: Preview } = await import('#lib/dev/BrandPreview.svelte');
    return { Preview };
  }
  error(404, 'Not found');
};
