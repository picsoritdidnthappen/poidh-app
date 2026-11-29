'use client';

import { PoidhIntroModal } from '@/components/feed/WelcomeToPoidh';

// Header's info icon, SlideOverMenu's "how it works" and bounty page's
// "how it works" already render this component. Replace its content without
// changing any of those entry points.
export default function HowItWorksModal({ onClose }: { onClose: () => void }) {
  return <PoidhIntroModal onClose={onClose} />;
}
