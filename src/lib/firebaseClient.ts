import { initializeApp, getApps, getApp, type FirebaseApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getAnalytics, isSupported, type Analytics } from "firebase/analytics";

export const firebaseConfig = {
  apiKey: (import.meta as any).env.VITE_FIREBASE_API_KEY || "AIzaSyCb5ZvUklFAhdnextGiwBMMyOroG6_DMoM",
  authDomain: (import.meta as any).env.VITE_FIREBASE_AUTH_DOMAIN || "skin-disease-detection-a-edcdd.firebaseapp.com",
  projectId: (import.meta as any).env.VITE_FIREBASE_PROJECT_ID || "skin-disease-detection-a-edcdd",
  storageBucket: (import.meta as any).env.VITE_FIREBASE_STORAGE_BUCKET || "skin-disease-detection-a-edcdd.firebasestorage.app",
  messagingSenderId: (import.meta as any).env.VITE_FIREBASE_MESSAGING_SENDER_ID || "371067188744",
  appId: (import.meta as any).env.VITE_FIREBASE_APP_ID || "1:371067188744:web:a87e5b4aae5c69a6dd83bd",
  measurementId: (import.meta as any).env.VITE_FIREBASE_MEASUREMENT_ID || "G-8VJP9V2S6F",
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const firestore: Firestore = getFirestore(app);

let analytics: Analytics | null = null;
if (typeof window !== "undefined") {
  isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Analytics unsupported in this environment
    });
}

export { app, firestore, analytics };
