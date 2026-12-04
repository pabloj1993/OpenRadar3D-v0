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
  width?: number;
  height?: number;
  className?: string;
  insClassName?: string;
}

const ADSENSE_CLIENT_ID = 'ca-pub-7594610067082714';

export function AdSenseSlot({
  slot,
  format = 'auto',
  responsive = true,
  width,
  height,
  className = '',
  insClassName = '',
}: AdSenseSlotProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    if (pushedRef.current || !slot) return;
    let rafId = 0;

    const tryPush = () => {
      const el = containerRef.current;
      if (!el || pushedRef.current) return;
      if (el.offsetWidth === 0) return;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        pushedRef.current = true;
      } catch {
        // Ignore AdSense errors in local dev or ad-blocked browsers
      }
    };

    rafId = window.requestAnimationFrame(tryPush);
    return () => window.cancelAnimationFrame(rafId);
  }, [slot]);

  if (!slot) return null;

  const isFixedSize = typeof width === 'number' && typeof height === 'number';

  return (
    <div ref={containerRef} className={className}>
      {isFixedSize ? (
        <ins
          className={`adsbygoogle ${insClassName}`.trim()}
          style={{ display: 'inline-block', width: `${width}px`, height: `${height}px` }}
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={slot}
        />
      ) : (
        <ins
          className={`adsbygoogle block w-full ${insClassName}`.trim()}
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={slot}
          data-ad-format={format}
          data-full-width-responsive={responsive ? 'true' : 'false'}
        />
      )}
    </div>
  );
}
