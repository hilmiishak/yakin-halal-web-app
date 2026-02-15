import { auth, db } from "../firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { collection, getDocs, updateDoc, deleteDoc, getDoc, doc, query, where } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

const logoutBtn = document.getElementById("logoutBtn");
const restaurantList = document.getElementById("restaurantList");
const pageTitle = document.getElementById("pageTitle");
const adminEmailDisplay = document.getElementById("adminEmailDisplay");
const searchInput = document.getElementById("searchInput");
const cuisineFilter = document.getElementById("cuisineFilter");
const clearFiltersBtn = document.getElementById("clearFilters");
const noResults = document.getElementById("noResults");

// Edit Modal Elements
const editModal = document.getElementById("editModal");
const editForm = document.getElementById("editForm");

let currentFilter = 'pending';
let allRestaurants = []; // Store all restaurants for filtering
let searchTimeout = null;

// =========================
// AUTH CHECK
// =========================
onAuthStateChanged(auth, async (user) => {
  if (user) {
    // Check if user is admin
    const isAdmin = await checkAdminAccess(user);
    if (!isAdmin) {
      alert("Access denied. Admins only!");
      await signOut(auth);
      window.location.href = "index.html";
      return;
    }
    
    if(adminEmailDisplay) adminEmailDisplay.innerText = user.email;
    loadRestaurants(currentFilter);
    setupFilterListeners();
    setupSearchListeners();
  } else {
    window.location.href = "index.html";
  }
});

// Check if user has admin access
async function checkAdminAccess(user) {
  // Check email domain first (fast check)
  if (user.email && user.email.endsWith("@yakinhalal.com")) {
    return true;
  }
  
  // Check Firestore for admin role
  try {
    const userDoc = await getDoc(doc(db, "users", user.uid));
    if (userDoc.exists() && userDoc.data().role === "admin") {
      return true;
    }
  } catch (e) {
    console.error("Error checking admin status:", e);
  }
  
  return false;
}

// =========================
// SEARCH & FILTER SETUP
// =========================
function setupSearchListeners() {
    if (!searchInput || !cuisineFilter || !clearFiltersBtn) return;
    
    // Debounced search
    searchInput.addEventListener('input', () => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            filterAndDisplayRestaurants();
        }, 300);
    });

    // Cuisine filter
    cuisineFilter.addEventListener('change', () => {
        filterAndDisplayRestaurants();
    });

    // Clear filters
    clearFiltersBtn.addEventListener('click', () => {
        searchInput.value = '';
        cuisineFilter.value = '';
        filterAndDisplayRestaurants();
    });
}

// Global function for clear search button
window.clearSearch = () => {
    searchInput.value = '';
    cuisineFilter.value = '';
    filterAndDisplayRestaurants();
};

function filterAndDisplayRestaurants() {
    const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
    const cuisineValue = cuisineFilter ? cuisineFilter.value : '';

    let filtered = allRestaurants.filter(item => {
        const matchesSearch = !searchTerm || 
            item.data.name?.toLowerCase().includes(searchTerm) ||
            item.data.location?.toLowerCase().includes(searchTerm) ||
            item.data.ownerName?.toLowerCase().includes(searchTerm) ||
            item.data.businessRegNo?.toLowerCase().includes(searchTerm);

        const matchesCuisine = !cuisineValue || item.data.cuisine === cuisineValue;

        return matchesSearch && matchesCuisine;
    });

    displayRestaurants(filtered);
}

