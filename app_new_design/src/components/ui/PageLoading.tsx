import Icon from '../Icon';

// One loading state for whole pages and page sections (redesign phase 5).
export default function PageLoading({ className = 'min-h-[60vh]', label = 'جاري التحميل' }: { className?: string; label?: string }) {
  return (
    <div role="status" className={`flex flex-col items-center justify-center gap-sm text-on-surface-variant ${className}`}>
      <Icon name="progress_activity" className="text-[32px] animate-spin motion-reduce:animate-none" />
      <p className="text-body-md">{label}</p>
    </div>
  );
}
