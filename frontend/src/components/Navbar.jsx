import React from "react";
import {
  AlertTriangle,
  Briefcase,
  LogOut,
  PhoneCall,
  ShieldCheck,
  Smartphone,
  User
} from "lucide-react";
import { BrandLogo } from "./BrandLogo.jsx";
import { useT } from "../i18n/translations.js";

export function Navbar({
  user,
  activeTab,
  setActiveTab,
  language,
  setLanguage,
  onOpenIvr,
  onLogout
}) {
  const t = useT(language);
  const inPhoneFrame =
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("inPhoneFrame") === "1";

  const navItems = [
    {
      id: "jobs",
      label: user?.role === "employer" ? t.nav.jobsEmployer : t.nav.jobsWorker,
      icon: Briefcase
    },
    { id: "complaints", label: t.nav.complaints, icon: AlertTriangle },
    { id: "profiles", label: t.nav.profiles, icon: User },
    { id: "schemes", label: t.nav.schemes, icon: ShieldCheck }
  ];

  return (
    <header className="sticky top-0 z-30 bg-surface-container-lowest border-b border-outline-variant/60">
      <div className="max-w-7xl mx-auto px-2.5 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
        <BrandLogo
          subtitle={
            user
              ? `${user.role === "employer" ? t.employerMode : t.workerMode} · ${user.state || "AP & TS"}`
              : t.brandSubtitle
          }
        />

        {user && (
          <nav className="hidden lg:flex items-center gap-1 shrink-0" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs xl:text-sm font-semibold whitespace-nowrap shrink-0 transition ${
                    isActive
                      ? "bg-primary text-on-primary shadow-sm"
                      : "text-on-surface-variant hover:bg-surface-container"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {!inPhoneFrame && (
            <a
              href="/mobile"
              className="hidden xl:inline-flex items-center justify-center w-8 h-8 rounded-full border border-outline-variant/70 bg-surface-container-low text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition shrink-0"
              title="Open Mobile Version (http://localhost:5173/mobile)"
              aria-label="Open Mobile Version"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
            </a>
          )}

          <button
            type="button"
            onClick={onOpenIvr}
            className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full bg-secondary-container text-on-secondary-container text-xs font-bold whitespace-nowrap hover:opacity-90 transition shrink-0"
            title="Launch Free Telugu IVR Keypad Phone Simulator"
          >
            <PhoneCall className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden 2xl:inline">IVR 040-4890-7382</span>
            <span className="2xl:hidden">IVR</span>
          </button>

          <div
            className="inline-flex items-center rounded-full bg-surface-container-low border border-outline-variant/60 p-0.5"
            role="group"
            aria-label="Language switcher"
          >
            {[
              { code: "te", label: "తెలుగు" },
              { code: "en", label: "EN", full: "English" },
              { code: "tenglish", label: "Tenglish" }
            ].map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLanguage(opt.code)}
                className={`px-2 sm:px-2.5 py-1 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap transition ${
                  language === opt.code
                    ? "bg-primary text-on-primary shadow-sm"
                    : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {opt.full ? (
                  <>
                    <span className="sm:hidden">{opt.label}</span>
                    <span className="hidden sm:inline">{opt.full}</span>
                  </>
                ) : (
                  opt.label
                )}
              </button>
            ))}
          </div>

          {user && (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-full border border-outline-variant bg-surface-container-lowest text-xs font-semibold text-on-surface hover:bg-surface-container shrink-0"
              title="Sign out or switch role"
            >
              <span className="w-5 h-5 rounded-full bg-primary-fixed text-primary font-bold flex items-center justify-center text-[11px]">
                {user.name?.charAt(0) || "K"}
              </span>
              <span className="hidden xl:inline max-w-[96px] truncate">{user.name}</span>
              <LogOut className="w-3.5 h-3.5 text-on-surface-variant" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
