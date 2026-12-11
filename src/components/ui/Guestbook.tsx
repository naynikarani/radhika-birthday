import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { isSupabaseConfigured } from '../../lib/supabase';
import {
  fetchWishes,
  formatWishDate,
  submitWish,
  subscribeToWishes,
  type WishEntry,
} from '../../utils/wishService';

interface GuestbookProps {
  onWishAdded?: () => void;
}

export function Guestbook({ onWishAdded }: GuestbookProps) {
  const [entries, setEntries] = useState<WishEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [wish, setWish] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadWishes = useCallback(async (silent = false) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const rows = await fetchWishes();
      setEntries(rows);
      setLoadError(null);
    } catch (err) {
      if (!silent) {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load shared wishes right now.',
        );
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;

    void fetchWishes()
      .then((rows) => {
        if (!active) return;
        setEntries(rows);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Unable to load shared wishes right now.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsubscribe = subscribeToWishes((incoming) => {
      setEntries((prev) => {
        if (prev.some((item) => item.id === incoming.id)) return prev;
        return [incoming, ...prev];
      });
    });

    // Fallback refresh in case a visitor's network blocks WebSockets
    const pollId = window.setInterval(() => {
      if (isSupabaseConfigured) {
        void loadWishes(true);
      }
    }, 10_000);

    return () => {
      active = false;
      unsubscribe();
      window.clearInterval(pollId);
    };
  }, [loadWishes]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);

    try {
      const saved = await submitWish(name, wish, honeypot);
      setEntries((prev) => {
        if (prev.some((item) => item.id === saved.id)) return prev;
        return [saved, ...prev];
      });
      setName('');
      setWish('');
      setLoadError(null);
      setStatusMsg('Tucked softly into Radhika’s sky ♡');
      onWishAdded?.();

      window.setTimeout(() => setStatusMsg(null), 4000);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not save your wish. Please check your connection and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="guestbook-realm" className="guestbook-realm">
      <div className="realm-header">
        <span className="realm-eyebrow">Floating Notes</span>
        <h2 className="realm-title">Leave a Birthday Wish ♡</h2>
        <p className="realm-subtitle">
          Write a sweet note for Radhika—every wish is shared across all skies in real time.
        </p>
      </div>

      <div className="guestbook-layout">
        <form className="guestbook-card-form" onSubmit={handleSubmit} noValidate>
          <div className="form-group">
            <label htmlFor="guest-name">Your Name</label>
            <input
              id="guest-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Write your name..."
              maxLength={48}
              disabled={submitting}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="guest-wish">Your Birthday Note</label>
            <textarea
              id="guest-wish"
              rows={4}
              value={wish}
              onChange={(e) => {
                setWish(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Write something warm, sweet, or joyful for Radhika..."
              maxLength={280}
              disabled={submitting}
              required
            />
          </div>

          {/* Invisible anti-spam honeypot */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="guest-website">Leave empty</label>
            <input
              id="guest-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          {errorMsg && (
            <p className="form-error" role="alert">
              {errorMsg}
            </p>
          )}
          {statusMsg && (
            <p className="form-success" role="status">
              {statusMsg}
            </p>
          )}

          <button
            type="submit"
            className="luxury-btn luxury-btn-gold"
            disabled={submitting}
          >
            {submitting ? 'Sending Into the Sky…' : 'Float Wish Into the Sky ♡'}
          </button>
        </form>

        <div className="guestbook-entries" aria-live="polite">
          {loading ? (
            <div className="guestbook-empty">
              <p>Gathering wishes from the stars…</p>
            </div>
          ) : loadError ? (
            <div className="guestbook-empty">
              <p className="form-error" role="alert">
                {loadError}
              </p>
              <button
                type="button"
                className="luxury-btn"
                style={{ marginTop: '12px' }}
                onClick={() => void loadWishes(false)}
              >
                Try Again
              </button>
            </div>
          ) : entries.length === 0 ? (
            <div className="guestbook-empty">
              <p>No notes have floated up yet—leave the very first wish for Radhika ♡</p>
            </div>
          ) : (
            entries.map((entry) => (
              <article key={entry.id} className="guestbook-entry-card">
                <p className="entry-wish">“{entry.message}”</p>
                <div className="entry-footer">
                  <span className="entry-author">— {entry.name}</span>
                  <span className="entry-date">{formatWishDate(entry.createdAt)}</span>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