// =========================
// LOAD RESTAURANTS
// =========================
async function loadRestaurants(filterStatus) {
  restaurantList.innerHTML = `<div class="col-span-full text-center py-20 text-gray-400"><i class="fa-solid fa-spinner fa-spin text-3xl"></i></div>`;
  if (noResults) noResults.classList.add('hidden');

  const titles = { 'pending': 'Pending Reviews', 'approved': 'Approved Restaurants', 'rejected': 'Rejected Applications', 'suspended': 'Suspended Restaurants' };
  if (pageTitle) pageTitle.innerText = titles[filterStatus] || 'Restaurants';

  try {
    const q = query(collection(db, "restaurants"), where("status", "==", filterStatus));
    const querySnapshot = await getDocs(q);

    // Store all restaurants for filtering
    allRestaurants = [];
    querySnapshot.forEach((docSnap) => {
      allRestaurants.push({ id: docSnap.id, data: docSnap.data() });
    });

    // Apply any existing search/filter
    filterAndDisplayRestaurants();

  } catch (err) {
    console.error(err);
    restaurantList.innerHTML = `<div class="col-span-full text-center text-red-500 py-10">Failed to load data.</div>`;
  }
}

// =========================
// DISPLAY RESTAURANTS
// =========================
function getExpiryStatus(expiryDate) {
    if (!expiryDate) return null;
    const expiry = new Date(expiryDate);
    const today = new Date();
    const daysUntilExpiry = Math.ceil((expiry - today) / (1000 * 60 * 60 * 24));
    
    if (daysUntilExpiry < 0) {
        return { label: 'EXPIRED', class: 'bg-red-500 text-white', days: daysUntilExpiry };
    } else if (daysUntilExpiry <= 30) {
        return { label: `Expires in ${daysUntilExpiry}d`, class: 'bg-orange-500 text-white', days: daysUntilExpiry };
    } else if (daysUntilExpiry <= 60) {
        return { label: `Expires in ${daysUntilExpiry}d`, class: 'bg-yellow-500 text-white', days: daysUntilExpiry };
    }
    return null;
}

