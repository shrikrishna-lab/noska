import React, { Suspense, lazy } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { C } from "../theme";
import { OnboardingProvider, useOnboardingContext, type OnboardingProviderProps } from "../context/OnboardingContext";
import LivePreviewSidebar from "./LivePreviewSidebar";
import StepDots from "./StepDots";
import OnboardingKeyframes from "./OnboardingKeyframes";
import { isDesktop, isMobile } from "../../platform";

const NoskaLogo = "/logo-256.webp";

const WelcomeStep = lazy(() => import("./steps/WelcomeStep"));
const UsernameStep = lazy(() => import("./steps/UsernameStep"));
const WorkspaceStep = lazy(() => import("./steps/WorkspaceStep"));
const TeamSizeStep = lazy(() => import("./steps/TeamSizeStep"));
const RoleStep = lazy(() => import("./steps/RoleStep"));
const InviteStep = lazy(() => import("./steps/InviteStep"));
const OnboardingTemplateStep = lazy(() => import("./steps/OnboardingTemplateStep"));
const ImportStep = lazy(() => import("./steps/ImportStep"));
const DoneStep = lazy(() => import("./steps/DoneStep"));

const stepMap = [WelcomeStep, UsernameStep, WorkspaceStep, TeamSizeStep, RoleStep, InviteStep, OnboardingTemplateStep, ImportStep, DoneStep];

const STEP_LABELS = ["Handle", "Space", "Team", "Role", "Crew", "Kit", "Import"];

interface OnboardingInnerProps {
  overlay?: boolean;
}

function OnboardingInner({ overlay = false }: OnboardingInnerProps) {
  const { step, direction, totalSteps, skip, goTo } = useOnboardingContext();
  const StepComponent = stepMap[step] || stepMap[0];
  const isFirstOrLast = step === 0 || step === totalSteps - 1;
  const progressRatio = totalSteps > 1 ? step / (totalSteps - 1) : 0;

  return (
    <div
      className={`onboarding-scope fixed inset-x-0 bottom-0 ${isDesktop() && !isMobile() ? "top-7.5" : "top-0"} z-50 flex`}
      style={{ fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif", background: C.bg }}
    >
      {/* Left: Interactive Studio Step Canvas */}
      <div className="flex-1 flex flex-col h-full overflow-y-auto relative" style={{ background: C.bg }}>
        {/* Animated top progress bar */}
        <motion.div
          aria-hidden="true"
          className="h-[3px] w-full origin-left shrink-0"
          style={{ background: C.accent }}
          animate={{ scaleX: progressRatio }}
          transition={{ type: "spring", stiffness: 260, damping: 30 }}
        />

        {/* Top header */}
        <div className="flex items-center justify-between px-6 sm:px-10 py-4 shrink-0" style={{ borderBottom: `1px solid ${C.border}` }}>
          <div className="flex items-center gap-2.5">
            <img src={NoskaLogo} alt="Noska" className="w-7 h-7 rounded-lg object-contain" />
            <span className="text-sm font-bold tracking-tight" style={{ color: C.text }}>Noska</span>
          </div>

          {!isFirstOrLast && (
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-1">
                {STEP_LABELS.map((lbl, i) => {
                  const sIdx = i + 1;
                  const active = step === sIdx;
                  const done = step > sIdx;
                  return (
                    <button
                      key={lbl}
                      type="button"
                      disabled={sIdx > step}
                      onClick={() => goTo(sIdx)}
                      className="px-2 py-1 rounded-full text-[11px] font-mono font-semibold transition-colors border-0 disabled:opacity-45"
                      style={{
                        background: active ? "#181714" : done ? C.beige : "transparent",
                        color: active ? "#FAF8F4" : C.text,
                        cursor: sIdx <= step ? "pointer" : "default",
                      }}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
              <div className="sm:hidden">
                <StepDots current={step - 1} total={totalSteps - 2} onSelect={(i) => goTo(i + 1)} />
              </div>
            </div>
          )}

          {overlay ? (
            <button
              onClick={skip}
              className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-black/5 transition-colors cursor-pointer"
              aria-label="Close onboarding"
            >
              <X className="w-4 h-4" style={{ color: C.muted }} />
            </button>
          ) : (
            <span className="text-[11px] font-mono" style={{ color: C.muted }}>
              {isFirstOrLast ? "Setup" : `${step}/${totalSteps - 2}`}
            </span>
          )}
        </div>

        {/* Centered Elevated Step Card */}
        <div className="flex-1 flex items-center justify-center p-5 sm:p-8">
          <div
            className="w-full max-w-[490px] rounded-3xl p-6 sm:p-8"
            style={{
              background: "#FFFFFF",
              border: `1px solid ${C.border}`,
              boxShadow: "0 14px 40px rgba(24,23,20,0.06)",
            }}
          >
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={step}
                custom={direction}
                initial={{ opacity: 0, x: direction > 0 ? 28 : -28, scale: 0.985 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: direction < 0 ? 28 : -28, scale: 0.985 }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
              >
                <Suspense fallback={<div className="w-8 h-8 border-2 rounded-full animate-spin mx-auto my-8" style={{ borderColor: C.accent, borderTopColor: "transparent" }} />}>
                  <StepComponent />
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 sm:px-10 py-4 flex items-center justify-between shrink-0" style={{ borderTop: `1px solid ${C.border}` }}>
          <p className="text-xs" style={{ color: C.muted }}>© 2026 Noska Labs, Inc.</p>
          <div className="flex items-center gap-5">
            {["Privacy", "Terms"].map((t) => (
              <span key={t} className="text-xs" style={{ color: C.muted }}>{t}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Dark Espresso Live App Preview */}
      <LivePreviewSidebar step={step} />

      <OnboardingKeyframes />
    </div>
  );
}

interface OnboardingContainerProps extends Omit<OnboardingProviderProps, "children"> {
  overlay?: boolean;
}

export default function OnboardingContainer({
  initialWorkspaceName,
  initialUsername,
  currentUserId,
  onFinalize,
  onComplete,
  overlay = false,
}: OnboardingContainerProps) {
  return (
    <OnboardingProvider
      initialWorkspaceName={initialWorkspaceName}
      initialUsername={initialUsername}
      currentUserId={currentUserId}
      onFinalize={onFinalize}
      onComplete={onComplete}
    >
      <OnboardingInner overlay={overlay} />
    </OnboardingProvider>
  );
}
