import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import './App.css';
import { ParticleDissolveCarousel } from './components/carousel/ParticleDissolveCarousel';
import { IntroSequence, type IntroPhase } from './components/experience/IntroSequence';
import { UniverseCanvas } from './components/experience/UniverseCanvas';
import { AudioControls } from './components/ui/AudioControls';
import { Guestbook } from './components/ui/Guestbook';
import { LoadingScreen } from './components/ui/LoadingScreen';
import { Navigation } from './components/ui/Navigation';
import { MEMORIES, type MemoryItem } from './data/memories';
import {
  BIRTHDAY_LETTER,
  BLOSSOM_NOTES,
  HEART_WISHES,
  KEEPSAKES,
  REALM_SECTIONS,
  type BlossomNote,
  type HeartWish,
  type KeepsakeData,
} from './data/messages';
import { detectDeviceCapabilities } from './utils/deviceTier';

gsap.registerPlugin(ScrollTrigger);

const STATION_MAP: ReadonlyArray<{ id: string; worldY: number }> = [
  { id: 'particle-carousel', worldY: 0 },
  { id: 'memory-universe', worldY: -18 },
  { id: 'blooming-garden', worldY: -36 },
  { id: 'birthday-cake', worldY: -54 },
  { id: 'keepsakes-realm', worldY: -72 },
  { id: 'guestbook-realm', worldY: -84 },
];

function computeAnchoredWorldY(scrollY: number): number {
  const anchors = STATION_MAP.map((s) => {
    const el = document.getElementById(s.id);
    return { top: el ? el.offsetTop : 0, worldY: s.worldY };
  });

  if (anchors.length === 0) return 0;
  if (scrollY <= anchors[0]!.top) return anchors[0]!.worldY;

  for (let i = 0; i < anchors.length - 1; i += 1) {
    const a = anchors[i]!;
    const b = anchors[i + 1]!;
    if (scrollY >= a.top && scrollY <= b.top) {
      const span = Math.max(1, b.top - a.top);
      const t = (scrollY - a.top) / span;
      return a.worldY + (b.worldY - a.worldY) * t;
    }
  }
  return anchors[anchors.length - 1]!.worldY;
}

