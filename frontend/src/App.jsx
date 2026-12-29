import React, { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { MobilePreviewShell } from "./components/MobilePreviewShell.jsx";
import { MobileTabBar } from "./components/MobileTabBar.jsx";
import { Navbar } from "./components/Navbar.jsx";
import { VirtualIvrPhoneModal } from "./components/VirtualIvrPhoneModal.jsx";
import { VoiceAssistantDrawer } from "./components/VoiceAssistantDrawer.jsx";
import { ComplaintsScreen } from "./screens/ComplaintsScreen.jsx";
import { EmployerPostScreen } from "./screens/EmployerPostScreen.jsx";
import { LoginScreen } from "./screens/LoginScreen.jsx";
import { ProfilesScreen } from "./screens/ProfilesScreen.jsx";
import { SchemesScreen } from "./screens/SchemesScreen.jsx";
import { WorkerJobsScreen } from "./screens/WorkerJobsScreen.jsx";
import { apiFetch } from "./utils/api.js";

function KarmikaSevaApp() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("jobs");
  const [language, setLanguage] = useState("en");
  const [ivrOpen, setIvrOpen] = useState(false);
  const [loginOtpSent, setLoginOtpSent] = useState(false);

  const [jobs, setJobs] = useState([]);
  const [applications, setApplications] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [schemes, setSchemes] = useState([]);

  const [voiceLoginFill, setVoiceLoginFill] = useState(null);
  const [voiceJobFilter, setVoiceJobFilter] = useState(null);
  const [voiceJobPrefill, setVoiceJobPrefill] = useState(null);

  const refreshData = useCallback(async () => {
    try {
      const [jobsRes, appsRes, compRes, profRes, schRes] = await Promise.all([
        apiFetch("/api/jobs"),
        apiFetch("/api/applications"),
        apiFetch("/api/complaints"),
        apiFetch("/api/profiles"),
        apiFetch("/api/schemes")
      ]);
      setJobs(jobsRes.jobs || []);
      setApplications(appsRes.applications || []);
      setComplaints(compRes.complaints || []);
      setUsersList(profRes.profiles || []);
      setSchemes(schRes.schemes || []);

      setUser((current) => {
        if (!current) return null;
        return (profRes.profiles || []).find((p) => p.id === current.id) || current;
      });
    } catch {}
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const resetScrollToTop = useCallback(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, []);

  useLayoutEffect(() => {
    resetScrollToTop();
  }, [activeTab, user?.id, resetScrollToTop]);

  const handleSelectTab = useCallback(
    (nextTab) => {
      setActiveTab(nextTab);
      resetScrollToTop();
    },
    [resetScrollToTop]
  );

  async function handleExecuteAgentAction(res) {
    if (!res) return;
    if (res.action === "FILL_PHONE_AND_SEND_OTP" && res.slots?.phone) {
      setVoiceLoginFill({
        phone: res.slots.phone,
        role: res.slots.role,
        state: res.slots.state,
        ts: Date.now()
      });
    } else if (res.action === "FILL_PARTIAL_PHONE" && res.slots?.partialPhone) {
      setVoiceLoginFill({
        partialPhone: res.slots.partialPhone,
        role: res.slots.role,
        state: res.slots.state,
        ts: Date.now()
      });
    } else if (res.action === "SET_LOGIN_ROLE_STATE" && res.slots) {
      setVoiceLoginFill({
        role: res.slots.role,
        state: res.slots.state,
        ts: Date.now()
      });
    } else if (res.action === "VERIFY_OTP_LOGIN" && res.slots?.otp) {
      setVoiceLoginFill({ otp: res.slots.otp, ts: Date.now() });
    } else if (res.action === "NAVIGATE_AND_FILTER_JOBS") {
      if (user) {
        setActiveTab("jobs");
        setVoiceJobFilter({
          city: res.slots?.city || "All",
          trade: res.slots?.trade || "All"
        });
      }
    } else if (res.action === "PREFILL_EMPLOYER_JOB") {
      if (user?.role === "employer") {
        setActiveTab("jobs");
        setVoiceJobPrefill({ ...res.slots, ts: Date.now() });
      }
    } else if (res.action === "AUTO_CREATE_COMPLAINT" || res.action === "TRIGGER_EMERGENCY_108") {
      await refreshData();
      if (user) setActiveTab("complaints");
    } else if (res.action === "SHOW_SCHEME_DETAILS") {
      if (user) setActiveTab("schemes");
    }
  }

  return (
    <div className="min-h-screen bg-surface text-on-surface flex flex-col">
      <Navbar
        user={user}
        activeTab={activeTab}
        setActiveTab={handleSelectTab}
        language={language}
        setLanguage={setLanguage}
        onOpenIvr={() => setIvrOpen(true)}
        onLogout={() => {
          setUser(null);
          setLoginOtpSent(false);
          setVoiceLoginFill(null);
          handleSelectTab("jobs");
        }}
      />

      <main className="flex-1">
        {!user ? (
          <LoginScreen
            language={language}
            externalVoiceFill={voiceLoginFill}
            onOtpSentChange={setLoginOtpSent}
            onOpenIvr={() => setIvrOpen(true)}
            onLoginSuccess={(loggedInUser) => {
              setUser(loggedInUser);
              setLoginOtpSent(false);
              setActiveTab("jobs");
              refreshData();
            }}
          />
        ) : (
          <>
            {activeTab === "jobs" &&
              (user.role === "employer" ? (
                <EmployerPostScreen
                  user={user}
                  language={language}
                  jobs={jobs}
                  applications={applications}
                  externalVoiceJobPrefill={voiceJobPrefill}
                  onDataChanged={refreshData}
                />
              ) : (
                <WorkerJobsScreen
                  user={user}
                  language={language}
                  jobs={jobs}
                  applications={applications}
                  initialFilter={voiceJobFilter}
                  onDataChanged={refreshData}
                />
              ))}

            {activeTab === "complaints" && (
              <ComplaintsScreen
                user={user}
                language={language}
                complaints={complaints}
                applications={applications}
                usersList={usersList}
                onDataChanged={refreshData}
              />
            )}

            {activeTab === "profiles" && (
              <ProfilesScreen
                user={user}
                language={language}
                usersList={usersList}
                onDataChanged={refreshData}
              />
            )}

            {activeTab === "schemes" && (
              <SchemesScreen
                user={user}
                language={language}
                schemes={schemes}
                onDataChanged={refreshData}
              />
            )}
          </>
        )}
      </main>

      {user && (
        <MobileTabBar activeTab={activeTab} setActiveTab={handleSelectTab} language={language} />
      )}

      <VoiceAssistantDrawer
        user={user}
        loginStep={loginOtpSent ? "otp" : "phone"}
        language={language}
        setLanguage={setLanguage}
        onExecuteAgentAction={handleExecuteAgentAction}
        onOpenIvr={() => setIvrOpen(true)}
      />

      <VirtualIvrPhoneModal
        isOpen={ivrOpen}
        user={user}
        onClose={() => setIvrOpen(false)}
        language={language}
        onComplaintCreated={async () => {
          await refreshData();
        }}
        onDataChanged={refreshData}
      />
    </div>
  );
}

export default function App() {
  const isMobilePreviewRoute =
    typeof window !== "undefined" &&
    (window.location.pathname === "/mobile" ||
      window.location.pathname === "/mobile/" ||
      new URLSearchParams(window.location.search).get("view") === "mobile") &&
    new URLSearchParams(window.location.search).get("inPhoneFrame") !== "1";

  if (isMobilePreviewRoute) {
    return <MobilePreviewShell />;
  }

  return <KarmikaSevaApp />;
}
