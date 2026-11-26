export function UniversityCrest({ size = 32 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <path
        d="M5 6.5C5 5.67 5.67 5 6.5 5H29.5C30.33 5 31 5.67 31 6.5V18.8C31 25.4 25.4 29.8 18 32C10.6 29.8 5 25.4 5 18.8V6.5Z"
        fill="#1B365D"
      />
      <path
        d="M8.5 9.5H27.5V18.3C27.5 23.1 23.3 26.5 18 28.3C12.7 26.5 8.5 23.1 8.5 18.3V9.5Z"
        stroke="#DBE4F0"
        strokeWidth="1.25"
      />
      <path
        d="M12.5 22L18 12.2L23.5 22"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.7 18.8H21.3"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
