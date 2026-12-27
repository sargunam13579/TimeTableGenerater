import { FacultyEmailMessage } from './emailTemplate';

export const GOOGLE_CLIENT_ID_STORAGE_KEY = 'campusgrid_google_client_id_v1';

// Non-sensitive login scopes ONLY (no restricted gmail.send scope => zero CASA audit,
// works publicly for all colleges once published in Google Cloud Console).
export const GOOGLE_AUTH_SCOPES = [
  'openid',
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/userinfo.profile',
].join(' ');

export const GMAIL_OAUTH_SCOPES = GOOGLE_AUTH_SCOPES;

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

export interface GoogleAuthSession {
  accessToken: string;
  expiresAt: number;
  email: string;
  name: string;
  picture?: string;
}

export interface GmailSendItemResult {
  to: string;
  facultyName: string;
  facultyCode: string;
  error?: string;
}

export interface GmailBatchSendResult {
  sent: GmailSendItemResult[];
  failed: GmailSendItemResult[];
  authExpired: boolean;
}

export type CloudEmailProvider = 'brevo' | 'resend' | 'smtp' | null;

export interface CloudEmailServerHealth {
  online: boolean;
  cloudEmailConfigured: boolean;
  provider: CloudEmailProvider;
  senderEmail?: string | null;
}

export interface CloudEmailSendResult {
  sent: GmailSendItemResult[];
  failed: GmailSendItemResult[];
  authExpired: boolean;
  providerNotConfigured: boolean;
  provider?: CloudEmailProvider;
  error?: string;
}

function stripHeaderLineBreaks(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  return bytesToBase64(bytes);
}

function wrapBase64Lines(base64: string, lineLength = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < base64.length; i += lineLength) {
    lines.push(base64.slice(i, i + lineLength));
  }
  return lines.join('\r\n');
}

