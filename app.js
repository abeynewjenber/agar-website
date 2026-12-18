const SUPABASE_URL = "https://zsyzzzfzosidapobonpl.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpzeXp6emZ6b3NpZGFwb2JvbnBsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTk5MDcsImV4cCI6MjExMjg5NTkwN30.QjEeS42Xp3N4J07LCRKw3DDhrkS-mzA9G3yDrCJAVkU";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Tab switching logic
function switchTab(role) {
  const cForm = document.getElementById("commuter-form");
  const oForm = document.getElementById("owner-form");
  const cTab = document.getElementById("tab-commuter");
  const oTab = document.getElementById("tab-owner");

  if (role === "owner") {
    cForm.classList.add("hidden");
    oForm.classList.remove("hidden");
    oTab.className = "py-2 rounded-md font-semibold bg-white text-emerald-700 shadow";
    cTab.className = "py-2 rounded-md font-semibold text-gray-600";
  } else {
    oForm.classList.add("hidden");
    cForm.classList.remove("hidden");
    cTab.className = "py-2 rounded-md font-semibold bg-white text-emerald-700 shadow";
    oTab.className = "py-2 rounded-md font-semibold text-gray-600";
  }
}

// Auto-select tab if linked with ?role=owner
if (new URLSearchParams(window.location.search).get("role") === "owner") {
  switchTab("owner");
}

function showStatus(msg, isError = false) {
  const box = document.getElementById("status-box");
  box.textContent = msg;
  box.className = isError
    ? "mb-4 p-4 rounded-lg text-sm font-medium bg-red-100 text-red-800"
    : "mb-4 p-4 rounded-lg text-sm font-medium bg-emerald-100 text-emerald-800";
  box.classList.remove("hidden");
}

// Handle Commuter Form Submission
document.getElementById("commuter-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await db.from("commuters").insert([{
    full_name: document.getElementById("c-name").value.trim(),
    phone: document.getElementById("c-phone").value.trim(),
    pickup_location: document.getElementById("c-pickup").value.trim(),
    dropoff_location: document.getElementById("c-dropoff").value.trim(),
    shift: document.getElementById("c-shift").value
  }]);

  if (error) {
    showStatus("Error saving registration: " + error.message, true);
  } else {
    showStatus("Thank you! Your commuter registration has been received.");
    e.target.reset();
  }
});

// Handle Taxi Owner Form Submission + Payment Slip Upload
document.getElementById("owner-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("o-submit");
  btn.disabled = true;
  btn.textContent = "Uploading & Saving...";

  let slipUrl = null;
  const fileInput = document.getElementById("o-slip");

  if (fileInput.files.length > 0) {
    const file = fileInput.files[0];
    const fileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "")}`;
    const { error: uploadError } = await db.storage
      .from("payment-slips")
      .upload(fileName, file);

    if (uploadError) {
      showStatus("Payment slip upload failed: " + uploadError.message, true);
      btn.disabled = false;
      btn.textContent = "Submit Taxi Owner Registration";
      return;
    }

    const { data } = db.storage.from("payment-slips").getPublicUrl(fileName);
    slipUrl = data.publicUrl;
  }

  const { error } = await db.from("taxi_owners").insert([{
    owner_name: document.getElementById("o-name").value.trim(),
    phone: document.getElementById("o-phone").value.trim(),
    plate_number: document.getElementById("o-plate").value.trim(),
    route: document.getElementById("o-route").value.trim(),
    payment_slip_url: slipUrl
  }]);

  btn.disabled = false;
  btn.textContent = "Submit Taxi Owner Registration";

  if (error) {
    showStatus("Error saving registration: " + error.message, true);
  } else {
    showStatus("Success! Taxi owner registration and payment slip saved.");
    e.target.reset();
  }
});

