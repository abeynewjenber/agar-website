const SUPABASE_URL = "https://zsyzzzfzosidapobonpl.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpzeXp6emZ6b3NpZGFwb2JvbnBsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMTk5MDcsImV4cCI6MjExMjg5NTkwN30.QjEeS42Xp3N4J07LCRKw3DDhrkS-mzA9G3yDrCJAVkU";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

function switchTab(role) {
  const cForm = document.getElementById("commuter-form");
  const oForm = document.getElementById("owner-form");
  const cTab = document.getElementById("tab-commuter");
  const oTab = document.getElementById("tab-owner");

  if (role === "owner") {
    cForm.classList.add("hidden");
    oForm.classList.remove("hidden");
    oTab.classList.add("active");
    cTab.classList.remove("active");
  } else {
    oForm.classList.add("hidden");
    cForm.classList.remove("hidden");
    cTab.classList.add("active");
    oTab.classList.remove("active");
  }
}

function toggleCategoryFields() {
  const cat = document.getElementById("c-category").value;
  document.getElementById("box-corporate").classList.toggle("hidden", cat !== "Corporate");
  document.getElementById("box-student").classList.toggle("hidden", cat !== "Student");
  document.getElementById("box-disability").classList.toggle("hidden", cat !== "Disability");
}

if (new URLSearchParams(window.location.search).get("role") === "owner") {
  switchTab("owner");
}

function showStatus(msg, isError = false) {
  const box = document.getElementById("status-box");
  box.textContent = msg;
  box.className = isError ? "status err" : "status ok";
  box.scrollIntoView({ behavior: "smooth", block: "center" });
}

document.getElementById("commuter-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("c-submit");
  const cat = document.getElementById("c-category").value;

  const companyName = cat === "Corporate" ? document.getElementById("c-company").value.trim() : null;
  const studentLevel = cat === "Student" ? document.getElementById("c-student-level").value : null;
  const disabilityType = cat === "Disability" ? document.getElementById("c-disability-type").value : null;

  if (cat === "Corporate" && !companyName) {
    showStatus("Please enter your Company / Organization Name.", true);
    return;
  }

  let studentIdUrl = null;
  if (cat === "Student") {
    const idInput = document.getElementById("c-student-id");
    if (!idInput.files.length) {
      showStatus("Please upload a photo or PDF of your Student ID.", true);
      return;
    }
    btn.disabled = true;
    btn.textContent = "Uploading Student ID...";
    const file = idInput.files[0];
    const fileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "")}`;
    const { error: upErr } = await db.storage.from("student-ids").upload(fileName, file);
    if (upErr) {
      showStatus("Student ID upload failed: " + upErr.message, true);
      btn.disabled = false;
      btn.textContent = "Submit commuter route →";
      return;
    }
    const { data } = db.storage.from("student-ids").getPublicUrl(fileName);
    studentIdUrl = data.publicUrl;
  }

  btn.disabled = true;
  btn.textContent = "Saving registration...";

  const { error } = await db.from("commuters").insert([{
    full_name: document.getElementById("c-name").value.trim(),
    phone: document.getElementById("c-phone").value.trim(),
    pickup_location: document.getElementById("c-pickup").value.trim(),
    dropoff_location: document.getElementById("c-dropoff").value.trim(),
    morning_pickup_time: document.getElementById("c-morning-pickup").value,
    morning_arrival_time: document.getElementById("c-morning-arrival").value,
    afternoon_pickup_time: document.getElementById("c-afternoon-pickup").value,
    travel_times: "AM " + document.getElementById("c-morning-pickup").value + "–" + document.getElementById("c-morning-arrival").value + " · PM " + document.getElementById("c-afternoon-pickup").value,
    travel_days: document.getElementById("c-days").value,
    category: cat,
    company_name: companyName,
    student_level: studentLevel,
    student_id_url: studentIdUrl,
    disability_type: disabilityType,
    seats: parseInt(document.getElementById("c-seats").value, 10) || 1,
    status: "Pending"
  }]);

  btn.disabled = false;
  btn.textContent = "Submit commuter route →";

  if (error) {
    showStatus("Error saving registration: " + error.message, true);
  } else {
    showStatus("Thank you! Your commuter route has been submitted (Status: Pending).");
    e.target.reset();
    toggleCategoryFields();
  }
});

async function uploadDocFile(bucket, file) {
  const fileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "")}`;
  const { error } = await db.storage.from(bucket).upload(fileName, file);
  if (error) throw error;
  const { data } = db.storage.from(bucket).getPublicUrl(fileName);
  return data.publicUrl;
}

document.getElementById("owner-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("o-submit");
  const licenseInput = document.getElementById("o-license");
  const insuranceInput = document.getElementById("o-insurance");
  const slipInput = document.getElementById("o-slip");

  if (!licenseInput.files.length || !insuranceInput.files.length) {
    showStatus("Please upload both your Driving License and Insurance Certificate.", true);
    return;
  }

  btn.disabled = true;
  btn.textContent = "Uploading Documents...";

  try {
    const licenseUrl = await uploadDocFile("vehicle-docs", licenseInput.files[0]);
    const insuranceUrl = await uploadDocFile("vehicle-docs", insuranceInput.files[0]);
    const slipUrl = slipInput.files.length > 0 ? await uploadDocFile("payment-slips", slipInput.files[0]) : null;

    btn.textContent = "Saving Registration...";

    const { error } = await db.from("taxi_owners").insert([{
      owner_name: document.getElementById("o-name").value.trim(),
      phone: document.getElementById("o-phone").value.trim(),
      plate_number: document.getElementById("o-plate").value.trim(),
      seat_capacity: parseInt(document.getElementById("o-seats").value, 10) || 4,
      route: document.getElementById("o-route").value.trim(),
      license_url: licenseUrl,
      insurance_url: insuranceUrl,
      payment_slip_url: slipUrl,
      status: "Pending"
    }]);

    if (error) throw error;

    showStatus("Success! Your vehicle registration, license, insurance certificate, and payment slip have been saved.");
    e.target.reset();
  } catch (err) {
    showStatus("Error: " + err.message, true);
  } finally {
    btn.disabled = false;
    btn.textContent = "Submit vehicle registration →";
  }
});