export function getEnvGoogleClientId(): string {
  try {
    const val = import.meta.env?.VITE_GOOGLE_CLIENT_ID;
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function loadGoogleClientId(): string {
  const envId = getEnvGoogleClientId();
  if (envId) return envId;
  try {
    return (localStorage.getItem(GOOGLE_CLIENT_ID_STORAGE_KEY) ?? '').trim();
  } catch {
    return '';
  }
}

export function saveGoogleClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (trimmed) {
      localStorage.setItem(GOOGLE_CLIENT_ID_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(GOOGLE_CLIENT_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function isValidGoogleClientId(clientId: string): boolean {
  const trimmed = clientId.trim();
  return (
    trimmed.length > '.apps.googleusercontent.com'.length &&
    trimmed.endsWith('.apps.googleusercontent.com') &&
    !/\s/.test(trimmed)
  );
}

export function isGoogleSessionValid(session: GoogleAuthSession | null): boolean {
  return Boolean(
    session &&
      session.accessToken &&
      session.email &&
      session.expiresAt > Date.now() + 30_000
  );
}

export function encodeBase64Url(input: string): string {
  return utf8ToBase64(input)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function encodeMimeHeader(value: string): string {
  const clean = stripHeaderLineBreaks(value);
  if (/^[\x20-\x7E]*$/.test(clean)) {
    return clean;
  }
  return `=?UTF-8?B?${utf8ToBase64(clean)}?=`;
}

export function buildRawMimeMessage(
  message: FacultyEmailMessage,
  fromEmail?: string
): string {
  const boundary = `campusgrid_alt_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 10)}`;

  const headers: string[] = [];
  if (fromEmail && stripHeaderLineBreaks(fromEmail)) {
    headers.push(`From: ${stripHeaderLineBreaks(fromEmail)}`);
  }
  headers.push(`To: ${stripHeaderLineBreaks(message.to)}`);
  headers.push(`Subject: ${encodeMimeHeader(message.subject)}`);
  headers.push('MIME-Version: 1.0');
  headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);

  const textBody = wrapBase64Lines(utf8ToBase64(message.text));
  const htmlBody = wrapBase64Lines(utf8ToBase64(message.html));

  const mime = [
    ...headers,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    textBody,
    '',
    `--${boundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    htmlBody,
    '',
    `--${boundary}--`,
  ].join('\r\n');

  return encodeBase64Url(mime);
}

export function loadGoogleIdentityScript(timeoutMs = 10_000): Promise<void> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Google login is only available in a browser.'));
  }

  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (err) reject(err);
      else resolve();
    };

    const timer = window.setTimeout(() => {
      finish(
        new Error(
          'Google login script took too long to load. Check your internet connection or ad blocker.'
        )
      );
    }, timeoutMs);

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GIS_SCRIPT_SRC}"]`
    );

    const handleLoad = () => {
      if (window.google?.accounts?.oauth2) {
        finish();
      } else {
        finish(
          new Error('Google Identity Services loaded without OAuth2 support.')
        );
      }
    };

    const handleError = () => {
      finish(
        new Error(
          'Failed to load Google login script. Check your internet connection or allow accounts.google.com.'
        )
      );
    };

    if (existing) {
      if (window.google?.accounts?.oauth2) {
        finish();
        return;
      }
      existing.addEventListener('load', handleLoad, { once: true });
      existing.addEventListener('error', handleError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.addEventListener('load', handleLoad, { once: true });
    script.addEventListener('error', handleError, { once: true });
    document.head.appendChild(script);
  });
}

export async function fetchGoogleUserProfile(accessToken: string): Promise<{
  email: string;
  name: string;
  picture?: string;
}> {
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    throw new Error(`Could not fetch Google account profile (HTTP ${res.status}).`);
  }

  const data = (await res.json()) as {
    email?: string;
    name?: string;
    picture?: string;
  };

  if (!data.email) {
    throw new Error('Google account did not return an email address.');
  }

  return {
    email: data.email,
    name: data.name?.trim() || data.email,
    picture: data.picture,
  };
}

export async function signInWithGoogle(
  clientId: string,
  options?: { prompt?: '' | 'consent' | 'select_account' }
): Promise<GoogleAuthSession> {
  const trimmedClientId = clientId.trim();
  if (!isValidGoogleClientId(trimmedClientId)) {
    throw new Error(
      'Enter a valid Google OAuth Client ID ending with .apps.googleusercontent.com'
    );
  }

  await loadGoogleIdentityScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google login is not available in this browser.');
  }

  const tokenResponse = await new Promise<GoogleOAuthTokenResponse>(
    (resolve, reject) => {
      const tokenClient = oauth2.initTokenClient({
        client_id: trimmedClientId,
        scope: GOOGLE_AUTH_SCOPES,
        prompt: options?.prompt ?? 'select_account',
        callback: (response) => {
          if (response.error) {
            const detail = response.error_description
              ? `: ${response.error_description}`
              : '';
            reject(new Error(`Google login failed (${response.error})${detail}`));
            return;
          }
          if (!response.access_token) {
            reject(new Error('Google login did not return an access token.'));
            return;
          }
          resolve(response);
        },
        error_callback: (err) => {
          if (err?.type === 'popup_closed') {
            reject(
              new Error(
                'Google login popup was closed before completing login. Open http://localhost:5173 in regular Chrome or Edge (built-in preview tabs block Google popups) and verify http://localhost:5173 is in Authorized JavaScript origins.'
              )
            );
            return;
          }
          if (err?.type === 'popup_failed_to_open') {
            reject(
              new Error('Google login popup was blocked. Please allow popups for this site.')
            );
            return;
          }
          reject(
            new Error(err?.message || 'Google login could not be completed.')
          );
        },
      });

      tokenClient.requestAccessToken({
        prompt: options?.prompt ?? 'select_account',
      });
    }
  );

  const accessToken = tokenResponse.access_token!;
  const expiresInSec = Number(tokenResponse.expires_in) || 3500;
  const profile = await fetchGoogleUserProfile(accessToken);

  return {
    accessToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    email: profile.email,
    name: profile.name,
    picture: profile.picture,
  };
}

export async function signOutGoogle(accessToken?: string): Promise<void> {
  if (!accessToken) return;
  const revoke = window.google?.accounts?.oauth2?.revoke;
  if (!revoke) return;
  await new Promise<void>((resolve) => {
    try {
      revoke(accessToken, () => resolve());
    } catch {
      resolve();
    }
  });
}

export async function fetchEmailServerHealth(): Promise<CloudEmailServerHealth> {
  try {
    const res = await fetch('/api/email/health');
    if (!res.ok) {
      return { online: false, cloudEmailConfigured: false, provider: null };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      cloudEmailConfigured?: boolean;
      provider?: CloudEmailProvider;
      senderEmail?: string | null;
    };
    if (!data?.ok) {
      return { online: false, cloudEmailConfigured: false, provider: null };
    }
    return {
      online: true,
      cloudEmailConfigured: Boolean(data.cloudEmailConfigured),
      provider: data.provider ?? null,
      senderEmail: data.senderEmail ?? null,
    };
  } catch {
    return { online: false, cloudEmailConfigured: false, provider: null };
  }
}

export async function sendViaCloudEmailApi(
  accessToken: string,
  collegeName: string,
  messages: FacultyEmailMessage[]
): Promise<CloudEmailSendResult> {
  try {
    const res = await fetch('/api/email/send-cloud', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        collegeName,
        messages,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      authExpired?: boolean;
      code?: string;
      provider?: CloudEmailProvider;
      sent?: GmailSendItemResult[];
      failed?: GmailSendItemResult[];
      error?: string;
    };

    if (res.status === 401 || data.authExpired) {
      return {
        sent: [],
        failed: [],
        authExpired: true,
        providerNotConfigured: false,
        error: data.error || 'Google session expired. Please continue with Google again.',
      };
    }

    if (res.status === 503 || data.code === 'PROVIDER_NOT_CONFIGURED') {
      return {
        sent: [],
        failed: [],
        authExpired: false,
        providerNotConfigured: true,
        error:
          data.error ||
          'Cloud email provider is not configured on the server yet.',
      };
    }

    if (!res.ok || !data.ok) {
      return {
        sent: Array.isArray(data.sent) ? data.sent : [],
        failed: Array.isArray(data.failed) ? data.failed : [],
        authExpired: false,
        providerNotConfigured: false,
        error: data.error || `Failed to send emails (HTTP ${res.status}).`,
      };
    }

    return {
      sent: Array.isArray(data.sent) ? data.sent : [],
      failed: Array.isArray(data.failed) ? data.failed : [],
      authExpired: false,
      providerNotConfigured: false,
      provider: data.provider ?? null,
    };
  } catch (err) {
    return {
      sent: [],
      failed: [],
      authExpired: false,
      providerNotConfigured: false,
      error:
        err instanceof Error
          ? err.message
          : 'Could not reach server. Make sure npm run email-server is running.',
    };
  }
}

export async function sendViaGmailApi(
  accessToken: string,
  fromEmail: string,
  messages: FacultyEmailMessage[],
  onProgress?: (done: number, total: number) => void
): Promise<GmailBatchSendResult> {
  const sent: GmailSendItemResult[] = [];
  const failed: GmailSendItemResult[] = [];
  let authExpired = false;

  const total = messages.length;
  for (let i = 0; i < total; i++) {
    const message = messages[i];
    try {
      const raw = buildRawMimeMessage(message, fromEmail);
      const res = await fetch(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ raw }),
        }
      );

      if (res.status === 401) {
        authExpired = true;
        failed.push({
          to: message.to,
          facultyName: message.facultyName,
          facultyCode: message.facultyCode,
          error: 'Google session expired. Please continue with Google again.',
        });
        for (let j = i + 1; j < total; j++) {
          const rest = messages[j];
          failed.push({
            to: rest.to,
            facultyName: rest.facultyName,
            facultyCode: rest.facultyCode,
            error: 'Skipped because Google session expired.',
          });
        }
        onProgress?.(total, total);
        break;
      }

      if (!res.ok) {
        let errorMsg = `Gmail API error (HTTP ${res.status})`;
        try {
          const data = (await res.json()) as { error?: { message?: string } };
          if (data?.error?.message) {
            errorMsg = data.error.message;
          }
        } catch {
          // Keep default errorMsg
        }
        failed.push({
          to: message.to,
          facultyName: message.facultyName,
          facultyCode: message.facultyCode,
          error: errorMsg,
        });
      } else {
        sent.push({
          to: message.to,
          facultyName: message.facultyName,
          facultyCode: message.facultyCode,
        });
      }
    } catch (err) {
      failed.push({
        to: message.to,
        facultyName: message.facultyName,
        facultyCode: message.facultyCode,
        error: err instanceof Error ? err.message : 'Network error sending email.',
      });
    }

    onProgress?.(i + 1, total);
  }

  return { sent, failed, authExpired };
}
