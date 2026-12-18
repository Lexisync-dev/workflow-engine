export function WorkflowIllustration() {
  return (
    <svg
      viewBox="0 0 420 180"
      fill="none"
      aria-hidden="true"
      className="w-full max-w-[420px]"
    >
      <defs>
        <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="1.4" fill="var(--border)" />
        </pattern>
      </defs>
      <rect x="2" y="2" width="416" height="176" rx="88" fill="url(#dots)" />
      <path
        d="M76 90H222Q248 90 248 64T274 38H332M222 90Q248 90 248 116T274 142H332"
        stroke="#82acf5"
        strokeWidth="5"
      />
      <circle cx="76" cy="90" r="33" fill="#c2e7ff" />
      <path
        d="M68 76Q68 72 72 75L92 88Q95 90 92 92L72 105Q68 108 68 104Z"
        fill="#0758cf"
      />
      <rect x="147" y="48" width="84" height="84" rx="25" fill="#0b57d0" />
      <g
        stroke="white"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M172 90H177Q188 90 188 80Q188 75 195 75H205M177 90Q188 90 188 100Q188 105 195 105H205" />
        <path d="m200 69 6 6-6 6m0 18 6 6-6 6" />
      </g>
      <circle cx="332" cy="38" r="29" fill="#9ff2d4" />
      <path
        d="m320 38 8 8 16-17"
        stroke="#006b52"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="305" y="115" width="54" height="54" rx="16" fill="#ffdf87" />
      <path
        d="M321 136H343M321 147H335"
        stroke="#805500"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}
