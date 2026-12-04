import { initializeApp } from 'firebase/app';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

// Firebase's web config is NOT a secret. It only names your project to Firebase and
// is meant to ship in the browser — access is controlled by Firestore security rules,
// not by hiding these values. Safe to commit.
//
// Get these from the Firebase console:
//   Project settings (gear icon) -> General -> Your apps -> Web app -> SDK setup & configuration.
// You can also override any of them with a VITE_FIREBASE_* entry in a .env.local file.
const env = import.meta.env;
const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY ?? 'AIzaSyCXuLthu_qDlpgbX9wWUOY2DqAMK-tJ_AY',
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? 'dart-comp-up.firebaseapp.com',
  projectId: env.VITE_FIREBASE_PROJECT_ID ?? 'dart-comp-up',
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? 'dart-comp-up.firebasestorage.app',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '1041631622041',
  appId: env.VITE_FIREBASE_APP_ID ?? '1:1041631622041:web:df77ecb8fc7c1806849908',
};

export const app = initializeApp(firebaseConfig);

// Persist a copy of the data in the browser, so the app opens instantly and keeps
// working through a brief drop in connection. Changes sync when it's back.
export const firestore = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
