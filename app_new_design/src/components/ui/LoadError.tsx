import Icon from '../Icon';

// P1-04: shown instead of an empty list when a request fails, so a network error
// never looks like "no results".
export default function LoadError({ onRetry, className = '' }: { onRetry: () => void; className?: string }) {
  return (
    <div role="alert" className={`flex flex-col items-center justify-center text-center bg-surface-white dark:bg-surface border border-border-light rounded-lg py-xl px-md ${className}`}>
      <Icon name="cloud_off" className="text-[48px] text-text-muted dark:text-on-surface-variant opacity-50 mb-sm" />
      <p className="font-body-md text-body-md text-text-primary dark:text-on-surface mb-md">تعذّر التحميل، تحقق من اتصالك</p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 px-lg border border-primary dark:border-yellow-400 text-primary dark:text-yellow-400 rounded-lg font-label-lg hover:bg-primary-container/10 dark:hover:bg-yellow-500/10 transition-all"
      >
        إعادة المحاولة
      </button>
    </div>
  );
}
