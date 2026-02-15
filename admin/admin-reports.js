import { auth, db } from "../firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { collection, getDocs, updateDoc, doc, query, where, orderBy, getDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

const reportsList = document.getElementById("reportsList");
const filterControls = document.getElementById("filterControls");
let currentFilter = 'pending';

// Check if user has admin access
async function checkAdminAccess(user) {
  if (user.email && user.email.endsWith("@yakinhalal.com")) return true;
  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists() && userDoc.data().role === "admin") return true;
  } catch (e) { console.error("Error checking admin:", e); }
  return false;
}

// 1. Auth Check
onAuthStateChanged(auth, async (user) => {
    if (user) {
        const isAdmin = await checkAdminAccess(user);
        if (!isAdmin) {
            alert("Access denied. Admins only!");
            await signOut(auth);
            window.location.href = "index.html";
            return;
        }
        loadReports(currentFilter);
    } else {
        window.location.href = "index.html";
    }
});

// 2. Load Reports
async function loadReports(status) {
    reportsList.innerHTML = `<div class="text-center py-10 text-gray-400"><i class="fa-solid fa-spinner fa-spin text-2xl"></i></div>`;

    try {
        const q = query(
            collection(db, "reports"),
            where("status", "==", status),
            orderBy("timestamp", "desc")
        );

        const snapshot = await getDocs(q);
        reportsList.innerHTML = "";

        if (snapshot.empty) {
            reportsList.innerHTML = `
                <div class="text-center py-16 bg-white rounded-xl border border-dashed border-gray-300">
                    <i class="fa-solid fa-check-circle text-4xl text-green-300 mb-3"></i>
                    <p class="text-gray-500">No ${status} reports found. Good job!</p>
                </div>`;
            return;
        }

        snapshot.forEach(docSnap => {
            const data = docSnap.data();
            const date = data.timestamp ? new Date(data.timestamp.seconds * 1000).toLocaleString() : "Unknown Date";

            // Color coding based on issue severity
            let iconColor = "text-orange-500";
            if (data.issueType === 'Fake Halal Status') iconColor = "text-red-600";

            const div = document.createElement("div");
            div.className = "bg-white p-6 rounded-xl shadow-sm border border-gray-200 flex flex-col md:flex-row gap-6 hover:shadow-md transition";

            div.innerHTML = `
                <div class="flex-1">
                    <div class="flex justify-between items-start mb-2">
                        <span class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-50 text-red-700 text-xs font-bold uppercase">
                            <i class="fa-solid fa-circle-exclamation"></i> ${data.issueType}
                        </span>
                        <span class="text-xs text-gray-400">${date}</span>
                    </div>

                    <h3 class="text-lg font-bold text-gray-900 mb-1">
                        ${data.restaurantName || 'Unknown Restaurant'}
                    </h3>
                    <p class="text-sm text-gray-500 mb-4">Reported by: <span class="font-mono text-gray-700">${data.userEmail}</span></p>

                    <div class="bg-gray-50 p-4 rounded-lg border border-gray-100 text-gray-700 text-sm italic">
                        "${data.description}"
                    </div>
                </div>

                <div class="w-full md:w-64 flex flex-col gap-4 border-l border-gray-100 pl-0 md:pl-6">
                    ${data.evidenceImageUrl ?
                        `<a href="${data.evidenceImageUrl}" target="_blank" class="relative group block h-32 w-full bg-gray-100 rounded-lg overflow-hidden border border-gray-200">
                            <img src="${data.evidenceImageUrl}" class="w-full h-full object-cover">
                            <div class="absolute inset-0 bg-black bg-opacity-0 group-hover:bg-opacity-30 transition flex items-center justify-center">
                                <span class="opacity-0 group-hover:opacity-100 text-white text-xs font-bold bg-black bg-opacity-50 px-2 py-1 rounded">View Image</span>
                            </div>
                        </a>`
                        :
                        `<div class="h-32 w-full bg-gray-50 rounded-lg border border-dashed border-gray-300 flex flex-col items-center justify-center text-gray-400 text-xs">
                            <i class="fa-solid fa-image-slash mb-1"></i> No Evidence
                        </div>`
                    }

                    ${status === 'pending' ? `
                        <button onclick="resolveReport('${docSnap.id}')" class="w-full bg-green-600 hover:bg-green-700 text-white font-semibold py-2 rounded-lg text-sm transition shadow-sm flex items-center justify-center gap-2">
                            <i class="fa-solid fa-check"></i> Mark Resolved
                        </button>
                    ` : `
                        <button class="w-full bg-gray-100 text-gray-400 font-semibold py-2 rounded-lg text-sm cursor-not-allowed" disabled>
                            <i class="fa-solid fa-check-double"></i> Resolved
                        </button>
                    `}
                </div>
            `;
            reportsList.appendChild(div);
        });

    } catch (e) {
        console.error(e);
        if (e.message.includes("requires an index")) {
            reportsList.innerHTML = `<p class="text-red-500 text-center">Error: Firestore index required. Check console for link.</p>`;
        } else {
            reportsList.innerHTML = `<p class="text-red-500 text-center">Error loading reports.</p>`;
        }
    }
}

// 3. Mark as Resolved
window.resolveReport = async function(id) {
    if (!confirm("Are you sure this issue has been handled?")) return;
    try {
        await updateDoc(doc(db, "reports", id), { status: "resolved", resolvedAt: new Date() });
        loadReports(currentFilter);
    } catch (e) {
        alert("Error: " + e.message);
    }
};

// 4. Filter Logic
filterControls.addEventListener('click', (e) => {
    if (e.target.classList.contains('filter-btn')) {
        // Toggle Active Styles
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.classList.remove('bg-white', 'shadow-sm', 'text-gray-800');
            btn.classList.add('text-gray-500', 'hover:text-gray-800');
        });
        e.target.classList.add('bg-white', 'shadow-sm', 'text-gray-800');
        e.target.classList.remove('text-gray-500', 'hover:text-gray-800');

        currentFilter = e.target.dataset.status;
        loadReports(currentFilter);
    }
});

// 5. Logout
document.getElementById("logoutBtn").addEventListener("click", () => {
    signOut(auth).then(() => window.location.href = "index.html");
});