function displayRestaurants(restaurants) {
    restaurantList.innerHTML = "";

    if (restaurants.length === 0) {
      const searchTerm = searchInput ? searchInput.value.trim() : '';
      const cuisineValue = cuisineFilter ? cuisineFilter.value : '';
      
      if (searchTerm || cuisineValue) {
        // Show "no results" for search
        if (noResults) noResults.classList.remove('hidden');
        restaurantList.innerHTML = '';
      } else {
        // Show "empty" state
        if (noResults) noResults.classList.add('hidden');
        restaurantList.innerHTML = `
          <div class="col-span-full flex flex-col items-center justify-center h-64 text-gray-400">
              <i class="fa-solid fa-folder-open text-5xl mb-4"></i>
              <p>No ${currentFilter} items found.</p>
          </div>`;
      }
      return;
    }

    if (noResults) noResults.classList.add('hidden');

    restaurants.forEach(({ id, data }) => {
      const div = document.createElement("div");
      div.className = "bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition flex flex-col relative";
      
      const expiryStatus = getExpiryStatus(data.certExpiryDate);
      const expiryBadge = expiryStatus ? 
        `<span class="px-2 py-1 text-xs font-bold rounded-md shadow-sm ${expiryStatus.class} ml-2">
            <i class="fa-solid fa-clock mr-1"></i>${expiryStatus.label}
        </span>` : '';

      div.innerHTML = `
        <div class="absolute top-2 left-2 z-10 flex gap-2">
            <button onclick="editRestaurant('${id}')" class="bg-white p-2 rounded-full shadow hover:text-blue-600 transition text-gray-500" title="Review Application">
                <i class="fa-solid fa-eye"></i>
            </button>
            <button onclick="deleteRestaurant('${id}')" class="bg-white p-2 rounded-full shadow hover:text-red-600 transition text-gray-500" title="Delete Permanently">
                <i class="fa-solid fa-trash"></i>
            </button>
        </div>

        <div class="relative h-48 bg-gray-200 group">
            <img src="${data.imageUrl || 'https://placehold.co/600x400?text=No+Image'}"
                class="w-full h-full object-cover" alt="${data.name}">
            <div class="absolute top-3 right-3 flex flex-wrap gap-1 justify-end">
                <span class="px-2 py-1 text-xs font-bold uppercase rounded-md shadow-sm ${getStatusColor(data.status)}">
                    ${data.status}
                </span>
                ${expiryBadge}
            </div>
        </div>

        <div class="p-5 flex-1 flex flex-col">
            <div class="flex justify-between items-start mb-2">
                <h3 class="text-lg font-bold text-gray-800 leading-tight">${data.name}</h3>
                ${data.certificateUrl ?
                    `<a href="${data.certificateUrl}" target="_blank" class="text-blue-500 hover:text-blue-700" title="View Certificate">
                        <i class="fa-solid fa-file-contract"></i>
                    </a>` : ''}
            </div>

            <div class="text-sm text-gray-500 space-y-1 mb-4">
                <p><i class="fa-solid fa-location-dot w-5 text-center"></i> ${data.location}</p>
                <p><i class="fa-solid fa-utensils w-5 text-center"></i> ${data.cuisine}</p>
                <p><i class="fa-solid fa-certificate w-5 text-center text-teal-600"></i> ${data.certificateStatus || 'Not specified'}</p>
                ${data.certExpiryDate ? `<p><i class="fa-solid fa-calendar-xmark w-5 text-center ${expiryStatus ? 'text-red-500' : 'text-gray-400'}"></i> Expires: ${data.certExpiryDate}</p>` : ''}

                <div class="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                    <span id="owner-info-${id}" class="text-gray-400">
                        <i class="fa-solid fa-spinner fa-spin"></i> Loading Owner...
                    </span>
                    <button id="msg-btn-${id}" class="hidden flex items-center gap-1 bg-blue-50 text-blue-600 px-2 py-1 rounded border border-blue-100 hover:bg-blue-100 transition font-medium">
                        <i class="fa-regular fa-envelope"></i> Message
                    </button>
                </div>
            </div>

            ${currentFilter === "pending" ? `
                <div class="mt-auto grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                    <button class="approve-btn bg-green-500 hover:bg-green-600 text-white py-2 rounded-lg font-semibold transition text-sm flex items-center justify-center gap-2" data-id="${id}">
                        <i class="fa-solid fa-check"></i> Approve
                    </button>
                    <button class="reject-btn bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg font-semibold transition text-sm flex items-center justify-center gap-2" data-id="${id}">
                        <i class="fa-solid fa-xmark"></i> Reject
                    </button>
                </div>
            ` : ''}

            ${currentFilter === 'approved' ? `
                <div class="mt-auto pt-4 border-t border-gray-100 space-y-2">
                    <button class="suspend-btn w-full bg-orange-500 hover:bg-orange-600 text-white py-2 rounded-lg font-semibold transition text-sm flex items-center justify-center gap-2" data-id="${id}">
                        <i class="fa-solid fa-ban"></i> Suspend Restaurant
                    </button>
                    <div id="menu-for-${id}" class="max-h-40 overflow-y-auto menu-scroll"></div>
                </div>
            ` : ''}

            ${currentFilter === 'suspended' ? `
                <div class="mt-auto grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                    <button class="reinstate-btn bg-green-500 hover:bg-green-600 text-white py-2 rounded-lg font-semibold transition text-sm flex items-center justify-center gap-2" data-id="${id}">
                        <i class="fa-solid fa-rotate-left"></i> Reinstate
                    </button>
                    <button class="reject-btn bg-red-500 hover:bg-red-600 text-white py-2 rounded-lg font-semibold transition text-sm flex items-center justify-center gap-2" data-id="${id}">
                        <i class="fa-solid fa-xmark"></i> Reject
                    </button>
                </div>
            ` : ''}
        </div>
      `;

      restaurantList.appendChild(div);

      // Fetch owner info
      fetchOwnerInfo(id, data.ownerId, data.name);

      if (currentFilter === 'approved') {
        loadMenuForRestaurant(id);
      }
    });

    addActionListeners();
}

