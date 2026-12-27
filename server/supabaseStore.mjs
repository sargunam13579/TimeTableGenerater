const TABLE_NAME = 'college_timetables';

export function detectSupabaseConfig(env = process.env) {
  const rawUrl = (env.SUPABASE_URL || '').trim();
  const serviceRoleKey = (
    env.SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
  ).trim();

  if (!rawUrl || !serviceRoleKey) {
    return { configured: false };
  }

  let normalizedUrl = rawUrl.replace(/\/+$/, '');
  if (!rawUrl.includes('supabase.com/dashboard')) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        normalizedUrl = parsed.origin;
      }
    } catch {
      // Leave normalizedUrl as-is so assertValidSupabaseConfig reports a clear error
    }
  }

  return {
    configured: true,
    url: normalizedUrl,
    serviceRoleKey,
  };
}

function isLegacyJwtKey(key) {
  return typeof key === 'string' && key.startsWith('eyJ') && key.split('.').length === 3;
}

function buildHeaders(serviceRoleKey, extra = {}) {
  return {
    apikey: serviceRoleKey,
    // New Supabase sb_secret_* keys are non-JWTs and fail if sent in Authorization: Bearer
    ...(isLegacyJwtKey(serviceRoleKey)
      ? { Authorization: `Bearer ${serviceRoleKey}` }
      : {}),
    ...extra,
  };
}

function assertValidSupabaseConfig(config) {
  const url = config?.url || '';
  if (
    (!url.startsWith('http://') && !url.startsWith('https://')) ||
    url.includes('supabase.com/dashboard')
  ) {
    throw new Error(
      'Invalid SUPABASE_URL. Copy the Project URL from Project Settings → Data API (it looks like https://<project-ref>.supabase.co).'
    );
  }
  if (typeof config?.serviceRoleKey === 'string' && config.serviceRoleKey.startsWith('sb_publishable_')) {
    throw new Error(
      'You pasted the Publishable key (sb_publishable_...). Replace SUPABASE_SERVICE_ROLE_KEY with the Secret key (sb_secret_...) from Project Settings → API Keys.'
    );
  }
}

function classifyKeyType(key) {
  if (typeof key !== 'string') return 'other';
  if (key.startsWith('sb_secret_')) return 'sb_secret';
  if (isLegacyJwtKey(key)) return 'jwt';
  return 'other';
}

async function parseSupabaseError(res, fallbackMessage, keyHint = 'other') {
  let rawText = '';
  try {
    rawText = await res.text();
    if (rawText) {
      const trimmed = rawText.trim().toLowerCase();
      if (trimmed.startsWith('<!doctype') || trimmed.startsWith('<html')) {
        return 'Supabase returned HTML instead of JSON — verify SUPABASE_URL is https://<project-ref>.supabase.co.';
      }
      const parsed = JSON.parse(rawText);
      const code = parsed?.code || '';
      const message = parsed?.message || parsed?.error || '';
      const hint = parsed?.hint ? ` (${parsed.hint})` : '';
      if (code === '42P01' || code === 'PGRST205') {
        return 'Supabase table "college_timetables" is missing. Run supabase/schema.sql in Supabase SQL Editor.';
      }
      if (res.status === 401 || res.status === 403) {
        const detail = message ? `: ${message}${hint}` : '';
        return `Invalid SUPABASE_SERVICE_ROLE_KEY (HTTP ${res.status}, keyType=${keyHint})${detail}. Check Project Settings → API Keys in Supabase.`;
      }
      if (message) return `${message}${hint}`;
    }
  } catch {
    // Fall back below
  }
  if (res.status === 401 || res.status === 403) {
    return `Invalid SUPABASE_SERVICE_ROLE_KEY (HTTP ${res.status}, keyType=${keyHint}). Check Project Settings → API Keys in Supabase.`;
  }
  return rawText ? `${fallbackMessage}: ${rawText}` : `${fallbackMessage} (HTTP ${res.status})`;
}

export async function loadUserTimetableState(config, userEmail, fetchImpl = fetch) {
  assertValidSupabaseConfig(config);
  const email = (userEmail || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Missing user email for cloud load.');
  }

  const url = `${config.url}/rest/v1/${TABLE_NAME}?user_email=eq.${encodeURIComponent(
    email
  )}&select=state_json,updated_at&limit=1`;

  const res = await fetchImpl(url, {
    method: 'GET',
    headers: buildHeaders(config.serviceRoleKey, {
      Accept: 'application/json',
    }),
  });

  if (!res.ok) {
    throw new Error(
      await parseSupabaseError(
        res,
        'Failed to load cloud timetable state',
        classifyKeyType(config.serviceRoleKey)
      )
    );
  }

  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) {
    return { found: false, state: null, updatedAt: null };
  }

  return {
    found: true,
    state: rows[0].state_json ?? null,
    updatedAt: rows[0].updated_at ?? null,
  };
}

export async function saveUserTimetableState(
  config,
  userEmail,
  userName,
  state,
  fetchImpl = fetch
) {
  assertValidSupabaseConfig(config);
  const email = (userEmail || '').trim().toLowerCase();
  if (!email) {
    throw new Error('Missing user email for cloud save.');
  }

  const nowIso = new Date().toISOString();
  const collegeName =
    typeof state?.settings?.collegeName === 'string'
      ? state.settings.collegeName.trim()
      : '';

  const url = `${config.url}/rest/v1/${TABLE_NAME}?on_conflict=user_email`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: buildHeaders(config.serviceRoleKey, {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Prefer: 'resolution=merge-duplicates,return=representation',
    }),
    body: JSON.stringify({
      user_email: email,
      user_name: typeof userName === 'string' ? userName.trim() : '',
      college_name: collegeName,
      state_json: state,
      updated_at: nowIso,
    }),
  });

  if (!res.ok) {
    throw new Error(
      await parseSupabaseError(
        res,
        'Failed to save cloud timetable state',
        classifyKeyType(config.serviceRoleKey)
      )
    );
  }

  let updatedAt = nowIso;
  try {
    const rows = await res.json();
    if (Array.isArray(rows) && rows[0]?.updated_at) {
      updatedAt = rows[0].updated_at;
    }
  } catch {
    // Keep nowIso fallback
  }

  return { ok: true, updatedAt };
}
