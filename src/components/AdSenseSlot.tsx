import { useEffect, useRef } from 'react';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

interface AdSenseSlotProps {
  slot: string;
  format?: 'auto' | 'horizontal' | 'rectangle' | 'vertical';
  responsive?: boolean;
  className?: string;
}

const ADSENSE_CLIENT_ID = 'ca-pub-7594610067082714';

export function AdSenseSlot({
  slot,
  format = 'auto',
  responsive = true,
  className = '',
}: AdSenseSlotProps) {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (pushedRef.current || !slot) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // Ignore AdSense load errors in local dev or ad-blocked browsers
    }
  }, [slot]);

  if (!slot) return null;

  return (
    <div className={className}>
      <ins
        className="adsbygoogle block"
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={slot}
        data-ad-format={format}
        data-full-width-responsive={responsive ? 'true' : 'false'}
      />
    </div>
  );
}
