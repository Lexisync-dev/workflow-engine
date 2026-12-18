import { Button } from "@workflow/ui";
import { ArrowRight, ChevronDown, ChevronUp } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { templates } from "../../workflow-editor/utils/drafts";
import s from "./saved.module.css";

function Artwork({ kind }: { kind: string }) {
  return (
    <svg className={s.art} aria-hidden="true" viewBox="0 0 150 116" fill="none">
      {kind === "orders" ? (
        <>
          <path
            d="M14 62H53Q73 62 73 42V39Q73 23 89 23H117M53 62Q73 62 73 81Q73 95 89 95H117"
            stroke="#1a73e8"
            strokeWidth="4"
          />
          <rect x="12" y="44" width="36" height="36" rx="11" fill="#1967d2" />
          <path d="m26 53 12 9-12 9z" fill="white" />
          <circle cx="117" cy="23" r="17" fill="#34a853" />
          <path
            d="m109 23 6 6 10-12"
            stroke="white"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
          <rect
            x="102"
            y="78"
            width="31"
            height="31"
            rx="7"
            transform="rotate(45 117 93)"
            fill="#fbbc04"
          />
          <circle cx="35" cy="23" r="4" fill="#86b5ff" />
        </>
      ) : kind === "totals" ? (
        <>
          <g transform="rotate(12 86 58)">
            <rect x="49" y="9" width="74" height="99" rx="15" fill="#007e68" />
            <rect x="59" y="19" width="54" height="23" rx="6" fill="#a1f4cd" />
            <path
              d="M65 57H71M85 57H89M65 73H71M85 73H89M65 89H71M85 89H89M106 57V59"
              stroke="white"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <rect x="100" y="68" width="12" height="27" rx="6" fill="#fdd663" />
          </g>
          <circle cx="32" cy="78" r="22" fill="#35b58a" />
          <path
            d="m25 71 14 14m-14 0 14-14"
            stroke="white"
            strokeWidth="4"
            strokeLinecap="round"
          />
          <circle cx="32" cy="23" r="5" fill="#67ceac" />
        </>
      ) : (
        <>
          <g transform="rotate(-10 71 60)">
            <rect x="25" y="15" width="78" height="88" rx="11" fill="#ae92f8" />
            <rect x="39" y="24" width="78" height="86" rx="11" fill="#7246cb" />
            <path
              d="M55 42H88M55 58H99M55 74H83M55 90H98"
              stroke="white"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </g>
          <circle cx="112" cy="29" r="21" fill="#f993ba" />
          <path
            d="M103 29H121M114 22L121 29 114 36"
            stroke="#57215c"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M20 69Q21 82 34 83Q21 84 20 97Q19 84 6 83Q19 82 20 69"
            fill="#8e63e7"
          />
        </>
      )}
    </svg>
  );
}
export function QuickStart() {
  const [open, setOpen] = useState(true);
  return (
    <section className={s.quick}>
      <h2>
        <Button
          variant="ghost"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="px-2 -ml-2 text-base"
        >
          Quick start {open ? <ChevronUp /> : <ChevronDown />}
        </Button>
      </h2>
      {open && (
        <div className={s.cards}>
          {Object.entries(templates).map(([kind, title]) => (
            <Link
              key={kind}
              href={`/workflows/new?template=${kind}`}
              prefetch={false}
            >
              <strong>{title}</strong>
              <span>{kind === "orders" ? 4 : 3} nodes</span>
              <ArrowRight size={20} />
              <Artwork kind={kind} />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
