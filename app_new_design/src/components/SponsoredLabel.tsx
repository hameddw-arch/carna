/** Black in both themes, like the «ممول» badge on the car cards. */
export default function SponsoredLabel({ className = '' }: { className?: string }) {
  return (
    <span className={`bg-[#101010] text-white px-2 py-0.5 rounded-lg text-[12px] leading-5 font-bold ${className}`}>
      ممول
    </span>
  );
}
