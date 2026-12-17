import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import { handleContactRequest } from './src/server/contactService';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ADMIN_ALLOWLIST_EMAILS = ['hsenmhmd1022@gmail.com', 'jafar@admin.com'];
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const PUBLIC_UPLOADS_DIR = path.resolve(process.cwd(), 'public', 'uploads');
const IMAGES_DIR = path.resolve(PUBLIC_UPLOADS_DIR, 'images');
const CV_DIR = path.resolve(PUBLIC_UPLOADS_DIR, 'cv');

fs.mkdirSync(IMAGES_DIR, { recursive: true });
fs.mkdirSync(CV_DIR, { recursive: true });

interface FirebaseServerConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function getFirebaseServerConfig(): FirebaseServerConfig {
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

  const projectId = (
    process.env.VITE_FIREBASE_PROJECT_ID ||
    fileConfig.projectId ||
    ''
  ).trim();
  const firestoreDatabaseId = (
    process.env.VITE_FIREBASE_DATABASE_ID ||
    fileConfig.firestoreDatabaseId ||
    '(default)'
  ).trim();

  return { projectId, firestoreDatabaseId };
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let googleCertCache: CertCache | null = null;

async function getGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && googleCertCache && googleCertCache.expiresAt > now) {
    return googleCertCache.certs;
  }

  const res = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 300;

  googleCertCache = {
    certs,
    expiresAt: now + Math.max(60, maxAgeSec) * 1000,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

interface FirebaseJwtHeader {
  alg?: string;
  kid?: string;
}

interface FirebaseJwtPayload {
  aud?: string;
  iss?: string;
  sub?: string;
  exp?: number;
  iat?: number;
  auth_time?: number;
  email?: string;
}

async function verifyFirebaseAdminToken(token: string): Promise<{ uid: string; email: string }> {
  const { projectId, firestoreDatabaseId } = getFirebaseServerConfig();
  if (!projectId || projectId === 'remixed-project-id') {
    throw new Error('Firebase project configuration is missing on the server.');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed authentication token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<FirebaseJwtHeader>(headerB64);
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token signature algorithm.');
  }

  let certs = await getGooglePublicCerts(false);
  let cert = certs[header.kid];
  if (!cert) {
    certs = await getGooglePublicCerts(true);
    cert = certs[header.kid];
  }
  if (!cert) {
    throw new Error('Unable to match signing certificate.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const sigNormalized = signatureB64.replace(/-/g, '+').replace(/_/g, '/');
  const sigBuf = Buffer.from(
    sigNormalized + '='.repeat((4 - (sigNormalized.length % 4)) % 4),
    'base64'
  );
  if (!verifier.verify(cert, sigBuf)) {
    throw new Error('Invalid token signature.');
  }

  const payload = decodeBase64UrlJson<FirebaseJwtPayload>(payloadB64);
  const nowSec = Math.floor(Date.now() / 1000);

  if (payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Session token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issued-at time.');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) {
    throw new Error('Invalid token auth time.');
  }

  const email = (payload.email || '').toLowerCase();
  const isAllowlistedEmail = ADMIN_ALLOWLIST_EMAILS.some(
    (allowed) => allowed.toLowerCase() === email
  );

  if (!isAllowlistedEmail) {
    const dbName = firestoreDatabaseId || '(default)';
    const adminDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      projectId
    )}/databases/${encodeURIComponent(dbName)}/documents/admins/${encodeURIComponent(payload.sub)}`;

    const adminCheck = await fetch(adminDocUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!adminCheck.ok) {
      throw new Error('Administrator privileges are required to upload files.');
    }
  }

  return { uid: payload.sub, email };
}

async function requireAdminAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in as admin.' });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ error: 'Authentication token is missing.' });
      return;
    }

    await verifyFirebaseAdminToken(token);
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unauthorized';
    const status = message.includes('Administrator privileges') ? 403 : 401;
    res.status(status).json({ error: message });
  }
}

function detectAllowedImageExtension(buf: Buffer): '.jpg' | '.png' | '.gif' | '.webp' | null {
  if (buf.length < 12) return null;

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return '.jpg';
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return '.png';
  }
  // GIF: GIF87a or GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return '.gif';
  }
  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return '.webp';
  }

  return null;
}

function isPdfBuffer(buf: Buffer): boolean {
  if (buf.length < 5) return false;
  return buf.subarray(0, 5).toString('ascii') === '%PDF-';
}

function sanitizeBaseFilename(rawNameHeader: string | undefined, fallback: string): string {
  if (!rawNameHeader) return fallback;
  let decoded = rawNameHeader;
  try {
    decoded = decodeURIComponent(rawNameHeader);
  } catch {
    decoded = rawNameHeader;
  }
  const base = path.basename(decoded, path.extname(decoded));
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return cleaned || fallback;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.post('/api/contact', express.json({ limit: '32kb' }), async (req: Request, res: Response) => {
    const forwardedFor = req.headers['x-forwarded-for'];
    const clientIp =
      typeof forwardedFor === 'string'
        ? forwardedFor.split(',')[0].trim()
        : Array.isArray(forwardedFor)
          ? forwardedFor[0] || ''
          : req.ip || req.socket.remoteAddress || 'unknown';

    const result = await handleContactRequest(req.body, clientIp);
    res.status(result.status).json(result.body);
  });

  // Upload images and CV PDF files directly into public/uploads/
  app.post(
    '/api/upload',
    requireAdminAuth,
    express.raw({ type: '*/*', limit: '12mb' }),
    async (req: Request, res: Response) => {
      try {
        const kindHeader = String(req.headers['x-upload-kind'] || '').trim();
        if (kindHeader !== 'image' && kindHeader !== 'cv') {
          res.status(400).json({ error: 'Invalid upload kind. Expected "image" or "cv".' });
          return;
        }

        const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (buf.length === 0) {
          res.status(400).json({ error: 'Uploaded file is empty.' });
          return;
        }
        if (buf.length > MAX_UPLOAD_BYTES) {
          res.status(413).json({ error: 'File exceeds the 10 MB upload limit.' });
          return;
        }

        const rawNameHeader =
          typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined;

        let targetDir: string;
        let extension: string;
        let baseName: string;
        let urlPrefix: string;

        if (kindHeader === 'image') {
          const detectedExt = detectAllowedImageExtension(buf);
          if (!detectedExt) {
            res.status(400).json({
              error: 'Unsupported image format. Please upload a valid JPG, PNG, WebP, or GIF image.',
            });
            return;
          }
          targetDir = IMAGES_DIR;
          extension = detectedExt;
          baseName = sanitizeBaseFilename(rawNameHeader, 'portfolio-image');
          urlPrefix = '/uploads/images';
        } else {
          if (!isPdfBuffer(buf)) {
            res.status(400).json({
              error: 'Unsupported CV format. Please upload a valid PDF document.',
            });
            return;
          }
          targetDir = CV_DIR;
          extension = '.pdf';
          baseName = sanitizeBaseFilename(rawNameHeader, 'curriculum-vitae');
          urlPrefix = '/uploads/cv';
        }

        const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
        const finalFileName = `${baseName}-${uniqueSuffix}${extension}`;
        const resolvedDest = path.resolve(targetDir, finalFileName);

        if (!resolvedDest.startsWith(targetDir + path.sep)) {
          res.status(400).json({ error: 'Invalid file destination.' });
          return;
        }

        await fs.promises.mkdir(targetDir, { recursive: true });
        await fs.promises.writeFile(resolvedDest, buf);

        const publicUrl = `${urlPrefix}/${finalFileName}`;
        res.status(201).json({
          url: publicUrl,
          downloadUrl:
            kindHeader === 'cv'
              ? `/api/cv/download?file=${encodeURIComponent(finalFileName)}`
              : undefined,
          filename: finalFileName,
          size: buf.length,
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Failed to store uploaded file on server.' });
      }
    }
  );

  // Forced-attachment download endpoint for uploaded CV PDFs
  app.get('/api/cv/download', (req: Request, res: Response) => {
    const rawFile = typeof req.query.file === 'string' ? req.query.file : '';
    const baseName = path.basename(rawFile).trim();

    if (!baseName || baseName.includes('..') || !/^[a-zA-Z0-9._-]+\.pdf$/i.test(baseName)) {
      res.status(400).json({ error: 'Invalid CV filename.' });
      return;
    }

    const resolvedPath = path.resolve(CV_DIR, baseName);
    if (!resolvedPath.startsWith(CV_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid CV path.' });
      return;
    }

    if (!fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'CV file not found.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.download(resolvedPath, baseName);
  });

  // Always serve uploaded files directly from public/uploads in both dev and production
  app.use(
    '/uploads',
    express.static(PUBLIC_UPLOADS_DIR, {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  // Missing files under /uploads should return 404 instead of SPA HTML
  app.use('/uploads', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Uploaded asset not found.' });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number'
        ? err.status
        : 500;
    const message =
      status === 413
        ? 'File exceeds the maximum allowed upload size.'
        : 'Internal server error.';
    res.status(status).json({ error: message });
  });

  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
