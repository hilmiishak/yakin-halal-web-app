import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { 
    doc, getDoc, updateDoc, deleteDoc, 
    collection, addDoc, getDocs, 
    serverTimestamp, arrayUnion, arrayRemove, 
    query, where, orderBy
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

// Cloudinary
const CLOUD_NAME = "dajmimoiy";
const UPLOAD_PRESET = "Halal_Restaurant";

// Get ID
const urlParams = new URLSearchParams(window.location.search);
const resId = urlParams.get('id');

if (!resId) window.location.href = "dashboard.html";

// Check Auth
onAuthStateChanged(auth, (user) => {
    if (!user) window.location.href = "index.html";
    else {
        loadHeader();
        loadMenu();
        loadReviews(); // Load reviews on startup
    }
});

// --- 1. LOAD HEADER ---
async function loadHeader() {
    const snap = await getDoc(doc(db, "restaurants", resId));
    if (snap.exists()) {
        const data = snap.data();
        document.getElementById("resName").innerText = data.name;
        document.getElementById("resCuisine").innerText = data.cuisine;
        document.getElementById("resLocation").innerText = data.location;
        document.getElementById("resImage").src = data.imageUrl || 'https://placehold.co/400';

        // Pre-fill Edit Modal
        document.getElementById("editResName").value = data.name;
        document.getElementById("editResCuisine").value = data.cuisine;
        document.getElementById("editResLocation").value = data.location;
    }
}

// --- 2. LOAD MENU ---
async function loadMenu() {
    const list = document.getElementById("menuList");
    const noMsg = document.getElementById("noMenuMsg");
    list.innerHTML = "";

    // Fetch all menus (filtering client side for simplicity matching your old structure)
    // Note: Ideally use query(collection(db, "menu"), where("restaurantId", "==", resId))
    const allMenuSnap = await getDocs(collection(db, "menu"));
    let count = 0;
    
    allMenuSnap.forEach((docSnap) => {
        const item = docSnap.data();
        if (item.restaurantId === resId) {
            count++;
            const div = document.createElement("div");
            div.className = "bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition group";
            div.innerHTML = `
                <div class="h-40 bg-gray-100 relative">
                    <img src="${item.imageUrl}" class="w-full h-full object-cover">
                    <div class="absolute top-2 right-2 flex gap-2 opacity-0 group-hover:opacity-100 transition">
                        <button onclick="editMenu('${docSnap.id}')" class="bg-white p-2 rounded-full shadow hover:text-blue-600"><i class="fa-solid fa-pen"></i></button>
                        <button onclick="deleteMenu('${docSnap.id}', '${item.name}')" class="bg-white p-2 rounded-full shadow hover:text-red-600"><i class="fa-solid fa-trash"></i></button>
                    </div>
                </div>
                <div class="p-4">
                    <div class="flex justify-between items-start mb-1">
                        <h4 class="font-bold text-gray-800">${item.name}</h4>
                        <span class="text-teal-600 font-bold">RM${item.price}</span>
                    </div>
                    <p class="text-gray-500 text-xs line-clamp-2">${item.description}</p>
                </div>
            `;
            list.appendChild(div);
        }
    });

    if (count === 0) noMsg.classList.remove("hidden");
    else noMsg.classList.add("hidden");
}

// --- 3. SAVE MENU (Add or Edit) ---
document.getElementById("menuForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("saveMenuBtn");
    btn.innerText = "Saving...";
    btn.disabled = true;

    const id = document.getElementById("menuId").value;
    const name = document.getElementById("menuName").value;
    const price = parseFloat(document.getElementById("menuPrice").value);
    const desc = document.getElementById("menuDesc").value;
    const file = document.getElementById("menuImage").files[0];

    try {
        let imageUrl = null;
        if (file) imageUrl = await uploadToCloudinary(file);

        if (id) {
            // EDIT
            const updateData = { name, price, description: desc };
            if (imageUrl) updateData.imageUrl = imageUrl;
            await updateDoc(doc(db, "menu", id), updateData);
            alert("Menu updated!");
        } else {
            // ADD
            if (!imageUrl) throw new Error("Image is required for new items");
            await addDoc(collection(db, "menu"), {
                restaurantId: resId,
                name, price, description: desc, imageUrl,
                createdAt: serverTimestamp(), likes: [], likeCount: 0
            });
            // Sync search
            await updateDoc(doc(db, "restaurants", resId), {
                menu_search_terms: arrayUnion(name)
            });
            alert("Menu added!");
        }
        closeMenuModal();
        loadMenu();
    } catch (error) {
        alert("Error: " + error.message);
    } finally {
        btn.innerText = "Save Item";
        btn.disabled = false;
    }
});

// --- 4. EDIT RESTAURANT ---
document.getElementById("editRestaurantForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("editResName").value;
    const cuisine = document.getElementById("editResCuisine").value;
    const location = document.getElementById("editResLocation").value;
    const file = document.getElementById("editResImage").files[0];

    try {
        const updateData = { name, cuisine, location };
        if (file) updateData.imageUrl = await uploadToCloudinary(file);
        
        await updateDoc(doc(db, "restaurants", resId), updateData);
        alert("Details updated!");
        document.getElementById("editRestaurantModal").style.display = 'none';
        loadHeader();
    } catch (e) {
        alert("Update failed");
    }
});

