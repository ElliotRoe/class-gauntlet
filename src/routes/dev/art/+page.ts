import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// Dev only: the pixel-art gallery. In a production build `import.meta.env.DEV`
// is false, so the branch below is dropped and none of the gallery ships; the
// route just answers 404.
export const load: PageLoad = async () => {
  if (import.meta.env.DEV) {
    const { default: Gallery } = await import('#lib/dev/ArtGallery.svelte');
    return { Gallery };
  }
  error(404, 'Not found');
};
