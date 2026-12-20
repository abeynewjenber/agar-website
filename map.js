let mapInstance = null;
const liveMarkers = {};
let routeLayers = [];
let allFoundRoutes = [];
let activeStartMarker = null;
let activeEndMarker = null;
let currentRouteCoords = [
  [8.9975, 38.7867], [9.0075, 38.7935], [9.0205, 38.8012], [9.0156, 38.7712]
];

function updateCarMarker(taxi) {
  if (!mapInstance || typeof L === "undefined") return;
  const carIcon = L.divIcon({
    className: "custom-car",
    html: "<div style='background:#17352b;color:#fff;padding:4px 9px;border-radius:999px;font-size:11px;font-weight:600;white-space:nowrap;border:2px solid #fff;'>&#128661; " + taxi.plate_number + "</div>",
    iconSize: null,
    iconAnchor: [47, 14]
  });
  if (liveMarkers[taxi.plate_number]) {
    liveMarkers[taxi.plate_number].setLatLng([taxi.lat, taxi.lng]);
  } else {
    liveMarkers[taxi.plate_number] = L.marker([taxi.lat, taxi.lng], { icon: carIcon })
      .addTo(mapInstance)
      .bindPopup(taxi.plate_number);
  }
}

async function initMap() {
  if (typeof L === "undefined") {
    alert("Leaflet map library did not load. Check lines 8-9 in admin.html.");
    return;
  }
  if (mapInstance) {
    mapInstance.invalidateSize();
    return;
  }
  mapInstance = L.map("addis-map").setView([9.008, 38.782], 13);
  const tileUrl = "https://" + "{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
  L.tileLayer(tileUrl, { attribution: "&copy; OpenStreetMap" }).addTo(mapInstance);

  const hubs = [
    { name: "Bole Medhanialem", coords: [8.9975, 38.7867] },
    { name: "Megenagna", coords: [9.0205, 38.8012] },
    { name: "Kazanchis", coords: [9.0156, 38.7712] },
    { name: "Mexico Square", coords: [9.0104, 38.7445] }
  ];
  hubs.forEach(h => L.marker(h.coords).addTo(mapInstance).bindPopup(h.name));

  if (typeof db !== "undefined" && db) {
    const { data } = await db.from("taxi_locations").select("*").eq("is_moving", true);
    (data || []).forEach(updateCarMarker);
    db.channel("live-taxis").on("postgres_changes", { event: "*", schema: "public", table: "taxi_locations" }, p => {
      if (p.new && p.new.is_moving) updateCarMarker(p.new);
    }).subscribe();
  }
}
async function geocodeAddis(query) {
  const q = query.toLowerCase().includes("addis") ? query : query + ", Addis Ababa, Ethiopia";
  const searchUrl = "https://" + "nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(q);
  const res = await fetch(searchUrl);
  const data = await res.json();
  if (!data || !data.length) return null;
  return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon), label: data[0].display_name.split(",")[0] };
}

function selectRouteOption(index) {
  routeLayers.forEach((layer, i) => {
    layer.setStyle(i === index ? { color: "#17352b", weight: 6, opacity: 1 } : { color: "#9ca3af", weight: 4, opacity: 0.65 });
    if (i === index) layer.bringToFront();
  });
  document.querySelectorAll(".route-opt-btn").forEach((btn, i) => {
    btn.style.background = i === index ? "#17352b" : "#f3f3ee";
    btn.style.color = i === index ? "#ffffff" : "#1a1f1c";
  });
  currentRouteCoords = allFoundRoutes[index].geometry.coordinates.map(c => [c[1], c[0]]);
}

async function calculateGroundRoute() {
  if (!mapInstance) await initMap();
  const s = document.getElementById("route-start").value.trim();
  const e = document.getElementById("route-end").value.trim();
  const box = document.getElementById("route-metrics");
  if (!s || !e) { alert("Enter both Start and Destination."); return; }

  box.style.display = "block";
  box.textContent = "Finding ground routes...";
  const sp = await geocodeAddis(s);
  const ep = await geocodeAddis(e);
  if (!sp || !ep) { box.textContent = "Place not found."; return; }

  const osrmUrl = "https://" + "router.project-osrm.org/route/v1/driving/" + sp.lng + "," + sp.lat + ";" + ep.lng + "," + ep.lat + "?overview=full&geometries=geojson&alternatives=3&steps=true";
  const res = await fetch(osrmUrl);
  const rd = await res.json();
  if (!rd.routes || !rd.routes.length) { box.textContent = "No route found."; return; }

  allFoundRoutes = rd.routes.sort((a, b) => a.distance - b.distance);
  routeLayers.forEach(l => mapInstance.removeLayer(l));
  routeLayers = [];
  if (activeStartMarker) mapInstance.removeLayer(activeStartMarker);
  if (activeEndMarker) mapInstance.removeLayer(activeEndMarker);

  activeStartMarker = L.marker([sp.lat, sp.lng]).addTo(mapInstance).bindPopup("Start: " + sp.label).openPopup();
  activeEndMarker = L.marker([ep.lat, ep.lng]).addTo(mapInstance).bindPopup("Destination: " + ep.label);

  const group = L.featureGroup();
  box.innerHTML = "";
  allFoundRoutes.forEach((rt, idx) => {
    const coords = rt.geometry.coordinates.map(c => [c[1], c[0]]);
    const poly = L.polyline(coords, { color: idx === 0 ? "#17352b" : "#9ca3af", weight: idx === 0 ? 6 : 4, opacity: idx === 0 ? 1 : 0.65 }).addTo(mapInstance);
    poly.on("click", () => selectRouteOption(idx));
    routeLayers.push(poly);
    group.addLayer(poly);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "route-opt-btn";
    btn.style.cssText = "border:1px solid #e5e5df;padding:7px 14px;border-radius:999px;font-size:12px;margin-right:8px;margin-top:6px;cursor:pointer;";
    btn.textContent = "Route " + (idx + 1) + (idx === 0 ? " (Shortest): " : ": ") + (rt.distance / 1000).toFixed(2) + " km (~" + Math.round(rt.duration / 60) + " min)";
    btn.onclick = () => selectRouteOption(idx);
    box.appendChild(btn);
  });
  mapInstance.fitBounds(group.getBounds(), { padding: [40, 40] });
  selectRouteOption(0);
}

function simulateDemoRide() {
  if (!currentRouteCoords.length) return;
  let step = 0;
  const stride = Math.max(1, Math.floor(currentRouteCoords.length / 25));
  const timer = setInterval(() => {
    if (step >= currentRouteCoords.length) { clearInterval(timer); return; }
    updateCarMarker({ plate_number: "AA 3 · 12458", lat: currentRouteCoords[step][0], lng: currentRouteCoords[step][1] });
    step += stride;
  }, 600);
}
