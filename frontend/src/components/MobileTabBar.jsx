import React from "react";
import { AlertTriangle, Briefcase, ShieldCheck, User } from "lucide-react";
import { useT } from "../i18n/translations.js";

export function MobileTabBar({ activeTab, setActiveTab, language }) {
  const t = useT(language);

  const items = [
    { id: "jobs", label: t.nav.mobileJobs, icon: Briefcase },
    { id: "complaints", label: t.nav.mobileIssues, icon: AlertTriangle },
    { id: "schemes", label: t.nav.mobileSchemes, icon: ShieldCheck },
    { id: "profiles", label: t.nav.mobileProfile, icon: User }
  ];

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-container-lowest border-t border-outline-variant/80 px-2 py-1.5 flex items-center justify-around shadow-[0_-2px_10px_rgba(0,0,0,0.06)]"
      aria-label="Mobile bottom tabs"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`flex flex-col items-center justify-center px-2 py-1 rounded-xl text-[11px] font-bold leading-tight text-center transition min-w-[72px] ${
              active ? "text-primary bg-primary-fixed/60" : "text-on-surface-variant"
            }`}
          >
            <Icon className="w-5 h-5 mb-0.5" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
