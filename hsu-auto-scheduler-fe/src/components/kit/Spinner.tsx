/** 기다리는 동안 도는 고리 */
export default function Spinner({ size = 72 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 72 72"
      fill="none"
      strokeWidth="7"
      aria-hidden="true"
      className="animate-spin motion-reduce:animate-none"
    >
      <circle cx="36" cy="36" r="31" className="stroke-primary-soft" />
      <path
        d="M36 5a31 31 0 0 1 31 31"
        strokeLinecap="round"
        className="stroke-primary"
      />
    </svg>
  );
}
