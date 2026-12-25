// P1-04: placeholders shown while a list is loading. Each keeps the shape of the real card
// so the page does not jump when the data arrives.

/** Same frame as CarCard: 4:3 image, title, price, details. */
export function SkeletonCard() {
  return (
    <div className="bg-surface-white border border-border-light rounded-xl overflow-hidden animate-pulse" aria-hidden="true">
      <div className="aspect-[4/3] bg-surface-container dark:bg-surface-container-highest" />
      <div className="p-3 md:p-sm flex flex-col gap-2">
        <div className="h-5 w-3/4 rounded bg-surface-container dark:bg-surface-container-highest" />
        <div className="h-7 w-1/2 rounded bg-surface-container dark:bg-surface-container-highest" />
        <div className="h-4 w-2/3 rounded bg-surface-container dark:bg-surface-container-highest" />
      </div>
    </div>
  );
}

/** Same frame as a workshop row in the directory: square image beside three lines. */
export function SkeletonWorkshopCard() {
  return (
    <div className="bg-surface-white dark:bg-surface border border-border-light rounded-lg flex overflow-hidden h-24 animate-pulse" aria-hidden="true">
      <div className="w-24 h-full shrink-0 bg-surface-container dark:bg-surface-container-high" />
      <div className="p-md flex-1 flex flex-col gap-sm">
        <div className="h-4 w-2/3 rounded bg-surface-container dark:bg-surface-container-high" />
        <div className="h-3 w-1/2 rounded bg-surface-container dark:bg-surface-container-high" />
        <div className="h-3 w-1/4 rounded bg-surface-container dark:bg-surface-container-high" />
      </div>
    </div>
  );
}

/** `count` skeletons inside the caller's grid classes. */
export function SkeletonGrid({ count = 6, className, workshop = false }: { count?: number; className: string; workshop?: boolean }) {
  const Card = workshop ? SkeletonWorkshopCard : SkeletonCard;
  return (
    <div className={className} aria-busy="true" aria-label="جاري التحميل">
      {Array.from({ length: count }, (_, i) => <Card key={i} />)}
    </div>
  );
}
