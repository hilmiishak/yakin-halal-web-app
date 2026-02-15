import { db, auth } from "./firebase-config.js";
import { collection, addDoc, doc, getDoc, setDoc, GeoPoint } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";

const CLOUD_NAME = "dajmimoiy";
const UPLOAD_PRESET = "Halal_Restaurant";

// ⭐️ MAP VARIABLES
let map, marker;

function initMap(lat = 3.1390, lng = 101.6869) {
    if (map) {
        map.setView([lat, lng], 15);
        marker.setLatLng([lat, lng]);
        return;
    }

    map = L.map('map').setView([lat, lng], 13);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors'
    }).addTo(map);

    marker = L.marker([lat, lng], { draggable: true }).addTo(map);

    // Update inputs on drag
    marker.on('dragend', function (e) {
        const position = marker.getLatLng();
        document.getElementById('latitude').value = position.lat.toFixed(6);
        document.getElementById('longitude').value = position.lng.toFixed(6);
    });

    // Update inputs on map click
    map.on('click', function(e) {
        marker.setLatLng(e.latlng);
        document.getElementById('latitude').value = e.latlng.lat.toFixed(6);
        document.getElementById('longitude').value = e.latlng.lng.toFixed(6);
    });

    document.getElementById('latitude').value = lat;
    document.getElementById('longitude').value = lng;
    
    // Manual Input updates Marker
    const updateMapFromInput = () => {
        const inputLat = parseFloat(document.getElementById('latitude').value);
        const inputLng = parseFloat(document.getElementById('longitude').value);

        if (!isNaN(inputLat) && !isNaN(inputLng)) {
            const newLatLng = new L.LatLng(inputLat, inputLng);
            marker.setLatLng(newLatLng);
            map.panTo(newLatLng);
        }
    };

    document.getElementById('latitude').addEventListener('input', updateMapFromInput);
    document.getElementById('longitude').addEventListener('input', updateMapFromInput);
}

