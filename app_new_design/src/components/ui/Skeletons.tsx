// P1-04: placeholders shown while a list is loading. Each keeps the shape of the real card
// so the page does not jump when the data arrives.

/** Same frame as CarCard: image, title, details, price. */
export function SkeletonCard() {
  return (
    <div className="bg-surface-white dark:bg-surface border border-border-light rounded-lg overflow-hidden animate-pulse" aria-hidden="true">
      <div className="h-28 md:h-48 bg-surface-container dark:bg-surface-container-high" />
      <div className="p-sm md:p-md flex flex-col gap-sm">
        <div className="h-5 w-3/4 rounded bg-surface-container dark:bg-surface-container-high" />
        <div className="h-4 w-1/2 rounded bg-surface-container dark:bg-surface-container-high" />
        <div className="h-6 w-1/3 rounded bg-surface-container dark:bg-surface-container-high" />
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
