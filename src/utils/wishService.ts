import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface WishEntry {
  id: string;
  name: string;
  message: string;
  createdAt: string;
}

const RATE_LIMIT_MS = 12_000;
let lastSubmitTimestamp = 0;

function sanitizeInput(raw: string): string {
  // Strip control characters and collapse whitespace; React escapes text nodes safely
  return Array.from(raw)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      return code < 32 || code === 127 ? ' ' : ch;
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

function hasExcessiveLinks(text: string): boolean {
  const matches = text.match(/https?:\/\/|www\./gi);
  return (matches?.length ?? 0) > 1;
}

export function validateWishInput(
  rawName: string,
  rawMessage: string,
  honeypot = '',
): { ok: true; name: string; message: string } | { ok: false; error: string } {
  if (honeypot.trim().length > 0) {
    return { ok: false, error: 'Unable to submit this note right now.' };
  }

  const name = sanitizeInput(rawName);
  const message = sanitizeInput(rawMessage);

  if (name.length < 2 || name.length > 48) {
    return { ok: false, error: 'Please enter a name between 2 and 48 characters.' };
  }
  if (message.length < 4 || message.length > 280) {
    return { ok: false, error: 'Please write a birthday wish between 4 and 280 characters.' };
  }
  if (hasExcessiveLinks(name) || hasExcessiveLinks(message)) {
    return { ok: false, error: 'Please share a personal birthday wish without multiple links.' };
  }

  const elapsed = Date.now() - lastSubmitTimestamp;
  if (lastSubmitTimestamp > 0 && elapsed < RATE_LIMIT_MS) {
    const secs = Math.ceil((RATE_LIMIT_MS - elapsed) / 1000);
    return {
      ok: false,
      error: `Please wait ${secs} second${secs === 1 ? '' : 's'} before sending another wish.`,
    };
  }

  return { ok: true, name, message };
}

function mapWishRow(row: { id: string; name: string; message: string; created_at: string }): WishEntry {
  return {
    id: row.id,
    name: row.name,
    message: row.message,
    createdAt: row.created_at,
  };
}

export function formatWishDate(isoString: string): string {
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return 'Just now';
  return parsed.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export async function fetchWishes(): Promise<WishEntry[]> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Shared guestbook database is not configured yet (missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY).',
    );
  }

  const { data, error } = await supabase
    .from('wishes')
    .select('id, name, message, created_at')
    .eq('approved', true)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    throw new Error(error.message || 'Could not load wishes from the shared guestbook.');
  }

  return (data ?? []).map(mapWishRow);
}

export async function submitWish(rawName: string, rawMessage: string, honeypot = ''): Promise<WishEntry> {
  const validation = validateWishInput(rawName, rawMessage, honeypot);
  if (!validation.ok) {
    throw new Error(validation.error);
  }

  if (!isSupabaseConfigured || !supabase) {
    throw new Error(
      'Shared guestbook database is not configured yet. Please configure Supabase environment variables.',
    );
  }

  const { data, error } = await supabase
    .from('wishes')
    .insert({
      name: validation.name,
      message: validation.message,
    })
    .select('id, name, message, created_at')
    .single();

  if (error || !data) {
    throw new Error(
      error?.message || 'Unable to save your birthday wish right now. Please try again.',
    );
  }

  lastSubmitTimestamp = Date.now();
  return mapWishRow(data);
}

export function subscribeToWishes(onNewWish: (wish: WishEntry) => void): () => void {
  const client = supabase;
  if (!isSupabaseConfigured || !client) {
    return () => {};
  }

  const channel = client
    .channel('public-wishes-feed')
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'wishes',
      },
      (payload) => {
        const record = payload.new as {
          id?: string;
          name?: string;
          message?: string;
          approved?: boolean;
          created_at?: string;
        };
        if (record.id && record.name && record.message && record.approved !== false) {
          onNewWish({
            id: record.id,
            name: record.name,
            message: record.message,
            createdAt: record.created_at ?? new Date().toISOString(),
          });
        }
      },
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
