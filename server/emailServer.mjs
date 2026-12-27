import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';
import {
  buildSenderDisplayName,
  detectEmailProvider,
  parseEnvContent,
  sendMessageWithProvider,
  verifyGoogleAccessToken,
} from './emailProviders.mjs';
import {
  detectSupabaseConfig,
  loadUserTimetableState,
  saveUserTimetableState,
} from './supabaseStore.mjs';
import { generateFacultyTimetablePdf } from './timetablePdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

// Load .env and .env.local without overwriting existing process.env (Render env vars take precedence)
function loadLocalEnvFiles() {
  for (const filename of ['.env', '.env.local']) {
    const filePath = path.join(ROOT_DIR, filename);
    if (!fs.existsSync(filePath)) continue;
    try {
      const parsed = parseEnvContent(fs.readFileSync(filePath, 'utf8'));
      for (const [key, value] of Object.entries(parsed)) {
        if (process.env[key] === undefined) {
          process.env[key] = value;
        }
      }
    } catch {
      // Ignore unreadable optional env files
    }
  }
}

loadLocalEnvFiles();

const PORT = Number(process.env.PORT || process.env.EMAIL_SERVER_PORT || 3001);
const HOST = process.env.PORT ? '0.0.0.0' : '127.0.0.1';
const MAX_BODY_BYTES = 5 * 1024 * 1024; // 5MB for bulk 200-faculty payloads

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let totalBytes = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Request payload too large (max 5MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

function createTransporter({ smtpUser, smtpPass, smtpHost, smtpPort }, pool = false) {
  const host = typeof smtpHost === 'string' ? smtpHost.trim() : '';
  const port = Number(smtpPort) || 465;

  if (!host || host.toLowerCase() === 'smtp.gmail.com') {
    return nodemailer.createTransport({
      service: 'gmail',
      pool,
      ...(pool ? { maxConnections: 3 } : {}),
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
    });
  }

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    pool,
    ...(pool ? { maxConnections: 3 } : {}),
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });
}

function normalizeSmtpError(err) {
  if (!err) return 'Unknown email error.';
  if (typeof err === 'string') return err;
  return err.message || 'Email request failed.';
}

