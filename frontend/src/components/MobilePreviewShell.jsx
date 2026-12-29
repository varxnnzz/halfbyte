import React from "react";
import { ExternalLink, Smartphone } from "lucide-react";

/**
 * Centered 390px smartphone viewport preview for desktop Chrome users opening /mobile.
 * Wrapping the live app in an iframe ensures responsive mobile Tailwind breakpoints
 * (such as the bottom 4-tab bar and stacked mobile cards) activate authentically.
 */
export function MobilePreviewShell() {
  return (
    <div className="min-h-screen bg-[#151D17] text-[#F7FAF4] flex flex-col items-center justify-center px-3 py-2.5 select-none">
      <div className="w-full max-w-[430px] flex items-center justify-between gap-2 mb-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src="/karmika-seva-emblem.png"
            alt="Karmika Seva Emblem"
            className="w-5 h-5 rounded-full bg-white object-contain p-0.5 shrink-0"
          />
          <span className="inline-flex items-center gap-1 font-bold tracking-tight truncate">
            <Smartphone className="w-3.5 h-3.5 text-[#8DD8B1] shrink-0" />
            Karmika Seva · Mobile UI (390px)
          </span>
        </div>

        <a
          href="/"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 text-[#F7FAF4] font-semibold whitespace-nowrap transition"
        >
          <span>Laptop View</span>
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="rounded-[2.6rem] border-[9px] border-[#28332B] ring-1 ring-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.55)] bg-surface overflow-hidden flex flex-col">
        <div
          className="h-5 bg-[#1B241E] flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <span className="w-16 h-1.5 rounded-full bg-white/20" />
        </div>

        <iframe
          src="/?inPhoneFrame=1"
          title="Karmika Seva Mobile Version"
          className="w-[390px] h-[min(820px,calc(100vh-84px))] min-h-[600px] border-0 block bg-surface"
          allow="microphone; autoplay; geolocation"
        />
      </div>
    </div>
  );
}
