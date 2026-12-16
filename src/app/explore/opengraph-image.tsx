import { renderExploreImage } from './explore-image';

export const runtime = 'edge';
export const alt = 'explore bounties on poidh';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  return renderExploreImage(630);
}
