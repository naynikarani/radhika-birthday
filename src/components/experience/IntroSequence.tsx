import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { INTRO_COPY } from '../../data/messages';

export type IntroPhase =
  | 'darkness'
  | 'materialize'
  | 'bloom'
  | 'palace'
  | 'dissolve'
  | 'done';

interface IntroSequenceProps {
  phase: IntroPhase;
  active: boolean;
  runId: number;
  webglSupported: boolean;
  onPhaseChange: (next: IntroPhase) => void;
  onEnterExperience: () => void;
  reducedMotion: boolean;
}

const PHASE_MATERIALIZE_MS = 1300;
const PHASE_BLOOM_MS = 3300;
const PHASE_REVEAL_MS = 6500;
const LINE_TWO_MS = 7600;
const NAME_REVEAL_MS = 8600;
const PHASE_DISSOLVE_MS = 12200;
const AUTO_DONE_MS = 14400;

export function IntroSequence({
  phase,
  active,
  runId,
  webglSupported,
  onPhaseChange,
  onEnterExperience,
  reducedMotion,
}: IntroSequenceProps) {
  const [showLineTwo, setShowLineTwo] = useState(false);
  const [showName, setShowName] = useState(false);

  const startTimeRef = useRef<number | null>(null);
  const lastRunIdRef = useRef<number>(runId);
  const currentPhaseRef = useRef<IntroPhase>(phase);
  const completedRef = useRef(false);
  const dissolveTriggeredRef = useRef(false);
  const dissolveTimerRef = useRef<number | null>(null);

  const onPhaseChangeRef = useRef(onPhaseChange);
  const onEnterRef = useRef(onEnterExperience);

  useEffect(() => {
    currentPhaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    onPhaseChangeRef.current = onPhaseChange;
    onEnterRef.current = onEnterExperience;
  }, [onEnterExperience, onPhaseChange]);

  const clearDissolveTimer = useCallback(() => {
    if (dissolveTimerRef.current !== null) {
      window.clearTimeout(dissolveTimerRef.current);
      dissolveTimerRef.current = null;
    }
  }, []);

  const finishIntro = useCallback(() => {
    clearDissolveTimer();
    if (completedRef.current) return;
    completedRef.current = true;
    onEnterRef.current();
  }, [clearDissolveTimer]);

  const triggerDissolveToExperience = useCallback(() => {
    if (completedRef.current || dissolveTriggeredRef.current) return;
    dissolveTriggeredRef.current = true;
    if (reducedMotion || !webglSupported) {
      finishIntro();
      return;
    }
    currentPhaseRef.current = 'dissolve';
    onPhaseChangeRef.current('dissolve');
    clearDissolveTimer();
    dissolveTimerRef.current = window.setTimeout(finishIntro, 1850);
  }, [clearDissolveTimer, finishIntro, reducedMotion, webglSupported]);

  // Reset timeline state only when a fresh replay runId begins
  useEffect(() => {
    if (lastRunIdRef.current !== runId) {
      lastRunIdRef.current = runId;
      startTimeRef.current = null;
      completedRef.current = false;
      dissolveTriggeredRef.current = false;
      clearDissolveTimer();
      queueMicrotask(() => {
        setShowLineTwo(false);
        setShowName(false);
      });
    }
  }, [clearDissolveTimer, runId]);

  useEffect(() => {
    if (!active || currentPhaseRef.current === 'done') return;

    if (startTimeRef.current === null) {
      startTimeRef.current = performance.now();
    }

    const evaluateTimeline = () => {
      if (completedRef.current || currentPhaseRef.current === 'done') return;
      const start = startTimeRef.current ?? performance.now();
      const elapsed = performance.now() - start;

      if (reducedMotion) {
        if (currentPhaseRef.current !== 'palace') {
          currentPhaseRef.current = 'palace';
          onPhaseChangeRef.current('palace');
        }
        setShowLineTwo(true);
        setShowName(true);
        if (elapsed >= 5200) {
          finishIntro();
        }
        return;
      }

      if (dissolveTriggeredRef.current) return;

      let nextPhase: IntroPhase = 'darkness';
      if (elapsed >= AUTO_DONE_MS) {
        finishIntro();
        return;
      } else if (elapsed >= PHASE_DISSOLVE_MS) {
        nextPhase = 'dissolve';
      } else if (elapsed >= PHASE_REVEAL_MS) {
        nextPhase = 'palace';
      } else if (elapsed >= PHASE_BLOOM_MS) {
        nextPhase = 'bloom';
      } else if (elapsed >= PHASE_MATERIALIZE_MS) {
        nextPhase = 'materialize';
      }

      if (nextPhase !== currentPhaseRef.current) {
        currentPhaseRef.current = nextPhase;
        onPhaseChangeRef.current(nextPhase);
      }

      if (elapsed >= LINE_TWO_MS) {
        setShowLineTwo(true);
      }
      if (elapsed >= NAME_REVEAL_MS) {
        setShowName(true);
      }
    };

    evaluateTimeline();

    const intervalId = window.setInterval(evaluateTimeline, 100);
    const maxFailsafeId = window.setTimeout(finishIntro, AUTO_DONE_MS + 1400);
    document.addEventListener('visibilitychange', evaluateTimeline);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(maxFailsafeId);
      clearDissolveTimer();
      document.removeEventListener('visibilitychange', evaluateTimeline);
    };
  }, [active, clearDissolveTimer, finishIntro, reducedMotion, runId]);

  if (phase === 'done') return null;

  return (
    <div className={`intro-overlay intro-phase-${phase}`} role="region" aria-label="Opening bloom">
      {/* Graceful fallback flower silhouette only when WebGL2 is unavailable */}
      {!webglSupported && (
        <div className="intro-hibiscus-fallback" aria-hidden="true">
          <div className="fallback-bloom-glow" />
          <svg viewBox="0 0 200 200" className="fallback-hibiscus-svg">
            <defs>
              <radialGradient id="petalGrad" cx="50%" cy="80%" r="75%">
                <stop offset="0%" stopColor="#9c224d" />
                <stop offset="55%" stopColor="#ee689a" />
                <stop offset="100%" stopColor="#ffe7f1" stopOpacity="0.85" />
              </radialGradient>
            </defs>
            {[0, 72, 144, 216, 288].map((deg) => (
              <path
                key={deg}
                d="M100 100 C74 68, 62 32, 100 20 C138 32, 126 68, 100 100 Z"
                fill="url(#petalGrad)"
                opacity="0.86"
                transform={`rotate(${deg} 100 100)`}
              />
            ))}
            <circle cx="100" cy="100" r="8" fill="#ffd9a8" />
          </svg>
        </div>
      )}

      <div className="intro-top-bar">
        <span className="intro-whisper-tag">
          {phase === 'darkness' && '✧ Out of stillness'}
          {phase === 'materialize' && '✧ A pink light awakens'}
          {phase === 'bloom' && '✧ The hibiscus unfolds'}
          {phase === 'palace' && '✧ Illuminated for you'}
          {phase === 'dissolve' && '✧ Turning into stardust'}
        </span>

        <button type="button" className="intro-skip-btn" onClick={finishIntro}>
          {INTRO_COPY.skipLabel} →
        </button>
      </div>

      <div className="intro-center">
        <AnimatePresence mode="wait">
          {phase === 'palace' && (
            <motion.div
              key="palace-revelation"
              className="revelation-box"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 1.05, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="revelation-poem">{INTRO_COPY.lineOne}</p>

              <motion.p
                className="revelation-poem-accent"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: showLineTwo ? 1 : 0, y: showLineTwo ? 0 : 10 }}
                transition={{ duration: 0.95 }}
              >
                {INTRO_COPY.lineTwo}
              </motion.p>

              <motion.div
                className="revelation-title-wrap"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{
                  opacity: showName ? 1 : 0,
                  scale: showName ? 1 : 0.94,
                }}
                transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <span className="revelation-greeting">{INTRO_COPY.greeting}</span>
                <h1 className="revelation-name">{INTRO_COPY.name}</h1>

                <button
                  type="button"
                  className="enter-experience-btn"
                  onClick={triggerDissolveToExperience}
                >
                  <span>{INTRO_COPY.enterLabel}</span>
                  <i aria-hidden="true">♡</i>
                </button>
                <p className="intro-auto-hint">Entering gently in a moment…</p>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
