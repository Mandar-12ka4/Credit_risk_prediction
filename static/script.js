// Set this to the public URL of your deployed FastAPI service.
// Example: https://your-loan-api.onrender.com
const API_BASE_URL = ""; // Same-origin: FastAPI serves both the UI and /predict.

const form = document.getElementById("loanForm");
const submitButton = document.getElementById("submitButton");
const formError = document.getElementById("formError");
const emptyState = document.getElementById("emptyState");
const resultState = document.getElementById("resultState");
const loadingState = document.getElementById("loadingState");
const errorState = document.getElementById("errorState");

let lastPayload = null;

function showState(state) {
  [emptyState, resultState, loadingState, errorState].forEach(el => el.classList.add("hidden"));
  state.classList.remove("hidden");
}

function getPayload() {
  const values = Object.fromEntries(new FormData(form).entries());
  return {
    person_age: Number(values.person_age),
    person_income: Number(values.person_income),
    person_home_ownership: values.person_home_ownership,
    person_emp_length: Number(values.person_emp_length),
    loan_intent: values.loan_intent,
    loan_grade: values.loan_grade,
    loan_amnt: Number(values.loan_amnt),
    loan_int_rate: Number(values.loan_int_rate),
    loan_percent_income: Number(values.loan_percent_income),
    cb_person_default_on_file: values.cb_person_default_on_file,
    cb_person_cred_hist_length: Number(values.cb_person_cred_hist_length)
  };
}

function renderResult(data) {
  const probability = Number(data.default_probability);
  const threshold = Number(data.threshold);
  const isHighRisk = Number(data.default_prediction) === 1;

  if (!Number.isFinite(probability) || !Number.isFinite(threshold)) {
    throw new Error("The API response did not contain a valid probability and threshold.");
  }

  document.getElementById("probabilityValue").textContent = (probability * 100).toFixed(2);
  document.getElementById("predictionValue").textContent = isHighRisk ? "Default predicted (1)" : "No default predicted (0)";
  document.getElementById("thresholdValue").textContent = `${(threshold * 100).toFixed(2)}%`;
  document.getElementById("riskBadge").textContent = isHighRisk ? "HIGH RISK" : "LOWER RISK";
  document.getElementById("riskBadge").classList.toggle("low", !isHighRisk);
  document.getElementById("meterFill").classList.toggle("low", !isHighRisk);
  document.getElementById("resultNote").textContent = isHighRisk
    ? "The estimated default probability is at or above the model's classification threshold."
    : "The estimated default probability is below the model's classification threshold.";
  showState(resultState);

  requestAnimationFrame(() => {
    document.getElementById("meterFill").style.width = `${Math.max(0, Math.min(100, probability * 100))}%`;
  });
}

async function runPrediction(payload) {
  const response = await fetch(`${API_BASE_URL}/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Accept": "application/json" },
    body: JSON.stringify(payload)
  });

  const responseText = await response.text();
  let data;
  try { data = responseText ? JSON.parse(responseText) : {}; }
  catch { throw new Error(`The API returned an unreadable response (HTTP ${response.status}).`); }

  if (!response.ok) {
    const detail = data.detail ? JSON.stringify(data.detail) : `HTTP ${response.status}`;
    throw new Error(detail);
  }
  return data;
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  formError.textContent = "";
  lastPayload = getPayload();

  if (!form.reportValidity()) return;
  submitButton.disabled = true;
  submitButton.querySelector(".button-label").textContent = "Assessing…";
  showState(loadingState);

  try {
    const result = await runPrediction(lastPayload);
    renderResult(result);
  } catch (error) {
    document.getElementById("apiError").textContent =
      error.message.includes("Failed to fetch")
        ? "Could not reach the API. Check the API URL, CORS settings, and whether the Render service is awake."
        : error.message;
    showState(errorState);
  } finally {
    submitButton.disabled = false;
    submitButton.querySelector(".button-label").textContent = "Assess loan risk";
  }
});

document.getElementById("resetButton").addEventListener("click", () => {
  form.reset();
  formError.textContent = "";
  document.getElementById("meterFill").style.width = "0%";
  showState(emptyState);
});

document.getElementById("retryButton").addEventListener("click", async () => {
  if (!lastPayload) return;
  showState(loadingState);
  try {
    const result = await runPrediction(lastPayload);
    renderResult(result);
  } catch (error) {
    document.getElementById("apiError").textContent = error.message;
    showState(errorState);
  }
});
