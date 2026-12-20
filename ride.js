const SUPABASE_URL = "https://" + "zsyzzzfzosidapobonpl.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpzeXp6emZ6b3NpZGFwb2JvbnBsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTk5MDcsImV4cCI6MjExMjg5NTkwN30.QjEeS42Xp3N4J07LCRKw3DDhrkS-mzA9G3yDrCJAVkU";

let db = null;
let rideMap = null;
let routeLine = null;
let startPin = null;
let endPin = null;
let driverPin = null;

let selectedTier = "Mini / Economy";
let baseFare = 80;
let perKmRate = 28;
let latestTrip = null;

function loadExternalLibs() {
  return new Promise((resolve) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "https://" + "https://cloudflare.com";
    document.head.appendChild(css);

    const s1 = document.createElement("script");
    s1.src = "https://" + "cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    s1.onload = () => {
      db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      const s2 = document.createElement("script");
      s2.src = "https://" + "https://cloudflare.com";
      s2.onload = () => resolve();
      document.head.appendChild(s2);
    };
    document.head.appendChild(s1);
  });
}

async function initRidePage() {
  await loadExternalLibs();
  rideMap = L.map("ride-map").setView([9.0108, 38.7613], 13);
  L.tileLayer("https://" + "{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap"
  }).addTo(rideMap);
}

function selectTier(name, base, rate) {
  selectedTier = name;
  baseFare = base;
  perKmRate = rate;
  document.querySelectorAll(".tier-btn").forEach(b => b.classList.remove("active"));
  if (name.startsWith("Mini")) document.getElementById("tier-mini").classList.add("active");
  if (name === "Sedan") document.getElementById("tier-sedan").classList.add("active");
  if (name === "Minibus") document.getElementById("tier-minibus").classList.add("active");
  document.getElementById("fare-tier").textContent = name;
  if (latestTrip) updateFareDisplay();
}

function updateFareDisplay() {
  const total = Math.round(baseFare + latestTrip.km * perKmRate);
  latestTrip.fare = total;
  document.getElementById("fare-dist").textContent = latestTrip.km + " km (~" + latestTrip.mins + " min)";
  document.getElementById("fare-etb").textContent = total + " ETB";
}

function useMyGPS() {
  if (!navigator.geolocation) { alert("GPS not supported on this browser."); return; }
  const inp = document.getElementById("pickup-input");
  inp.value = "Locating GPS...";
  navigator.geolocation.getCurrentPosition((pos) => {
    inp.value = pos.coords.latitude.toFixed(5) + ", " + pos.coords.longitude.toFixed(5);
    inp.dataset.lat = pos.coords.latitude;
    inp.dataset.lng = pos.coords.longitude;
  }, () => {
    inp.value = "";
    alert("Could not get GPS. Please type your neighborhood name.");
  });
}
async function geocodePlace(text) {
  const parts = text.split(",");
  if (parts.length === 2 && !isNaN(parseFloat(parts[0])) && !isNaN(parseFloat(parts[1]))) {
    return { lat: parseFloat(parts[0]), lng: parseFloat(parts[1]), label: "Current GPS Location" };
  }
  const q = text.toLowerCase().includes("addis") ? text : text + ", Addis Ababa, Ethiopia";
  const res = await fetch("https://" + "nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q));
  const data = await res.json();
  if (!data || !data.length) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), label: data[0].display_name.split(",")[0] };
}

async function estimateRide() {
  const pText = document.getElementById("pickup-input").value.trim();
  const dText = document.getElementById("dropoff-input").value.trim();
  if (!pText || !dText) { alert("Please enter both Pick-up and Destination."); return; }

  const pPt = await geocodePlace(pText);
  const dPt = await geocodePlace(dText);
  if (!pPt || !dPt) { alert("Could not find one of those locations in Addis Ababa."); return; }

  const osrm = "https://" + "router.project-osrm.org/route/v1/driving/" + pPt.lng + "," + pPt.lat + ";" + dPt.lng + "," + dPt.lat + "?overview=full&geometries=geojson";
  const res = await fetch(osrm);
  const data = await res.json();
  if (!data.routes || !data.routes.length) { alert("No ground road route found."); return; }

  const route = data.routes[0];
  const km = parseFloat((route.distance / 1000).toFixed(2));
  const mins = Math.max(2, Math.round(route.duration / 60));

  latestTrip = {
    pickup_name: pPt.label, pickup_lat: pPt.lat, pickup_lng: pPt.lng,
    dropoff_name: dPt.label, dropoff_lat: dPt.lat, dropoff_lng: dPt.lng,
    km: km, mins: mins, fare: 0
  };

  if (routeLine) rideMap.removeLayer(routeLine);
  if (startPin) rideMap.removeLayer(startPin);
  if (endPin) rideMap.removeLayer(endPin);

  startPin = L.marker([pPt.lat, pPt.lng]).addTo(rideMap).bindPopup("Pick-up: " + pPt.label).openPopup();
  endPin = L.marker([dPt.lat, dPt.lng]).addTo(rideMap).bindPopup("Destination: " + dPt.label);
  const coords = route.geometry.coordinates.map(c => [c[1], c[0]]);
  routeLine = L.polyline(coords, { color: "#17352b", weight: 5 }).addTo(rideMap);
  rideMap.fitBounds(routeLine.getBounds(), { padding: [40, 40] });

  updateFareDisplay();
  document.getElementById("fare-box").style.display = "block";
}

async function requestSpotRide() {
  if (!latestTrip || !db) return;
  const name = document.getElementById("rider-name").value.trim();
  const phone = document.getElementById("rider-phone").value.trim();
  if (!name || !phone) { alert("Please enter your name and phone number."); return; }

  const btn = document.getElementById("request-btn");
  btn.disabled = true;
  btn.textContent = "Requesting nearby driver...";

  const { data, error } = await db.from("spot_rides").insert([{
    passenger_name: name,
    passenger_phone: phone,
    pickup_name: latestTrip.pickup_name,
    pickup_lat: latestTrip.pickup_lat,
    pickup_lng: latestTrip.pickup_lng,
    dropoff_name: latestTrip.dropoff_name,
    dropoff_lat: latestTrip.dropoff_lat,
    dropoff_lng: latestTrip.dropoff_lng,
    vehicle_tier: selectedTier,
    distance_km: latestTrip.km,
    estimated_fare_etb: latestTrip.fare,
    status: "Searching"
  }]).select().single();

  btn.disabled = false;
  btn.textContent = "Confirm & Request Ride →";

  if (error) {
    alert("Error requesting ride: " + error.message);
    return;
  }

  const panel = document.getElementById("status-panel");
  panel.style.display = "block";
  panel.textContent = "Ride #" + data.id + " requested (" + latestTrip.fare + " ETB). Searching for an available ATS driver...";

  // Listen in real time for driver acceptance
  db.channel("ride-" + data.id)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "spot_rides", filter: "id=eq." + data.id }, (payload) => {
      const r = payload.new;
      if (r.status === "Accepted") {
        panel.textContent = "Driver Assigned! " + (r.driver_name || "ATS Driver") + " (" + r.driver_plate + ") · Phone: " + (r.driver_phone || "") + " is on the way.";
      } else if (r.status === "Completed") {
        panel.textContent = "Trip Completed! Total Fare: " + r.estimated_fare_etb + " ETB. Thank you for riding with Agar Transportation.";
      }
    })
    .subscribe();
}

initRidePage();
