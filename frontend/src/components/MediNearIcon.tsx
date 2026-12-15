interface MediNearIconProps {
  className?: string;
}

/** Flat map-pin + cross mark — solid accent, no gradient tile */
export function MediNearIcon({ className = 'w-8 h-8' }: MediNearIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect x="2" y="2" width="60" height="60" rx="14" fill="#0F766E" />
      <path
        d="M32 12C22.611 12 15 19.611 15 29C15 40.9 28.9 51.1 30.8 52.4C31.5 52.9 32.5 52.9 33.2 52.4C35.1 51.1 49 40.9 49 29C49 19.611 41.389 12 32 12Z"
        fill="#FFFFFF"
      />
      <rect x="29" y="20" width="6" height="18" rx="2" fill="#0F766E" />
      <rect x="23" y="26" width="18" height="6" rx="2" fill="#0F766E" />
    </svg>
  );
}
