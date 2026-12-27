import { afterEach, describe, expect, it, vi } from 'vitest';
import { FacultyEmailMessage } from './emailTemplate';
import {
  buildRawMimeMessage,
  encodeBase64Url,
  encodeMimeHeader,
  GOOGLE_AUTH_SCOPES,
  isValidGoogleClientId,
  sendViaCloudEmailApi,
  sendViaGmailApi,
} from './gmailApi';

function decodeBase64ToUtf8(input: string): string {
  const binary = atob(input.replace(/\r?\n/g, ''));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function decodeBase64UrlToUtf8(input: string): string {
  const padded = input
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(input.length / 4) * 4, '=');
  return decodeBase64ToUtf8(padded);
}

const SAMPLE_MSG: FacultyEmailMessage = {
  to: 'faculty@example.com',
  facultyId: 'f-1',
  facultyName: 'Dr. Jeevaa Katiravan',
  facultyCode: 'IT01',
  subject: 'Velammal Engineering College — Faculty Timetable (IT01)',
  html: '<html><body><h1>தமிழர் மரபு</h1><p>Mon P1: OS</p></body></html>',
  text: 'தமிழர் மரபு\nMon P1: OS',
};

describe('gmailApi utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('encodes UTF-8 strings (including Tamil) to URL-safe unpadded Base64URL', () => {
    const input = 'Hello+World/Test=தமிழ்';
    const encoded = encodeBase64Url(input);
    expect(encoded).not.toContain('+');
    expect(encoded).not.toContain('/');
    expect(encoded).not.toContain('=');
    expect(decodeBase64UrlToUtf8(encoded)).toBe(input);
  });

  it('encodes MIME headers cleanly and strips CR/LF injection', () => {
    expect(encodeMimeHeader('Plain Subject Line')).toBe('Plain Subject Line');
    expect(encodeMimeHeader('Line1\r\nBcc:evil@example.com')).toBe(
      'Line1 Bcc:evil@example.com'
    );

    const unicodeHeader = encodeMimeHeader('VEC — தமிழர் மரபு');
    expect(unicodeHeader.startsWith('=?UTF-8?B?')).toBe(true);
    expect(unicodeHeader.endsWith('?=')).toBe(true);
    const inner = unicodeHeader.slice('=?UTF-8?B?'.length, -2);
    expect(decodeBase64ToUtf8(inner)).toBe('VEC — தமிழர் மரபு');
  });

  it('builds a valid RFC 2822 multipart/alternative MIME message with decoded text and html parts', () => {
    const raw = buildRawMimeMessage(SAMPLE_MSG, 'pgsargunam13579@gmail.com');
    const mime = decodeBase64UrlToUtf8(raw);

    expect(mime).toContain('From: pgsargunam13579@gmail.com');
    expect(mime).toContain('To: faculty@example.com');
    expect(mime).toContain('MIME-Version: 1.0');
    expect(mime).toContain('Content-Type: multipart/alternative; boundary="');
    expect(mime).toContain('Subject: =?UTF-8?B?');

    const boundaryMatch = mime.match(/boundary="([^"]+)"/);
    expect(boundaryMatch).not.toBeNull();
    const parts = mime.split(`--${boundaryMatch![1]}`);
    const textPart = parts.find((p) => p.includes('Content-Type: text/plain'));
    const htmlPart = parts.find((p) => p.includes('Content-Type: text/html'));
    expect(textPart).toBeDefined();
    expect(htmlPart).toBeDefined();

    const textPayload = textPart!.split('\r\n\r\n')[1].trim();
    const htmlPayload = htmlPart!.split('\r\n\r\n')[1].trim();
    expect(decodeBase64ToUtf8(textPayload)).toBe(SAMPLE_MSG.text);
    expect(decodeBase64ToUtf8(htmlPayload)).toBe(SAMPLE_MSG.html);
  });

  it('validates Google OAuth Client ID format', () => {
    expect(isValidGoogleClientId('')).toBe(false);
    expect(isValidGoogleClientId('not-a-client-id')).toBe(false);
    expect(isValidGoogleClientId('.apps.googleusercontent.com')).toBe(false);
    expect(isValidGoogleClientId('abc 123.apps.googleusercontent.com')).toBe(false);
    expect(
      isValidGoogleClientId('1234567890-abcdef.apps.googleusercontent.com')
    ).toBe(true);
  });

  it('uses only non-sensitive Google login scopes (no restricted gmail.send scope)', () => {
    expect(GOOGLE_AUTH_SCOPES).toContain('openid');
    expect(GOOGLE_AUTH_SCOPES).toContain('userinfo.email');
    expect(GOOGLE_AUTH_SCOPES).toContain('userinfo.profile');
    expect(GOOGLE_AUTH_SCOPES).not.toContain('gmail.send');
  });

  it('sendViaCloudEmailApi handles success, partial failure, 401 auth expiry, and 503 unconfigured provider', async () => {
    const okFetch = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          ok: true,
          provider: 'brevo',
          sent: [{ to: SAMPLE_MSG.to, facultyName: SAMPLE_MSG.facultyName, facultyCode: 'IT01' }],
          failed: [{ to: 'bad@example.com', facultyName: 'Bad', facultyCode: 'IT02', error: 'Bounced' }],
        }),
        { status: 200 }
      )
    );
    vi.stubGlobal('fetch', okFetch);
    const okRes = await sendViaCloudEmailApi('token-abc', 'Velammal Engineering College', [SAMPLE_MSG]);
    expect(okRes.authExpired).toBe(false);
    expect(okRes.providerNotConfigured).toBe(false);
    expect(okRes.provider).toBe('brevo');
    expect(okRes.sent).toHaveLength(1);
    expect(okRes.failed).toHaveLength(1);
    expect(okFetch.mock.calls[0][0]).toBe('/api/email/send-cloud');

    // 401 auth expired
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: false, authExpired: true, error: 'Token expired' }), {
          status: 401,
        })
      )
    );
    const expRes = await sendViaCloudEmailApi('expired', 'VEC', [SAMPLE_MSG]);
    expect(expRes.authExpired).toBe(true);
    expect(expRes.error).toContain('Token expired');

    // 503 provider not configured
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ok: false,
            code: 'PROVIDER_NOT_CONFIGURED',
            error: 'Not configured',
          }),
          { status: 503 }
        )
      )
    );
    const uncfgRes = await sendViaCloudEmailApi('valid-token', 'VEC', [SAMPLE_MSG]);
    expect(uncfgRes.providerNotConfigured).toBe(true);
    expect(uncfgRes.authExpired).toBe(false);
  });

  it('sendViaGmailApi handles full success, partial failure, and 401 auth expiration', async () => {
    const secondMsg: FacultyEmailMessage = {
      ...SAMPLE_MSG,
      to: 'second@example.com',
      facultyId: 'f-2',
      facultyCode: 'IT02',
    };

    // 1. Successful batch send
    const okFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'msg-1' }), { status: 200 })
    );
    vi.stubGlobal('fetch', okFetch);
    const progressCalls: Array<[number, number]> = [];
    const okRes = await sendViaGmailApi(
      'token-123',
      'sender@gmail.com',
      [SAMPLE_MSG, secondMsg],
      (done, total) => progressCalls.push([done, total])
    );
    expect(okRes.authExpired).toBe(false);
    expect(okRes.sent).toHaveLength(2);
    expect(okRes.failed).toHaveLength(0);
    expect(progressCalls).toEqual([
      [1, 2],
      [2, 2],
    ]);
    expect(okFetch).toHaveBeenCalledTimes(2);
    expect(okFetch.mock.calls[0][0]).toBe(
      'https://gmail.googleapis.com/gmail/v1/users/me/messages/send'
    );

    // 2. Partial failure
    const partialFetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 'msg-1' }), { status: 200 })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { message: 'Recipient rejected' } }), {
          status: 400,
        })
      );
    vi.stubGlobal('fetch', partialFetch);
    const partialRes = await sendViaGmailApi(
      'token-123',
      'sender@gmail.com',
      [SAMPLE_MSG, secondMsg]
    );
    expect(partialRes.authExpired).toBe(false);
    expect(partialRes.sent).toHaveLength(1);
    expect(partialRes.failed).toHaveLength(1);
    expect(partialRes.failed[0].error).toBe('Recipient rejected');

    // 3. 401 token expiry stops remaining requests
    const unauthFetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: 'Invalid Credentials' } }), {
        status: 401,
      })
    );
    vi.stubGlobal('fetch', unauthFetch);
    const expiredRes = await sendViaGmailApi(
      'expired-token',
      'sender@gmail.com',
      [SAMPLE_MSG, secondMsg]
    );
    expect(expiredRes.authExpired).toBe(true);
    expect(expiredRes.sent).toHaveLength(0);
    expect(expiredRes.failed).toHaveLength(2);
    expect(expiredRes.failed[0].error).toContain('Google session expired');
    expect(unauthFetch).toHaveBeenCalledTimes(1);
  });
});
