import React, { useState } from "react";
import { SIA_LOGO_URL } from "./SiaMotionOrb";

interface SiaMarkProps {
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const DIM_MAP: Record<NonNullable<SiaMarkProps["size"]>, string> = {
  xs: "h-4.5 w-4.5",
  sm: "h-7 w-7",
  md: "h-9 w-9",
  lg: "h-14 w-14",
  xl: "h-16 w-16",
};

export function SiaMark({ size = "sm", className = "" }: SiaMarkProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#f0f0f0] ring-1 ring-slate-200/90 shadow-sm dark:bg-[#1a1a1f] dark:ring-white/15 ${DIM_MAP[size]} ${className}`}
      aria-hidden="true"
    >
      {!imgError ? (
        <img
          src={SIA_LOGO_URL}
          alt="SIA logo"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgError(true)}
          className="h-full w-full scale-[1.28] select-none object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          className={size === "lg" || size === "xl" ? "h-8 w-8" : "h-4 w-4"}
        >
          <defs>
            <linearGradient id="sia-astrowaves-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#a78bfa" />
              <stop offset="55%" stopColor="#2563eb" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          <circle cx="12" cy="12" r="6.5" fill="#111113" />
          <ellipse
            cx="12"
            cy="12"
            rx="10"
            ry="3.6"
            transform="rotate(-14 12 12)"
            stroke="url(#sia-astrowaves-grad)"
            strokeWidth="2.2"
          />
        </svg>
      )}
    </div>
  );
}
