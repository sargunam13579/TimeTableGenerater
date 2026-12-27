export function parseEnvContent(content) {
  const result = {};
  if (typeof content !== 'string') return result;

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = line.slice(0, eqIdx).trim();
    if (!key) continue;

    let value = line.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }

    result[key] = value;
  }

  return result;
}

export function detectEmailProvider(env = process.env) {
  const fromEmail = (env.EMAIL_FROM || '').trim();
  const fromName = (env.EMAIL_FROM_NAME || 'TimeTableGenerater').trim();
  const brevoKey = (env.BREVO_API_KEY || '').trim();
  const resendKey = (env.RESEND_API_KEY || '').trim();
  const smtpUser = (env.SMTP_USER || '').trim();
  const smtpPass = (env.SMTP_PASS || '').trim();

  if (brevoKey && fromEmail) {
    return {
      provider: 'brevo',
      apiKey: brevoKey,
      fromEmail,
      fromName,
    };
  }

  if (resendKey && fromEmail) {
    return {
      provider: 'resend',
      apiKey: resendKey,
      fromEmail,
      fromName,
    };
  }

  if (smtpUser && smtpPass) {
    return {
      provider: 'smtp',
      smtpUser,
      smtpPass,
      smtpHost: (env.SMTP_HOST || '').trim(),
      smtpPort: (env.SMTP_PORT || '').trim(),
      fromEmail: fromEmail || smtpUser,
      fromName,
    };
  }

  return { provider: null };
}

export function buildSenderDisplayName(collegeName, fallbackName = 'TimeTableGenerater') {
  const cleanCollege = typeof collegeName === 'string' ? collegeName.replace(/[\r\n"]+/g, ' ').trim() : '';
  if (cleanCollege) {
    return `${cleanCollege} via TimeTableGenerater`;
  }
  const cleanFallback = typeof fallbackName === 'string' ? fallbackName.replace(/[\r\n"]+/g, ' ').trim() : '';
  return cleanFallback || 'TimeTableGenerater';
}

export async function verifyGoogleAccessToken(accessToken, fetchImpl = fetch) {
  const token = typeof accessToken === 'string' ? accessToken.trim() : '';
  if (!token) {
    return { ok: false, status: 401, error: 'Missing Google sign-in token.' };
  }

  try {
    const res = await fetchImpl('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        status: 401,
        error: 'Google session expired or invalid. Please continue with Google again.',
      };
    }

    if (!res.ok) {
      return {
        ok: false,
        status: 502,
        error: `Google token verification failed (HTTP ${res.status}).`,
      };
    }

    const data = await res.json();
    if (!data?.email) {
      return {
        ok: false,
        status: 401,
        error: 'Google account did not return a verified email address.',
      };
    }

    return {
      ok: true,
      email: String(data.email).trim(),
      name: typeof data.name === 'string' && data.name.trim() ? data.name.trim() : String(data.email).trim(),
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      error: err instanceof Error ? err.message : 'Unable to reach Google OAuth server.',
    };
  }
}

export async function sendMessageWithProvider(providerConfig, message, meta = {}, deps = {}) {
  const fetchImpl = deps.fetchImpl || fetch;
  const to = typeof message?.to === 'string' ? message.to.trim() : '';
  const subject = message?.subject || 'Faculty Timetable';
  const html = message?.html || '';
  const text = message?.text || '';
  const senderName = meta.senderName || providerConfig.fromName || 'TimeTableGenerater';
  const replyTo = typeof meta.replyTo === 'string' ? meta.replyTo.trim() : '';
  const attachment = meta.attachment && meta.attachment.filename && meta.attachment.base64
    ? meta.attachment
    : null;

  if (!to) {
    throw new Error('Missing recipient email address.');
  }

  if (providerConfig.provider === 'brevo') {
    const payload = {
      sender: {
        name: senderName,
        email: providerConfig.fromEmail,
      },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
      ...(replyTo ? { replyTo: { email: replyTo } } : {}),
      ...(attachment
        ? {
            attachment: [
              {
                name: attachment.filename,
                content: attachment.base64,
              },
            ],
          }
        : {}),
    };

    const res = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': providerConfig.apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let detail = `Brevo API error (HTTP ${res.status})`;
      try {
        const data = await res.json();
        if (data?.message) detail = data.message;
      } catch {
        // Keep default detail
      }
      throw new Error(detail);
    }
    return { provider: 'brevo' };
  }

  if (providerConfig.provider === 'resend') {
    const payload = {
      from: `${senderName} <${providerConfig.fromEmail}>`,
      to: [to],
      subject,
      html,
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(attachment
        ? {
            attachments: [
              {
                filename: attachment.filename,
                content: attachment.base64,
              },
            ],
          }
        : {}),
    };

    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${providerConfig.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      let detail = `Resend API error (HTTP ${res.status})`;
      try {
        const data = await res.json();
        if (data?.message) detail = data.message;
      } catch {
        // Keep default detail
      }
      throw new Error(detail);
    }
    return { provider: 'resend' };
  }

  if (providerConfig.provider === 'smtp') {
    if (!deps.transporter) {
      throw new Error('SMTP transporter is not initialized.');
    }
    await deps.transporter.sendMail({
      from: `"${senderName}" <${providerConfig.fromEmail}>`,
      to,
      subject,
      html,
      text,
      ...(replyTo ? { replyTo } : {}),
      ...(attachment && attachment.buffer
        ? {
            attachments: [
              {
                filename: attachment.filename,
                content: attachment.buffer,
                contentType: 'application/pdf',
              },
            ],
          }
        : {}),
    });
    return { provider: 'smtp' };
  }

  throw new Error('No cloud email provider is configured.');
}