// =========================
// FETCH OWNER & ENABLE MESSAGE
// =========================
async function fetchOwnerInfo(restaurantId, ownerId, restaurantName) {
    const ownerSpan = document.getElementById(`owner-info-${restaurantId}`);
    const msgBtn = document.getElementById(`msg-btn-${restaurantId}`);

    if (!ownerId) {
        ownerSpan.innerHTML = '<span class="text-red-300 italic">No Owner ID Linked</span>';
        return;
    }

    try {
        const userSnap = await getDoc(doc(db, "users", ownerId));
        if (userSnap.exists()) {
            const email = userSnap.data().email;
            ownerSpan.innerHTML = `<span class="text-gray-600 font-medium">Owner: ${email}</span>`;

            // Setup Message Button
            msgBtn.classList.remove('hidden');
            msgBtn.onclick = () => {
                const subject = `Inquiry regarding: ${restaurantName}`;
                const body = `Dear Partner,\n\nWe are reviewing your restaurant listing for "${restaurantName}".\n\n[Please describe the issue here]\n\nRegards,\nYakinHalal Admin Team`;
                window.location.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            };
        } else {
            ownerSpan.innerHTML = '<span class="text-red-400">Owner Not Found</span>';
        }
    } catch (e) {
        console.error("Error fetching owner", e);
        ownerSpan.innerText = "Error fetching owner";
    }
}

// =========================
// DELETE RESTAURANT
// =========================
window.deleteRestaurant = async (id) => {
    if(!confirm("⚠️ DANGER: Are you sure you want to permanently delete this restaurant?")) return;
    try {
        await deleteDoc(doc(db, "restaurants", id));
        alert("Restaurant deleted.");
        loadRestaurants(currentFilter);
    } catch(e) {
        alert("Error deleting: " + e.message);
    }
};

// =========================
// EDIT RESTAURANT (View Full Details)
// =========================
window.editRestaurant = async (id) => {
    try {
        const snap = await getDoc(doc(db, "restaurants", id));
        if(!snap.exists()) return alert("Not found");

        const data = snap.data();
        
        // Basic Info
        document.getElementById("editId").value = id;
        document.getElementById("editName").value = data.name || '';
        document.getElementById("editCuisine").value = data.cuisine || '';
        document.getElementById("editLocation").value = data.location || '';
        document.getElementById("editBusinessRegNo").value = data.businessRegNo || 'N/A';
        document.getElementById("editOwnerName").value = data.ownerName || 'N/A';
        
        // Halal Certificate
        document.getElementById("editCertStatus").value = data.certificateStatus || 'N/A';
        document.getElementById("editCertNumber").value = data.certNumber || 'N/A';
        document.getElementById("editCertIssuingBody").value = data.certIssuingBody || 'N/A';
        document.getElementById("editCertExpiryDate").value = data.certExpiryDate || 'N/A';
        
        // Certificate Link
        const certLink = document.getElementById("viewCertLink");
        if (data.certificateUrl) {
            certLink.href = data.certificateUrl;
            certLink.classList.remove('hidden');
        } else {
            certLink.classList.add('hidden');
        }
        
        // Admin Decision
        document.getElementById("editStatus").value = data.status || "pending";
        document.getElementById("editAdminNotes").value = data.adminNotes || '';

        editModal.style.display = "flex";
    } catch(e) {
        console.error(e);
    }
};

if (editForm) {
  editForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const id = document.getElementById("editId").value;
    const updates = {
        name: document.getElementById("editName").value,
        cuisine: document.getElementById("editCuisine").value,
        location: document.getElementById("editLocation").value,
        status: document.getElementById("editStatus").value,
        adminNotes: document.getElementById("editAdminNotes").value,
        reviewedAt: new Date()
    };

    try {
        await updateDoc(doc(db, "restaurants", id), updates);
        alert("Restaurant updated successfully!");
        editModal.style.display = "none";
        loadRestaurants(currentFilter);
    } catch(e) {
        alert("Error updating: " + e.message);
    }
  });
}

