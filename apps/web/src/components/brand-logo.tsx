import * as React from "react";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  className?: string;
}

const S_PATH =
  "M 72 41 C 70 30, 63 24, 52 24 C 40 24, 34 30, 34 39 C 34 49, 43 53, 63 58 C 89 64, 104 77, 104 106 C 104 137, 84 154, 52 154 C 20 154, 3 137, 2 108 L 33 108 C 34 121, 42 128, 54 128 C 66 128, 73 121, 73 110 C 73 99, 64 94, 44 89 C 18 83, 4 71, 4 42 C 4 13, 24 -2, 53 -2 C 82 -2, 100 13, 102 41 Z";

const E_PATH =
  "M 0 0 H 98 V 28 H 30 V 61 H 88 V 89 H 30 V 124 H 98 V 152 H 0 Z";

/**
 * Фірмовий векторний логотип SES (білі літери на чорному фоні).
 * У темній темі має ледь помітну рамку, щоб не зливатись із темним сайдбаром.
 */
export function BrandLogo({ className }: BrandLogoProps) {
  return (
    <span
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-black dark:ring-1 dark:ring-white/15",
        className
      )}
      aria-hidden="true"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 512 512"
        className="size-full"
      >
        <rect width="512" height="512" fill="#000000" />
        <g
          transform="translate(61.85 174.48) scale(1.07263)"
          fill="#FFFFFF"
        >
          <path d={S_PATH} />
          <path d={E_PATH} transform="translate(134 0)" />
          <path d={S_PATH} transform="translate(256 0)" />
        </g>
      </svg>
    </span>
  );
}
