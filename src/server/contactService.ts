import fs from 'node:fs';
import path from 'node:path';

export interface ContactSubmissionPayload {
  senderName: string;
  senderEmail: string;
  subject: string;
  message: string;
}

export interface ContactHandlerResult {
  status: number;
  body: {
    ok: boolean;
    sent?: boolean;
    configured?: boolean;
    provider?: string;
    message?: string;
    error?: string;
  };
}

const DEFAULT_FALLBACK_RECIPIENT = 'hsenmhmd1022@gmail.com';
const EMAIL_REGEX = /^[^\s@<>]{1,64}@[^\s@<>]{1,255}\.[^\s@<>]{2,63}$/;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQUESTS = 5;

const ipHits = new Map<string, number[]>();

function isRateLimited(clientIp: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;

  // Periodic cleanup to keep memory bounded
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
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    try {
      fileConfig = JSON.parse(fs.readFileSync(configPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
    } catch {
      fileConfig = {};
    }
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

/**
 * Resolves the commission recipient email strictly on the server so unauthenticated
 * visitors cannot turn /api/contact into an open email relay.
 */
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
      // Fallback to owner allowlist email below
    }
  }

  return DEFAULT_FALLBACK_RECIPIENT;
}

export async function handleContactRequest(
  rawBody: unknown,
  clientIp: string
): Promise<ContactHandlerResult> {
  if (isRateLimited(clientIp || 'unknown')) {
    return {
      status: 429,
      body: {
        ok: false,
        error: 'Too many inquiries sent from this address. Please wait a few minutes and try again.',
      },
    };
  }

  if (!rawBody || typeof rawBody !== 'object') {
    return {
      status: 400,
      body: { ok: false, error: 'Invalid inquiry payload.' },
    };
  }

  const payload = rawBody as Record<string, unknown>;
  const senderName = stripHeaderBreaks(payload.senderName, 120);
  const senderEmail = stripHeaderBreaks(payload.senderEmail, 160);
  const subject = stripHeaderBreaks(payload.subject, 160);
  const message = cleanMessageBody(payload.message, 4000);

  if (senderName.length < 2) {
    return {
      status: 400,
      body: { ok: false, error: 'Please enter your name (at least 2 characters).' },
    };
  }
  if (!EMAIL_REGEX.test(senderEmail)) {
    return {
      status: 400,
      body: { ok: false, error: 'Please provide a valid email address.' },
    };
  }
  if (message.length < 5) {
    return {
      status: 400,
      body: { ok: false, error: 'Please enter a brief message (at least 5 characters).' },
    };
  }

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  if (!resendApiKey) {
    return {
      status: 503,
      body: {
        ok: false,
        configured: false,
        error:
          'Direct server email delivery is not configured yet (RESEND_API_KEY is not set on the server).',
      },
    };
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

  try {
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
      return {
        status: 502,
        body: {
          ok: false,
          configured: true,
          error: 'Email provider rejected the delivery request. Please try again or use WhatsApp.',
        },
      };
    }

    return {
      status: 200,
      body: {
        ok: true,
        sent: true,
        configured: true,
        provider: 'resend',
        message: 'Your brief has been transmitted directly.',
      },
    };
  } catch (err) {
    console.error('Contact delivery failure:', err);
    return {
      status: 502,
      body: {
        ok: false,
        configured: true,
        error: 'Unable to reach the email delivery service right now.',
      },
    };
  }
}
