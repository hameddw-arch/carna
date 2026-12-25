import { useEffect, useRef, useState } from 'react';
import Icon from '../Icon';
import CarBodyIcon from '../CarBodyIcon';
import { getOptimizedImageUrl, imageSrcSet } from '../../lib/imageUrl';
import { PLACEHOLDER } from '../../lib/queries/utils';

/** Finger travel that counts as a swipe, in px. */
const SWIPE = 40;

/**
 * Car photos: the whole photo (never cropped), previous/next, a counter, and every photo as a
 * thumbnail. Right-to-left: the next photo is to the left. Give it a `key` per listing.
 */
export default function CarGallery({ images, title, label = 'صور السيارة', emptyText = 'لم يضف البائع صوراً', kind = 'car' }: { images: string[]; title: string; kind?: 'car' | 'workshop'; label?: string; emptyText?: string }) {
  const [index, setIndex] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());
  const touchX = useRef<number | null>(null);
  const strip = useRef<HTMLUListElement>(null);

  const noPhotos = images.length === 0 || (images.length === 1 && images[0] === PLACEHOLDER);
  const many = images.length > 1;
  const current = images[index];
  const showPlaceholder = noPhotos || broken.has(current);

  const step = (by: number) => setIndex(i => (i + by + images.length) % images.length);
  const markBroken = (url: string) => setBroken(prev => new Set(prev).add(url));

  // Keep the current thumbnail in view, moving only the strip and never the page.
  useEffect(() => {
    const list = strip.current;
    const item = list?.children[index];
    if (!list || !item) return;
    const l = list.getBoundingClientRect();
    const t = item.getBoundingClientRect();
    if (t.left < l.left || t.right > l.right) list.scrollBy({ left: t.left + t.width / 2 - (l.left + l.width / 2) });
  }, [index]);

  const arrow = 'absolute top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-surface-white text-on-surface border border-border-light flex items-center justify-center hover:border-primary transition-colors';

  return (
    <section aria-label={label} className="flex flex-col gap-xs min-w-0">
      <div
        className="relative w-full aspect-[4/3] lg:aspect-[3/2] rounded-xl overflow-hidden border border-border-light bg-surface-container"
        onTouchStart={e => { touchX.current = e.touches.length === 1 ? e.touches[0].clientX : null; }}
        onTouchEnd={e => {
          if (touchX.current === null || !many) return;
          const dx = e.changedTouches[0].clientX - touchX.current;
          touchX.current = null;
          if (Math.abs(dx) >= SWIPE) step(dx > 0 ? 1 : -1);
        }}
      >
        {showPlaceholder ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-sm px-md text-center text-on-surface-variant">
            {kind === 'workshop' ? <Icon name="home_repair_service" className="text-[72px]" /> : <CarBodyIcon type="sedan" className="w-40 md:w-56" />}
            <p className="text-body-md">{noPhotos ? emptyText : 'تعذّر تحميل هذه الصورة'}</p>
          </div>
        ) : (
          <img
            key={current}
            alt={many ? `${title}، صورة ${index + 1} من ${images.length}` : title}
            className="w-full h-full object-contain"
            src={getOptimizedImageUrl(current, 1200)}
            srcSet={imageSrcSet(current)}
            sizes="(min-width: 1024px) 66vw, 100vw"
            width={1200}
            height={900}
            decoding="async"
            fetchPriority="high"
            onError={() => markBroken(current)}
          />
        )}
        {many && (
          <>
            <button type="button" onClick={() => step(-1)} aria-label="الصورة السابقة" className={`${arrow} right-2`}>
              <Icon name="chevron_right" className="text-[24px]" />
            </button>
            <button type="button" onClick={() => step(1)} aria-label="الصورة التالية" className={`${arrow} left-2`}>
              <Icon name="chevron_left" className="text-[24px]" />
            </button>
            <span dir="ltr" aria-live="polite" className="absolute bottom-2 left-2 rounded-lg bg-[#101010]/80 text-white px-2 py-0.5 text-[13px] leading-5 tabular-nums">
              {index + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {many && (
        <ul ref={strip} className="flex gap-xs overflow-x-auto pb-1">
          {images.map((img, i) => (
            <li key={`${i}-${img}`} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`عرض الصورة ${i + 1}`}
                aria-current={i === index}
                className={`block w-20 md:w-24 aspect-[4/3] rounded-lg overflow-hidden border-2 bg-surface-container transition-colors ${i === index ? 'border-primary' : 'border-transparent hover:border-border-light'}`}
              >
                <img
                  alt=""
                  className="w-full h-full object-cover"
                  src={broken.has(img) ? PLACEHOLDER : getOptimizedImageUrl(img, 300)}
                  width={96}
                  height={72}
                  loading="lazy"
                  decoding="async"
                  onError={() => { if (!broken.has(img)) markBroken(img); }}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
