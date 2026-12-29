import React from "react";

/**
 * Karmika Seva official circular hands + green worker/gear brand emblem.
 * Uses the full uploaded seal + "KARMIKA SEVA" wordmark on hero (Login) views
 * and the crisp circular emblem in compact top Navigation bars.
 */
export function BrandLogo({ compact = false, hero = false, subtitle }) {
  if (hero) {
    return (
      <div className="flex items-center gap-3 min-w-0">
        <img
          src="/karmika-seva-logo.png"
          alt="Karmika Seva Logo"
          className="h-20 sm:h-24 w-auto shrink-0 rounded-xl object-contain bg-white p-1.5 border border-outline-variant/50 shadow-xs"
        />
        <div className="min-w-0 leading-snug">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="font-extrabold text-base sm:text-lg tracking-tight text-on-surface">
              Karmika Seva
            </span>
            <span className="inline-flex px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container text-[10px] font-bold tracking-wide shrink-0">
              AP &amp; TS
            </span>
          </div>
          {subtitle && (
            <p className="text-xs font-semibold text-on-surface-variant mt-0.5">
              {subtitle}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
      <img
        src="/karmika-seva-emblem.png"
        alt="Karmika Seva Logo"
        className="w-9 h-9 sm:w-10 sm:h-10 shrink-0 rounded-full object-contain bg-white p-0.5 shadow-xs ring-1 ring-outline-variant/60"
      />
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="font-extrabold text-sm sm:text-base md:text-lg tracking-tight text-on-surface whitespace-nowrap">
            Karmika Seva
          </span>
          <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-secondary-container text-on-secondary-container text-[10px] font-bold tracking-wide shrink-0">
            AP &amp; TS
          </span>
        </div>
        {!compact && (
          <p className="text-[10px] sm:text-[11px] font-medium text-on-surface-variant whitespace-nowrap truncate max-w-[96px] sm:max-w-none">
            {subtitle || "కార్మిక సేవ · AP & TS"}
          </p>
        )}
      </div>
    </div>
  );
}
