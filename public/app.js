// LectureBuddy — frontend
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };
function clock(s) {
  s = Math.max(0, Math.round(s || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}
function toSeconds(t) {
  const p = String(t || "").trim().split(":").map(Number);
  if (p.length < 2 || p.some(isNaN)) return null;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
}
// time chip: click to play that moment
const chip = t => {
  const s = toSeconds(t);
  return s === null ? "" : `<button type="button" class="t" data-seek="${s}" aria-label="Play from ${esc(t)}">${esc(t)}</button>`;
};
const withChips = html => html.replace(/\[(\d{1,2}:\d{2}(?::\d{2})?)\]/g, (_, t) => chip(t));


/* Page, the LectureBuddy mascot: a page of notes wearing headphones */
function mascot(size = 96, mood = "") {
  const eye = x => `<ellipse cx="${x}" cy="128" rx="11" ry="14" fill="#fff"/><circle cx="${x + 2}" cy="126" r="6" fill="var(--text)"/><circle cx="${x + 5}" cy="122" r="2.4" fill="#fff"/>`;
  return `<svg class="mascot ${mood}" viewBox="20 20 216 222" width="${size}" height="${size}" aria-hidden="true">
    <ellipse cx="128" cy="234" rx="64" ry="7" fill="var(--text)" opacity=".07"/>
    <ellipse cx="104" cy="224" rx="18" ry="9" fill="var(--ink-press)"/><ellipse cx="152" cy="224" rx="18" ry="9" fill="var(--ink-press)"/>
    <g class="m-body">
      <path d="M70,58 H160 L194,92 V206 A12,12 0 0 1 182,218 H74 A12,12 0 0 1 62,206 V70 A12,12 0 0 1 70,58 Z" fill="var(--ink-soft)" stroke="var(--ink)" stroke-width="6" stroke-linejoin="round"/>
      <path d="M160,58 V84 A8,8 0 0 0 168,92 H194" fill="none" stroke="var(--ink)" stroke-width="6" stroke-linejoin="round"/>
      <g class="m-eyes">${eye(104)}${eye(152)}</g>
      <ellipse cx="88" cy="152" rx="10" ry="6" fill="#FF8FA3" opacity=".55"/><ellipse cx="168" cy="152" rx="10" ry="6" fill="#FF8FA3" opacity=".55"/>
      <path d="M116,152 Q128,165 140,152" fill="none" stroke="var(--text)" stroke-width="4.5" stroke-linecap="round"/>
      <rect class="m-l1" x="88" y="178" width="80" height="7" rx="3.5" fill="var(--ink)" opacity=".35"/>
      <rect class="m-l2" x="88" y="192" width="56" height="7" rx="3.5" fill="var(--ink)" opacity=".35"/>
    </g>
    <g class="m-phones">
      <path d="M46,120 A82,82 0 0 1 210,120" fill="none" stroke="var(--ink)" stroke-width="10" stroke-linecap="round"/>
      <rect x="30" y="104" width="30" height="50" rx="14" fill="var(--rec)"/><rect x="196" y="104" width="30" height="50" rx="14" fill="var(--rec)"/>
    </g>
  </svg>`;
}

/* words that appear inside the notes follow the notes' language; the app itself stays English */
const LABELS = {
  en: { points: "Key points", topics: "Topics", hint: "Click a time to listen", terms: "Terms", exam: "Exam", show: "Show answer" },
  ar: { points: "النقاط الرئيسية", topics: "المواضيع", hint: "اضغط على الوقت للاستماع", terms: "المصطلحات", exam: "امتحان", show: "أظهر الإجابة" },
  he: { points: "נקודות עיקריות", topics: "נושאים", hint: "לחצו על זמן כדי להאזין", terms: "מונחים", exam: "מבחן", show: "הצג תשובה" },
};
const LANG_NAME = { en: "English", ar: "Arabic", he: "Hebrew" };
const isRtl = l => l === "ar" || l === "he";
// short confirmation at the top of the window
let toastTimer = 0;
function toast(text) {
  let t = $("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = text; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
let appLang = "en"; // one language for notes, practice questions and answers, everywhere in the app

async function api(url, opts = {}) {
  const headers = opts.body && typeof opts.body === "string" ? { "Content-Type": "application/json" } : {};
  const r = await fetch(url, { headers, ...opts });
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
}

/* ================= sidebar + routing ================= */
let lectures = [], current = null, pollTimer = null;
const busy = l => l.status === "queued" || l.status === "processing";

async function loadList() {
  const before = new Map(lectures.map(l => [l.id, l.status]));
  try { lectures = await api("/api/lectures"); } catch { return; }
  // tell the user when notes finish in the background
  for (const l of lectures) if (busy({ status: before.get(l.id) }) && l.status === "ready") notify(l);
  drawList();
  $("courses").innerHTML = [...new Set(lectures.map(l => l.course).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join("");
  clearTimeout(pollTimer);
  if (lectures.some(busy)) pollTimer = setTimeout(refreshAll, 4000);
}
async function refreshAll() {
  await loadList();
  if (current && location.hash.split("?")[0] === `#/l/${current.meta.id}` && current.meta.status !== "ready") openLecture(current.meta.id);
}
let courseFilter = "";
function drawRecent() {
  const recent = lectures.slice(0, 4);
  $("recent").innerHTML = recent.length ? `<div class="recent-head"><h2>Recent lectures</h2><a class="link" href="#/library">See all</a></div>
    <div class="recent-grid">${recent.map(l => `<a class="recent-card" href="#/l/${l.id}">
      <span class="lib-title">${esc(l.title)}</span>
      <span class="lib-meta">${busy(l) ? `<span class="dot"></span>Making notes` : l.status === "error" ? `<span class="dot error"></span>Needs attention` : esc([l.course, fmtDate(l.createdAt)].filter(Boolean).join(" · "))}</span>
    </a>`).join("")}</div>` : "";
}
function drawList() { // keeps the sidebar, home and library in step with the lecture list
  drawRecent();
  $("navBusy").classList.toggle("hidden", !lectures.some(busy));
  const latest = lectures.find(l => l.status === "ready");
  $("practiceLink").href = latest ? `#/l/${latest.id}?tab=practice` : "#/library";
  if (!$("viewLibrary").classList.contains("hidden")) drawLibrary();
}
function drawLibrary() {
  const courses = [...new Set(lectures.map(l => l.course).filter(Boolean))];
  if (courseFilter && !courses.includes(courseFilter)) courseFilter = "";
  $("courseFilter").innerHTML = courses.length > 1 ? ["", ...courses].map(c =>
    `<button type="button" data-course="${esc(c)}" aria-pressed="${c === courseFilter}">${c ? esc(c) : "All"}</button>`).join("") : "";
  const shown = lectures.filter(l => !courseFilter || l.course === courseFilter);
  $("libList").innerHTML = shown.length ? `<div class="block"><div class="rows">${shown.map(l => `
    <a class="lib-row" href="#/l/${l.id}">
      <span class="lib-title">${esc(l.title)}</span>
      <span class="lib-meta">${busy(l) ? `<span class="dot"></span>Making notes` : l.status === "error" ? `<span class="dot error"></span>Needs attention` : esc([l.course, fmtDate(l.createdAt), clock(l.duration)].filter(Boolean).join(" · "))}</span>
    </a>`).join("")}</div></div>`
    : `<div class="empty">${mascot(96)}<p>No lectures yet</p><p class="hint"><a class="link" href="#/new">Record your first one</a> or drop a recording here.</p></div>`;
}
$("courseFilter").onclick = e => { const b = e.target.closest("[data-course]"); if (b) { courseFilter = b.dataset.course; drawLibrary(); } };
function notify(l) {
  if (document.hasFocus() && current?.meta?.id === l.id) return;
  try {
    const n = new Notification("Your notes are ready", { body: l.title, silent: false });
    n.onclick = () => { window.focus(); location.hash = `#/l/${l.id}`; };
  } catch {}
}

function show(view) {
  for (const v of ["viewHome", "viewNew", "viewSearch", "viewChat", "viewLibrary", "viewLecture", "viewSetup"]) $(v).classList.toggle("hidden", v !== view);
  document.body.classList.toggle("setup-mode", view === "viewSetup" && !$("setupCancel").classList.contains("visible"));
}
function setNav(name) {
  for (const a of $("nav").querySelectorAll("[data-nav]")) a.toggleAttribute("aria-current", a.dataset.nav === name);
}
function route() {
  const h = location.hash || "#/";
  if (rec && h !== "#/new") { location.hash = "#/new"; return; } // stay on the recorder while recording
  if (h.startsWith("#/l/")) {
    const [id, qs] = h.slice(4).split("?");
    const p = new URLSearchParams(qs || "");
    setNav("library");
    return openLecture(id, { t: p.get("t"), tab: p.get("tab") });
  }
  current = null;
  if (h === "#/new") {
    setNav(""); show("viewNew");
    $("recDate").textContent = new Date().toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
    if (!stream) requestAnimationFrame(drawWave);
    if (!rec && !$("fCourse").value && lectures[0]?.course) $("fCourse").value = lectures[0].course;
    checkRecovery();
    return;
  }
  if (h === "#/search") { setNav("search"); show("viewSearch"); $("searchIn").focus(); return; }
  if (h === "#/chat") { setNav("chat"); show("viewChat"); openLibChat(); return; }
  if (h === "#/library") { setNav("library"); show("viewLibrary"); drawLibrary(); return; }
  setNav("home"); show("viewHome");
  const hr = new Date().getHours();
  $("greet").textContent = hr < 12 ? "Good morning!" : hr < 18 ? "Good afternoon!" : "Good evening!";
  if (!$("homeMascot").firstChild) $("homeMascot").innerHTML = mascot(64, "hello");
}
window.addEventListener("hashchange", route);

/* ================= recording (saved to disk every 10 s) ================= */
let rec = null, stream = null, rid = null, chunks = [], uploads = Promise.resolve(), uploadFailed = false;
let startedAt = 0, pausedMs = 0, pauseStart = 0, raf = 0, wakeLock = null, lastSound = 0, silenceTimer = 0;

// 00:00.00 (or 1:02:03.45 past an hour)
function stopwatch(ms) {
  const cs = Math.floor(ms / 10) % 100, s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
  const two = n => String(n).padStart(2, "0");
  return (h ? `${h}:${two(m)}` : two(m)) + `:${two(sec)}.${two(cs)}`;
}
const elapsed = () => Date.now() - startedAt - pausedMs - (rec?.state === "paused" ? Date.now() - pauseStart : 0);

function setRecUI(state) { // idle | recording | paused | saving
  const box = $("recBox");
  box.classList.toggle("on", state === "recording");
  box.classList.toggle("paused", state === "paused");
  document.body.classList.toggle("recording", state !== "idle");
  $("recBtn").classList.toggle("hidden", state !== "idle");
  $("pauseBtn").classList.toggle("hidden", state === "idle");
  $("stopBtn").classList.toggle("hidden", state === "idle");
  $("pauseBtn").disabled = $("stopBtn").disabled = state === "saving";
  const paused = state === "paused";
  $("pauseBtn").setAttribute("aria-label", paused ? "Resume" : "Pause");
  $("pauseBtn").querySelector("use").setAttribute("href", paused ? "#i-play" : "#i-pause");
  $("recState").textContent = { idle: "Ready to record", recording: "Recording", paused: "Paused", saving: "Saving" }[state];
  $("fCourse").readOnly = state === "saving";
}

$("recBtn").onclick = startRecording;
$("pauseBtn").onclick = () => {
  if (!rec) return;
  if (rec.state === "recording") { rec.pause(); pauseStart = Date.now(); setRecUI("paused"); }
  else { rec.resume(); pausedMs += Date.now() - pauseStart; lastSound = Date.now(); setRecUI("recording"); }
};
$("stopBtn").onclick = () => rec && stopRecording();

async function startRecording() {
  $("newErr").textContent = "";
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch { $("newErr").textContent = "LectureBuddy can't use the microphone. Check that one is connected and allowed in Windows privacy settings."; return; }

  chunks = []; uploadFailed = false; uploads = Promise.resolve();
  try { rid = (await api("/api/recordings", { method: "POST", body: JSON.stringify({ course: $("fCourse").value.trim() }) })).rid; }
  catch { rid = null; }

  const type = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4"].find(t => MediaRecorder.isTypeSupported(t));
  try { rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : {}); }
  catch {
    stream.getTracks().forEach(t => t.stop()); stream = null;
    if (rid) api(`/api/recordings/${rid}`, { method: "DELETE" }).catch(() => {});
    rid = null; $("newErr").textContent = "Recording couldn't start. Try again, or upload a recording instead."; return;
  }
  rec.ondataavailable = e => {
    if (!e.data.size) return;
    chunks.push(e.data); // kept in memory too, as a backup
    if (rid) uploads = uploads.then(() => fetch(`/api/recordings/${rid}/chunk`, { method: "POST", body: e.data }))
      .then(r => { if (!r.ok) uploadFailed = true; }).catch(() => { uploadFailed = true; });
  };
  rec.start(10000);
  startedAt = lastSound = Date.now(); pausedMs = 0;
  setRecUI("recording");
  silenceTimer = setInterval(() => {
    $("recSilent").classList.toggle("hidden", rec?.state !== "recording" || Date.now() - lastSound < 12000);
  }, 1000);
  listen();
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
}

function stopRecording() {
  if (rec.state === "paused") pausedMs += Date.now() - pauseStart;
  setRecUI("saving");
  rec.onstop = async () => {
    const mime = rec.mimeType || "audio/webm";
    clearInterval(silenceTimer); cancelAnimationFrame(raf);
    stream.getTracks().forEach(t => t.stop());
    wakeLock?.release?.().catch(() => {});
    rec = stream = wakeLock = null;
    await uploads;
    try {
      let meta;
      if (rid && !uploadFailed) {
        meta = await api(`/api/recordings/${rid}/finish`, { method: "POST", body: JSON.stringify({ course: $("fCourse").value.trim() }) });
      } else {
        const ext = mime.includes("ogg") ? "ogg" : mime.includes("mp4") ? "m4a" : "webm";
        meta = await uploadFile(new File([new Blob(chunks, { type: mime })], `recording.${ext}`, { type: mime }));
        if (rid) api(`/api/recordings/${rid}`, { method: "DELETE" }).catch(() => {});
      }
      resetRecorder();
      await loadList();
      location.hash = `#/l/${meta.id}`;
    } catch (err) {
      resetRecorder();
      $("newErr").textContent = err.message;
    }
  };
  rec.stop();
}
function resetRecorder() {
  setRecUI("idle");
  $("recTime").textContent = "00:00.00";
  $("recSilent").classList.add("hidden");
  chunks = []; rid = null; wave = []; drawWave();
}

/* the waveform: mirrored bars that scroll left as the lecture goes on */
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let wave = [], lastPush = 0;
function fitCanvas(c) {
  const r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  const W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
  if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
  const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return [g, r.width, r.height];
}
function drawWave() {
  const c = $("wave"); if (!c.offsetParent) return;
  const [g, w, h] = fitCanvas(c);
  g.clearRect(0, 0, w, h);
  const bar = 2.4, gap = 1.6, step = bar + gap, n = Math.floor(w * 0.86 / step), mid = h / 2;
  const paused = rec?.state === "paused";
  const css = getComputedStyle(document.documentElement);
  const ink = css.getPropertyValue("--text").trim(), quiet = css.getPropertyValue("--muted").trim();
  for (let i = 0; i < n; i++) {
    const v = wave[wave.length - n + i];           // newest bar on the right
    const x = i * step + (w - n * step) / 2;
    if (v === undefined) {                          // not recorded yet: a quiet dotted line
      g.fillStyle = quiet; g.globalAlpha = .35;
      g.fillRect(x, mid - 1, bar, 2); g.globalAlpha = 1;
      continue;
    }
    const bh = Math.max(2, v * (h - 8));
    g.fillStyle = paused ? quiet : ink;
    g.beginPath(); g.roundRect(x, mid - bh / 2, bar, bh, 1.2); g.fill();
  }
}
function listen() {
  const ctx = new AudioContext(), an = ctx.createAnalyser();
  an.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Uint8Array(an.fftSize);
  wave = [];
  let peakSince = 0;
  const loop = () => {
    if (!stream) { ctx.close(); return; }
    if (rec?.state === "recording") {
      an.getByteTimeDomainData(buf);
      let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
      if (peak > 4) lastSound = Date.now();
      peakSince = Math.max(peakSince, peak);
      if (Date.now() - lastPush > (calm.matches ? 250 : 55)) {
        // a little randomness keeps neighbouring bars from looking identical
        const v = Math.min(1, Math.pow(peakSince / 128, 0.6) * 1.4) * (0.55 + Math.random() * 0.45);
        wave.push(v); if (wave.length > 400) wave.shift();
        peakSince = 0; lastPush = Date.now();
      }
    }
    $("recTime").textContent = stopwatch(elapsed());
    drawWave();
    raf = requestAnimationFrame(loop);
  };
  loop();
}
window.addEventListener("beforeunload", e => { if (rec) { e.preventDefault(); e.returnValue = ""; } });
window.addEventListener("resize", () => drawWave());

/* recover a recording that was cut off (crash, closed app, power loss) */
async function checkRecovery() {
  let list = [];
  try { list = await api("/api/recordings/unfinished"); } catch {}
  $("recover").innerHTML = list.slice(0, 1).map(r => `
    <div class="recover" data-rid="${r.rid}">
      <span>A recording from ${fmtDate(r.startedAt)} (about ${r.minutes} min) wasn't saved</span>
      <span><button class="btn primary" data-act="keep" type="button">Make notes from it</button>
      <button class="btn" data-act="drop" type="button">Discard</button></span>
    </div>`).join("");
}
$("recover").onclick = async e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const id = b.closest(".recover").dataset.rid;
  b.disabled = true;
  try {
    if (b.dataset.act === "keep") {
      const meta = await api(`/api/recordings/${id}/finish`, { method: "POST", body: "{}" });
      await loadList(); location.hash = `#/l/${meta.id}`;
    } else {
      if (!confirm("Discard this recording? It can't be recovered.")) { b.disabled = false; return; }
      await api(`/api/recordings/${id}`, { method: "DELETE" });
    }
  } catch (err) { $("newErr").textContent = err.message; }
  checkRecovery();
};

/* ================= upload (button or drag & drop) ================= */
$("fileIn").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (!f) return; if (location.hash !== "#/new") location.hash = "#/new"; uploadAndOpen(f); };
let dragDepth = 0;
document.addEventListener("dragenter", e => { if (rec || !e.dataTransfer?.types?.includes("Files")) return; e.preventDefault(); dragDepth++; document.body.classList.add("drop-over"); });
document.addEventListener("dragleave", () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("drop-over"); } });
document.addEventListener("dragover", e => e.preventDefault());
document.addEventListener("drop", e => {
  e.preventDefault(); dragDepth = 0; document.body.classList.remove("drop-over");
  const f = e.dataTransfer.files[0];
  if (!f || rec) return;
  if (location.hash !== "#/new") location.hash = "#/new";
  if (!/^(audio|video)\//.test(f.type) && !/\.(mp3|m4a|wav|ogg|webm|aac|flac|mp4|mov|mkv)$/i.test(f.name)) { $("newErr").textContent = "That's not an audio or video file."; return; }
  uploadAndOpen(f);
});
async function uploadAndOpen(file) {
  $("newErr").textContent = "";
  try { const meta = await uploadFile(file); await loadList(); location.hash = `#/l/${meta.id}`; }
  catch (err) { $("newErr").textContent = err.message; }
}
function uploadFile(file) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("audio", file);
    fd.append("course", $("fCourse").value.trim());
    $("upProg").classList.remove("hidden");
    $("upLabel").textContent = "Uploading"; $("upBar").style.width = "0"; $("upPct").textContent = "";
    const x = new XMLHttpRequest();
    x.open("POST", "/api/lectures");
    x.upload.onprogress = e => {
      if (!e.lengthComputable) return;
      const p = Math.round(e.loaded / e.total * 100);
      $("upPct").textContent = p + "%"; $("upBar").style.width = p + "%";
      if (p === 100) { $("upLabel").textContent = "Preparing the audio"; $("upPct").textContent = ""; }
    };
    x.onload = () => {
      $("upProg").classList.add("hidden");
      let data = {}; try { data = JSON.parse(x.responseText); } catch {}
      x.status >= 400 ? reject(new Error(data.error || "The upload failed. Please try again.")) : resolve(data);
    };
    x.onerror = () => { $("upProg").classList.add("hidden"); reject(new Error("The upload failed. Please try again.")); };
    x.send(fd);
  });
}

