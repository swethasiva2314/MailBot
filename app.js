let currentCategory = "ALL";
let selectedId = null;
const $ = (id) => document.getElementById(id);

function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2600);
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function shortDate(value) {
  try { return new Date(value).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}); }
  catch { return ""; }
}
async function loadStats() {
  const r = await fetch("/api/stats"); const s = await r.json();
  $("stat-total").textContent = s.total;
  $("stat-important").textContent = s.categories.IMPORTANT || 0;
  $("stat-medium").textContent = s.categories.MEDIUM || 0;
  $("stat-otp").textContent = s.otp;
  $("all-count").textContent = s.total;
}
async function loadEmails() {
  const q = encodeURIComponent($("search").value.trim());
  const r = await fetch(`/api/emails?category=${currentCategory}&q=${q}`);
  const list = await r.json();
  $("list-heading").textContent = currentCategory === "ALL" ? "Your messages" : currentCategory === "OTP" ? "OTP manager" : currentCategory.toLowerCase() + " messages";
  $("email-list").innerHTML = list.length ? list.map(e => `
    <button class="email-card ${selectedId===e.id?'selected':''}" data-id="${e.id}">
      <div class="email-card-top"><span class="sender">${escapeHtml(e.sender)}</span><span class="time">${shortDate(e.received_at)}</span></div>
      <div class="subject">${escapeHtml(e.subject)}</div>
      <div class="preview">${escapeHtml(e.summary)}</div>
      <span class="pill ${e.is_otp?'OTP':e.category}">${e.is_otp?'OTP · OTHERS':e.category}</span>
    </button>`).join("") : `<div class="no-results">No emails found in this category.</div>`;
  document.querySelectorAll(".email-card").forEach(card => card.addEventListener("click", () => selectEmail(Number(card.dataset.id))));
  await loadStats();
  if (selectedId && !list.some(e => e.id === selectedId)) {
    selectedId = null; showEmpty();
  }
}
function showEmpty() {
  $("detail-panel").innerHTML = `<div class="empty-detail"><div class="empty-icon">✉</div><h3>Select an email</h3><p>Your email details and AI summary will appear here.</p></div>`;
}
async function selectEmail(id) {
  selectedId = id;
  const r = await fetch(`/api/emails?category=ALL`);
  const list = await r.json(); const e = list.find(x => x.id === id);
  if (!e) return showEmpty();
  document.querySelectorAll(".email-card").forEach(c => c.classList.toggle("selected", Number(c.dataset.id) === id));
  $("detail-panel").innerHTML = `
    <div class="detail-top"><span class="pill ${e.is_otp?'OTP':e.category}">${e.is_otp?'OTP · OTHERS':e.category}</span><span class="time">${shortDate(e.received_at)}</span></div>
    <h2>${escapeHtml(e.subject)}</h2><div class="detail-meta">From: ${escapeHtml(e.sender)}</div>
    ${e.is_otp && e.otp_code ? `<div class="summary-box"><div class="summary-title">DETECTED OTP</div><div class="summary-text" style="font-size:23px;letter-spacing:5px">${escapeHtml(e.otp_code)}</div><div class="summary-text">This is sensitive. Do not share it with anyone. Demo OTP expires after 24 hours.</div></div>` : ""}
    <div class="detail-body">${escapeHtml(e.body)}</div>
    <div class="summary-box"><div class="summary-title">✦ AI-STYLE SUMMARY · OFFLINE</div><div class="summary-text" id="summary-text">${escapeHtml(e.summary)}</div></div>
    <div class="detail-actions">
      <button class="small-button" id="refresh-summary">Summarise again</button>
      <button class="small-button" id="read-summary">🔊 Read summary</button>
      <button class="small-button danger" id="delete-email">Delete email</button>
    </div>`;
  $("refresh-summary").onclick = async () => {
    const res = await fetch(`/api/summary/${id}`); const data = await res.json();
    $("summary-text").textContent = data.summary;
  };
  $("read-summary").onclick = () => speak($("summary-text").textContent);
  $("delete-email").onclick = async () => {
    if (!confirm("Delete this locally stored email?")) return;
    await fetch(`/api/email/${id}`, {method:"DELETE"}); selectedId=null; showEmpty(); await loadEmails(); toast("Email deleted from local inbox.");
  };
}
function speak(text) {
  if (!("speechSynthesis" in window)) return toast("Read-aloud is not supported in this browser.");
  speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text);
  speechSynthesis.speak(utterance);
}
document.querySelectorAll(".nav-item").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll(".nav-item").forEach(b => b.classList.remove("active"));
  btn.classList.add("active"); currentCategory = btn.dataset.category; selectedId=null; showEmpty(); loadEmails();
  $("page-title").textContent = currentCategory === "ALL" ? "All Mail" : currentCategory === "OTP" ? "OTP Manager" : currentCategory[0]+currentCategory.slice(1).toLowerCase();
}));
$("search").addEventListener("input", loadEmails);
$("add-btn").onclick = () => $("modal").classList.remove("hidden");
$("close-modal").onclick = () => $("modal").classList.add("hidden");
$("modal").addEventListener("click", e => { if (e.target === $("modal")) $("modal").classList.add("hidden"); });
$("email-form").addEventListener("submit", async e => {
  e.preventDefault(); const form = new FormData(e.target);
  const payload = Object.fromEntries(form.entries());
  const r = await fetch("/api/email", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  const data = await r.json();
  if (!r.ok) return toast(data.error || "Could not add email.");
  e.target.reset(); $("modal").classList.add("hidden"); currentCategory="ALL";
  document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.category==="ALL"));
  await loadEmails(); await selectEmail(data.id);
  toast(data.is_otp ? "OTP detected and placed in Others." : `Email classified as ${data.category}.`);
});
$("voice-btn").onclick = () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return toast("Voice recognition is not available in this browser. Try Chrome.");
  const recognition = new SpeechRecognition(); recognition.lang = "en-IN"; recognition.interimResults = false;
  recognition.onstart = () => toast("Listening… say a category or search term.");
  recognition.onerror = () => toast("Voice recognition failed. Check microphone permission.");
  recognition.onresult = event => {
    const command = event.results[0][0].transcript.toLowerCase();
    if (command.includes("important")) currentCategory = "IMPORTANT";
    else if (command.includes("medium")) currentCategory = "MEDIUM";
    else if (command.includes("low")) currentCategory = "LOW";
    else if (command.includes("other") || command.includes("otp")) currentCategory = command.includes("otp") ? "OTP" : "OTHERS";
    else { $("search").value = command.replace("search for","").trim(); currentCategory = "ALL"; }
    document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.category===currentCategory));
    $("page-title").textContent = currentCategory === "ALL" ? "All Mail" : currentCategory === "OTP" ? "OTP Manager" : currentCategory[0]+currentCategory.slice(1).toLowerCase();
    loadEmails(); toast(`Command: ${command}`);
  };
  recognition.start();
};
loadEmails();
