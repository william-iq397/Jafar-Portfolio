import fs from 'node:fs';
import path from 'node:path';

interface VercelLikeRequest {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string };
  [Symbol.asyncIterator]?: () => AsyncIterator<Buffer | string>;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (payload: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

const DEFAULT_FALLBACK_RECIPIENT = 'hsenmhmd1022@gmail.com';
const EMAIL_REGEX = /^[^\s@<>]{1,64}@[^\s@<>]{1,255}\.[^\s@<>]{2,63}$/;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;

const ipHits = new Map<string, number[]>();

function isRateLimited(clientIp: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;

  if (ipHits.size > 500) {
    for (const [key, timestamps] of ipHits.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) ipHits.delete(key);
      else ipHits.set(key, fresh);
    }
  }

  const prev = (ipHits.get(clientIp) || []).filter((t) => t > cutoff);
  if (prev.length >= RATE_MAX_REQUESTS) {
    ipHits.set(clientIp, prev);
    return true;
  }

  prev.push(now);
  ipHits.set(clientIp, prev);
  return false;
}

function stripHeaderBreaks(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

function cleanMessageBody(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

function readFirebaseServerIds(): { projectId: string; firestoreDatabaseId: string } {
  let fileConfig: { projectId?: string; firestoreDatabaseId?: string } = {};
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
    }
  } catch {
    fileConfig = {};
  }

  return {
    projectId: (process.env.VITE_FIREBASE_PROJECT_ID || fileConfig.projectId || '').trim(),
    firestoreDatabaseId: (
      process.env.VITE_FIREBASE_DATABASE_ID ||
      fileConfig.firestoreDatabaseId ||
      '(default)'
    ).trim(),
  };
}

async function resolveRecipientEmailServerSide(): Promise<string> {
  const envRecipient = stripHeaderBreaks(process.env.CONTACT_TO_EMAIL, 160);
  if (envRecipient && EMAIL_REGEX.test(envRecipient)) {
    return envRecipient;
  }

  const { projectId, firestoreDatabaseId } = readFirebaseServerIds();
  if (projectId && projectId !== 'remixed-project-id') {
    try {
      const dbName = firestoreDatabaseId || '(default)';
      const settingsUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        projectId
      )}/databases/${encodeURIComponent(dbName)}/documents/settings/general`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const res = await fetch(settingsUrl, { signal: controller.signal });
        if (res.ok) {
          const doc = (await res.json()) as {
            fields?: { email?: { stringValue?: string } };
          };
          const firestoreEmail = stripHeaderBreaks(doc.fields?.email?.stringValue, 160);
          if (
            firestoreEmail &&
            EMAIL_REGEX.test(firestoreEmail) &&
            firestoreEmail.toLowerCase() !== 'studio@example.com'
          ) {
            return firestoreEmail;
          }
        }
      } finally {
        clearTimeout(timeout);
      }
    } catch {
      // Fallback below
    }
  }

  return DEFAULT_FALLBACK_RECIPIENT;
}

async function readRequestBody(req: VercelLikeRequest): Promise<unknown> {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      return JSON.parse(req.body);
    }
    if (Buffer.isBuffer(req.body)) {
      return JSON.parse(req.body.toString('utf8'));
    }
    return req.body;
  }

  if (typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    for await (const chunk of req as AsyncIterable<Buffer | string>) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, 'utf8');
      totalBytes += buf.length;
      if (totalBytes > 32 * 1024) {
        throw new Error('PAYLOAD_TOO_LARGE');
      }
      chunks.push(buf);
    }
    const raw = Buffer.concat(chunks).toString('utf8').trim();
    return raw ? JSON.parse(raw) : {};
  }

  return {};
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Method not allowed.' });
    return;
  }

  try {
    const forwardedFor = req.headers?.['x-forwarded-for'];
    const clientIp = Array.isArray(forwardedFor)
      ? forwardedFor[0] || ''
      : typeof forwardedFor === 'string'
        ? forwardedFor.split(',')[0].trim()
        : req.socket?.remoteAddress || 'unknown';

    if (isRateLimited(clientIp || 'unknown')) {
      res.status(429).json({
        ok: false,
        error: 'Too many inquiries sent from this address. Please wait a few minutes and try again.',
      });
      return;
    }

    let rawBody: unknown;
    try {
      rawBody = await readRequestBody(req);
    } catch (parseErr) {
      const isTooLarge = parseErr instanceof Error && parseErr.message === 'PAYLOAD_TOO_LARGE';
      res.status(isTooLarge ? 413 : 400).json({
        ok: false,
        error: isTooLarge ? 'Inquiry payload is too large.' : 'Malformed JSON payload.',
      });
      return;
    }

    if (!rawBody || typeof rawBody !== 'object') {
      res.status(400).json({ ok: false, error: 'Invalid inquiry payload.' });
      return;
    }

    const payload = rawBody as Record<string, unknown>;
    const senderName = stripHeaderBreaks(payload.senderName, 120);
    const senderEmail = stripHeaderBreaks(payload.senderEmail, 160);
    const subject = stripHeaderBreaks(payload.subject, 160);
    const message = cleanMessageBody(payload.message, 4000);

    if (senderName.length < 2) {
      res.status(400).json({ ok: false, error: 'Please enter your name (at least 2 characters).' });
      return;
    }
    if (!EMAIL_REGEX.test(senderEmail)) {
      res.status(400).json({ ok: false, error: 'Please provide a valid email address.' });
      return;
    }
    if (message.length < 5) {
      res.status(400).json({ ok: false, error: 'Please enter a brief message (at least 5 characters).' });
      return;
    }

    const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
    if (!resendApiKey) {
      res.status(503).json({
        ok: false,
        configured: false,
        error:
          'Direct server email delivery is not configured yet (RESEND_API_KEY is not set on the server).',
      });
      return;
    }

    const recipientEmail = await resolveRecipientEmailServerSide();
    const fromEmail =
      stripHeaderBreaks(process.env.CONTACT_FROM_EMAIL, 160) ||
      'Portfolio Brief <onboarding@resend.dev>';
    const emailSubject = subject
      ? `Portfolio Brief: ${subject}`
      : `Commission Inquiry from ${senderName}`;

    const textBody = [
      'New portfolio commission inquiry',
      '----------------------------------',
      `Name: ${senderName}`,
      `Email: ${senderEmail}`,
      `Scope: ${subject || 'General Commission / Collaboration'}`,
      '',
      'Brief:',
      message,
    ].join('\n');

    const resendRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        reply_to: senderEmail,
        subject: emailSubject,
        text: textBody,
      }),
    });

    if (!resendRes.ok) {
      const errText = await resendRes.text().catch(() => '');
      console.error('Resend API delivery error:', resendRes.status, errText.slice(0, 300));
      res.status(502).json({
        ok: false,
        configured: true,
        error: 'Email provider rejected the delivery request. Please try again or use WhatsApp.',
      });
      return;
    }

    res.status(200).json({
      ok: true,
      sent: true,
      configured: true,
      provider: 'resend',
      message: 'Your brief has been transmitted directly.',
    });
  } catch (err) {
    console.error('Unexpected /api/contact failure:', err);
    res.status(500).json({
      ok: false,
      error: 'Unexpected server error while sending brief.',
    });
  }
}
