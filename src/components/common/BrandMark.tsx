export function BrandMark() {
  return (
    <span
      className="inline-flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[8px] text-white"
      style={{
        background: 'linear-gradient(145deg, #D4813F, #A55120)',
        boxShadow:
          '0 2px 6px rgba(165, 81, 32, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.22)',
      }}
      aria-hidden="true"
    >
      <svg
        width="15"
        height="15"
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M10 2.75C6.4 2.75 3.75 6.05 3.75 10.15C3.75 13.75 6.2 16.5 10 16.5C13.8 16.5 16.25 13.75 16.25 10.15C16.25 6.05 13.6 2.75 10 2.75Z"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M6.8 12.2H13.2M7.6 8.2H12.4"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