/* ================= lecture ================= */
const STAGES = [["queued", "Waiting for its turn"], ["sending", "Sending the audio to Gemini"], ["listening", "Listening to the lecture"], ["writing", "Writing your notes"]];

async function openLecture(id, opts = {}) {
  show("viewLecture");
  let data;
  try { data = await api(`/api/lectures/${id}?lang=${appLang}`); }
  catch { if (location.hash.split("?")[0] === `#/l/${id}`) location.hash = "#/library"; return; }
  if (location.hash.split("?")[0] !== `#/l/${id}`) return; // the user moved on meanwhile
  const wasReady = current?.meta?.id === id && current.meta.status === "ready" && current.lang === data.lang && !!current.notes;
  current = data;
  drawList();
  const m = data.meta;
  $("lecMeta").textContent = [m.course, fmtDate(m.createdAt), clock(m.duration)].filter(Boolean).join(" · ");
  if (document.activeElement !== $("lecTitle")) $("lecTitle").textContent = m.title;
  $("lecExport").classList.toggle("hidden", m.status !== "ready");

  if (m.status !== "ready") {
    $("lecReady").classList.add("hidden");
    if (m.status === "error") {
      $("lecState").innerHTML = `<div class="state"><p class="status err">${esc(m.error || "Something went wrong while making the notes.")}</p><button class="btn" id="retry" type="button" style="margin-top:16px">Try again</button></div>`;
      return;
    }
    const now = m.status === "queued" ? "queued" : (m.stage || "sending");
    const idx = STAGES.findIndex(s => s[0] === now);
    const mins = Math.max(1, Math.round((m.duration || 0) / 2700));
    const steps = STAGES.filter((s, i) => !(i === 0 && now !== "queued"));
    const pos = steps.findIndex(s => s[0] === now) + 1;
    $("lecState").innerHTML = `<div class="making">
      <div class="making-mascot">${mascot(132, "working")}</div>
      <h2 class="making-title">${now === "queued" ? "Waiting for its turn" : "Making your notes"}</h2>
      <p class="making-step">${now === "queued" ? "Another lecture is being processed first" : `Step ${pos} of ${steps.length}`}</p>
      <ol class="stages">${steps.map(s => { const i = STAGES.indexOf(s); return `<li class="${i < idx ? "done" : i === idx ? "now" : ""}">${s[1]}</li>`; }).join("")}</ol>
      <p class="note">Usually takes ${mins === 1 ? "a minute or two" : `about ${mins} minutes`}. You can record or open other lectures meanwhile. We'll let you know when it's ready.</p>
    </div>`;
    if (!pollTimer) pollTimer = setTimeout(refreshAll, 4000);
    return;
  }
  $("lecState").innerHTML = "";
  $("lecReady").classList.remove("hidden");
  if (!wasReady) {
    $("audio").src = `/media/${m.id}/audio.mp3`;
    drawLangs();
    if (!data.notes) { translateTo(data.lang); }
    else { drawNotes(data.notes, data.lang); drawPractice(data.notes.questions || [], data.lang); }
    drawChat();
    selectTab("notes");
    window.scrollTo(0, 0);
  }
  if (opts.tab) selectTab(opts.tab);
  if (opts.t != null && opts.t !== "") { const a = $("audio"); const go = () => { a.currentTime = Number(opts.t); a.play().catch(() => {}); };
    a.readyState >= 1 ? go() : a.addEventListener("loadedmetadata", go, { once: true }); }
}
document.addEventListener("click", async e => {
  const rb = e.target.closest("#retry");
  if (rb && current) {
    const id = current.meta.id; rb.disabled = true;
    try { await api(`/api/lectures/${id}/retry`, { method: "POST" }); await loadList(); openLecture(id); }
    catch (err) { rb.disabled = false; toast(err.message); }
  }
  const t = e.target.closest("[data-seek]");
  if (t) { const a = $("audio"); a.currentTime = Number(t.dataset.seek); a.play().catch(() => {}); }
});

