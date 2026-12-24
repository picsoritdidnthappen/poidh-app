'use client';

import Image from 'next/image';
import { useState } from 'react';
import PatternAvatar from '@/components/global/PatternAvatar';

// Only rewrite unsigned Farcaster URLs on the delivery account with flexible variants.
function thumbnail(src: string) {
  const match = /^https:\/\/imagedelivery\.net\/BXluQx4ige9GuW0Ia56BHw\/[\w-]+\/(original|rectcrop3)$/.exec(src);
  return match ? src.slice(0, src.lastIndexOf('/') + 1) + 'w=72' : src;
}

export default function SmallAvatar({ src, address, size }: {
  src: string; address: string; size: number;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const small = thumbnail(src);
  if (failed === src) return <PatternAvatar seed={address} size={size} />;
  const url = failed === small ? src : small;
  return (
    <Image key={url} src={url} alt='' width={size} height={size}
      unoptimized referrerPolicy='no-referrer' className='h-full w-full object-cover'
      onError={() => setFailed(url)} />
  );
}