export function App() {
  const capabilities = useMemo(() => detectDeviceCapabilities(), []);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [eventRoot, setEventRoot] = useState<HTMLDivElement | null>(null);

  const [introPhase, setIntroPhase] = useState<IntroPhase>('darkness');
  const [introRunId, setIntroRunId] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [worldY, setWorldY] = useState(0);
  const [activeSection, setActiveSection] = useState<string>('particle-carousel');

  const [canvasReady, setCanvasReady] = useState(!capabilities.webgl2Supported);
  const [loadedPhotos, setLoadedPhotos] = useState(0);
  const [loadingDone, setLoadingDone] = useState(false);

  const [selectedMemory, setSelectedMemory] = useState<MemoryItem | null>(null);
  const [fullscreenMemory, setFullscreenMemory] = useState<MemoryItem | null>(null);
  const [selectedBlossom, setSelectedBlossom] = useState<BlossomNote | null>(null);
  const [selectedHeart, setSelectedHeart] = useState<HeartWish | null>(null);
  const [selectedKeepsake, setSelectedKeepsake] = useState<KeepsakeData | null>(null);

  const [candlesLit, setCandlesLit] = useState(true);
  const [letterRevealed, setLetterRevealed] = useState(false);
  const [celebrationBurst, setCelebrationBurst] = useState(0);

  const handleSetRoot = useCallback((node: HTMLDivElement | null) => {
    rootRef.current = node;
    setEventRoot(node);
  }, []);

  const loadingProgress = useMemo(() => {
    const photoWeight = (loadedPhotos / MEMORIES.length) * 75;
    const canvasWeight = canvasReady ? 25 : 5;
    return Math.min(100, photoWeight + canvasWeight);
  }, [canvasReady, loadedPhotos]);

  useEffect(() => {
    if (canvasReady && (loadedPhotos >= MEMORIES.length || !capabilities.webgl2Supported)) {
      const id = window.setTimeout(() => setLoadingDone(true), 350);
      return () => window.clearTimeout(id);
    }
    const fallbackId = window.setTimeout(() => setLoadingDone(true), 3200);
    return () => window.clearTimeout(fallbackId);
  }, [canvasReady, capabilities.webgl2Supported, loadedPhotos]);

  useEffect(() => {
    if (introPhase !== 'done') return;

    const syncScroll = () => {
      setWorldY(computeAnchoredWorldY(window.scrollY));
    };
    syncScroll();

    const trigger = ScrollTrigger.create({
      trigger: document.body,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        setScrollProgress(self.progress);
        setWorldY(computeAnchoredWorldY(window.scrollY));
      },
    });

    const sectionTriggers = REALM_SECTIONS.map((item) =>
      ScrollTrigger.create({
        trigger: `#${item.id}`,
        start: 'top center',
        end: 'bottom center',
        onEnter: () => setActiveSection(item.id),
        onEnterBack: () => setActiveSection(item.id),
      }),
    );

    window.addEventListener('resize', syncScroll);
    ScrollTrigger.refresh();

    return () => {
      trigger.kill();
      for (const st of sectionTriggers) st.kill();
      window.removeEventListener('resize', syncScroll);
    };
  }, [introPhase]);

  useEffect(() => {
    if (introPhase === 'done') {
      ScrollTrigger.refresh();
    }
  }, [introPhase, letterRevealed]);

  // Release section-specific 3D zoom focus if the visitor scrolls into another realm
  useEffect(() => {
    if (activeSection !== 'memory-universe') {
      queueMicrotask(() => {
        setSelectedMemory(null);
        setSelectedHeart(null);
      });
    }
    if (activeSection !== 'blooming-garden') {
      queueMicrotask(() => setSelectedBlossom(null));
    }
    if (activeSection !== 'keepsakes-realm') {
      queueMicrotask(() => setSelectedKeepsake(null));
    }
  }, [activeSection]);

  const handleLoadedProgress = useCallback((loaded: number) => {
    setLoadedPhotos(loaded);
  }, []);

  const handleEnterExperience = useCallback(() => {
    setIntroPhase('done');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleNavigateSection = useCallback((sectionId: string) => {
    setSelectedMemory(null);
    setSelectedBlossom(null);
    setSelectedHeart(null);
    setSelectedKeepsake(null);
    const el = document.getElementById(sectionId);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSelectMemory = useCallback((memory: MemoryItem) => {
    setSelectedHeart(null);
    setSelectedKeepsake(null);
    setSelectedBlossom(null);
    setSelectedMemory((prev) => (prev?.id === memory.id ? null : memory));
  }, []);

  const handleStepMemory = useCallback(
    (dir: -1 | 1) => {
      const base = fullscreenMemory ?? selectedMemory;
      const currentIdx = base ? MEMORIES.findIndex((m) => m.id === base.id) : 0;
      const nextIdx = (currentIdx + dir + MEMORIES.length) % MEMORIES.length;
      const nextMemory = MEMORIES[nextIdx] ?? MEMORIES[0];
      setSelectedMemory(nextMemory);
      if (fullscreenMemory) setFullscreenMemory(nextMemory);
    },
    [fullscreenMemory, selectedMemory],
  );

  const handleSelectBlossom = useCallback((blossom: BlossomNote) => {
    setSelectedBlossom((prev) => (prev?.id === blossom.id ? null : blossom));
  }, []);

  const handleSelectHeart = useCallback((heart: HeartWish) => {
    setSelectedMemory(null);
    setSelectedHeart((prev) => (prev?.id === heart.id ? null : heart));
  }, []);

  const handleSelectKeepsake = useCallback((keepsake: KeepsakeData) => {
    setSelectedMemory(null);
    setSelectedBlossom(null);
    setSelectedKeepsake((prev) => (prev?.id === keepsake.id ? null : keepsake));
  }, []);

  const handleToggleCandles = useCallback(() => {
    setCandlesLit((prevLit) => {
      const nextLit = !prevLit;
      if (!nextLit) {
        setLetterRevealed(true);
        setCelebrationBurst((b) => b + 1);
      }
      return nextLit;
    });
  }, []);

  const focusPosition = useMemo<[number, number, number] | null>(() => {
    if (selectedMemory) {
      return [
        selectedMemory.position[0],
        -18 + selectedMemory.position[1],
        selectedMemory.position[2],
      ];
    }
    if (selectedHeart) {
      return [
        selectedHeart.position[0],
        -18 + selectedHeart.position[1],
        selectedHeart.position[2],
      ];
    }
    if (selectedBlossom) {
      return [
        selectedBlossom.position[0],
        -36 + selectedBlossom.position[1],
        selectedBlossom.position[2],
      ];
    }
    if (selectedKeepsake) {
      return [
        selectedKeepsake.position[0],
        -72 + selectedKeepsake.position[1],
        selectedKeepsake.position[2],
      ];
    }
    return null;
  }, [selectedBlossom, selectedHeart, selectedKeepsake, selectedMemory]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFullscreenMemory(null);
        setSelectedMemory(null);
        setSelectedBlossom(null);
        setSelectedHeart(null);
        setSelectedKeepsake(null);
      }
      if (fullscreenMemory) {
        if (e.key === 'ArrowLeft') handleStepMemory(-1);
        if (e.key === 'ArrowRight') handleStepMemory(1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenMemory, handleStepMemory]);

  return (
    <div ref={handleSetRoot} className="universe-root">
      <LoadingScreen visible={!loadingDone} progress={loadingProgress} />

      <UniverseCanvas
        capabilities={capabilities}
        introPhase={introPhase}
        scrollProgress={scrollProgress}
        worldY={worldY}
        memories={MEMORIES}
        selectedMemoryId={selectedMemory?.id ?? null}
        onSelectMemory={handleSelectMemory}
        blossoms={BLOSSOM_NOTES}
        selectedBlossomId={selectedBlossom?.id ?? null}
        onSelectBlossom={handleSelectBlossom}
        hearts={HEART_WISHES}
        selectedHeartId={selectedHeart?.id ?? null}
        onSelectHeart={handleSelectHeart}
        keepsakes={KEEPSAKES}
        selectedKeepsakeId={selectedKeepsake?.id ?? null}
        onSelectKeepsake={handleSelectKeepsake}
        candlesLit={candlesLit}
        celebrationBurst={celebrationBurst}
        onToggleCandles={handleToggleCandles}
        focusPosition={focusPosition}
        eventSource={eventRoot}
        onCanvasReady={() => setCanvasReady(true)}
      />

      <AudioControls />

      <IntroSequence
        phase={introPhase}
        active={loadingDone}
        runId={introRunId}
        webglSupported={capabilities.webgl2Supported}
        onPhaseChange={setIntroPhase}
        onEnterExperience={handleEnterExperience}
        reducedMotion={capabilities.prefersReducedMotion}
      />

      <div className={`universe-content ${introPhase === 'done' ? 'is-visible' : 'is-hidden'}`}>
        <Navigation
          activeSection={activeSection}
          onNavigate={handleNavigateSection}
          onReplayIntro={() => {
            window.scrollTo({ top: 0, behavior: 'auto' });
            setIntroRunId((n) => n + 1);
            setIntroPhase('darkness');
          }}
        />

        {/* Realm 1: Stardust Memory Carousel in the Cloud Kingdom */}
        <ParticleDissolveCarousel
          memories={MEMORIES}
          capabilities={capabilities}
          experienceActive={introPhase === 'done'}
          onLoadedProgress={handleLoadedProgress}
          onInspectMemory={(mem) => setFullscreenMemory(mem)}
        />

        {/* Realm 2: Floating Glass Memory Gallery & Glass Hearts */}
        <section id="memory-universe" className="spatial-realm memory-realm">
          <div className={`realm-hud-top ${selectedMemory || selectedHeart ? 'is-dimmed' : ''}`}>
            <span className="realm-eyebrow">A Floating Dream Gallery</span>
            <h2 className="realm-title">Portals Held in Starlight</h2>
            <p className="realm-subtitle">
              Click any floating glass portrait—or tap one of the glass hearts nearby—to drift
              closer into the memory.
            </p>
          </div>

          <div className="memory-hud-bottom">
            <div className="spatial-pills" role="group" aria-label="Choose a floating portrait">
              {MEMORIES.map((mem, idx) => (
                <button
                  key={mem.id}
                  type="button"
                  className={`spatial-pill ${selectedMemory?.id === mem.id ? 'is-active' : ''}`}
                  onClick={() => handleSelectMemory(mem)}
                >
                  <span>0{idx + 1}</span>
                  <span>{mem.title}</span>
                </button>
              ))}
              {HEART_WISHES.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  className={`spatial-pill ${selectedHeart?.id === h.id ? 'is-active' : ''}`}
                  onClick={() => handleSelectHeart(h)}
                >
                  <span>♡</span>
                  <span>{h.title}</span>
                </button>
              ))}
            </div>

            {selectedMemory && (
              <motion.div
                className="spatial-focus-card"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="focus-card-copy">
                  <span className="console-label">{selectedMemory.poeticTag}</span>
                  <h3>{selectedMemory.title}</h3>
                  <p>{selectedMemory.caption}</p>
                </div>
                <div className="focus-card-actions">
                  <button
                    type="button"
                    className="luxury-btn"
                    onClick={() => handleStepMemory(-1)}
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    className="luxury-btn luxury-btn-gold"
                    onClick={() => setFullscreenMemory(selectedMemory)}
                  >
                    View Fullscreen ↗
                  </button>
                  <button
                    type="button"
                    className="luxury-btn"
                    onClick={() => handleStepMemory(1)}
                  >
                    Next →
                  </button>
                  <button
                    type="button"
                    className="luxury-btn"
                    onClick={() => setSelectedMemory(null)}
                  >
                    Return to Sky
                  </button>
                </div>
              </motion.div>
            )}

            {selectedHeart && (
              <motion.div
                className="spatial-focus-card"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="focus-card-copy">
                  <span className="console-label">Glass Heart Wish ♡</span>
                  <h3>{selectedHeart.title}</h3>
                  <p>{selectedHeart.message}</p>
                </div>
                <button
                  type="button"
                  className="luxury-btn"
                  onClick={() => setSelectedHeart(null)}
                >
                  Release Heart
                </button>
              </motion.div>
            )}
          </div>
        </section>

        {/* Realm 3: Blooming Flower Dimension */}
        <section id="blooming-garden" className="spatial-realm garden-realm">
          <div className={`realm-hud-top ${selectedBlossom ? 'is-dimmed' : ''}`}>
            <span className="realm-eyebrow">Sky Garden of Petals</span>
            <h2 className="realm-title">Where Blossoms Open for You</h2>
            <p className="realm-subtitle">
              As you drift nearer, flowers bloom softly in the breeze and glass butterflies flutter
              by. Tap any blossom to unseal a small wish.
            </p>
          </div>

          <div className="memory-hud-bottom">
            <div className="spatial-pills" role="group" aria-label="Open a blooming flower">
              {BLOSSOM_NOTES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  className={`spatial-pill ${selectedBlossom?.id === b.id ? 'is-active' : ''}`}
                  onClick={() => handleSelectBlossom(b)}
                >
                  <span>✿</span>
                  <span>{b.title}</span>
                </button>
              ))}
            </div>

            {selectedBlossom && (
              <motion.div
                className="spatial-focus-card"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="focus-card-copy">
                  <span className="console-label">Petal Whisper</span>
                  <h3>{selectedBlossom.title}</h3>
                  <p>{selectedBlossom.message}</p>
                </div>
                <button
                  type="button"
                  className="luxury-btn"
                  onClick={() => setSelectedBlossom(null)}
                >
                  Close Blossom
                </button>
              </motion.div>
            )}
          </div>
        </section>

        {/* Realm 4: Fairytale Birthday Cake & Letter */}
        <section id="birthday-cake" className="spatial-realm cake-realm">
          <div className="realm-hud-top">
            <span className="realm-eyebrow">A Wish in Pastel Light</span>
            <h2 className="realm-title">Make Your Birthday Wish ♡</h2>
            <p className="realm-subtitle">
              Tap the glowing candle flames—or click below—to send your wish into the clouds and
              open your birthday letter.
            </p>
          </div>

          <div className="cake-hud-bottom">
            <div className="cake-controls-bar">
              <button
                type="button"
                className="luxury-btn luxury-btn-gold"
                onClick={handleToggleCandles}
              >
                {candlesLit ? '✧ Blow Out the Candles' : '♡ Relight the Candles'}
              </button>
            </div>

            <AnimatePresence>
              {letterRevealed && (
                <motion.article
                  className="birthday-letter-glass"
                  initial={{ opacity: 0, y: 24, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 12 }}
                  transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                >
                  <span className="console-label">{BIRTHDAY_LETTER.eyebrow}</span>
                  <h3 className="letter-title">{BIRTHDAY_LETTER.heading}</h3>
                  {BIRTHDAY_LETTER.paragraphs.map((para, idx) => (
                    <p key={idx} className="letter-para">
                      {para}
                    </p>
                  ))}
                  <p className="letter-sign">{BIRTHDAY_LETTER.signature}</p>
                </motion.article>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Realm 5: Interactive Keepsakes */}
        <section id="keepsakes-realm" className="spatial-realm keepsakes-realm">
          <div className={`realm-hud-top ${selectedKeepsake ? 'is-dimmed' : ''}`}>
            <span className="realm-eyebrow">Little Treasures</span>
            <h2 className="realm-title">Four Keepsakes Just for You</h2>
            <p className="realm-subtitle">
              Click any floating keepsake—the Pearl Envelope, Glass Locket, Memory Crystal, or
              Magical Storybook—to open its message.
            </p>
          </div>

          <div className="keepsake-hud-bottom">
            <div className="spatial-pills" role="group" aria-label="Open a keepsake">
              {KEEPSAKES.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`spatial-pill ${selectedKeepsake?.id === k.id ? 'is-active' : ''}`}
                  onClick={() => handleSelectKeepsake(k)}
                >
                  <span>✧</span>
                  <span>{k.title}</span>
                </button>
              ))}
            </div>

            <AnimatePresence>
              {selectedKeepsake && (
                <motion.div
                  key={selectedKeepsake.id}
                  className="spatial-focus-card"
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                >
                  <div className="focus-card-copy">
                    <span className="console-label">
                      {selectedKeepsake.label} · {selectedKeepsake.subtitle}
                    </span>
                    <h3>{selectedKeepsake.title}</h3>
                    <p>{selectedKeepsake.message}</p>
                  </div>
                  <button
                    type="button"
                    className="luxury-btn"
                    onClick={() => setSelectedKeepsake(null)}
                  >
                    Close Keepsake
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Realm 6: Floating Guestbook Wishes */}
        <Guestbook onWishAdded={() => setCelebrationBurst((b) => b + 1)} />

        <footer className="universe-footer">
          <p className="footer-name">Happy Birthday, Radhika ♡</p>
          <p className="footer-meta">
            A dream made just for you · Music: “Calmant” by Kevin MacLeod (incompetech.com), CC BY 4.0
          </p>
        </footer>
      </div>

      {/* Fullscreen Photograph Inspection Modal */}
      <AnimatePresence>
        {fullscreenMemory && (
          <motion.div
            className="fullscreen-modal"
            role="dialog"
            aria-modal="true"
            aria-label={fullscreenMemory.title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setFullscreenMemory(null)}
          >
            <motion.div
              className="fullscreen-frame"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setFullscreenMemory(null)}
                aria-label="Close photograph view"
              >
                ✕
              </button>

              <div className="modal-image-box">
                <img src={fullscreenMemory.src} alt={fullscreenMemory.alt} />
              </div>

              <div className="modal-meta">
                <span className="console-label">{fullscreenMemory.poeticTag}</span>
                <h3>{fullscreenMemory.title}</h3>
                <p className="console-subtitle">{fullscreenMemory.subtitle}</p>
                <p className="console-caption">{fullscreenMemory.caption}</p>

                <div className="modal-nav-row">
                  <button
                    type="button"
                    className="luxury-btn"
                    onClick={() => handleStepMemory(-1)}
                  >
                    ← Previous
                  </button>
                  <button
                    type="button"
                    className="luxury-btn"
                    onClick={() => handleStepMemory(1)}
                  >
                    Next →
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
