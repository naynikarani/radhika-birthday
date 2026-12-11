/**
 * Clean HTML5 Audio soundtrack controller for Radhika's birthday universe.
 * Uses the CC BY 4.0 ambient piano & strings piece "Calmant" by Kevin MacLeod
 * at /audio/calmant.mp3, starting strictly silent until the visitor presses Play.
 */

export const SOUNDTRACK_PATH = '/audio/calmant.mp3';
const PREFS_KEY = 'radhika-audio-prefs-v3';
const DEFAULT_VOLUME = 0.18; // Gentle 18% ambient level

interface StoredAudioPrefs {
  muted: boolean;
  volume: number;
}

function loadPrefs(): StoredAudioPrefs {
  if (typeof window === 'undefined') return { muted: false, volume: DEFAULT_VOLUME };
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredAudioPrefs>;
      return {
        muted: Boolean(parsed.muted),
        volume:
          typeof parsed.volume === 'number' && !Number.isNaN(parsed.volume)
            ? Math.max(0, Math.min(1, parsed.volume))
            : DEFAULT_VOLUME,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return { muted: false, volume: DEFAULT_VOLUME };
}

class SoundtrackPlayer {
  private audio: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private startPromise: Promise<boolean> | null = null;
  private playing = false;
  private muted = false;
  private volume = DEFAULT_VOLUME;
  private fileMissing = false;
  private listeners = new Set<() => void>();

  constructor() {
    const prefs = loadPrefs();
    this.muted = prefs.muted;
    this.volume = prefs.volume;
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  private savePrefs(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ muted: this.muted, volume: this.volume }),
      );
    } catch {
      // Ignore storage errors
    }
  }

  public getState() {
    return {
      isPlaying: this.playing,
      isMuted: this.muted,
      volume: this.volume,
      fileMissing: this.fileMissing,
    };
  }

  private clearFade(): void {
    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  private fadeVolume(targetVol: number, durationMs = 700, onComplete?: () => void): void {
    const audio = this.audio;
    if (!audio) {
      onComplete?.();
      return;
    }
    this.clearFade();

    const startVol = audio.volume;
    const start = performance.now();
    this.fadeTimer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const t = Math.min(1, elapsed / Math.max(1, durationMs));
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (t >= 1) {
        this.clearFade();
        onComplete?.();
      }
    }, 30);
  }

  private async verifyTrackExists(): Promise<boolean> {
    try {
      const res = await fetch(SOUNDTRACK_PATH, { method: 'HEAD' });
      const contentType = res.headers.get('content-type') ?? '';
      return res.ok && (contentType.startsWith('audio/') || contentType.includes('octet-stream'));
    } catch {
      return false;
    }
  }

  public async play(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (this.playing) return true;
    if (this.startPromise) return this.startPromise;

    this.startPromise = (async () => {
      const exists = await this.verifyTrackExists();
      if (!exists) {
        this.fileMissing = true;
        this.playing = false;
        this.notify();
        return false;
      }

      this.fileMissing = false;

      if (!this.audio) {
        const el = new Audio(SOUNDTRACK_PATH);
        el.loop = true;
        el.preload = 'auto';
        el.volume = 0;
        el.muted = this.muted;
        el.addEventListener('error', () => {
          this.fileMissing = true;
          this.playing = false;
          this.notify();
        });
        this.audio = el;
      }

      try {
        this.audio.volume = 0;
        this.audio.muted = this.muted;
        await this.audio.play();
        this.playing = true;
        this.fadeVolume(this.muted ? 0 : this.volume, 1100);
        this.notify();
        return true;
      } catch {
        this.playing = false;
        this.notify();
        return false;
      }
    })().finally(() => {
      this.startPromise = null;
    });

    return this.startPromise;
  }

  public pause(): void {
    if (!this.playing || !this.audio) return;
    this.playing = false;
    this.notify();
    const audio = this.audio;
    this.fadeVolume(0, 450, () => {
      audio.pause();
    });
  }

  public async togglePlay(): Promise<boolean> {
    if (this.playing) {
      this.pause();
      return false;
    }
    return this.play();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.savePrefs();
    if (this.audio) {
      this.audio.muted = muted;
      if (!muted && this.playing) {
        this.fadeVolume(this.volume, 350);
      }
    }
    this.notify();
  }

  public setVolume(value: number): void {
    this.volume = Math.max(0, Math.min(1, value));
    this.savePrefs();
    if (this.audio && !this.muted) {
      this.clearFade();
      this.audio.volume = this.volume;
    }
    this.notify();
  }
}

export const audioEngine = new SoundtrackPlayer();
