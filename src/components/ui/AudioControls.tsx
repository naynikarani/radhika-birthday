import { useEffect, useState } from 'react';
import { audioEngine, SOUNDTRACK_PATH } from '../../utils/audioEngine';

export function AudioControls() {
  const [audioState, setAudioState] = useState(() => audioEngine.getState());

  useEffect(() => {
    return audioEngine.subscribe(() => {
      setAudioState(audioEngine.getState());
    });
  }, []);

  const isAudible = audioState.isPlaying && !audioState.isMuted;

  return (
    <div className="audio-hud" role="region" aria-label="Soundtrack controls">
      <div
        className={`music-bars ${isAudible ? 'is-active' : ''}`}
        aria-hidden="true"
      >
        <span />
        <span />
        <span />
        <span />
      </div>

      <button
        type="button"
        className={`audio-btn ${audioState.isPlaying ? 'is-on' : ''}`}
        onClick={() => void audioEngine.togglePlay()}
        aria-label={audioState.isPlaying ? 'Pause soundtrack' : 'Play soundtrack'}
        title={
          audioState.fileMissing
            ? `Audio file missing at public${SOUNDTRACK_PATH}`
            : audioState.isPlaying
              ? 'Pause music'
              : 'Play music'
        }
      >
        <span>
          {audioState.fileMissing
            ? 'Audio File Needed'
            : audioState.isPlaying
              ? 'Pause'
              : 'Play Music'}
        </span>
      </button>

      {audioState.isPlaying && (
        <>
          <button
            type="button"
            className="audio-icon-btn"
            onClick={() => audioEngine.setMuted(!audioState.isMuted)}
            aria-label={audioState.isMuted ? 'Unmute audio' : 'Mute audio'}
            title={audioState.isMuted ? 'Unmute' : 'Mute'}
          >
            {audioState.isMuted ? '🔇' : '🔊'}
          </button>

          <label className="volume-slider-wrap">
            <span className="sr-only">Volume</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={audioState.isMuted ? 0 : audioState.volume}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (audioState.isMuted && next > 0) {
                  audioEngine.setMuted(false);
                }
                audioEngine.setVolume(next);
              }}
              aria-label="Soundtrack volume"
            />
          </label>
        </>
      )}
    </div>
  );
}
