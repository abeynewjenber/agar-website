const SUPABASE_URL = "https://" + "zsyzzzfzosidapobonpl.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpzeXp6emZ6b3NpZGFwb2JvbnBsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTk5MDcsImV4cCI6MjExMjg5NTkwN30.QjEeS42Xp3N4J07LCRKw3DDhrkS-mzA9G3yDrCJAVkU";

let db = null;

function ensureSupabaseLoaded() {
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

function makeCell(tr, text, bold) {
  const td = document.createElement("td");
  if (bold) {
    const b = document.createElement("strong");
    b.textContent = text;
    td.appendChild(b);
  } else {
    td.textContent = text;
  }
  tr.appendChild(td);
  return td;
}

function makeLink(url, label) {
  const a = document.createElement("a");
  a.href = url;
  a.target = "_blank";
  a.style.cssText = "color:#17352b;font-weight:600;text-decoration:underline;";
  a.textContent = label;
  return a;
}

async function initAdmin() {
  await ensureSupabaseLoaded();

  const signoutBtn = document.getElementById("signout-btn");
  if (signoutBtn) {
    signoutBtn.onclick = async () => {
      await db.auth.signOut();
      window.location.href = "login.html";
    };
  }

  const { data } = await db.auth.getSession();
  if (!data.session) {
    window.location.href = "login.html";
    return;
  }

  const name = data.session.user.email.split("@")[0];
  document.getElementById("welcome-heading").textContent = "Welcome, " + name;
  const navUser = document.getElementById("nav-username"); if (navUser) navUser.textContent = name;
  loadAllTables();
}

async function loadAllTables() {
  const { data: commuters } = await db.from("commuters").select("*").order("created_at", { ascending: false });
  const { data: taxis } = await db.from("taxi_owners").select("*").order("created_at", { ascending: false });

  const cList = commuters || [];
  const tList = taxis || [];
  const all = [...cList, ...tList];

  document.getElementById("stat-commuters").textContent = cList.length;
  document.getElementById("stat-taxis").textContent = tList.length;
  document.getElementById("stat-pending").textContent = all.filter(x => x.status !== "Approved").length;
  document.getElementById("stat-approved").textContent = all.filter(x => x.status === "Approved").length;
  document.getElementById("matching-summary").textContent = cList.length + " commuter(s) and " + tList.length + " vehicle(s) currently in the matching pool.";

  // Render Commuters
  const cBody = document.getElementById("commuters-body");
  cBody.innerHTML = "";
  if (!cList.length) {
    cBody.innerHTML = "<tr><td colspan='9'>No commuters registered yet.</td></tr>";
  } else {
    cList.forEach(c => {
      const tr = document.createElement("tr");
      makeCell(tr, c.full_name || "", true);
      makeCell(tr, c.phone || "");
      makeCell(tr, (c.pickup_location || "") + " → " + (c.dropoff_location || ""));
      makeCell(tr, c.travel_times || "07:00 · 12:30");
      makeCell(tr, c.travel_days || "Mon–Fri");

      const catTd = makeCell(tr, (c.category || "Regular") + " ", true);
      if (c.category === "Corporate" && c.company_name) {
        catTd.appendChild(document.createTextNode("(" + c.company_name + ")"));
      }
      if (c.category === "Student") {
        catTd.appendChild(document.createTextNode("(" + (c.student_level || "Student") + ") "));
        if (c.student_id_url) catTd.appendChild(makeLink(c.student_id_url, "View ID ↗"));
      }
      if (c.category === "Disability" && c.disability_type) {
        catTd.appendChild(document.createTextNode("(" + c.disability_type + ")"));
      }

      makeCell(tr, String(c.seats || 1));
      makeCell(tr, c.status || "Pending");

      const actTd = makeCell(tr, "");
      if (c.status !== "Approved") {
        const btn = document.createElement("button");
        btn.style.cssText = "border:1px solid #e5e5df;background:#fff;padding:5px 12px;border-radius:999px;font-size:12px;cursor:pointer;";
        btn.textContent = "Approve";
        btn.onclick = () => approveRecord("commuters", c.id);
        actTd.appendChild(btn);
      } else {
        actTd.textContent = "—";
      }
      cBody.appendChild(tr);
    });
  }

  // Render Vehicles
  const tBody = document.getElementById("taxis-body");
  tBody.innerHTML = "";
  if (!tList.length) {
    tBody.innerHTML = "<tr><td colspan='8'>No vehicles registered yet.</td></tr>";
  } else {
    tList.forEach(t => {
      const tr = document.createElement("tr");
      makeCell(tr, t.owner_name || "", true);
      makeCell(tr, t.phone || "");
      makeCell(tr, t.plate_number || "", true);
      makeCell(tr, t.route || "");
      makeCell(tr, String(t.seat_capacity || 4));

      const docTd = makeCell(tr, "");
      if (t.license_url) {
        docTd.appendChild(makeLink(t.license_url, "License ↗"));
        docTd.appendChild(document.createTextNode("  "));
      }
      if (t.insurance_url) {
        docTd.appendChild(makeLink(t.insurance_url, "Insurance ↗"));
      }

      makeCell(tr, t.status || "Pending");

      const actTd = makeCell(tr, "");
      if (t.status !== "Approved") {
        const btn = document.createElement("button");
        btn.style.cssText = "border:1px solid #e5e5df;background:#fff;padding:5px 12px;border-radius:999px;font-size:12px;cursor:pointer;";
        btn.textContent = "Approve";
        btn.onclick = () => approveRecord("taxi_owners", t.id);
        actTd.appendChild(btn);
      } else {
        actTd.textContent = "—";
      }
      tBody.appendChild(tr);
    });
  }

  // Render Contracts
  const kBody = document.getElementById("contracts-body");
  kBody.innerHTML = "";
  const approved = [
    ...cList.filter(c => c.status === "Approved").map(c => ["Commuter", c.full_name, c.phone, c.pickup_location + " → " + c.dropoff_location]),
    ...tList.filter(t => t.status === "Approved").map(t => ["Vehicle", t.owner_name, t.phone, t.plate_number + " (" + t.route + ")"])
  ];
  if (!approved.length) {
    kBody.innerHTML = "<tr><td colspan='5'>No approved contracts yet.</td></tr>";
  } else {
    approved.forEach(row => {
      const tr = document.createElement("tr");
      makeCell(tr, row[0]);
      makeCell(tr, row[1], true);
      makeCell(tr, row[2]);
      makeCell(tr, row[3]);
      makeCell(tr, "Approved");
      kBody.appendChild(tr);
    });
  }
}
  // Render On-Spot Rides
  const sBody = document.getElementById("spotrides-body");
  if (sBody) {
    const { data: spots } = await db.from("spot_rides").select("*").order("created_at", { ascending: false });
    const sList = spots || [];
    sBody.innerHTML = "";
    if (!sList.length) {
      sBody.innerHTML = "<tr><td colspan='8'>No on-spot rides requested yet.</td></tr>";
    } else {
      sList.forEach(s => {
        const tr = document.createElement("tr");
        makeCell(tr, s.passenger_name || "", true);
        makeCell(tr, s.passenger_phone || "");
        makeCell(tr, (s.pickup_name || "") + " → " + (s.dropoff_name || ""));
        makeCell(tr, s.vehicle_tier || "Sedan");
        makeCell(tr, (s.distance_km || 0) + " km");
        makeCell(tr, (s.estimated_fare_etb || 0) + " ETB", true);
        makeCell(tr, s.driver_plate ? (s.driver_name + " (" + s.driver_plate + ")") : "Waiting...");
        makeCell(tr, s.status || "Searching");
        sBody.appendChild(tr);
      });
    }
  }
  // Automatic Corridor Matching Engine
  const mBody = document.getElementById("matching-body");
  if (mBody) {
    mBody.innerHTML = "";
    const matches = [];

    cList.forEach(c => {
      const pick = (c.pickup_location || "").toLowerCase().trim();
      const drop = (c.dropoff_location || "").toLowerCase().trim();

      const matchedVehicle = tList.find(t => {
        const vRoute = (t.route || "").toLowerCase();
        return (pick && vRoute.includes(pick)) || (drop && vRoute.includes(drop));
      });

      if (matchedVehicle) {
        matches.push({ commuter: c, vehicle: matchedVehicle });
      }
    });

    if (!matches.length) {
      mBody.innerHTML = "<tr><td colspan='6'>No matching corridors found yet. Once a commuter and a vehicle share a pick-up or drop-off area, their match will appear here automatically.</td></tr>";
    } else {
      matches.forEach(m => {
        const tr = document.createElement("tr");
        makeCell(tr, (m.commuter.pickup_location || "") + " → " + (m.commuter.dropoff_location || ""), true);
        makeCell(tr, (m.commuter.full_name || "") + " (" + (m.commuter.phone || "") + ")");
        makeCell(tr, m.commuter.travel_times || "07:00 · 12:30");
        makeCell(tr, (m.vehicle.owner_name || "") + " — " + (m.vehicle.plate_number || ""), true);
        makeCell(tr, String(m.vehicle.seat_capacity || 4) + " seats");
        makeCell(tr, (m.commuter.status === "Approved" && m.vehicle.status === "Approved") ? "Confirmed Match" : "Ready to Approve");
        mBody.appendChild(tr);
      });
    }
  }
async function approveRecord(table, id) {
  await db.from(table).update({ status: "Approved" }).eq("id", id);
  loadAllTables();
}

initAdmin();
