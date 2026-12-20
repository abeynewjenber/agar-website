const SUPABASE_URL = "https://" + "zsyzzzfzosidapobonpl.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpzeXp6emZ6b3NpZGFwb2JvbnBsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTk5MDcsImV4cCI6MjExMjg5NTkwN30.QjEeS42Xp3N4J07LCRKw3DDhrkS-mzA9G3yDrCJAVkU";

let db = null;
let watchId = null;

function loadSupabase() {
  return new Promise((resolve) => {
    if (window.supabase) {
      db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      resolve();
      return;
    }
    const s = document.createElement("script");
    s.src = "https://" + "cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    s.onload = () => {
      db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
      resolve();
    };
    document.head.appendChild(s);
  });
}

function showLog(text) {
  const el = document.getElementById("log");
  el.textContent = text;
  el.style.display = "block";
}

async function startTrip() {
  await loadSupabase();
  const plate = document.getElementById("plate").value.trim();
  const driver = document.getElementById("driver").value.trim();
  const phone = document.getElementById("driver-phone").value.trim();
  if (!plate || !driver || !phone) {
    alert("Please enter your Plate Number, Name, and Phone first.");
    return;
  }

  document.getElementById("start-btn").style.display = "none";
  document.getElementById("stop-btn").style.display = "block";
  showLog("Online! Listening for passenger requests...");

  loadOpenRides();
  db.channel("driver-dispatch")
    .on("postgres_changes", { event: "*", schema: "public", table: "spot_rides" }, () => loadOpenRides())
    .subscribe();

  if (navigator.geolocation) {
    watchId = navigator.geolocation.watchPosition(async (pos) => {
      await db.from("taxi_locations").upsert({
        plate_number: plate,
        driver_name: driver,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        is_moving: true,
        is_available: true,
        updated_at: new Date().toISOString()
      });
      showLog("Online & Broadcasting GPS (" + plate + "): " + pos.coords.latitude.toFixed(4) + ", " + pos.coords.longitude.toFixed(4));
    }, () => {}, { enableHighAccuracy: true, maximumAge: 3000 });
  }
}

async function stopTrip() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  const plate = document.getElementById("plate").value.trim();
  if (db && plate) {
    await db.from("taxi_locations").update({ is_moving: false, is_available: false }).eq("plate_number", plate);
  }
  document.getElementById("start-btn").style.display = "block";
  document.getElementById("stop-btn").style.display = "none";
  showLog("You are now offline.");
}
async function loadOpenRides() {
  if (!db) return;
  const plate = document.getElementById("plate").value.trim();
  const { data } = await db.from("spot_rides").select("*").in("status", ["Searching", "Accepted"]).order("created_at", { ascending: false });
  const feed = document.getElementById("ride-feed");
  feed.innerHTML = "";

  const relevant = (data || []).filter(r => r.status === "Searching" || r.driver_plate === plate);
  if (!relevant.length) {
    feed.innerHTML = "<p style='margin:0;'>No pending ride requests right now. Waiting for passengers...</p>";
    return;
  }

  relevant.forEach(r => {
    const box = document.createElement("div");
    box.className = "req-item";

    const title = document.createElement("strong");
    title.textContent = r.pickup_name + " → " + r.dropoff_name + " (" + r.estimated_fare_etb + " ETB)";
    box.appendChild(title);

    const meta = document.createElement("div");
    meta.style.cssText = "font-size:12px;color:#5c6660;margin-top:4px;";
    meta.textContent = "Passenger: " + r.passenger_name + " (" + r.passenger_phone + ") · " + r.distance_km + " km · " + r.vehicle_tier;
    box.appendChild(meta);

    if (r.status === "Searching") {
      const btn = document.createElement("button");
      btn.className = "accept";
      btn.textContent = "Accept Ride (" + r.estimated_fare_etb + " ETB)";
      btn.onclick = () => acceptSpotRide(r.id);
      box.appendChild(btn);
    } else if (r.status === "Accepted") {
      const btn = document.createElement("button");
      btn.className = "complete";
      btn.textContent = "Complete Trip & Collect " + r.estimated_fare_etb + " ETB";
      btn.onclick = () => completeSpotRide(r.id);
      box.appendChild(btn);
    }
    feed.appendChild(box);
  });
}

async function acceptSpotRide(rideId) {
  const plate = document.getElementById("plate").value.trim();
  const driver = document.getElementById("driver").value.trim();
  const phone = document.getElementById("driver-phone").value.trim();
  await db.from("spot_rides").update({
    driver_plate: plate,
    driver_name: driver,
    driver_phone: phone,
    status: "Accepted"
  }).eq("id", rideId);
  loadOpenRides();
}

async function completeSpotRide(rideId) {
  await db.from("spot_rides").update({ status: "Completed" }).eq("id", rideId);
  loadOpenRides();
}