// ⭐️ NEW: SEARCH LOCATION FUNCTION
document.getElementById('searchLocationBtn').addEventListener('click', async () => {
    const query = document.getElementById('mapSearchInput').value;
    const btn = document.getElementById('searchLocationBtn');
    
    if (!query) {
        alert("Please enter a location name to search.");
        return;
    }

    btn.textContent = "Searching...";
    btn.disabled = true;

    try {
        // Fetch from OpenStreetMap Nominatim API
        const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}`);
        const data = await response.json();

        if (data && data.length > 0) {
            const lat = parseFloat(data[0].lat);
            const lon = parseFloat(data[0].lon);

            // Update Map & Marker
            map.setView([lat, lon], 16);
            marker.setLatLng([lat, lon]);

            // Update Inputs
            document.getElementById('latitude').value = lat.toFixed(6);
            document.getElementById('longitude').value = lon.toFixed(6);
        } else {
            alert("Location not found. Try a specific address or city name.");
        }
    } catch (error) {
        console.error("Search error:", error);
        alert("Error searching for location.");
    } finally {
        btn.textContent = "Search";
        btn.disabled = false;
    }
});

// ⭐️ BUTTON: USE CURRENT LOCATION
document.getElementById('getCurrentLocBtn').addEventListener('click', () => {
    const btn = document.getElementById('getCurrentLocBtn');
    btn.textContent = "⌛ Locating...";
    
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition((position) => {
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            
            map.setView([lat, lng], 16);
            marker.setLatLng([lat, lng]);
            
            document.getElementById('latitude').value = lat.toFixed(6);
            document.getElementById('longitude').value = lng.toFixed(6);
            
            btn.textContent = "📍 Use My Current Location";
        }, () => {
            alert("Could not get your location. Allow access or use search.");
            btn.textContent = "📍 Use My Current Location";
        });
    } else {
        alert("Geolocation not supported.");
        btn.textContent = "📍 Use My Current Location";
    }
});


async function populateForm(restaurantId) {
    const docRef = doc(db, "restaurants", restaurantId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
        const data = docSnap.data();
        // Basic Info
        document.getElementById('name').value = data.name || '';
        document.getElementById('businessRegNo').value = data.businessRegNo || '';
        document.getElementById('ownerName').value = data.ownerName || '';
        document.getElementById('ownerIC').value = data.ownerIC || '';
        document.getElementById('phone').value = data.phone || '';
        document.getElementById('description').value = data.description || '';
        document.getElementById('cuisine').value = data.cuisine || '';
        document.getElementById('openingHours').value = data.openingHours || '';
        
        // Location
        document.getElementById('location').value = data.location || '';
        
        // Halal Certificate Details
        document.getElementById('certificateStatus').value = data.certificateStatus || '';
        document.getElementById('certNumber').value = data.certNumber || '';
        document.getElementById('certIssueDate').value = data.certIssueDate || '';
        document.getElementById('certExpiryDate').value = data.certExpiryDate || '';
        document.getElementById('certCategory').value = data.certCategory || '';
        document.getElementById('certIssuingBody').value = data.certIssuingBody || '';

        if (data.coordinate) {
            document.getElementById('latitude').value = data.coordinate.latitude;
            document.getElementById('longitude').value = data.coordinate.longitude;
            initMap(data.coordinate.latitude, data.coordinate.longitude);
        } else {
            initMap(); 
        }

        document.getElementById('formTitle').innerHTML = "<i class='fa-solid fa-pen-to-square'></i> Edit & Resubmit Restaurant";
        document.getElementById('submitBtn').innerHTML = "<i class='fa-solid fa-rotate'></i> Update & Resubmit";

        // Make file inputs optional for edit
        document.getElementById('certificate').removeAttribute('required');
        document.getElementById('restaurantImage').removeAttribute('required');
        
        // Uncheck declarations for re-confirmation
        document.querySelectorAll('.checkbox-item input[type="checkbox"]').forEach(cb => cb.checked = false);
        
        alert("Please review and update your submission. Re-confirm all declarations before submitting.");
    }
}

function setupForm(user, restaurantId) {
    const restaurantForm = document.getElementById("restaurantForm");

    restaurantForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const submitButton = document.getElementById("submitBtn");
        submitButton.disabled = true;
        submitButton.innerHTML = "<i class='fa-solid fa-spinner fa-spin'></i> Submitting...";

        // Basic Business Info
        const name = document.getElementById("name").value.trim();
        const businessRegNo = document.getElementById("businessRegNo").value.trim();
        const ownerName = document.getElementById("ownerName").value.trim();
        const ownerIC = document.getElementById("ownerIC").value.trim();
        const phone = document.getElementById("phone").value.trim();
        const description = document.getElementById("description").value.trim();
        const cuisine = document.getElementById("cuisine").value.trim();
        const openingHours = document.getElementById("openingHours").value.trim();
        
        // Location
        const location = document.getElementById("location").value.trim();
        const lat = parseFloat(document.getElementById("latitude").value);
        const lng = parseFloat(document.getElementById("longitude").value);
        
        // Halal Certificate Details
        const certificateStatus = document.getElementById("certificateStatus").value;
        const certNumber = document.getElementById("certNumber").value.trim();
        const certIssueDate = document.getElementById("certIssueDate").value;
        const certExpiryDate = document.getElementById("certExpiryDate").value;
        const certCategory = document.getElementById("certCategory").value;
        const certIssuingBody = document.getElementById("certIssuingBody").value;
        
        // Files
        const certificateFile = document.getElementById("certificate").files[0];
        const restaurantImage = document.getElementById("restaurantImage").files[0];
        
        // Declarations
        const declare1 = document.getElementById("declare1").checked;
        const declare2 = document.getElementById("declare2").checked;
        const declare3 = document.getElementById("declare3").checked;
        const declare4 = document.getElementById("declare4").checked;
        const declare5 = document.getElementById("declare5").checked;

        // Validation
        if (!name || !businessRegNo || !ownerName || !ownerIC || !phone || !description || !cuisine || !openingHours || !location || isNaN(lat) || isNaN(lng)) {
            alert("Please fill in all required fields.");
            submitButton.disabled = false;
            submitButton.innerHTML = restaurantId ? "<i class='fa-solid fa-rotate'></i> Update & Resubmit" : "<i class='fa-solid fa-paper-plane'></i> Submit for Approval";
            return;
        }

        if (!declare1 || !declare2 || !declare3 || !declare4 || !declare5) {
            alert("Please confirm all halal compliance declarations.");
            submitButton.disabled = false;
            submitButton.innerHTML = restaurantId ? "<i class='fa-solid fa-rotate'></i> Update & Resubmit" : "<i class='fa-solid fa-paper-plane'></i> Submit for Approval";
            return;
        }

        // Certificate is optional for Self-Declared Muslim Owned, required for others
        const isSelfDeclared = certificateStatus === "Self-Declared Muslim Owned";
        if (!restaurantId && !restaurantImage) {
            alert("Please upload a restaurant image.");
            submitButton.disabled = false;
            submitButton.innerHTML = "<i class='fa-solid fa-paper-plane'></i> Submit for Approval";
            return;
        }
        
        if (!restaurantId && !isSelfDeclared && !certificateFile) {
            alert("Please upload a halal certificate PDF for JAKIM/State certified restaurants.");
            submitButton.disabled = false;
            submitButton.innerHTML = "<i class='fa-solid fa-paper-plane'></i> Submit for Approval";
            return;
        }

        try {
            let certUrl = null;
            let imageUrl = null;

            // Upload Certificate Image to Cloudinary
            if (certificateFile) {
                const certForm = new FormData();
                certForm.append("file", certificateFile);
                certForm.append("upload_preset", UPLOAD_PRESET);
                const certRes = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, { method: "POST", body: certForm });
                const certData = await certRes.json();
                certUrl = certData.secure_url;
            }

            // Upload Restaurant Image
            if (restaurantImage) {
                const imageForm = new FormData();
                imageForm.append("file", restaurantImage);
                imageForm.append("upload_preset", UPLOAD_PRESET);
                const imgRes = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, { method: "POST", body: imageForm });
                const imgData = await imgRes.json();
                imageUrl = imgData.secure_url;
            }

            const geoPoint = new GeoPoint(lat, lng);

            const restaurantData = {
                // Owner/Auth Info
                ownerId: user.uid,
                ownerEmail: user.email,
                
                // Business Info
                name,
                businessRegNo,
                ownerName,
                ownerIC,
                phone,
                description,
                cuisine,
                openingHours,
                
                // Location
                location,
                coordinate: geoPoint,
                
                // Halal Certificate Details
                certificateStatus,
                certNumber,
                certIssueDate,
                certExpiryDate,
                certCategory,
                certIssuingBody,
                
                // Declarations confirmed
                halalDeclarations: {
                    ingredientsHalal: declare1,
                    kitchenClean: declare2,
                    muslimSupervisor: declare3,
                    noAlcoholPork: declare4,
                    infoAccurate: declare5,
                    confirmedAt: new Date()
                },
                
                // File URLs
                ...(certUrl && { certificateUrl: certUrl }),
                ...(imageUrl && { imageUrl: imageUrl }),
                
                // Default values
                avgRating: 0.0,
                ratingCount: 0,
                menu_search_terms: [],
                status: "pending",
                updatedAt: new Date()
            };

            if (restaurantId) {
                const docRef = doc(db, "restaurants", restaurantId);
                await setDoc(docRef, restaurantData, { merge: true }); 
                alert("✅ Restaurant updated and resubmitted for approval!");
            } else {
                restaurantData.createdAt = new Date(); 
                await addDoc(collection(db, "restaurants"), restaurantData);
                alert("✅ Restaurant submitted successfully! Our admin team will review your halal certification.");
            }
            
            window.location.href = "dashboard.html";

        } catch (error) {
            console.error("Error:", error);
            alert("Failed to submit. Please try again.");
            submitButton.disabled = false;
            submitButton.innerHTML = "<i class='fa-solid fa-paper-plane'></i> Submit for Approval";
        }
    });
}

onAuthStateChanged(auth, (user) => {
    if (user) {
        const urlParams = new URLSearchParams(window.location.search);
        const restaurantId = urlParams.get('id');
        setupForm(user, restaurantId);
        if (restaurantId) populateForm(restaurantId);
        else initMap(); 
    } else {
        window.location.href = "index.html";
    }
});