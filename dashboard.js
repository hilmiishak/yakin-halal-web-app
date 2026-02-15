import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { collection, query, where, onSnapshot } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

const restaurantList = document.getElementById("restaurantList");
const loadingMessage = document.getElementById("loadingMessage");

// Helper: Calculate expiry status
function getExpiryStatus(expiryDate) {
    if (!expiryDate) return null;
    const expiry = new Date(expiryDate);
    const today = new Date();
    const daysUntilExpiry = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
    
    if (daysUntilExpiry < 0) {
        return { label: 'EXPIRED', class: 'bg-red-500 text-white', urgent: true, days: daysUntilExpiry };
    } else if (daysUntilExpiry <= 30) {
        return { label: `Expires in ${daysUntilExpiry}d`, class: 'bg-orange-500 text-white', urgent: true, days: daysUntilExpiry };
    } else if (daysUntilExpiry <= 60) {
        return { label: `Expires in ${daysUntilExpiry}d`, class: 'bg-yellow-500 text-white', urgent: false, days: daysUntilExpiry };
    }
    return null;
}

// 1. Auth Check
onAuthStateChanged(auth, (user) => {
    if (user) {
        loadRestaurants(user.uid);
    } else {
        window.location.href = "index.html";
    }
});

// 2. Load Restaurants
function loadRestaurants(userId) {
    loadingMessage.classList.remove("hidden");
    
    const q = query(collection(db, "restaurants"), where("ownerId", "==", userId));
    
    onSnapshot(q, (snapshot) => {
        loadingMessage.classList.add("hidden");
        restaurantList.innerHTML = "";

        if (snapshot.empty) {
            restaurantList.innerHTML = `
                <div class="col-span-full text-center py-12 text-gray-400">
                    <i class="fa-solid fa-store-slash text-5xl mb-4"></i>
                    <p class="text-lg">You haven't submitted any restaurants yet.</p>
                </div>`;
            return;
        }

        snapshot.forEach((doc) => {
            const data = doc.data();
            const status = data.status || "pending";
            
            // Badge Colors
            let badgeClass = "bg-yellow-100 text-yellow-800";
            let icon = "fa-clock";
            
            if (status === 'approved') {
                badgeClass = "bg-green-100 text-green-800";
                icon = "fa-circle-check";
            } else if (status === 'rejected') {
                badgeClass = "bg-red-100 text-red-800";
                icon = "fa-circle-xmark";
            } else if (status === 'suspended') {
                badgeClass = "bg-gray-800 text-white";
                icon = "fa-ban";
            }

            // Check certificate expiry
            const expiryStatus = getExpiryStatus(data.certExpiryDate);
            const expiryBadge = expiryStatus ? 
                `<div class="absolute top-3 left-3 px-2 py-1 rounded-full text-xs font-bold shadow-sm flex items-center gap-1 ${expiryStatus.class}">
                    <i class="fa-solid fa-clock"></i> ${expiryStatus.label}
                </div>` : '';

            // Expiry warning banner
            const expiryWarning = expiryStatus && expiryStatus.urgent ? 
                `<div class="bg-red-50 border-t border-red-200 px-4 py-3 flex items-center justify-between">
                    <span class="text-red-700 text-sm font-medium">
                        <i class="fa-solid fa-triangle-exclamation mr-1"></i>
                        ${expiryStatus.days < 0 ? 'Certificate has expired!' : 'Certificate expiring soon!'}
                    </span>
                    <button onclick="event.stopPropagation(); window.location.href='update-certificate.html?id=${doc.id}'"
                        class="bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition">
                        Update Now
                    </button>
                </div>` : '';

            // Suspended warning
            const suspendedWarning = status === 'suspended' ? 
                `<div class="bg-gray-100 border-t border-gray-300 px-4 py-3">
                    <span class="text-gray-700 text-sm font-medium">
                        <i class="fa-solid fa-ban mr-1"></i>
                        Suspended: ${data.suspensionReason || 'Contact admin for details'}
                    </span>
                </div>` : '';

            // Create Card
            const div = document.createElement("div");
            div.className = "bg-white rounded-xl shadow-sm hover:shadow-md transition overflow-hidden border border-gray-100 group";

            div.innerHTML = `
                <div class="relative h-48 bg-gray-200 cursor-pointer" onclick="window.location.href='${status === 'rejected' ? `add_restaurant.html?id=${doc.id}` : `restaurant-details.html?id=${doc.id}`}'">
                    <img src="${data.imageUrl || 'https://placehold.co/600x400'}" class="w-full h-full object-cover group-hover:scale-105 transition duration-500">
                    <div class="absolute top-3 right-3 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide shadow-sm flex items-center gap-1 ${badgeClass}">
                        <i class="fa-solid ${icon}"></i> ${status}
                    </div>
                    ${expiryBadge}
                </div>
                <div class="p-5 cursor-pointer" onclick="window.location.href='${status === 'rejected' ? `add_restaurant.html?id=${doc.id}` : `restaurant-details.html?id=${doc.id}`}'">
                    <h3 class="font-bold text-lg text-gray-900 truncate">${data.name}</h3>
                    <p class="text-sm text-gray-500 mb-2">${data.cuisine} • ${data.location}</p>
                    
                    ${data.certExpiryDate ? `
                        <p class="text-xs text-gray-400 mb-3">
                            <i class="fa-solid fa-certificate mr-1"></i> 
                            Certificate expires: ${data.certExpiryDate}
                        </p>
                    ` : ''}
                    
                    <div class="flex items-center text-teal-600 font-semibold text-sm">
                        ${status === 'rejected' ? 'Edit & Resubmit' : 'Manage Restaurant'} 
                        <i class="fa-solid fa-arrow-right ml-2 group-hover:translate-x-1 transition"></i>
                    </div>
                </div>
                ${expiryWarning}
                ${suspendedWarning}
                ${status === 'approved' && !expiryStatus?.urgent ? `
                    <div class="border-t border-gray-100 px-4 py-3">
                        <button onclick="event.stopPropagation(); window.location.href='update-certificate.html?id=${doc.id}'"
                            class="text-sm text-blue-600 hover:text-blue-800 font-medium flex items-center gap-2">
                            <i class="fa-solid fa-sync"></i> Update Certificate
                        </button>
                    </div>
                ` : ''}
            `;
            restaurantList.appendChild(div);
        });
    });
}

// 3. Logout
document.getElementById("logoutBtn").addEventListener("click", () => signOut(auth));