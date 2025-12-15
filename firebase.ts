// @ts-ignore
import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, indexedDbLocalCache } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyClHueotn55lBGhBRD1CltapfbQaRC-jQk",
  authDomain: "studio-2110763841-9b4a5.firebaseapp.com",
  projectId: "studio-2110763841-9b4a5",
  storageBucket: "studio-2110763841-9b4a5.firebasestorage.app",
  messagingSenderId: "38208557512",
  appId: "1:38208557512:web:20cf41a5bdf79e40dd70fd"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Firestore with robust offline persistence settings
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentLocalCache.owner,
    cacheSizeBytes: 104857600 // 100 MB cache size
  })
});

export const auth = getAuth(app);
