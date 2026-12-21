import { memo } from "react";
import type { AnimalRoleId } from "@game/shared";
import {
  ROLE_SKILL_SYMBOLS,
  type GlyphToken,
  type TimingSymbol,
} from "../../data/skillSymbols";

interface SkillSymbolBarProps {
  roleId: AnimalRoleId;
  compact?: boolean;
  className?: string;
}

const TIMING_LABEL: Record<TimingSymbol, string> = {
  instant: "Tức thì",
  recurring: "Lặp mỗi lượt",
  passive: "Bị động",
};

function TimingIcon({
  timing,
  size,
}: {
  timing: TimingSymbol;
  size: number;
}) {
  if (timing === "instant") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M9.5 1.5L3 9h4.5L6.5 14.5L13 7H8.5l1-5.5z"
          fill="#FDE047"
          stroke="#1C0F06"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (timing === "recurring") {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M12.8 6.8A5 5 0 0 0 4.3 4.3L3 5.6M3.2 9.2A5 5 0 0 0 11.7 11.7L13 10.4"
          stroke="#6EE7B7"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M3 2.5v3.2h3.2M13 13.5v-3.2H9.8"
          stroke="#6EE7B7"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        d="M8 1.8L2.8 4v3.8c0 3.2 2.2 5.4 5.2 6.4 3-1 5.2-3.2 5.2-6.4V4L8 1.8z"
        fill="#60A5FA"
        stroke="#0F172A"
        strokeWidth="1"
        strokeLinejoin="round"
      />
      <path
        d="M8 4.2v7.6"
        stroke="#EFF6FF"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}

function renderGlyphToken(
  token: GlyphToken,
  compact: boolean,
  iconSize: number,
) {
  const numCls = compact
    ? "text-[8px] leading-none font-bold tracking-tighter"
    : "text-[11px] leading-none font-bold tracking-tight";

  switch (token) {
    case "arrow":
      return (
        <svg
          width={compact ? 8 : 10}
          height={compact ? 8 : 10}
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M1.5 6h8.5M7 3l3 3-3 3"
            stroke="#FDE68A"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "banish":
      return (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M3.5 3.5l9 9M12.5 3.5l-9 9"
            stroke="#FB7185"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case "top2_strong":
      return (
        <span
          className={`${numCls} inline-flex shrink-0 items-center text-amber-200`}
        >
          <svg
            width={compact ? 9 : 11}
            height={compact ? 9 : 11}
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M2 8.5L6 4.5l4 4M2 5.2L6 1.2l4 4"
              stroke="#FDE047"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>2</span>
        </span>
      );

    case "target":
      return (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="8" cy="8" r="5" stroke="#67E8F9" strokeWidth="1.6" />
          <circle cx="8" cy="8" r="1.6" fill="#67E8F9" />
          <path
            d="M8 1v2.2M8 12.8V15M1 8h2.2M12.8 8H15"
            stroke="#67E8F9"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        </svg>
      );

    case "jump_1_2":
      return (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-emerald-300">
          <svg
            width={compact ? 9 : 11}
            height={compact ? 9 : 11}
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 10.5V2M2.5 5.2L6 1.8l3.5 3.4"
              stroke="#6EE7B7"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className={numCls}>{compact ? "1-2" : "1–2"}</span>
        </span>
      );

    case "jump_1":
      return (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-emerald-300">
          <svg
            width={compact ? 9 : 11}
            height={compact ? 9 : 11}
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M6 10.5V2M2.5 5.2L6 1.8l3.5 3.4"
              stroke="#6EE7B7"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className={numCls}>1</span>
        </span>
      );

    case "monkey":
      return (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="3" cy="7.5" r="2" fill="#D97706" />
          <circle cx="13" cy="7.5" r="2" fill="#D97706" />
          <circle cx="8" cy="8.2" r="4.8" fill="#B45309" />
          <ellipse cx="8" cy="9.4" rx="3.3" ry="2.6" fill="#FDE68A" />
          <circle cx="6.6" cy="7.6" r="0.8" fill="#1C0F06" />
          <circle cx="9.4" cy="7.6" r="0.8" fill="#1C0F06" />
        </svg>
      );

    case "monkey_pair":
      return (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-300">
          {renderGlyphToken("monkey", compact, compact ? 10 : 12)}
          <span className={numCls}>{compact ? "2" : "×2"}</span>
        </span>
      );

    case "ox_tiger":
      return (
        <span className={`${numCls} shrink-0 text-orange-200`}>
          {compact ? "10·11" : "10·11"}
        </span>
      );

    case "rank_1":
      return (
        <span
          className={`${numCls} shrink-0 rounded-[2px] border border-amber-300/70 bg-amber-500/20 text-amber-200 ${
            compact ? "px-[2px] py-[1px]" : "px-0.5"
          }`}
        >
          #1
        </span>
      );

    case "copy":
      return (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect
            x="2.2"
            y="2.2"
            width="7.8"
            height="7.8"
            rx="1.2"
            stroke="#67E8F9"
            strokeWidth="1.5"
          />
          <rect
            x="6"
            y="6"
            width="7.8"
            height="7.8"
            rx="1.2"
            fill="#0891B2"
            fillOpacity="0.45"
            stroke="#A5F3FC"
            strokeWidth="1.4"
          />
        </svg>
      );

    case "reverse":
      return (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <path
            d="M2.5 5.2h10.5M10.2 2.5L13 5.2l-2.8 2.7M13.5 10.8H3M5.8 8.1L3 10.8l2.8 2.7"
            stroke="#F9A8D4"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case "shield":
      return <TimingIcon timing="passive" size={iconSize} />;

    case "lt_8":
      return <span className={`${numCls} shrink-0 text-amber-200`}>&lt;8</span>;

    case "sort_desc":
      return (
        <svg
          width={iconSize}
          height={iconSize}
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
          className="shrink-0"
        >
          <rect x="2" y="3" width="3" height="10" rx="0.6" fill="#86EFAC" />
          <rect x="6.5" y="6" width="3" height="7" rx="0.6" fill="#4ADE80" />
          <rect x="11" y="9" width="3" height="4" rx="0.6" fill="#22C55E" />
        </svg>
      );

    case "weaker_front":
      return (
        <span className="inline-flex shrink-0 items-center text-amber-200">
          <span className={numCls}>&lt;</span>
          <svg
            width={compact ? 8 : 10}
            height={compact ? 8 : 10}
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M7 1L2.5 6.8H6L5.2 11L9.5 5.2H6L7 1z"
              fill="#FDE047"
            />
          </svg>
        </span>
      );

    case "stop_horse":
      return (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-rose-300">
          <svg
            width={compact ? 9 : 11}
            height={compact ? 9 : 11}
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="6" cy="6" r="4.6" stroke="#FB7185" strokeWidth="1.5" />
            <path
              d="M2.8 9.2L9.2 2.8"
              stroke="#FB7185"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span className={numCls}>7</span>
        </span>
      );

    case "dragon_dup":
      return (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-amber-300">
          <svg
            width={compact ? 10 : 12}
            height={compact ? 10 : 12}
            viewBox="0 0 16 16"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M2.5 11.5L3.8 5l3 2.8L8 3.5l1.2 4.3 3-2.8 1.3 6.5H2.5z"
              fill="#FBBF24"
              stroke="#78350F"
              strokeWidth="1"
              strokeLinejoin="round"
            />
          </svg>
          <span className={numCls}>{compact ? "2" : "×2"}</span>
        </span>
      );
  }
}

export const SkillSymbolBar = memo(function SkillSymbolBar({
  roleId,
  compact = false,
  className = "",
}: SkillSymbolBarProps) {
  const spec = ROLE_SKILL_SYMBOLS[roleId];
  const isDense = compact && spec.clauses.length >= 3;
  const iconSize = isDense ? 8 : compact ? 10 : 13;
  const timingSize = isDense ? 8 : compact ? 10 : 13;

  return (
    <div
      title={TIMING_LABEL[spec.timing]}
      style={{
        backgroundColor: "#3A0E0E",
        borderColor: "#C8963E",
      }}
      className={`flex w-full items-center justify-center border ${
        isDense
          ? "h-[19px] gap-[2px] px-[2px]"
          : compact
            ? "h-[20px] gap-[3px] px-0.5"
            : "h-[26px] gap-1 px-1.5"
      } overflow-hidden select-none ${className}`}
    >
      <TimingIcon timing={spec.timing} size={timingSize} />

      {spec.clauses.map((clause, clauseIdx) => {
        const tokens = compact
          ? (clause.compactTokens ?? clause.tokens)
          : clause.tokens;

        return (
          <div
            key={clauseIdx}
            className={`flex shrink-0 items-center ${
              isDense ? "gap-[2px]" : compact ? "gap-[2px]" : "gap-1"
            }`}
          >
            <span
              aria-hidden="true"
              className={`inline-block w-px bg-amber-300/40 ${compact ? "h-2.5" : "h-3.5"}`}
            />
            <span
              className={`flex items-center ${compact ? "gap-[1px]" : "gap-0.5"}`}
            >
              {tokens.map((token, tokenIdx) => (
                <span key={`${clauseIdx}-${tokenIdx}`} className="inline-flex items-center">
                  {renderGlyphToken(token, compact, iconSize)}
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
});
