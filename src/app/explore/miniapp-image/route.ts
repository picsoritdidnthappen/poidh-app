import { renderExploreImage } from '../explore-image';

export const runtime = 'edge';

export async function GET() {
  return renderExploreImage(800);
}
