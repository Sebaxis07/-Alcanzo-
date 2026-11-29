import type {
  ActiveSession,
  AvatarId,
  UserAccount,
} from '../types/gamification';
import { loadProgress, saveProgress } from './gamification';

const ACCOUNTS_KEY = 'micro_accounts_v1';
const SESSION_KEY = 'micro_active_session_v1';
export const GUEST_OWNER_ID = 'guest';

async function hashPassword(password: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(`ruta-sede-v1:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback determinista para entornos de test sin crypto.subtle
  let h = 2166136261;
  const text = `ruta-sede-v1:${password}`;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `fnv-${(h >>> 0).toString(16)}`;
}

function loadAccounts(): UserAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserAccount[]) : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: UserAccount[]): void {
  try {
    window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  } catch {
    // ignore
  }
}

export function getActiveSession(): ActiveSession | null {
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveSession>;
    if (!parsed.userId || !parsed.name || !parsed.email || !parsed.avatar) {
      return null;
    }
    return {
      userId: parsed.userId,
      name: parsed.name,
      email: parsed.email,
      avatar: parsed.avatar,
    };
  } catch {
    return null;
  }
}

function setActiveSession(session: ActiveSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(SESSION_KEY);
    } else {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

export async function registerAccount(params: {
  name: string;
  email: string;
  password: string;
  avatar: AvatarId;
}): Promise<{ ok: true; session: ActiveSession } | { ok: false; error: string }> {
  const name = params.name.trim();
  const email = params.email.trim().toLowerCase();
  const password = params.password;

  if (name.length < 2) {
    return { ok: false, error: 'Escribe un nombre o apodo de al menos 2 letras.' };
  }
  if (!email.includes('@') || email.length < 5) {
    return { ok: false, error: 'Ingresa un correo válido.' };
  }
  if (password.length < 4) {
    return { ok: false, error: 'La contraseña debe tener al menos 4 caracteres.' };
  }

  const accounts = loadAccounts();
  if (accounts.some((a) => a.email === email)) {
    return { ok: false, error: 'Ya existe una cuenta registrada con ese correo.' };
  }

  const passwordHash = await hashPassword(password);
  const newAccount: UserAccount = {
    id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name,
    email,
    passwordHash,
    avatar: params.avatar,
    createdAt: new Date().toISOString(),
  };

  saveAccounts([...accounts, newAccount]);

  // Migrar progreso de invitado si ya había acumulado XP o viajes
  const guestProgress = loadProgress(GUEST_OWNER_ID);
  if (guestProgress.xp > 0 || guestProgress.totalTrips > 0) {
    saveProgress(newAccount.id, guestProgress);
  }

  const session: ActiveSession = {
    userId: newAccount.id,
    name: newAccount.name,
    email: newAccount.email,
    avatar: newAccount.avatar,
  };
  setActiveSession(session);
  return { ok: true, session };
}

export async function loginAccount(params: {
  email: string;
  password: string;
}): Promise<{ ok: true; session: ActiveSession } | { ok: false; error: string }> {
  const email = params.email.trim().toLowerCase();
  const accounts = loadAccounts();
  const found = accounts.find((a) => a.email === email);

  if (!found) {
    return { ok: false, error: 'No encontramos una cuenta con ese correo.' };
  }

  const hash = await hashPassword(params.password);
  if (hash !== found.passwordHash) {
    return { ok: false, error: 'Contraseña incorrecta.' };
  }

  const session: ActiveSession = {
    userId: found.id,
    name: found.name,
    email: found.email,
    avatar: found.avatar,
  };
  setActiveSession(session);
  return { ok: true, session };
}

export function listLocalAccounts(): Array<{
  id: string;
  name: string;
  avatar: AvatarId;
}> {
  return loadAccounts().map((a) => ({
    id: a.id,
    name: a.name,
    avatar: a.avatar,
  }));
}

export function logoutAccount(): void {
  setActiveSession(null);
}

export function updateAccountProfile(params: {
  userId: string;
  name: string;
  avatar: AvatarId;
}): ActiveSession | null {
  const accounts = loadAccounts();
  const idx = accounts.findIndex((a) => a.id === params.userId);
  if (idx === -1) return null;

  const updated: UserAccount = {
    ...accounts[idx],
    name: params.name.trim() || accounts[idx].name,
    avatar: params.avatar,
  };
  accounts[idx] = updated;
  saveAccounts(accounts);

  const session: ActiveSession = {
    userId: updated.id,
    name: updated.name,
    email: updated.email,
    avatar: updated.avatar,
  };
  setActiveSession(session);
  return session;
}
