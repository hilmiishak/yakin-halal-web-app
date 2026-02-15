// Import Firebase SDKs from CDN
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-storage.js";

// Your Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyB2XiKYo6S9gpGc9cyGbvWkvDIEoBz889A",
  authDomain: "yakinhalal-863b3.firebaseapp.com",
  projectId: "yakinhalal-863b3",
  storageBucket: "yakinhalal-863b3.appspot.com",
  messagingSenderId: "1066697489477",
  appId: "1:1066697489477:web:7942e2a586f8a1d15ff72c"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
console.log("✅ Firebase initialized successfully!");


// Export Firebase services
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);