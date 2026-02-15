import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

// Cloudinary Config
const CLOUD_NAME = "dajmimoiy";
const UPLOAD_PRESET = "Halal_Restaurant";

// Elements
const form = document.getElementById("updateCertForm");
const restaurantIdInput = document.getElementById("restaurantId");
const certDetails = document.getElementById("certDetails");
const pdfDropzone = document.getElementById("pdfDropzone");
const pdfInput = document.getElementById("certificatePdf");
const pdfPreview = document.getElementById("pdfPreview");
const pdfFileName = document.getElementById("pdfFileName");
const removePdfBtn = document.getElementById("removePdf");
const submitBtn = document.getElementById("submitBtn");

let selectedPdf = null;

// Get restaurant ID from URL
const urlParams = new URLSearchParams(window.location.search);
const restId = urlParams.get('id');

if (!restId) {
    alert("No restaurant specified");
    window.location.href = "dashboard.html";
}

// Auth check
onAuthStateChanged(auth, async (user) => {
    if (user) {
        await loadCurrentCertificate(restId, user.uid);
    } else {
        window.location.href = "index.html";
    }
});

// Load current certificate info
async function loadCurrentCertificate(id, userId) {
    try {
        const docRef = doc(db, "restaurants", id);
        const docSnap = await getDoc(docRef);

        if (!docSnap.exists()) {
            alert("Restaurant not found");
            window.location.href = "dashboard.html";
            return;
        }

        const data = docSnap.data();

        // Verify ownership
        if (data.ownerId !== userId) {
            alert("You don't have permission to update this restaurant");
            window.location.href = "dashboard.html";
            return;
        }

        restaurantIdInput.value = id;

        // Calculate expiry status
        const expiryDate = data.certExpiryDate ? new Date(data.certExpiryDate) : null;
        const today = new Date();
        const daysUntilExpiry = expiryDate ? Math.ceil((expiryDate - today) / (1000 * 60 * 60 * 24)) : null;

        let expiryBadge = '';
        if (daysUntilExpiry !== null) {
            if (daysUntilExpiry < 0) {
                expiryBadge = `<span class="px-3 py-1 bg-red-500 text-white text-sm font-bold rounded-full">EXPIRED</span>`;
            } else if (daysUntilExpiry <= 30) {
                expiryBadge = `<span class="px-3 py-1 bg-orange-500 text-white text-sm font-bold rounded-full">Expires in ${daysUntilExpiry} days</span>`;
            } else if (daysUntilExpiry <= 60) {
                expiryBadge = `<span class="px-3 py-1 bg-yellow-500 text-white text-sm font-bold rounded-full">Expires in ${daysUntilExpiry} days</span>`;
            } else {
                expiryBadge = `<span class="px-3 py-1 bg-green-500 text-white text-sm font-bold rounded-full">Valid</span>`;
            }
        }

        certDetails.innerHTML = `
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-lg font-semibold text-gray-800">${data.name}</h3>
                ${expiryBadge}
            </div>
            <div class="grid grid-cols-2 gap-4 text-sm">
                <div>
                    <p class="text-gray-500">Certificate Status</p>
                    <p class="font-medium">${data.certificateStatus || 'Not specified'}</p>
                </div>
                <div>
                    <p class="text-gray-500">Certificate Number</p>
                    <p class="font-medium">${data.certNumber || 'N/A'}</p>
                </div>
                <div>
                    <p class="text-gray-500">Issuing Body</p>
                    <p class="font-medium">${data.certIssuingBody || 'N/A'}</p>
                </div>
                <div>
                    <p class="text-gray-500">Expiry Date</p>
                    <p class="font-medium">${data.certExpiryDate || 'N/A'}</p>
                </div>
            </div>
            ${data.certificateUrl ? `
                <a href="${data.certificateUrl}" target="_blank" 
                    class="mt-4 inline-flex items-center gap-2 text-blue-600 hover:text-blue-800 font-medium">
                    <i class="fa-solid fa-file-pdf text-red-500"></i> View Current Certificate
                </a>
            ` : ''}
        `;

        // Pre-fill form with current values
        document.getElementById("certificateStatus").value = data.certificateStatus || '';
        document.getElementById("certNumber").value = data.certNumber || '';
        document.getElementById("certIssuingBody").value = data.certIssuingBody || '';
        document.getElementById("certIssueDate").value = data.certIssueDate || '';
        document.getElementById("certExpiryDate").value = data.certExpiryDate || '';

    } catch (err) {
        console.error(err);
        certDetails.innerHTML = `<p class="text-red-500">Error loading certificate info</p>`;
    }
}

// Image Dropzone
pdfDropzone.addEventListener("click", () => pdfInput.click());
pdfDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    pdfDropzone.classList.add("border-teal-500", "bg-teal-50");
});
pdfDropzone.addEventListener("dragleave", () => {
    pdfDropzone.classList.remove("border-teal-500", "bg-teal-50");
});
pdfDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    pdfDropzone.classList.remove("border-teal-500", "bg-teal-50");
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
        handlePdfSelect(file);
    } else {
        alert("Please upload an image file (JPG, PNG)");
    }
});

pdfInput.addEventListener("change", (e) => {
    if (e.target.files[0]) {
        handlePdfSelect(e.target.files[0]);
    }
});

function handlePdfSelect(file) {
    if (file.size > 5 * 1024 * 1024) {
        alert("File size must be less than 5MB");
        return;
    }
    selectedPdf = file;
    pdfFileName.textContent = file.name;
    pdfDropzone.classList.add("hidden");
    pdfPreview.classList.remove("hidden");
}

removePdfBtn.addEventListener("click", () => {
    selectedPdf = null;
    pdfInput.value = "";
    pdfDropzone.classList.remove("hidden");
    pdfPreview.classList.add("hidden");
});

// Upload to Cloudinary
async function uploadToCloudinary(file) {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", UPLOAD_PRESET);
    
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
        method: "POST",
        body: formData
    });
    
    if (!res.ok) throw new Error("Upload failed");
    const data = await res.json();
    return data.secure_url;
}

// Form Submit
form.addEventListener("submit", async (e) => {
    e.preventDefault();

    if (!selectedPdf) {
        alert("Please upload a certificate image");
        return;
    }

    submitBtn.disabled = true;
    submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-2"></i> Uploading...';

    try {
        // Upload new certificate image to Cloudinary
        const imageUrl = await uploadToCloudinary(selectedPdf);

        // Update Firestore
        const updates = {
            certificateStatus: document.getElementById("certificateStatus").value,
            certNumber: document.getElementById("certNumber").value,
            certIssuingBody: document.getElementById("certIssuingBody").value,
            certIssueDate: document.getElementById("certIssueDate").value,
            certExpiryDate: document.getElementById("certExpiryDate").value,
            certificateUrl: imageUrl,
            certUpdatedAt: new Date(),
            certUpdatePending: true // Flag for admin to review
        };

        await updateDoc(doc(db, "restaurants", restaurantIdInput.value), updates);

        alert("✅ Certificate updated successfully! Admin will review shortly.");
        window.location.href = "dashboard.html";

    } catch (err) {
        console.error(err);
        alert("Error updating certificate: " + err.message);
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Submit Updated Certificate';
    }
});