/* rename: click the title, type, press Enter */
$("lecTitle").addEventListener("keydown", e => {
  if (e.key === "Enter") { e.preventDefault(); e.target.blur(); }
  if (e.key === "Escape") { e.target.textContent = current.meta.title; e.target.blur(); }
});
$("lecTitle").addEventListener("blur", async e => {
  const title = e.target.textContent.trim();
  if (!current || !title || title === current.meta.title) { e.target.textContent = current?.meta?.title || ""; return; }
  try { current.meta = await api(`/api/lectures/${current.meta.id}`, { method: "PATCH", body: JSON.stringify({ title }) }); loadList(); }
  catch { e.target.textContent = current.meta.title; }
});

$("lecDelete").onclick = async () => {
  if (!current || !confirm(`Delete "${current.meta.title}"? The recording and notes will be removed from this computer.`)) return;
  try { await api(`/api/lectures/${current.meta.id}`, { method: "DELETE" }); }
  catch (err) { toast(err.message); return; }
  current = null; await loadList(); location.hash = "#/library";
};

/* export notes as a Markdown file */
$("lecExport").onclick = () => {
  if (!current?.notes) return;
  const { meta: m, notes: n } = current;
  const md = [
    `# ${m.title}`, `${[m.course, fmtDate(m.createdAt), clock(m.duration)].filter(Boolean).join(" · ")}`, "",
    "## Summary", n.summary || "", "",
    "## Key points", ...(n.key_points || []).map(p => `- ${p}`), "",
    "## Topics", ...(n.topics || []).flatMap(t => [`### ${t.title} (${t.time})`, t.notes, ""]),
    "## Terms", ...(n.terms || []).map(t => `- **${t.term}** (${t.time}): ${t.explanation}`), "",
    "## Practice questions", ...(n.questions || []).flatMap((q, i) => [
      `${i + 1}. ${q.question}`, ...(q.kind === "multiple" ? (q.options || []).map(o => `   - ${o}`) : []),
      `   **Answer:** ${q.answer}. ${q.explanation}`, ""]),
  ].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
  a.download = `${m.title.replace(/[\\/:*?"<>|]+/g, "").slice(0, 80) || "notes"}.md`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/* show a lecture's notes in English, Arabic or Hebrew (translated once, then kept) */
function drawLangs() {
  for (const b of $("lecLangs").querySelectorAll("[data-lang]")) {
    b.setAttribute("aria-pressed", String(b.dataset.lang === current.lang));
    b.title = `Notes, practice and answers in ${LANG_NAME[b.dataset.lang]}`;
  }
}
async function translateTo(lang) {
  const id = current.meta.id;
  current.lang = lang; drawLangs();
  const waiting = `<div class="making small" dir="ltr">${mascot(96, "working")}<h2 class="making-title">Translating to ${LANG_NAME[lang]}</h2><p class="making-step">Usually takes under a minute</p></div>`;
  $("pNotes").innerHTML = waiting; $("pPractice").innerHTML = waiting;
  try {
    const { notes } = await api(`/api/lectures/${id}/translate`, { method: "POST", body: JSON.stringify({ lang }) });
    if (current?.meta?.id !== id || current.lang !== lang) return;
    current.notes = notes; current.available = [...new Set([...(current.available || []), lang])];
    drawNotes(notes, lang); drawPractice(notes.questions || [], lang); drawLangs();
  } catch (err) {
    if (current?.meta?.id !== id) return;
    $("pNotes").innerHTML = $("pPractice").innerHTML = `<div class="making small" dir="ltr">${mascot(96)}<p class="status err">${esc(err.message)}</p><button class="btn" type="button" data-lang-retry="${lang}">Try again</button></div>`;
  }
}
// show the open lecture in a language: saved copy if there is one, otherwise translate it once
async function showLectureIn(lang) {
  if (!current?.notes && current?.meta?.status !== "ready") return;
  if (current.lang === lang && current.notes) return;
  const id = current.meta.id;
  if (current.available?.includes(lang) || current.original === lang) {
    let data;
    try { data = await api(`/api/lectures/${id}?lang=${lang}`); } catch { return translateTo(lang); }
    if (current?.meta?.id !== id) return;
    if (!data.notes || data.lang !== lang) return translateTo(lang);
    Object.assign(current, { notes: data.notes, lang: data.lang, available: data.available });
    drawNotes(data.notes, lang); drawPractice(data.notes.questions || [], lang); drawLangs();
  } else translateTo(lang);
}
// change the app-wide language (sidebar menu or the switch on a lecture)
async function setAppLang(lang) {
  if (!LANG_NAME[lang]) return;
  const changed = lang !== appLang;
  appLang = lang; $("langSel").value = lang;
  if (current) showLectureIn(lang);
  if (changed) {
    try { await api("/api/settings", { method: "POST", body: JSON.stringify({ notesLang: lang }) }); } catch {}
    toast(`Notes, practice questions and answers are now in ${LANG_NAME[lang]}`);
  }
}
$("lecLangs").onclick = e => { const b = e.target.closest("[data-lang]"); if (b) setAppLang(b.dataset.lang); };
document.addEventListener("click", e => { const b = e.target.closest("[data-lang-retry]"); if (b) translateTo(b.dataset.langRetry); });

function selectTab(name) {
  for (const b of $("tabs").querySelectorAll("button")) b.setAttribute("aria-selected", String(b.dataset.tab === name));
  for (const p of document.querySelectorAll(".panel")) p.classList.toggle("hidden", p.dataset.panel !== name);
  if (name === "ask") $("askIn").focus();
}
$("tabs").onclick = e => { const b = e.target.closest("[data-tab]"); if (b) selectTab(b.dataset.tab); };

/* notes: summary → key points → topics → terms */
function drawNotes(n, lang = "en") {
  const L = LABELS[lang] || LABELS.en;
  $("pNotes").dir = isRtl(lang) ? "rtl" : "ltr"; $("pNotes").lang = lang;
  const point = p => {
    const exam = /^exam:\s*/i.test(p);
    const text = p.replace(/^exam:\s*/i, "").replace(/^./, c => c.toUpperCase());
    return `<li>${exam ? `<span class="exam">${L.exam}</span>` : ""}${esc(text)}</li>`;
  };
  $("pNotes").innerHTML = `<div class="notes-grid">
    <div class="notes-main">
    <p class="summary">${esc(n.summary)}</p>
    ${n.audio_issues ? `<p class="issues">${esc(n.audio_issues)}</p>` : ""}
    <section class="block">
      <h2 class="block-h">${L.topics} <span class="h2-hint">${L.hint}</span></h2>
      <div class="rows">${(n.topics || []).map(t => `
        <article class="topic">${chip(t.time)}<div><h3>${esc(t.title)}</h3><p>${esc(t.notes)}</p></div></article>`).join("")}</div>
    </section>
    </div>
    <aside class="notes-side">
    <section class="block">
      <h2 class="block-h">${L.points}</h2>
      <ul class="points">${(n.key_points || []).map(point).join("")}</ul>
    </section>
    ${(n.terms || []).length ? `<section class="block">
      <h2 class="block-h">${L.terms}</h2>
      <dl class="terms rows">${n.terms.map(t => `<div><dt>${esc(t.term)} ${chip(t.time)}</dt><dd>${esc(t.explanation)}</dd></div>`).join("")}</dl>
    </section>` : ""}
    </aside></div>`;
}

/* practice */
function drawPractice(qs, lang = current?.lang || "en") {
  const L = LABELS[lang] || LABELS.en;
  let answered = 0, right = 0;
  const score = () => answered ? `${right} of ${answered} correct` : `${qs.length} ${qs.length === 1 ? "question" : "questions"} · answer, then check`;
  $("pPractice").innerHTML = `<div class="score-row"><p class="score" id="score">${score()}</p><button type="button" class="link" id="practiceReset">Start over</button></div>` + qs.map(q => `
    <div class="q" dir="${isRtl(lang) ? "rtl" : "ltr"}" lang="${lang}">
      <div class="q-top"><h3>${esc(q.question)}</h3>${chip(q.time)}</div>
      ${q.kind === "multiple"
        ? `<div class="opts">${q.options.map((o, k) => `<button type="button" class="opt" data-k="${k}">${esc(o)}</button>`).join("")}</div>`
        : `<button type="button" class="link reveal">${L.show}</button>`}
      <div class="answer hidden"><b>${esc(q.answer)}</b><p>${esc(q.explanation)}</p></div>
    </div>`).join("");
  const cards = [...$("pPractice").querySelectorAll(".q")];
  $("pPractice").onclick = e => {
    if (e.target.closest("#practiceReset")) return drawPractice(qs, lang);
    const card = e.target.closest(".q"); if (!card) return;
    const q = qs[cards.indexOf(card)];
    const opt = e.target.closest(".opt");
    if (opt && !opt.disabled) {
      const ok = q.options[+opt.dataset.k].trim() === String(q.answer).trim();
      card.querySelectorAll(".opt").forEach((b, k) => { b.disabled = true; if (q.options[k].trim() === String(q.answer).trim()) b.classList.add("right"); });
      if (!ok) opt.classList.add("wrong");
      answered++; if (ok) right++;
      $("score").textContent = score();
      card.querySelector(".answer").classList.remove("hidden");
    }
    if (e.target.closest(".reveal")) { e.target.remove(); card.querySelector(".answer").classList.remove("hidden"); }
  };
}

/* ask */
const IDEAS = ["What will probably be on the exam?", "Explain the hardest part simply", "Give me an example of the main idea"];
function drawChat() {
  const chat = current?.chat || [];
  $("chat").innerHTML = chat.length
    ? chat.map(m => m.role === "model" ? `<div class="msg model"><span class="avatar">${mascot(28)}</span><div dir="auto">${withChips(esc(m.text))}</div></div>` : `<div class="msg user" dir="auto">${esc(m.text)}</div>`).join("")
    : `<div class="empty small">${mascot(72)}<p class="hint">Ask me anything about this lecture. I'll answer only from it, with the time so you can listen to that part.</p></div>
       <div class="ideas">${IDEAS.map(i => `<button type="button" data-idea="${esc(i)}">${esc(i)}</button>`).join("")}</div>`;
}
$("chat").onclick = e => { const b = e.target.closest("[data-idea]"); if (b) { $("askIn").value = b.dataset.idea; $("askForm").requestSubmit(); } };
$("askForm").onsubmit = async e => {
  e.preventDefault();
  const q = $("askIn").value.trim(); if (!q || !current) return;
  const lec = current;
  $("askIn").value = "";
  lec.chat = [...(lec.chat || []), { role: "user", text: q }];
  drawChat();
  $("chat").insertAdjacentHTML("beforeend", `<div class="msg model thinking"><span class="avatar">${mascot(28, "working")}</span><div class="hint">Looking through the lecture…</div></div>`);
  const btn = $("askForm").querySelector("button"); btn.disabled = true;
  try {
    const { answer } = await api(`/api/lectures/${lec.meta.id}/ask`, { method: "POST", body: JSON.stringify({ question: q, lang: appLang }) });
    lec.chat.push({ role: "model", text: answer });
  } catch (err) { lec.chat.push({ role: "model", text: err.message }); }
  btn.disabled = false;
  if (current !== lec) return;
  drawChat();
  window.scrollTo({ top: document.body.scrollHeight });
  $("askIn").focus();
};

/* ================= Gemini key (first run + settings) ================= */
function openSetup(changing) {
  $("setupTitle").textContent = changing ? "Change Gemini key" : "Connect Gemini";
  $("setupCancel").classList.toggle("hidden", !changing);
  $("setupCancel").classList.toggle("visible", !!changing);
  $("keyErr").textContent = "";
  show("viewSetup");
  $("keyIn").focus();
}
$("settingsBtn").onclick = () => { if (!rec) openSetup(true); };
$("setupCancel").onclick = () => route();
$("setupForm").onsubmit = async e => {
  e.preventDefault();
  const key = $("keyIn").value.trim();
  if (!key) { $("keyErr").textContent = "Paste your key first."; return; }
  $("keyErr").textContent = ""; $("keySave").disabled = true; $("keySave").textContent = "Checking";
  try {
    await api("/api/key", { method: "POST", body: JSON.stringify({ key }) });
    $("keyIn").value = "";
    $("setupCancel").classList.remove("visible");
    start();
  } catch (err) { $("keyErr").textContent = err.message; }
  $("keySave").disabled = false; $("keySave").textContent = "Connect";
};

/* ================= notes language (for new lectures) ================= */
$("langSel").onchange = e => setAppLang(e.target.value);

/* ================= start ================= */
// intro card on the recorder page, until "Don't show this again"
let prefs = {};
async function loadPrefs() {
  try { prefs = await (await fetch("/api/prefs")).json(); } catch {}
  $("promo").classList.toggle("hidden", !!prefs.promoHidden);
}
$("promoHide").onclick = async () => {
  $("promo").classList.add("hidden");
  prefs.promoHidden = true;
  try { await fetch("/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ promoHidden: true }) }); } catch {}
};
$("promoRec").onclick = () => { location.hash = "#/new"; setTimeout(() => $("recBtn").click(), 50); };

/* ================= chat across all lectures ================= */
let libChat = null;
// [L2 12:40] or [L1 3:20, L2] → links that open the lecture at that moment
function withRefs(html, refs) {
  return html.replace(/\[((?:L\d+(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?[,;\s]*)+)\]/g, (all, inner) => {
    const parts = inner.split(/[,;]/).map(s => s.trim()).filter(Boolean).map(p => {
      const [, lab, t] = p.match(/^(L\d+)(?:\s+(\S+))?$/) || [];
      const r = refs?.[lab]; if (!r) return null;
      const s = toSeconds(t);
      return `<a class="ref" href="#/l/${r.id}${s !== null ? `?t=${s}` : ""}">${esc(r.title)}${t ? ` · ${esc(t)}` : ""}</a>`;
    });
    return parts.every(Boolean) ? parts.join(" ") : all;
  });
}
const LIB_IDEAS = ["What should I study for the exam?", "Summarize this week's lectures", "Which lecture explained stacks?"];
function drawLibChat() {
  const list = libChat || [];
  $("chatClear").classList.toggle("hidden", !list.length);
  $("libChat").innerHTML = list.length
    ? list.map(m => m.role === "model" ? `<div class="msg model"><span class="avatar">${mascot(28)}</span><div dir="auto">${withRefs(esc(m.text), m.refs)}</div></div>` : `<div class="msg user" dir="auto">${esc(m.text)}</div>`).join("")
    : `<div class="empty small">${mascot(72)}<p class="hint">Ask me about any of your lectures. My answers link to the lecture and the minute it was said.</p></div>
       <div class="ideas">${LIB_IDEAS.map(i => `<button type="button" data-idea="${esc(i)}">${esc(i)}</button>`).join("")}</div>`;
}
let libChatLoad = null;
async function openLibChat() {
  libChatLoad ||= api("/api/chat").then(c => { libChat = Array.isArray(c) ? c : []; }, () => { libChat = []; });
  await libChatLoad;
  drawLibChat();
  if (!pendingAsk) $("libAskIn").focus();
}
let pendingAsk = null;
async function askLibrary(q) {
  libChat = libChat || [];
  libChat.push({ role: "user", text: q });
  drawLibChat();
  $("libChat").insertAdjacentHTML("beforeend", `<div class="msg model thinking"><span class="avatar">${mascot(28, "working")}</span><div class="hint">Looking through your lectures…</div></div>`);
  window.scrollTo({ top: document.body.scrollHeight });
  const btn = $("libAsk").querySelector("button"); btn.disabled = true;
  try { const { answer, refs } = await api("/api/ask", { method: "POST", body: JSON.stringify({ question: q, lang: appLang }) }); libChat.push({ role: "model", text: answer, refs }); }
  catch (err) { libChat.push({ role: "model", text: err.message }); }
  btn.disabled = false;
  drawLibChat();
  window.scrollTo({ top: document.body.scrollHeight });
  $("libAskIn").focus();
}
$("libAsk").onsubmit = e => { e.preventDefault(); const q = $("libAskIn").value.trim(); if (!q) return; $("libAskIn").value = ""; askLibrary(q); };
$("libChat").onclick = e => { const b = e.target.closest("[data-idea]"); if (b) askLibrary(b.dataset.idea); };
$("chatClear").onclick = async () => {
  try { await api("/api/chat", { method: "DELETE" }); libChat = []; drawLibChat(); } catch (err) { toast(err.message); }
};
$("homeAsk").onsubmit = async e => {
  e.preventDefault();
  const q = $("homeAskIn").value.trim(); if (!q) return;
  $("homeAskIn").value = ""; pendingAsk = q;
  location.hash = "#/chat";
  await openLibChat(); pendingAsk = null;
  askLibrary(q);
};

/* ================= search ================= */
let searchTimer = 0;
$("searchIn").oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 200); };
async function runSearch() {
  const q = $("searchIn").value.trim();
  if (q.length < 2) { $("searchOut").innerHTML = ""; return; }
  let res = [];
  try { res = await api(`/api/search?q=${encodeURIComponent(q)}`); } catch {}
  if (q !== $("searchIn").value.trim()) return;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const mark = s => esc(s).replace(new RegExp(`(${words.map(w => esc(w)).join("|")})`, "gi"), "<mark>$1</mark>");
  $("searchOut").innerHTML = res.length ? res.map(r => `
    <section class="block">
      <a class="res-title" href="#/l/${r.id}">${esc(r.title)}</a>
      <p class="res-meta">${esc([r.course, fmtDate(r.createdAt)].filter(Boolean).join(" · "))}</p>
      <div class="rows">${r.hits.map(x => {
        const s = toSeconds(x.time);
        return `<a class="res-hit" href="#/l/${r.id}${s !== null ? `?t=${s}` : ""}">
          <span class="res-kind">${esc(x.kind)}${x.time ? ` · ${esc(x.time)}` : ""}</span>
          ${x.title ? `<b>${mark(x.title)}</b>` : ""}<span>${mark(x.text)}</span></a>`; }).join("")}</div>
    </section>`).join("") : `<div class="empty small">${mascot(72)}<p class="hint">I couldn't find "${esc(q)}" in your notes.</p></div>`;
}

async function start() {
  loadPrefs();
  let configured = true;
  try { const st = await api("/api/status"); configured = st.configured; $("appVersion").textContent = st.version ? `Version ${st.version}` : ""; if (st.notesLang) { appLang = st.notesLang; $("langSel").value = st.notesLang; } } catch {}
  if (!configured) { openSetup(false); return; }
  if ("Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
  await loadList();
  route();
}
start();