function tryServeStatic(req, res, urlPath) {
  const indexHtmlPath = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexHtmlPath)) {
    return false;
  }

  let decodedPath = '/';
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Bad request path' });
    return true;
  }

  const relativePath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
  const candidate = path.resolve(DIST_DIR, relativePath);
  if (!candidate.startsWith(DIST_DIR + path.sep) && candidate !== DIST_DIR) {
    sendJson(res, 403, { ok: false, error: 'Forbidden' });
    return true;
  }

  let targetFile = candidate;
  if (!fs.existsSync(targetFile) || fs.statSync(targetFile).isDirectory()) {
    // Support clean extensionless static pages (e.g. /privacy -> privacy.html, /terms -> terms.html)
    if (!path.extname(relativePath)) {
      const htmlCandidate = path.resolve(DIST_DIR, `${relativePath}.html`);
      if (
        (htmlCandidate.startsWith(DIST_DIR + path.sep) || htmlCandidate === DIST_DIR) &&
        fs.existsSync(htmlCandidate) &&
        !fs.statSync(htmlCandidate).isDirectory()
      ) {
        targetFile = htmlCandidate;
      } else {
        targetFile = indexHtmlPath;
      }
    } else {
      return false;
    }
  }

  const ext = path.extname(targetFile).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    ...(ext === '.html' ? { 'Cache-Control': 'no-cache' } : { 'Cache-Control': 'public, max-age=31536000, immutable' }),
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  fs.createReadStream(targetFile).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  const method = req.method || 'GET';
  const url = (req.url || '/').split('?')[0];

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end();
    return;
  }

  if (method === 'GET' && url === '/api/email/health') {
    const providerCfg = detectEmailProvider(process.env);
    const supabaseCfg = detectSupabaseConfig(process.env);
    sendJson(res, 200, {
      ok: true,
      service: 'timetablegenerater-server',
      cloudEmailConfigured: Boolean(providerCfg.provider),
      provider: providerCfg.provider,
      senderEmail: providerCfg.fromEmail || null,
      cloudStorageConfigured: supabaseCfg.configured,
    });
    return;
  }

  if (method === 'GET' && url === '/api/state') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = await verifyGoogleAccessToken(token);
    if (!verified.ok) {
      sendJson(res, verified.status || 401, {
        ok: false,
        authExpired: verified.status === 401,
        error: verified.error,
      });
      return;
    }

    const supabaseCfg = detectSupabaseConfig(process.env);
    if (!supabaseCfg.configured) {
      sendJson(res, 200, {
        ok: true,
        configured: false,
        found: false,
        state: null,
      });
      return;
    }

    try {
      const loaded = await loadUserTimetableState(supabaseCfg, verified.email);
      sendJson(res, 200, {
        ok: true,
        configured: true,
        found: loaded.found,
        state: loaded.state,
        updatedAt: loaded.updatedAt,
      });
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        error: normalizeSmtpError(err),
      });
    }
    return;
  }

  if (method === 'PUT' && url === '/api/state') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = await verifyGoogleAccessToken(token);
    if (!verified.ok) {
      sendJson(res, verified.status || 401, {
        ok: false,
        authExpired: verified.status === 401,
        error: verified.error,
      });
      return;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: normalizeSmtpError(err) });
      return;
    }

    const incomingState = body?.state;
    if (!incomingState || !incomingState.settings || !Array.isArray(incomingState.sections)) {
      sendJson(res, 400, { ok: false, error: 'Invalid timetable state payload.' });
      return;
    }

    const supabaseCfg = detectSupabaseConfig(process.env);
    if (!supabaseCfg.configured) {
      sendJson(res, 200, {
        ok: true,
        configured: false,
        saved: false,
      });
      return;
    }

    try {
      const saved = await saveUserTimetableState(
        supabaseCfg,
        verified.email,
        verified.name,
        incomingState
      );
      sendJson(res, 200, {
        ok: true,
        configured: true,
        saved: true,
        updatedAt: saved.updatedAt,
      });
    } catch (err) {
      sendJson(res, 502, {
        ok: false,
        error: normalizeSmtpError(err),
      });
    }
    return;
  }

  if (method === 'POST' && url === '/api/email/send-cloud') {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = await verifyGoogleAccessToken(token);
    if (!verified.ok) {
      sendJson(res, verified.status || 401, {
        ok: false,
        authExpired: verified.status === 401,
        error: verified.error,
      });
      return;
    }

    const providerCfg = detectEmailProvider(process.env);
    if (!providerCfg.provider) {
      sendJson(res, 503, {
        ok: false,
        code: 'PROVIDER_NOT_CONFIGURED',
        error:
          'Cloud email provider is not configured on the server yet. Set BREVO_API_KEY + EMAIL_FROM (free 300/day), RESEND_API_KEY + EMAIL_FROM, or SMTP_USER + SMTP_PASS in Render / .env.local.',
      });
      return;
    }

    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: normalizeSmtpError(err) });
      return;
    }

    const messages = Array.isArray(body.messages) ? body.messages : [];
    if (messages.length === 0) {
      sendJson(res, 400, { ok: false, error: 'No email messages provided.' });
      return;
    }

    const senderName = buildSenderDisplayName(body.collegeName, providerCfg.fromName);
    const transporter =
      providerCfg.provider === 'smtp' ? createTransporter(providerCfg, true) : null;

    const sent = [];
    const failed = [];

    try {
      for (const msg of messages) {
        const to = typeof msg?.to === 'string' ? msg.to.trim() : '';
        const facultyName = typeof msg?.facultyName === 'string' ? msg.facultyName : '';
        const facultyCode = typeof msg?.facultyCode === 'string' ? msg.facultyCode : '';

        if (!to) {
          failed.push({ to, facultyName, facultyCode, error: 'Missing recipient email address.' });
          continue;
        }

        try {
          const attachment = msg?.pdfData
            ? await generateFacultyTimetablePdf(msg.pdfData)
            : null;
          await sendMessageWithProvider(
            providerCfg,
            msg,
            { senderName, replyTo: verified.email, attachment },
            { transporter }
          );
          sent.push({ to, facultyName, facultyCode });
        } catch (err) {
          failed.push({
            to,
            facultyName,
            facultyCode,
            error: normalizeSmtpError(err),
          });
        }
      }

      sendJson(res, 200, {
        ok: true,
        provider: providerCfg.provider,
        sent,
        failed,
      });
    } finally {
      if (transporter) transporter.close();
    }
    return;
  }

  if (method === 'POST' && url === '/api/email/test') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: normalizeSmtpError(err) });
      return;
    }

    const smtpUser = typeof body.smtpUser === 'string' ? body.smtpUser.trim() : '';
    const smtpPass = typeof body.smtpPass === 'string' ? body.smtpPass : '';
    if (!smtpUser || !smtpPass) {
      sendJson(res, 400, { ok: false, error: 'Sender email and app password are required.' });
      return;
    }

    const transporter = createTransporter(
      {
        smtpUser,
        smtpPass,
        smtpHost: body.smtpHost,
        smtpPort: body.smtpPort,
      },
      false
    );

    try {
      await transporter.verify();
      sendJson(res, 200, { ok: true });
    } catch (err) {
      sendJson(res, 500, { ok: false, error: normalizeSmtpError(err) });
    } finally {
      transporter.close();
    }
    return;
  }

  if (method === 'POST' && url === '/api/email/send') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: normalizeSmtpError(err) });
      return;
    }

    const smtpUser = typeof body.smtpUser === 'string' ? body.smtpUser.trim() : '';
    const smtpPass = typeof body.smtpPass === 'string' ? body.smtpPass : '';
    const messages = Array.isArray(body.messages) ? body.messages : [];

    if (!smtpUser || !smtpPass) {
      sendJson(res, 400, { ok: false, error: 'Sender email and app password are required.' });
      return;
    }
    if (messages.length === 0) {
      sendJson(res, 400, { ok: false, error: 'No email messages provided.' });
      return;
    }

    const transporter = createTransporter(
      {
        smtpUser,
        smtpPass,
        smtpHost: body.smtpHost,
        smtpPort: body.smtpPort,
      },
      true
    );

    const sent = [];
    const failed = [];

    try {
      for (const msg of messages) {
        const to = typeof msg?.to === 'string' ? msg.to.trim() : '';
        const facultyName = typeof msg?.facultyName === 'string' ? msg.facultyName : '';
        const facultyCode = typeof msg?.facultyCode === 'string' ? msg.facultyCode : '';

        if (!to) {
          failed.push({ to, facultyName, facultyCode, error: 'Missing recipient email address.' });
          continue;
        }

        try {
          await transporter.sendMail({
            from: smtpUser,
            to,
            subject: msg.subject || 'Faculty Timetable',
            html: msg.html,
            text: msg.text,
          });
          sent.push({ to, facultyName, facultyCode });
        } catch (err) {
          failed.push({
            to,
            facultyName,
            facultyCode,
            error: normalizeSmtpError(err),
          });
        }
      }

      sendJson(res, 200, { ok: true, sent, failed });
    } finally {
      transporter.close();
    }
    return;
  }

  // Serve built Vite SPA for non-API requests (Render single-service deployment)
  if (!url.startsWith('/api/') && (method === 'GET' || method === 'HEAD')) {
    if (tryServeStatic(req, res, url)) {
      return;
    }
  }

  sendJson(res, 404, { ok: false, error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  const providerCfg = detectEmailProvider(process.env);
  const supabaseCfg = detectSupabaseConfig(process.env);
  console.log(
    `TimeTableGenerater server listening on http://${HOST}:${PORT} (cloudEmail: ${providerCfg.provider || 'not configured'}, cloudDB: ${supabaseCfg.configured ? 'supabase' : 'not configured'})`
  );
});
