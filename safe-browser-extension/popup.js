const API_URL = "http://localhost:5000";

document.addEventListener("DOMContentLoaded", async () => {
  const countEl = document.getElementById("count");
  const hintEl = document.getElementById("hint");
  try {
    const res = await fetch(`${API_URL}/stats`);
    if (!res.ok) throw new Error("API error");
    const data = await res.json();
    countEl.textContent = data.totalBlockedAttempts ?? 0;
    hintEl.textContent = "Blocked attempts (total)";
  } catch (e) {
    countEl.textContent = "?";
    hintEl.textContent = "Start the API server (port 5000) to see stats.";
    hintEl.classList.add("error");
  }
});
