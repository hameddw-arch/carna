/** A workshop on a paid plan. Same look as «ممول»: it is paid for, not a quality mark. */
export default function FeaturedLabel({ className = '' }: { className?: string }) {
  return (
    <span title="ورشة مشتركة في باقة مدفوعة" className={`bg-[#101010] text-white ring-1 ring-white/40 px-2 py-0.5 rounded-lg text-[12px] leading-5 font-bold ${className}`}>
      مميزة
    </span>
  );
}
