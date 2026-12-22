import type { PlaygroundKind } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import s from "./node.module.css";

// A different silhouette for each operation, including at overview scale.
const marks = {
  respondToWebhook: (
    <>
      <path d="M4 12Q4 5 11 5H37Q44 5 44 12V31Q44 38 37 38H19L9 45V38Q4 37 4 31Z" />
      <path
        d="M22 14l-8 8 8 8M15 22h12q7 0 7 8"
        fill="none"
        stroke="white"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  errorTrigger: (
    <>
      <circle cx="24" cy="24" r="22" />
      <path
        d="M24 10 39 36H9ZM24 20v6m0 5v.5"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </>
  ),
  stopAndError: (
    <>
      <path d="M15 2h18l13 13v18L33 46H15L2 33V15Z" />
      <path
        d="M24 12v14m0 8v1"
        fill="none"
        stroke="white"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </>
  ),
  wait: (
    <>
      <rect x="3" y="2" width="42" height="44" rx="13" />
      <path
        d="M14 10h20M14 38h20M16 10v5c0 7 16 11 16 18v5M32 10v5c0 7-16 11-16 18v5"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  schedule: (
    <>
      <path d="M24 1 41 8 47 25 39 41 22 47 6 39 1 22 9 7Z" />
      <g fill="none" stroke="white" strokeWidth="3" strokeLinecap="round">
        <circle cx="24" cy="24" r="14" />
        <path d="M24 15v10l7 4" />
      </g>
    </>
  ),
  webhook: (
    <>
      <circle cx="24" cy="24" r="22" />
      <g stroke="white" fill="none" strokeWidth="3" strokeLinecap="round">
        <path d="M21 18l-6 10m6 3h9m0-5-6-10" />
        <circle cx="24" cy="13" r="5" />
        <circle cx="13" cy="31" r="5" />
        <circle cx="35" cy="31" r="5" />
      </g>
    </>
  ),
  httpRequest: (
    <>
      <rect x="2" y="2" width="44" height="44" rx="15" />
      <g fill="none" stroke="white" strokeWidth="2.3">
        <circle cx="24" cy="24" r="14" />
        <ellipse cx="24" cy="24" rx="6" ry="14" />
        <path d="M10 24h28M13 16q11 5 22 0M13 32q11-5 22 0" />
      </g>
    </>
  ),
  manual: (
    <>
      <circle cx="24" cy="24" r="22" />
      <path
        d="M10 24a14 14 0 0 1 14-14"
        stroke="white"
        strokeOpacity=".55"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        fill="white"
        d="M20 15.8a1.6 1.6 0 0 0-2 1.5v13.4a1.6 1.6 0 0 0 2.5 1.4l12-6.7a1.6 1.6 0 0 0 0-2.8Z"
      />
    </>
  ),
  set: (
    <>
      <rect x="2" y="3" width="36" height="35" rx="9" opacity=".38" />
      <rect x="8" y="9" width="38" height="36" rx="9" />
      <path
        stroke="white"
        strokeLinecap="round"
        strokeWidth="3"
        d="M17 22h20M17 32h20"
      />
      <path
        stroke="white"
        strokeLinecap="round"
        strokeWidth="5"
        d="M23 20v4M32 30v4"
      />
    </>
  ),
  loopOverItems: (
    <>
      <rect x="2" y="4" width="44" height="40" rx="14" />
      <path
        d="M11 22v-2a5 5 0 0 1 5-5h20l-5-5m5 5-5 5M37 26v2a5 5 0 0 1-5 5H12l5 5m-5-5 5-5"
        stroke="white"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  groupBy: (
    <>
      <rect x="3" y="4" width="42" height="40" rx="12" />
      <path
        d="M12 14h10m-10 6h10m-10 8h10m-10 6h10m6-21h6v8h-6m0 6h6v8h-6"
        stroke="white"
        strokeWidth="2.5"
        strokeLinecap="round"
        fill="none"
      />
    </>
  ),
  flatten: (
    <>
      <path d="M24 2 46 14 24 26 2 14ZM2 23l22 12 22-12v6L24 41 2 29Z" />
      <path
        d="M16 14h16"
        stroke="white"
        strokeLinecap="round"
        strokeWidth="3"
      />
    </>
  ),
  dateTime: (
    <>
      <rect x="4" y="6" height="37" width="40" rx="8" />
      <path
        d="M5 17h38M15 4v7m18-7v7M24 23v7l5 3"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <circle
        cx="24"
        cy="30"
        r="10"
        stroke="white"
        strokeWidth="2"
        fill="none"
      />
    </>
  ),
  text: (
    <>
      <path d="M4 4h40v31q0 6-7 6H18L7 47v-6H4Z" />
      <path
        d="M13 17v-4h22v4m-11-4v20m-5 0h10"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  aggregate: (
    <>
      <path d="M12 3h24l9 9v24l-9 9H12l-9-9V12Z" />
      <path
        d="M34 16v-3H14l11 11-11 11h20v-3"
        fill="none"
        stroke="white"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  removeDuplicates: (
    <>
      <rect x="2" y="2" width="44" height="44" rx="13" />
      <g
        fill="none"
        stroke="white"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path
          d="M15 30H12Q9 30 9 27V12Q9 9 12 9H27Q30 9 30 12V15"
          opacity=".6"
        />
        <rect x="17" y="17" width="22" height="22" rx="5" />
        <path d="m22 28 4 4 8-8" />
      </g>
    </>
  ),
  limit: (
    <>
      <rect x="3" y="3" width="42" height="42" rx="12" />
      <path
        d="M13 35h22"
        stroke="white"
        strokeWidth="3"
        strokeDasharray="4 4"
        opacity=".5"
      />
      <path
        d="M13 13h22M13 20h22M9 28h30"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  sort: (
    <>
      <path d="M3 13Q3 3 13 3H35Q45 3 45 13V35Q45 45 35 45H13Q3 45 3 35Z" />
      <path
        d="M15 35V13m-5 5 5-5 5 5M26 14h11M26 21h8M26 28h5M26 35h2"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  filter: (
    <>
      <path d="M3 8Q3 3 8 3H40Q45 3 45 8V34L34 45H8Q3 45 3 40Z" />
      <path
        d="M11 13H37L27 25V33L21 36V25Z"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </>
  ),
  splitOut: (
    <>
      <rect x="2" y="3" width="44" height="42" rx="10" />
      <path
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 24h18M18 24V12h10M18 24v12h10"
      />
      <g fill="white">
        <circle cx="34" cy="12" r="3" />
        <circle cx="34" cy="24" r="3" />
        <circle cx="34" cy="36" r="3" />
      </g>
    </>
  ),
  math: (
    <>
      <path d="M20 2q4-2 8 0l13 8q4 2 4 7v14q0 5-4 7l-13 8q-4 2-8 0L7 38q-4-2-4-7V17q0-5 4-7Z" />
      <path
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        d="M12 18h11m-5.5-5.5v11M13 35 35 13M26 31h10"
      />
    </>
  ),
  switch: (
    <>
      <path d="M3 13Q3 4 12 4H33L46 24 33 44H12Q3 44 3 35Z" />
      <g
        fill="none"
        stroke="white"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M11 24h22M16 24q5 0 5-6t5-6h4M16 24q5 0 5 6t5 6h4" />
        <path d="m28 9 3 3-3 3m3 6 3 3-3 3m-3 6 3 3-3 3" />
      </g>
    </>
  ),
  condition: (
    <>
      <path d="M19 3q5-4 10 0l16 16q4 5 0 10L29 45q-5 4-10 0L3 29q-4-5 0-10Z" />
      <path
        d="M11 24h7q5 0 5-5t5-5h1M18 24q5 0 5 5t5 5h1"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />
      <circle cx="31" cy="14" r="3" fill="white" />
      <circle cx="31" cy="34" r="3" fill="white" />
    </>
  ),
  join: (
    <>
      <rect x="2" y="3" width="44" height="42" rx="13" />
      <g fill="none" stroke="white" strokeWidth="2.5">
        <circle cx="18" cy="24" r="10" />
        <circle cx="30" cy="24" r="10" />
      </g>
      <path d="M24 16Q32 24 24 32Q16 24 24 16" fill="white" />
    </>
  ),
  append: (
    <>
      <rect x="4" y="3" width="40" height="42" rx="11" />
      <path
        d="M13 14h22M13 21h22M13 30h10m7 0h8m-4-4v8M13 37h10"
        fill="none"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </>
  ),
  merge: (
    <>
      <rect x="2" y="5" width="29" height="38" rx="14.5" opacity=".6" />
      <rect x="17" y="5" width="29" height="38" rx="14.5" />
      <path
        d="M11 15h3c8 0 5 9 13 9h9m-25 9h3c8 0 5-9 13-9m4-5 5 5-5 5"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  ),
  output: (
    <>
      <path d="M3 12q0-9 9-9h12a21 21 0 0 1 0 42H12q-9 0-9-9Z" />
      <path
        d="M12 24h17m-7-7 7 7-7 7m13-15v16"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </>
  ),
} satisfies Record<PlaygroundKind, React.ReactNode>;

export function Glyph({ kind }: { kind: PlaygroundKind }) {
  return (
    <svg
      aria-hidden="true"
      className={s.mark}
      viewBox="0 0 48 48"
      fill={definitions[kind].color}
      data-kind={kind}
    >
      {marks[kind]}
    </svg>
  );
}
