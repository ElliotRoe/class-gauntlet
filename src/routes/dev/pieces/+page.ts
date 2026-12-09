import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// Dev only: the shared pixel pieces. In a production build `import.meta.env.DEV`
// is false, so the branch below is dropped and none of it ships; the route
// just answers 404.
export const load: PageLoad = async () => {
  if (import.meta.env.DEV) {
    const { default: Pieces } = await import('#lib/dev/PiecesGallery.svelte');
    return { Pieces };
  }
  error(404, 'Not found');
};
