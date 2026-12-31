import React, { useEffect, useState, useRef } from "react";
import { useCurrentUser } from "@/components/hooks/useCurrentUser";
import { useEnabledModules } from "@/components/hooks/useEnabledModules";
import {
  isPipeOnboardingComplete,
  isWhiskeyOnboardingComplete,
  isCigarOnboardingComplete,
  markPipeOnboardingComplete,
  markWhiskeyOnboardingComplete,
  markCigarOnboardingComplete,
} from "./onboardingState";
import OnboardingFlow from "./OnboardingFlow";
import WhiskeyKeeperOnboarding from "./WhiskeyKeeperOnboarding";
import CigarKeeperOnboarding from "./CigarKeeperOnboarding";
import BeginnerOnboardingChoice from "@/components/help/BeginnerOnboardingChoice";
import {beginnerModules} from "@/components/help/beginnerGuides";

function shouldAutoLaunchOnboarding() {
  try {
    return sessionStorage.getItem("pk_auto_launch_onboarding") === "true";
  } catch {
    return false;
  }
}

function clearAutoLaunchOnboarding() {
  try {
    sessionStorage.removeItem("pk_auto_launch_onboarding");
  } catch {}
}

// ── Multi-module starter — let user pick which onboarding to run first ────────

function MultiModuleStarter({ onSelectPipe, onSelectWhiskey, onSelectCigar, onSkip }) {
  const BG          = "#140f0c";
  const CARD_BG     = "rgba(255,255,255,0.035)";
  const CARD_BORDER = "1px solid rgba(180,140,75,0.18)";
  const TEXT_MAIN   = "#F5F1E7";
  const TEXT_DIM    = "rgba(224,216,200,0.6)";
  const TEXT_DIMMER = "rgba(224,216,200,0.38)";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(8px)' }}
    >
      <div
        className="w-full max-w-sm rounded-2xl shadow-2xl overflow-hidden"
        style={{ background: BG, border: '1px solid rgba(180,140,75,0.2)' }}
      >
        <div className="px-6 py-6 space-y-5">
          <div>
            <p className="text-xs uppercase tracking-widest font-semibold mb-1" style={{ color: TEXT_DIMMER }}>Welcome</p>
            <h2 className="text-2xl font-bold" style={{ color: TEXT_MAIN }}>What are you starting with?</h2>
            <p className="text-sm mt-1.5" style={{ color: TEXT_DIM }}>
              Pick one — you can set up the other anytime.
            </p>
          </div>

          <div className="space-y-3">
            {onSelectPipe&&<button
              type="button"
              onClick={onSelectPipe}
              className="w-full rounded-xl p-4 text-left flex items-center justify-between transition-all"
              style={{ background: CARD_BG, border: CARD_BORDER }}
            >
              <div>
                <p className="text-sm font-bold" style={{ color: TEXT_MAIN }}>PipeKeeper</p>
                <p className="text-xs mt-0.5" style={{ color: TEXT_DIM }}>Pipes, tobacco, sessions, pairings</p>
              </div>
              <span className="text-lg" aria-hidden="true">🪴</span>
            </button>}
            {onSelectWhiskey&&<button
              type="button"
              onClick={onSelectWhiskey}
              className="w-full rounded-xl p-4 text-left flex items-center justify-between transition-all"
              style={{ background: CARD_BG, border: CARD_BORDER }}
            >
              <div>
                <p className="text-sm font-bold" style={{ color: TEXT_MAIN }}>WhiskeyKeeper</p>
                <p className="text-xs mt-0.5" style={{ color: TEXT_DIM }}>Bottles, value, strategy, growth</p>
              </div>
              <span className="text-lg" aria-hidden="true">🥃</span>
            </button>}
            {onSelectCigar && (
              <button
                type="button"
                onClick={onSelectCigar}
                className="w-full rounded-xl p-4 text-left flex items-center justify-between transition-all"
                style={{ background: CARD_BG, border: CARD_BORDER }}
              >
                <div>
                  <p className="text-sm font-bold" style={{ color: TEXT_MAIN }}>CigarKeeper</p>
                  <p className="text-xs mt-0.5" style={{ color: TEXT_DIM }}>Cigars, humidors, sessions, insights</p>
                </div>
                <span className="text-lg" aria-hidden="true">🚬</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="w-full text-center text-xs py-2 transition-all"
            style={{ color: TEXT_DIMMER }}
          >
            Skip onboarding and explore the app
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Main router ───────────────────────────────────────────────────────────────

export default function OnboardingRouter({ initialSelection = null }) {
  const { user, authAccount, isLoading: userLoading } = useCurrentUser();
  const { enabled, isLoading: modulesLoading } = useEnabledModules();

  // Track which flow is currently visible
  // 'pipe' | 'whiskey' | 'cigar' | 'multi_picker' | null
  const [activeFlow, setActiveFlow] = useState(null);
  const afterBeginner = useRef(null);

  const seededPipe    = typeof initialSelection?.pipekeeper   === 'boolean' ? initialSelection.pipekeeper   : null;
  const seededWhiskey = typeof initialSelection?.whiskeykeeper === 'boolean' ? initialSelection.whiskeykeeper : null;
  const seededCigar   = typeof initialSelection?.cigarkeeper   === 'boolean' ? initialSelection.cigarkeeper   : null;

  const hasPipe    = seededPipe    ?? enabled.pipekeeper;
  const hasWhiskey = seededWhiskey ?? enabled.whiskeykeeper;
  const hasCigar   = seededCigar   ?? enabled.cigarkeeper;
  const hasWine = initialSelection?.winekeeper ?? enabled.winekeeper;
  const guideModules=beginnerModules({pipekeeper:hasPipe,whiskeykeeper:hasWhiskey,cigarkeeper:hasCigar,winekeeper:hasWine});

  useEffect(() => {
    if (userLoading || modulesLoading || !user) return;
    if (activeFlow !== null) return;

    // Gate: only auto-launch if session flag is set (after module selection)
    if (!shouldAutoLaunchOnboarding()) return;

    const pipeComplete    = isPipeOnboardingComplete();
    const whiskeyComplete = isWhiskeyOnboardingComplete();
    const cigarComplete   = isCigarOnboardingComplete();

    const needPipe=hasPipe&&!pipeComplete, needWhiskey=hasWhiskey&&!whiskeyComplete, needCigar=hasCigar&&!cigarComplete;
    const flows=[needPipe&&'pipe',needWhiskey&&'whiskey',needCigar&&'cigar'].filter(Boolean);
    afterBeginner.current=flows.length>1?'multi_picker':flows[0]||null;
    // Every selected module can opt into its own guide, including wine-only setup.
    if (guideModules.length) setActiveFlow('beginner_choice');
    else if(afterBeginner.current) setActiveFlow(afterBeginner.current);
    else clearAutoLaunchOnboarding();
  }, [userLoading, modulesLoading, user, hasPipe, hasWhiskey, hasCigar, hasWine, activeFlow]);

  // ── Dismiss helpers ─────────────────────────────────────────────────────────

  function finishPipe() {
    markPipeOnboardingComplete();
    clearAutoLaunchOnboarding();
    setActiveFlow(null);
  }

  function finishWhiskey() {
    markWhiskeyOnboardingComplete();
    clearAutoLaunchOnboarding();
    setActiveFlow(null);
  }

  function skipPipe() {
    markPipeOnboardingComplete();
    clearAutoLaunchOnboarding();
    setActiveFlow(null);
  }

  function skipWhiskey() {
    markWhiskeyOnboardingComplete();
    clearAutoLaunchOnboarding();
    setActiveFlow(null);
  }

  function finishCigar() {
    markCigarOnboardingComplete();
    clearAutoLaunchOnboarding();
    setActiveFlow(null);
  }

  function skipCigar() {
    markCigarOnboardingComplete();
    clearAutoLaunchOnboarding();
    setActiveFlow(null);
  }

  function skipMulti() {
    clearAutoLaunchOnboarding();
    setActiveFlow(null);
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  if (!activeFlow) return null;

  if(activeFlow==='beginner_choice')return <BeginnerOnboardingChoice account={authAccount} modules={guideModules} onContinue={()=>{const next=afterBeginner.current;if(!next)clearAutoLaunchOnboarding();setActiveFlow(next);}}/>;

  if (activeFlow === 'pipe') {
    return (
      <OnboardingFlow
        onComplete={finishPipe}
        onSkip={skipPipe}
      />
    );
  }

  if (activeFlow === 'whiskey') {
    return (
      <WhiskeyKeeperOnboarding
        onComplete={finishWhiskey}
        onSkip={skipWhiskey}
      />
    );
  }

  if (activeFlow === 'cigar') {
    return (
      <CigarKeeperOnboarding
        onComplete={finishCigar}
        onSkip={skipCigar}
      />
    );
  }

  if (activeFlow === 'multi_picker') {
    return (
      <MultiModuleStarter
        onSelectPipe={hasPipe&&!isPipeOnboardingComplete()?()=>setActiveFlow('pipe'):null}
        onSelectWhiskey={hasWhiskey&&!isWhiskeyOnboardingComplete()?()=>setActiveFlow('whiskey'):null}
        onSelectCigar={hasCigar&&!isCigarOnboardingComplete()?()=>setActiveFlow('cigar'):null}
        onSkip={skipMulti}
      />
    );
  }

  return null;
}