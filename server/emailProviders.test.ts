import { describe, expect, it, vi } from 'vitest';
import {
  buildSenderDisplayName,
  detectEmailProvider,
  parseEnvContent,
  sendMessageWithProvider,
  verifyGoogleAccessToken,
} from './emailProviders.mjs';

describe('emailProviders helpers', () => {
  it('parses .env content cleanly including quotes and comments', () => {
    const parsed = parseEnvContent(`
      # comment line
      VITE_GOOGLE_CLIENT_ID="abc.apps.googleusercontent.com"
      EMAIL_FROM='noreply@timetablegenerater.in'
      EMPTY_VAL=
      BREVO_API_KEY=xkeysib-123
    `);

    expect(parsed).toEqual({
      VITE_GOOGLE_CLIENT_ID: 'abc.apps.googleusercontent.com',
      EMAIL_FROM: 'noreply@timetablegenerater.in',
      EMPTY_VAL: '',
      BREVO_API_KEY: 'xkeysib-123',
    });
  });

  it('detects email providers in priority order: brevo > resend > smtp > null', () => {
    expect(detectEmailProvider({}).provider).toBeNull();

    expect(
      detectEmailProvider({
        SMTP_USER: 'a@gmail.com',
        SMTP_PASS: 'secret',
      }).provider
    ).toBe('smtp');

    expect(
      detectEmailProvider({
        RESEND_API_KEY: 're_123',
        EMAIL_FROM: 'noreply@example.com',
        SMTP_USER: 'a@gmail.com',
        SMTP_PASS: 'secret',
      }).provider
    ).toBe('resend');

    expect(
      detectEmailProvider({
        BREVO_API_KEY: 'xkeysib-123',
        RESEND_API_KEY: 're_123',
        EMAIL_FROM: 'noreply@example.com',
        SMTP_USER: 'a@gmail.com',
        SMTP_PASS: 'secret',
      }).provider
    ).toBe('brevo');
  });

  it('builds clean sender display names', () => {
    expect(buildSenderDisplayName('Velammal Engineering College')).toBe(
      'Velammal Engineering College via TimeTableGenerater'
    );
    expect(buildSenderDisplayName('', 'TimeTableGenerater')).toBe(
      'TimeTableGenerater'
    );
  });

  it('verifies Google access tokens and maps 401/200 responses', async () => {
    const missing = await verifyGoogleAccessToken('');
    expect(missing.ok).toBe(false);
    expect(missing.status).toBe(401);

    const okFetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ email: 'admin@college.edu', name: 'Admin' }), {
        status: 200,
      })
    );
    const okRes = await verifyGoogleAccessToken('valid-token', okFetch);
    expect(okRes).toEqual({ ok: true, email: 'admin@college.edu', name: 'Admin' });

    const badFetch = vi.fn().mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }));
    const badRes = await verifyGoogleAccessToken('expired-token', badFetch);
    expect(badRes.ok).toBe(false);
    expect(badRes.status).toBe(401);
  });

  it('sends messages via Brevo and Resend APIs with Reply-To header', async () => {
    const msg = {
      to: 'faculty@college.edu',
      subject: 'Timetable',
      html: '<p>Hello</p>',
      text: 'Hello',
    };

    const pdfAttachment = {
      filename: 'IT01-Timetable.pdf',
      base64: 'JVBERi0xLjQK',
      buffer: Buffer.from('%PDF-1.4\n'),
    };

    const brevoFetch = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 201 }));
    await sendMessageWithProvider(
      { provider: 'brevo', apiKey: 'b-key', fromEmail: 'noreply@cg.in', fromName: 'CG' },
      msg,
      { senderName: 'VEC via TimeTableGenerater', replyTo: 'admin@gmail.com', attachment: pdfAttachment },
      { fetchImpl: brevoFetch }
    );
    expect(brevoFetch).toHaveBeenCalledTimes(1);
    expect(brevoFetch.mock.calls[0][0]).toBe('https://api.brevo.com/v3/smtp/email');
    const brevoBody = JSON.parse(brevoFetch.mock.calls[0][1].body);
    expect(brevoBody.replyTo).toEqual({ email: 'admin@gmail.com' });
    expect(brevoBody.sender.name).toBe('VEC via TimeTableGenerater');
    expect(brevoBody.attachment).toEqual([
      { name: 'IT01-Timetable.pdf', content: 'JVBERi0xLjQK' },
    ]);

    const resendFetch = vi.fn().mockResolvedValueOnce(new Response('{}', { status: 200 }));
    await sendMessageWithProvider(
      { provider: 'resend', apiKey: 'r-key', fromEmail: 'noreply@cg.in', fromName: 'CG' },
      msg,
      { senderName: 'VEC via TimeTableGenerater', replyTo: 'admin@gmail.com', attachment: pdfAttachment },
      { fetchImpl: resendFetch }
    );
    expect(resendFetch).toHaveBeenCalledTimes(1);
    expect(resendFetch.mock.calls[0][0]).toBe('https://api.resend.com/emails');
    const resendBody = JSON.parse(resendFetch.mock.calls[0][1].body);
    expect(resendBody.reply_to).toBe('admin@gmail.com');
    expect(resendBody.from).toBe('VEC via TimeTableGenerater <noreply@cg.in>');
    expect(resendBody.attachments).toEqual([
      { filename: 'IT01-Timetable.pdf', content: 'JVBERi0xLjQK' },
    ]);
  });
});