// =========================
// HELPERS
// =========================
function getStatusColor(status) {
    if(status === 'approved') return 'bg-green-100 text-green-700';
    if(status === 'rejected') return 'bg-red-100 text-red-700';
    if(status === 'suspended') return 'bg-gray-800 text-white';
    return 'bg-orange-100 text-orange-700';
}

async function loadMenuForRestaurant(restaurantId) {
    const menuDiv = document.getElementById(`menu-for-${restaurantId}`);
    if (!menuDiv) return;
    menuDiv.innerHTML = `<p class="text-xs text-gray-400 italic">Loading menu...</p>`;

    const q = query(collection(db, "menu"), where("restaurantId", "==", restaurantId));
    const menuSnapshot = await getDocs(q);

    if (menuSnapshot.empty) {
        menuDiv.innerHTML = `<p class="text-xs text-gray-400 italic">No menu items yet.</p>`;
        return;
    }

    let html = `<h5 class="text-xs font-bold text-gray-500 uppercase mb-2">Menu Items</h5><div class="space-y-2">`;
    menuSnapshot.forEach(doc => {
        const item = doc.data();
        html += `
            <div class="flex items-center gap-3 bg-gray-50 p-2 rounded-md border border-gray-100">
                <img src="${item.imageUrl || 'https://placehold.co/50'}" class="w-10 h-10 rounded-md object-cover bg-gray-200">
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-semibold text-gray-800 truncate">${item.name}</p>
                    <p class="text-xs text-gray-500 truncate">RM${item.price.toFixed(2)}</p>
                </div>
            </div>`;
    });
    html += `</div>`;
    menuDiv.innerHTML = html;
}

function setupFilterListeners() {
  const filterBtns = document.querySelectorAll('.filter-btn');
  if (!filterBtns.length) return;
  
  filterBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.filter-btn').forEach(b => {
            b.classList.remove('bg-slate-700', 'text-white', 'shadow-md');
            b.classList.add('text-slate-300');
        });
        btn.classList.add('bg-slate-700', 'text-white', 'shadow-md');
        btn.classList.remove('text-slate-300');
        currentFilter = btn.dataset.status;
        // Clear search when changing filter
        if (searchInput) searchInput.value = '';
        if (cuisineFilter) cuisineFilter.value = '';
        loadRestaurants(currentFilter);
    });
  });
}

function addActionListeners() {
  document.querySelectorAll(".approve-btn").forEach(btn => {
    btn.onclick = () => updateStatus(btn.dataset.id, "approved");
  });
  document.querySelectorAll(".reject-btn").forEach(btn => {
    btn.onclick = () => updateStatus(btn.dataset.id, "rejected");
  });
  document.querySelectorAll(".suspend-btn").forEach(btn => {
    btn.onclick = () => suspendRestaurant(btn.dataset.id);
  });
  document.querySelectorAll(".reinstate-btn").forEach(btn => {
    btn.onclick = () => updateStatus(btn.dataset.id, "approved");
  });
}

async function suspendRestaurant(id) {
  const reason = prompt("Enter reason for suspension (e.g., Certificate expired, Violation reported):");
  if (!reason) return;
  
  try {
    await updateDoc(doc(db, "restaurants", id), { 
      status: "suspended", 
      suspendedAt: new Date(),
      suspensionReason: reason 
    });
    alert("Restaurant has been suspended.");
    loadRestaurants(currentFilter);
  } catch (err) {
    alert("Error: " + err.message);
  }
}

async function updateStatus(id, newStatus) {
  if(!confirm(`Are you sure you want to mark this as ${newStatus.toUpperCase()}?`)) return;
  try {
    await updateDoc(doc(db, "restaurants", id), { status: newStatus, reviewedAt: new Date() });
    loadRestaurants(currentFilter);
  } catch (err) {
    alert("Error: " + err.message);
  }
}

if (logoutBtn) {
  logoutBtn.addEventListener("click", () => {
    if(confirm("Log out of admin portal?")) {
        signOut(auth).then(() => window.location.href = "index.html");
    }
  });
}