// --- 5. LOAD REVIEWS ---
async function loadReviews() {
    const list = document.getElementById("reviewsList");
    const noMsg = document.getElementById("noReviewsMsg");
    list.innerHTML = "<p class='text-gray-400 text-sm animate-pulse'>Loading reviews...</p>";

    try {
        const q = query(
            collection(db, "reviews"), 
            where("restaurantId", "==", resId),
            orderBy("timestamp", "desc")
        );
        
        const snap = await getDocs(q);
        list.innerHTML = "";

        if (snap.empty) {
            noMsg.classList.remove("hidden");
            return;
        } else {
            noMsg.classList.add("hidden");
        }

        snap.forEach(docSnap => {
            const review = docSnap.data();
            const date = review.timestamp?.toDate().toLocaleDateString() || "Recently";
            
            // Stars
            let starsHtml = "";
            for(let i=1; i<=5; i++) {
                starsHtml += i <= review.rating 
                    ? `<i class="fa-solid fa-star text-yellow-400 text-xs"></i>` 
                    : `<i class="fa-regular fa-star text-gray-300 text-xs"></i>`;
            }

            const div = document.createElement("div");
            div.className = "bg-white p-6 rounded-xl shadow-sm border border-gray-100";
            
            // Reply Section Logic
            let replySection = "";
            if (review.reply) {
                replySection = `
                    <div class="mt-4 bg-teal-50 p-4 rounded-lg border border-teal-100">
                        <p class="text-xs text-teal-800 font-bold mb-1"><i class="fa-solid fa-reply mr-1"></i> Owner Response:</p>
                        <p class="text-sm text-gray-700">${review.reply}</p>
                    </div>
                `;
            } else {
                replySection = `
                    <div class="mt-4 pt-4 border-t">
                        <p class="text-xs text-gray-500 mb-2 font-medium">Reply to this customer:</p>
                        <div class="flex gap-2">
                            <input type="text" id="replyInput-${docSnap.id}" placeholder="Type your reply here..." class="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-teal-500">
                            <button onclick="submitReply('${docSnap.id}')" class="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-lg text-sm font-medium transition">
                                Reply
                            </button>
                        </div>
                    </div>
                `;
            }

            div.innerHTML = `
                <div class="flex justify-between items-start">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-full bg-gray-200 flex items-center justify-center text-gray-500 font-bold">
                            ${review.userName ? review.userName.charAt(0).toUpperCase() : "U"}
                        </div>
                        <div>
                            <h4 class="font-bold text-gray-900 text-sm">${review.userName || "Anonymous"}</h4>
                            <div class="flex gap-1 mt-0.5">${starsHtml}</div>
                        </div>
                    </div>
                    <span class="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded">${date}</span>
                </div>
                <p class="mt-3 text-gray-600 text-sm leading-relaxed">${review.review || ""}</p>
                ${replySection}
            `;
            list.appendChild(div);
        });

    } catch (error) {
        console.error("Reviews Error:", error);
        if(error.message.includes("requires an index")) {
            list.innerHTML = `<p class="text-red-500 text-sm">Action Required: Open browser console to create Firestore Index.</p>`;
        }
    }
}

// --- 6. SUBMIT REPLY ---
window.submitReply = async (reviewId) => {
    const input = document.getElementById(`replyInput-${reviewId}`);
    const replyText = input.value.trim();

    if (!replyText) return alert("Please write a reply first.");

    try {
        const btn = input.nextElementSibling;
        btn.innerText = "Sending...";
        btn.disabled = true;

        await updateDoc(doc(db, "reviews", reviewId), {
            reply: replyText,
            repliedAt: serverTimestamp()
        });

        alert("Reply posted!");
        loadReviews(); // Refresh list to show the new reply
    } catch (error) {
        console.error("Reply error:", error);
        alert("Failed to post reply.");
        const btn = input.nextElementSibling;
        btn.innerText = "Reply";
        btn.disabled = false;
    }
};

// --- HELPER: Cloudinary ---
async function uploadToCloudinary(file) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", UPLOAD_PRESET);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, { method: "POST", body: formData });
    const data = await res.json();
    return data.secure_url;
}

// --- GLOBAL FUNCTIONS ---
window.openEditRestaurantModal = () => document.getElementById("editRestaurantModal").style.display = 'flex';

window.closeMenuModal = () => {
    document.getElementById("menuModal").style.display = 'none';
    document.getElementById("menuForm").reset();
    document.getElementById("menuId").value = "";
    document.getElementById("menuModalTitle").innerText = "Add Menu Item";
};

window.editMenu = async (id) => {
    const snap = await getDoc(doc(db, "menu", id));
    const data = snap.data();
    document.getElementById("menuId").value = id;
    document.getElementById("menuName").value = data.name;
    document.getElementById("menuPrice").value = data.price;
    document.getElementById("menuDesc").value = data.description;
    document.getElementById("menuModalTitle").innerText = "Edit Menu Item";
    document.getElementById("menuModal").style.display = 'flex';
};

window.deleteMenu = async (id, name) => {
    if (!confirm("Delete this item?")) return;
    await deleteDoc(doc(db, "menu", id));
    // Sync Search
    await updateDoc(doc(db, "restaurants", resId), {
        menu_search_terms: arrayRemove(name)
    });
    loadMenu();
};

window.deleteRestaurant = async () => {
    if(!confirm("DANGER: Delete restaurant? This cannot be undone.")) return;
    await deleteDoc(doc(db, "restaurants", resId));
    window.location.href = "dashboard.html";
};