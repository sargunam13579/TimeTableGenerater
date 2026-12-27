import { AppState } from '../types/timetable';
import { normalizeAppState } from './storage';

export interface CloudLoadResult {
  configured: boolean;
  found: boolean;
  state: AppState | null;
  updatedAt?: string | null;
  authExpired: boolean;
  error?: string;
}

export interface CloudSaveResult {
  configured: boolean;
  saved: boolean;
  updatedAt?: string | null;
  authExpired: boolean;
  error?: string;
}

export function hasMeaningfulState(state: AppState): boolean {
  return Boolean(
    state.settings.collegeName.trim() ||
      state.settings.collegeCode.trim() ||
      state.sections.length > 0 ||
      state.faculty.length > 0 ||
      state.subjects.length > 0 ||
      state.rooms.length > 0 ||
      state.allocations.length > 0 ||
      state.entries.length > 0
  );
}

export async function fetchCloudState(accessToken: string): Promise<CloudLoadResult> {
  try {
    const res = await fetch('/api/state', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      configured?: boolean;
      found?: boolean;
      state?: unknown;
      updatedAt?: string | null;
      authExpired?: boolean;
      error?: string;
    };

    if (res.status === 401 || data.authExpired) {
      return {
        configured: true,
        found: false,
        state: null,
        authExpired: true,
        error: data.error || 'Google session expired. Please continue with Google again.',
      };
    }

    if (!res.ok || !data.ok) {
      return {
        configured: true,
        found: false,
        state: null,
        authExpired: false,
        error: data.error || `Cloud sync load failed (HTTP ${res.status}).`,
      };
    }

    return {
      configured: Boolean(data.configured),
      found: Boolean(data.found),
      state: data.found ? normalizeAppState(data.state) : null,
      updatedAt: data.updatedAt ?? null,
      authExpired: false,
    };
  } catch (err) {
    return {
      configured: true,
      found: false,
      state: null,
      authExpired: false,
      error: err instanceof Error ? err.message : 'Unable to reach cloud sync server.',
    };
  }
}

export async function saveCloudState(
  accessToken: string,
  state: AppState
): Promise<CloudSaveResult> {
  try {
    const res = await fetch('/api/state', {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ state }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      configured?: boolean;
      saved?: boolean;
      updatedAt?: string | null;
      authExpired?: boolean;
      error?: string;
    };

    if (res.status === 401 || data.authExpired) {
      return {
        configured: true,
        saved: false,
        authExpired: true,
        error: data.error || 'Google session expired. Please continue with Google again.',
      };
    }

    if (!res.ok || !data.ok) {
      return {
        configured: true,
        saved: false,
        authExpired: false,
        error: data.error || `Cloud sync save failed (HTTP ${res.status}).`,
      };
    }

    return {
      configured: Boolean(data.configured),
      saved: Boolean(data.saved),
      updatedAt: data.updatedAt ?? null,
      authExpired: false,
    };
  } catch (err) {
    return {
      configured: true,
      saved: false,
      authExpired: false,
      error: err instanceof Error ? err.message : 'Unable to reach cloud sync server.',
    };
  }
}
