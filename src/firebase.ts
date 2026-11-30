import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

interface FirebaseRuntimeConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  firestoreDatabaseId?: string;
}

const configModules = import.meta.glob<{ default: FirebaseRuntimeConfig }>(
  '../firebase-applet-config.json',
  { eager: true }
);
const appletConfig: Partial<FirebaseRuntimeConfig> =
  Object.values(configModules)[0]?.default ?? {};

const envConfig: Partial<FirebaseRuntimeConfig> = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID,
};

const hasEnvConfig = Boolean(envConfig.apiKey && envConfig.projectId && envConfig.appId);

const resolvedConfig: Partial<FirebaseRuntimeConfig> = hasEnvConfig
  ? {
      apiKey: envConfig.apiKey!,
      authDomain: envConfig.authDomain || `${envConfig.projectId}.firebaseapp.com`,
      projectId: envConfig.projectId!,
      storageBucket: envConfig.storageBucket || '',
      messagingSenderId: envConfig.messagingSenderId || '',
      appId: envConfig.appId!,
      firestoreDatabaseId: envConfig.firestoreDatabaseId || '',
    }
  : appletConfig;

export const isFirebaseConfigured = Boolean(
  resolvedConfig.apiKey &&
    resolvedConfig.projectId &&
    resolvedConfig.projectId !== 'remixed-project-id' &&
    resolvedConfig.appId
);

export const ADMIN_ALLOWLIST_EMAILS = ['hsenmhmd1022@gmail.com', 'jafar@admin.com'] as const;

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

if (isFirebaseConfigured) {
  app = initializeApp({
    apiKey: resolvedConfig.apiKey,
    authDomain: resolvedConfig.authDomain,
    projectId: resolvedConfig.projectId,
    storageBucket: resolvedConfig.storageBucket,
    messagingSenderId: resolvedConfig.messagingSenderId,
    appId: resolvedConfig.appId,
  });

  auth = getAuth(app);
  void setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback to default persistence in restricted browser modes
  });

  const databaseId = resolvedConfig.firestoreDatabaseId;
  db = databaseId ? getFirestore(app, databaseId) : getFirestore(app);
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export { app, auth, db };

async function testConnection(): Promise<void> {
  if (!db) return;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
