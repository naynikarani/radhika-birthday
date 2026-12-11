import { AnimatePresence, motion } from 'framer-motion';

interface LoadingScreenProps {
  visible: boolean;
  progress: number;
}

export function LoadingScreen({ visible, progress }: LoadingScreenProps) {
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="loading-screen"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] } }}
          aria-live="polite"
          aria-label="Loading Radhika's dream universe"
        >
          <div className="loading-core">
            <span className="loading-crest">♡</span>
            <p className="loading-title">Radhika</p>
            <p className="loading-subtitle">Gathering pink clouds &amp; stardust…</p>

            <div className="loading-track">
              <div
                className="loading-fill"
                style={{ width: `${Math.max(8, Math.min(100, progress))}%` }}
              />
            </div>
            <span className="loading-pct">{Math.round(progress)}%</span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
