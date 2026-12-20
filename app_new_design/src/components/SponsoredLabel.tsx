export default function SponsoredLabel({ className = '' }: { className?: string }) {
  return (
    <span className={`bg-secondary text-on-secondary dark:bg-blue-600 dark:text-white px-sm py-0.5 rounded text-[12px] font-bold ${className}`}>
      ممول
    </span>
  );
}
