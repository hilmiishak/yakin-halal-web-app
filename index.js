import { auth, db } from "./firebase-config.js";
import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword,
  sendEmailVerification,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

// Check if user is admin
async function isUserAdmin(user) {
  if (user.email && user.email.endsWith("@yakinhalal.com")) return true;
  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists() && userDoc.data().role === "admin") return true;
  } catch (e) { console.error("Error checking admin:", e); }
  return false;
}

// --- 1. UI TOGGLE ---
const loginDiv = document.getElementById('loginDiv');
const registerDiv = document.getElementById('registerDiv');
const showRegisterLink = document.getElementById('showRegisterLink');
const showLoginLink = document.getElementById('showLoginLink');

if (showRegisterLink) {
    showRegisterLink.addEventListener('click', (e) => {
        e.preventDefault();
        loginDiv.classList.add('hidden');
        registerDiv.classList.remove('hidden');
    });
}

if (showLoginLink) {
    showLoginLink.addEventListener('click', (e) => {
        e.preventDefault();
        loginDiv.classList.remove('hidden');
        registerDiv.classList.add('hidden');
    });
}

// --- 2. REGISTRATION ---
const regForm = document.getElementById("regForm");
if (regForm) {
    regForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("regEmail").value;
        const password = document.getElementById("regPassword").value;
        const confirmPass = document.getElementById("regConfirmPassword").value;
        const btn = document.getElementById("registerBtn");

        if (password !== confirmPass) {
            alert("Passwords do not match!");
            return;
        }

        const captchaResponse = grecaptcha.getResponse();
        if (!captchaResponse.length) {
            alert("Please complete the reCAPTCHA.");
            return;
        }

        btn.innerText = "Processing...";
        btn.disabled = true;

        try {
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            await sendEmailVerification(user);
            
            await setDoc(doc(db, "users", user.uid), {
                email: email,
                role: "restaurant_owner",
                createdAt: new Date()
            });

            // ⭐️ Redirect to Verification Page
            window.location.href = "verify-email.html";

        } catch (err) {
            console.error(err);
            alert("Error: " + err.message);
            btn.innerText = "Register Now";
            btn.disabled = false;
            grecaptcha.reset();
        }
    });
}

// --- 3. LOGIN ---
const loginForm = document.getElementById("loginForm");
if (loginForm) {
    loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const email = document.getElementById("loginEmail").value;
        const password = document.getElementById("loginPassword").value;
        const btn = document.getElementById("loginBtn");

        btn.innerText = "Verifying...";
        btn.disabled = true;

        try {
            const userCredential = await signInWithEmailAndPassword(auth, email, password);
            const user = userCredential.user;

            if (user.emailVerified) {
                // Check if admin and redirect accordingly
                const isAdmin = await isUserAdmin(user);
                if (isAdmin) {
                    window.location.href = "admin/dashboard.html";
                } else {
                    window.location.href = "dashboard.html";
                }
            } else {
                alert("⚠️ Email not verified! Redirecting to verification page...");
                // ⭐️ Redirect to Verification Page if they try to login without verifying
                window.location.href = "verify-email.html";
            }

        } catch (err) {
            alert("Login Failed: " + err.message);
            btn.innerText = "Login";
            btn.disabled = false;
        }
    });
}

// --- 4. AUTO-REDIRECT ---
onAuthStateChanged(auth, async (user) => {
    if (user && user.emailVerified) {
        if (window.location.pathname.endsWith("index.html") || window.location.pathname === "/") {
             // Check if user is admin - redirect to admin portal
             const isAdmin = await isUserAdmin(user);
             if (isAdmin) {
                 window.location.href = "admin/dashboard.html";
             } else {
                 window.location.href = "dashboard.html";
             }
        }
    }
});