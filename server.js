// LectureBuddy — lecture recordings → study notes, running locally.
// Desktop app: npm run app   ·   Browser: npm start → http://localhost:3000
import "dotenv/config";
import express from "express";
import multer from "multer";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import ffmpegPath from "ffmpeg-static";
import { GoogleGenAI, Type, createUserContent, createPartFromUri } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT !== undefined ? Number(process.env.PORT) : 3000;
// Google retires models often, so try a list in order and remember the first one that works.
// (gemini-2.5-flash is no longer offered to new keys.) Set GEMINI_MODEL to force one.
const MODELS = [...new Set([process.env.GEMINI_MODEL, "gemini-3.5-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite",
  "gemini-3-flash-preview", "gemini-2.5-flash-lite", "gemini-2.5-flash"].filter(Boolean))];
// HOME: where lectures and settings live. The desktop app points this at the user's app-data folder.
const HOME = process.env.LECTUREBUDDY_HOME || process.env.MACHBERET_HOME || path.join(__dirname, "data");
const DATA = path.join(HOME, "lectures");
const TMP = path.join(HOME, "tmp");
const CONFIG = path.join(HOME, "config.json");
await fs.mkdir(DATA, { recursive: true });
await fs.mkdir(TMP, { recursive: true });

// inside a packaged app the ffmpeg binary is unpacked next to the archive
const FFMPEG = ffmpegPath.replace("app.asar", "app.asar.unpacked");

let KEY = process.env.GEMINI_API_KEY || "";
// languages the study material can be written in (the app itself stays in English)
const LANGS = {
  en: "English",
  ar: "Arabic (clear Modern Standard Arabic, as used at Arab universities)",
  he: "Hebrew (clear academic Hebrew)",
};
let NOTES_LANG = "en";
let MODEL = MODELS[0];
try {
  const cfg = JSON.parse(await fs.readFile(CONFIG, "utf8"));
  if (!KEY) KEY = cfg.geminiKey || "";
  if (MODELS.includes(cfg.model) && !process.env.GEMINI_MODEL) MODEL = cfg.model;
  if (LANGS[cfg.notesLang]) NOTES_LANG = cfg.notesLang;
} catch {}
let ai = KEY ? new GoogleGenAI({ apiKey: KEY }) : null;

const app = express();
app.use((req, res, next) => {
  const host = String(req.headers.host || "");
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(host)) return res.status(403).end();
  const origin = req.headers.origin;
  if (origin && origin !== "null") {
    try { if (new URL(origin).host !== host) return res.status(403).json({ error: "Not allowed." }); }
    catch { return res.status(403).end(); }
  }
  next();
});
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/media", express.static(DATA)); // audio with range support for seeking

const upload = multer({ dest: TMP, limits: { fileSize: 1024 * 1024 * 1024 } }); // 1 GB

// ---------- storage helpers ----------
const dir = id => path.join(DATA, id);
const validId = id => /^[a-f0-9-]{36}$/.test(id);
async function readJSON(file, fallback = null) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return fallback; }
}
async function writeJSON(file, data) {
  const tmp = `${file}.${crypto.randomUUID()}.tmp`; // unique, so two writes never share a temp file
  await fs.writeFile(tmp, JSON.stringify(data, null, 2));
  await fs.rename(tmp, file);
}
// run read-modify-write updates of one file one after another, so no change is lost
const locks = new Map();
function serial(key, fn) {
  const next = (locks.get(key) || Promise.resolve()).catch(() => {}).then(fn);
  locks.set(key, next);
  next.finally(() => { if (locks.get(key) === next) locks.delete(key); }).catch(() => {});
  return next;
}
const getMeta = id => readJSON(path.join(dir(id), "meta.json"));
// patch is an object, or a function (current meta) => object
function setMeta(id, patch) {
  return serial("meta:" + id, async () => {
    const cur = await getMeta(id);
    if (!cur) throw new Error("This lecture was deleted.");
    const m = { ...cur, ...(typeof patch === "function" ? patch(cur) : patch), updatedAt: new Date().toISOString() };
    await writeJSON(path.join(dir(id), "meta.json"), m);
    return m;
  });
}
const updateConfig = patch => serial("config", async () => {
  const cfg = await readJSON(CONFIG, {});
  const next = { ...cfg, ...(typeof patch === "function" ? patch(cfg) : patch) };
  await writeJSON(CONFIG, next);
  return next;
});

// ---------- audio: compress to small mono mp3 ----------
function compress(input, output) {
  return new Promise((resolve, reject) => {
    const args = ["-y", "-i", input, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "32k", output];
    const p = spawn(FFMPEG, args);
    let log = "";
    p.stderr.on("data", d => { log += d.toString(); if (log.length > 200000) log = log.slice(-100000); });
    p.on("error", reject);
    p.on("close", code => {
      if (code !== 0) return reject(new Error("Couldn't read this audio file. Try another format (mp3, m4a, wav)."));
      const times = [...log.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
      const last = times.at(-1);
      const seconds = last ? (+last[1]) * 3600 + (+last[2]) * 60 + parseFloat(last[3]) : 0;
      resolve(Math.round(seconds));
    });
  });
}
const clock = s => {
  s = Math.max(0, Math.round(s));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
  const mm = String(m).padStart(h ? 2 : 1, "0"), ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

// ---------- prompts ----------
const NOTES_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING },
    summary: { type: Type.STRING },
    key_points: { type: Type.ARRAY, items: { type: Type.STRING } },
    topics: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { time: { type: Type.STRING }, title: { type: Type.STRING }, notes: { type: Type.STRING } },
        required: ["time", "title", "notes"],
        propertyOrdering: ["time", "title", "notes"],
      },
    },
    terms: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: { term: { type: Type.STRING }, explanation: { type: Type.STRING }, time: { type: Type.STRING } },
        required: ["term", "explanation", "time"],
        propertyOrdering: ["term", "explanation", "time"],
      },
    },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING },
          kind: { type: Type.STRING, enum: ["multiple", "open"] },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          answer: { type: Type.STRING },
          explanation: { type: Type.STRING },
          time: { type: Type.STRING },
        },
        required: ["question", "kind", "answer", "explanation", "time"],
        propertyOrdering: ["question", "kind", "options", "answer", "explanation", "time"],
      },
    },
    audio_issues: { type: Type.STRING },
  },
  required: ["title", "summary", "key_points", "topics", "terms", "questions", "audio_issues"],
  propertyOrdering: ["title", "summary", "key_points", "topics", "terms", "questions", "audio_issues"],
};

function notesPrompt(meta, lang = "en") {
  return `You are an experienced university teaching assistant preparing study material from a lecture recording.

About the recording:
- Course: ${meta.course || "not given"}
- Title the student gave: ${meta.title || "not given"}
- Recording length: ${clock(meta.duration || 0)}
- The lecture is mostly in Hebrew, sometimes with sentences or terms in English and Arabic.

Language rules:
${languageRules(lang)}

Accuracy rules:
- Use only what is said in the recording. Do not add outside knowledge and do not invent examples that were not given.
- Timestamps use the format M:SS or H:MM:SS from the start of the recording, and only times that exist in it (never past ${clock(meta.duration || 0)}).
- If part of the recording is unclear or silent, say so in "audio_issues". If everything is clear, return an empty string.

What to return:
1. "title": a short title describing what the lecture is about.
2. "summary": 120 to 200 words on what was taught and why it matters.
3. "key_points": 5 to 8 points the student must remember. If the lecturer said a point will be on the exam or is important for the exam, start that point with "Exam: ".
4. "topics": the topics in the order they were taught. For each: start time, title, and detailed notes (4 to 10 sentences) with the definitions, examples and explanations the lecturer gave. These notes are later used to answer student questions, so be thorough.
5. "terms": the important terms, each with a short explanation in the lecturer's words and the time it was explained.
6. "questions": 6 to 10 exam-style questions based on what the lecturer emphasized. Mix multiple-choice ("multiple", with 4 choices in "options" and "answer" identical to one of them) and open questions ("open", no options). Each with an explanation of the answer and the time in the lecture where it was covered.

Before writing, listen to the whole lecture and map its structure: the topics, where each one starts, and what the lecturer stressed or repeated.`;
}

function languageRules(lang) {
  if (lang === "en") return `- Write all study material in English.
- Keep technical terms exactly as the lecturer used them (for example Linked List, Big O).
- If the lecturer quotes something important in Hebrew or Arabic, give it in the original language followed by an English translation in parentheses.`;
  return `- Write all study material in ${LANGS[lang]}: the title, summary, key points, topic titles and notes, term explanations, and every question, option, answer and explanation.
- Keep technical terms in English the first time, next to the ${lang === "ar" ? "Arabic" : "Hebrew"} wording, for example ${lang === "ar" ? "قائمة مترابطة (Linked List)" : "רשימה מקושרת (Linked List)"}. Code, formulas and names stay as they are.
- The marker "Exam: " at the start of a key point stays exactly in English, followed by the point in ${lang === "ar" ? "Arabic" : "Hebrew"}.
- In multiple-choice questions, "answer" must be exactly identical to one of the options.`;
}
// answers come in the language the student picked, whatever language the question is in
const answerLanguage = lang => lang === "en"
  ? `- Answer in English, even if the question is written in another language.`
  : `- Answer in ${LANGS[lang]}, even if the question is written in another language. Keep technical terms in English next to the ${lang === "ar" ? "Arabic" : "Hebrew"} wording.`;

function askPrompt(meta, notes, question, history, lang = "en") {
  const topics = (notes.topics || []).map(t => `[${t.time}] ${t.title}\n${t.notes}`).join("\n\n");
  const terms = (notes.terms || []).map(t => `- ${t.term} [${t.time}]: ${t.explanation}`).join("\n");
  const past = (history || []).slice(-6).map(h => `${h.role === "user" ? "Student" : "Assistant"}: ${h.text}`).join("\n");
  return `You are a study assistant answering a student's questions about one lecture only.

Lecture: ${notes.title || meta.title} (course: ${meta.course || "not given"})

Summary:
${notes.summary}

Notes by topic (with times):
${topics}

Terms:
${terms}

Rules:
${answerLanguage(lang)}
- Keep it short and clear (up to 120 words unless more is really needed).
- Use only the material above. If the answer isn't in it, say that it wasn't covered in this lecture and point to what is related.
- Add the relevant time in the lecture in square brackets, for example [12:40], so the student can listen to that part.
- Keep technical terms as the lecturer used them.

${past ? `Conversation so far:\n${past}\n` : ""}
Student's question: ${question}`;
}

// ---------- Gemini calls with retry on rate limit ----------
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function withRetry(fn, tries = 3) {
  for (let i = 0; ; i++) {
    try { return await fn(); }
    catch (e) {
      const msg = String(e?.message || e);
      const limited = e?.status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
      if (!limited || i >= tries - 1) throw e;
      await sleep(65000); // wait for the per-minute window to reset
    }
  }
}
// generateContent on the remembered model; if Google says that model is gone or out of
// quota, move on to the next one in MODELS and remember it.
async function generate(params, { waitOnLimit = false } = {}) {
  const order = [MODEL, ...MODELS.filter(m => m !== MODEL)];
  const rounds = waitOnLimit ? 3 : 2;   // making notes can wait longer than a chat answer
  let lastErr;
  for (let round = 0; round < rounds; round++) {
    if (round) await sleep(waitOnLimit ? 30000 : 8000); // every model was busy: give Google a moment
    for (const m of order) {
      try {
        const r = await withRetry(() => ai.models.generateContent({ ...params, model: m }), 1);
        if (m !== MODEL) {
          MODEL = m;
          console.log(`  Using Gemini model ${m}`);
          try { await updateConfig({ model: m }); } catch {}
        }
        return r;
      } catch (e) {
        const msg = String(e?.message || e);
        const gone = e?.status === 404 || /NOT_FOUND|no longer available|not found for API|is not supported/i.test(msg);
        const limited = e?.status === 429 || /429|RESOURCE_EXHAUSTED|quota/i.test(msg);
        const busyNow = [500, 502, 503, 504].includes(e?.status) || /\b50[0234]\b|UNAVAILABLE|overloaded|high demand|INTERNAL|DEADLINE_EXCEEDED/i.test(msg);
        if (!gone && !limited && !busyNow) throw e;
        lastErr = e;
      }
    }
  }
  throw lastErr;
}
function friendly(e) {
  const msg = String(e?.message || e);
  if (/API key not valid|API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) return "That API key isn't valid. Copy it again from Google AI Studio.";
  if (/401|UNAUTHENTICATED|ACCESS_TOKEN_TYPE_UNSUPPORTED|invalid authentication/i.test(msg)) return "Google didn't accept this key. In Google AI Studio, create a new key, copy all of it, and paste it here.";
  if (/\b50[0234]\b|UNAVAILABLE|overloaded|high demand/i.test(msg)) return "Gemini is very busy right now. This usually passes in a few minutes. Try again soon.";
  if (/404|NOT_FOUND|no longer available/i.test(msg)) return "Google has retired the AI models this version of LectureBuddy uses. Download the latest version of the app.";
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ETIMEDOUT|network/i.test(msg)) return "Can't reach Google right now. Check your internet connection and try again.";
  if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) return "The free Gemini quota ran out for today or for this minute. Try again later.";
  if (e instanceof SyntaxError || /JSON/i.test(msg)) return "Gemini's answer came back incomplete. Try again.";
  return msg.length > 300 ? msg.slice(0, 300) + "…" : msg;
}

// Gemini's text, or a clear error when it returned nothing (for example a blocked answer)
function textOf(r) {
  const t = (r?.text || "").trim();
  if (!t) throw new Error("Gemini didn't return an answer this time (it may have been blocked). Try again.");
  return t;
}
// keep only well-formed questions: a multiple-choice question needs at least two options
const tidyQuestions = qs => (Array.isArray(qs) ? qs : []).filter(q => q && q.question).map(q => ({
  ...q, kind: q.kind === "multiple" && Array.isArray(q.options) && q.options.length >= 2 ? "multiple" : "open",
}));

// ---------- processing queue (one lecture at a time) ----------
const queue = [];
let busy = false, processing = null;
function enqueue(id) { if (!queue.includes(id)) queue.push(id); run(); }
async function run() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const id = queue.shift();
    processing = id;
    try { await processLecture(id); }
    catch (e) { console.error(e); await setMeta(id, { status: "error", stage: "", error: friendly(e) }).catch(() => {}); }
    finally { processing = null; }
  }
  busy = false;
}

async function processLecture(id) {
  if (!(await getMeta(id))) return; // deleted while waiting
  if (!ai) throw new Error("No Gemini key is set. Open Gemini key in the sidebar and add one.");
  const meta = await setMeta(id, { status: "processing", stage: "sending", error: "" });
  const audio = path.join(dir(id), "audio.mp3");

  let file = await withRetry(() => ai.files.upload({ file: audio, config: { mimeType: "audio/mpeg" } }));
  try {
    for (let i = 0; String(file.state) === "PROCESSING" && i < 120; i++) {
      await sleep(3000);
      file = await ai.files.get({ name: file.name });
    }
    if (String(file.state) !== "ACTIVE") throw new Error("Gemini couldn't process the audio file.");
    await setMeta(id, { stage: "listening" });

    const res = await generate({
      contents: createUserContent([createPartFromUri(file.uri, file.mimeType), notesPrompt(meta, LANGS[meta.notesLang] ? meta.notesLang : "en")]),
      config: { responseMimeType: "application/json", responseSchema: NOTES_SCHEMA, maxOutputTokens: 32768 },
    }, { waitOnLimit: true });
    await setMeta(id, { stage: "writing" });
    const notes = JSON.parse(textOf(res));
    if (!notes || typeof notes.summary !== "string") throw new Error("Gemini's answer came back incomplete. Try again.");
    notes.questions = tidyQuestions(notes.questions);
    notes.lang = LANGS[meta.notesLang] ? meta.notesLang : "en";
    if (!(await getMeta(id))) return; // deleted while Gemini was working
    await writeJSON(path.join(dir(id), "notes.json"), notes);
    // old translations belong to the previous notes
    for (const l of Object.keys(LANGS)) await fs.rm(path.join(dir(id), `notes-${l}.json`), { force: true });
    await setMeta(id, cur => ({
      status: "ready", stage: "",
      title: cur.titleFromUser ? cur.title : (notes.title || cur.title), // a rename made meanwhile wins
      usage: res.usageMetadata?.totalTokenCount || null,
    }));
  } finally {
    ai.files.delete({ name: file.name }).catch(() => {});
  }
}

// ---------- API ----------
const VERSION = JSON.parse(await fs.readFile(new URL("./package.json", import.meta.url), "utf8")).version;
app.get("/api/status", (_req, res) => res.json({ configured: !!KEY, model: MODEL, version: VERSION, notesLang: NOTES_LANG }));
// language for new notes (the app's own text stays English)
app.post("/api/settings", async (req, res) => {
  const ip = req.socket.remoteAddress || "";
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip)) return res.status(403).end();
  const lang = String(req.body.notesLang || "");
  if (!LANGS[lang]) return res.status(400).json({ error: "Unknown language." });
  NOTES_LANG = lang;
  await updateConfig({ notesLang: lang });
  res.json({ notesLang: lang });
});

// small UI preferences (e.g. the hidden intro card), kept in config.json
app.get("/api/prefs", async (_req, res) => res.json((await readJSON(CONFIG, {})).prefs || {}));
app.post("/api/prefs", async (req, res) => {
  const ip = req.socket.remoteAddress || "";
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(ip)) return res.status(403).end();
  const add = Object.fromEntries(Object.entries(req.body || {}).filter(([k, v]) => /^[a-zA-Z]{1,32}$/.test(k) && typeof v === "boolean"));
  const cfg = await updateConfig(c => ({ prefs: { ...(c.prefs || {}), ...add } }));
  res.json(cfg.prefs);
});

// save the Gemini key from the setup screen (only reachable from this computer)
app.post("/api/key", async (req, res) => {
  const ip = req.socket.remoteAddress || "";
  if (!/^(::1|127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(ip)) return res.status(403).end();
  const key = String(req.body.key || "").trim();
  // any format is fine (old keys start with "AIza", new ones with "AQ."); Google checks it below
  if (!key) return res.status(400).json({ error: "Paste your key first." });
  try {
    const test = new GoogleGenAI({ apiKey: key });
    await test.models.list({ config: { pageSize: 1 } });
  } catch (e) {
    return res.status(400).json({ error: friendly(e) });
  }
  await updateConfig({ geminiKey: key });
  KEY = key; ai = new GoogleGenAI({ apiKey: key });
  res.json({ ok: true });
});

app.get("/api/lectures", async (_req, res) => {
  const ids = (await fs.readdir(DATA, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
  const list = (await Promise.all(ids.map(getMeta))).filter(Boolean);
  list.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  res.json(list);
});

// compress an audio file into a new lecture and queue it
async function createLecture(inputPath, { title = "", course = "", source = "uploaded", createdAt } = {}) {
  const id = crypto.randomUUID();
  await fs.mkdir(dir(id), { recursive: true });
  try {
    const duration = await compress(inputPath, path.join(dir(id), "audio.mp3"));
    if (duration < 3) throw new Error("This recording is empty or too short.");
    const now = new Date().toISOString();
    const meta = {
      id, title: title || "Untitled lecture", titleFromUser: !!title, course, duration, source,
      status: "queued", stage: "", error: "", createdAt: createdAt || now, updatedAt: now, notesLang: NOTES_LANG,
    };
    await writeJSON(path.join(dir(id), "meta.json"), meta);
    enqueue(id);
    return meta;
  } catch (e) {
    await fs.rm(dir(id), { recursive: true, force: true });
    throw e;
  }
}
const clean = (v, n) => String(v || "").trim().slice(0, n);

app.post("/api/lectures", upload.single("audio"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "No audio file received." });
  try {
    res.json(await createLecture(req.file.path, { title: clean(req.body.title, 120), course: clean(req.body.course, 80) }));
  } catch (e) {
    res.status(400).json({ error: friendly(e) });
  } finally {
    fs.rm(req.file.path, { force: true }).catch(() => {});
  }
});

// ---------- live recordings: saved to disk every few seconds, so nothing is lost on a crash ----------
const recFile = rid => path.join(TMP, `rec-${rid}.part`);
const recInfo = rid => path.join(TMP, `rec-${rid}.json`);
const validRid = rid => /^[a-f0-9-]{36}$/.test(rid);

app.post("/api/recordings", async (req, res) => {
  const rid = crypto.randomUUID();
  await fs.writeFile(recFile(rid), Buffer.alloc(0));
  await writeJSON(recInfo(rid), { rid, course: clean(req.body.course, 80), startedAt: new Date().toISOString() });
  res.json({ rid });
});

app.post("/api/recordings/:rid/chunk", express.raw({ type: () => true, limit: "20mb" }), async (req, res) => {
  if (!validRid(req.params.rid)) return res.status(404).end();
  if (!(await fs.stat(recInfo(req.params.rid)).catch(() => null))) return res.status(404).json({ error: "Recording not found." });
  try { await fs.appendFile(recFile(req.params.rid), req.body); res.json({ ok: true }); }
  catch { res.status(404).json({ error: "Recording not found." }); }
});

app.post("/api/recordings/:rid/finish", async (req, res) => {
  const rid = req.params.rid;
  if (!validRid(rid)) return res.status(404).end();
  const info = await readJSON(recInfo(rid));
  if (!info) return res.status(404).json({ error: "Recording not found." });
  try {
    const meta = await createLecture(recFile(rid), {
      course: req.body.course !== undefined ? clean(req.body.course, 80) : info.course,
      source: "recorded", createdAt: info.startedAt,
    });
    await fs.rm(recFile(rid), { force: true }); await fs.rm(recInfo(rid), { force: true });
    res.json(meta);
  } catch (e) {
    res.status(400).json({ error: friendly(e) });
  }
});

// recordings that stopped getting audio (app closed or crashed mid-lecture)
app.get("/api/recordings/unfinished", async (_req, res) => {
  const out = [];
  for (const f of await fs.readdir(TMP)) {
    const m = f.match(/^rec-([a-f0-9-]{36})\.json$/); if (!m) continue;
    const info = await readJSON(path.join(TMP, f));
    const st = await fs.stat(recFile(m[1])).catch(() => null);
    if (!info || !st) continue;
    if (Date.now() - st.mtimeMs < 45000) continue; // still being recorded
    if (st.size < 20000) { await fs.rm(recFile(m[1]), { force: true }); await fs.rm(path.join(TMP, f), { force: true }); continue; }
    out.push({ ...info, minutes: Math.max(1, Math.round((st.mtimeMs - Date.parse(info.startedAt)) / 60000)) });
  }
  res.json(out);
});

app.delete("/api/recordings/:rid", async (req, res) => {
  if (!validRid(req.params.rid)) return res.status(404).end();
  await fs.rm(recFile(req.params.rid), { force: true }); await fs.rm(recInfo(req.params.rid), { force: true });
  res.json({ ok: true });
});

app.patch("/api/lectures/:id", async (req, res) => {
  if (!validId(req.params.id) || !(await getMeta(req.params.id))) return res.status(404).end();
  const patch = {};
  if (typeof req.body.title === "string" && req.body.title.trim()) { patch.title = clean(req.body.title, 120); patch.titleFromUser = true; }
  if (typeof req.body.course === "string") patch.course = clean(req.body.course, 80);
  res.json(await setMeta(req.params.id, patch));
});

app.get("/api/lectures/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).end();
  const meta = await getMeta(req.params.id);
  if (!meta) return res.status(404).json({ error: "Lecture not found." });
  let notes = await readJSON(path.join(dir(meta.id), "notes.json"));
  const chat = await readJSON(path.join(dir(meta.id), "chat.json"), []);
  const original = notes?.lang || "en";
  const want = LANGS[req.query.lang] ? req.query.lang : original;
  if (notes && want !== original) notes = (await readJSON(path.join(dir(meta.id), `notes-${want}.json`))) || null;
  const available = notes || want === original ? [original] : [];
  for (const l of Object.keys(LANGS)) if (l !== original && await readJSON(path.join(dir(meta.id), `notes-${l}.json`))) available.push(l);
  res.json({ meta, notes, chat, lang: want, original, available: [...new Set(available)], position: queue.indexOf(meta.id) });
});

// translate a lecture's finished notes into another language (text only, no audio: quick and cheap)
const translating = new Set();
app.post("/api/lectures/:id/translate", async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).end();
  if (!ai) return res.status(500).json({ error: "No Gemini key is set. Open Gemini key in the sidebar and add one." });
  const lang = String(req.body.lang || "");
  if (!LANGS[lang]) return res.status(400).json({ error: "Unknown language." });
  const notes = await readJSON(path.join(dir(req.params.id), "notes.json"));
  if (!notes) return res.status(400).json({ error: "This lecture isn't ready yet." });
  const file = path.join(dir(req.params.id), `notes-${lang}.json`);
  if ((notes.lang || "en") === lang) return res.json({ notes });
  const cached = await readJSON(file);
  if (cached) return res.json({ notes: cached });
  const key = req.params.id + lang;
  if (translating.has(key)) return res.status(409).json({ error: "Already translating. One moment." });
  translating.add(key);
  try {
    const { lang: _, ...src } = notes;
    const r = await generate({
      contents: `Translate these lecture study notes into ${LANGS[lang]}. Return the same JSON structure with every text field translated: title, summary, key_points, topic titles and notes, term explanations, questions, options, answers, explanations and audio_issues.
Rules:
- Keep all "time" values, "kind" values and the JSON keys exactly as they are.
- Keep technical terms in English the first time, next to the translation. Code, formulas and names stay as they are.
- The marker "Exam: " at the start of a key point stays exactly in English.
- In multiple-choice questions, "answer" must stay exactly identical to one of the translated options.
- Translate faithfully. Do not add or remove information.

${JSON.stringify(src)}`,
      config: { responseMimeType: "application/json", responseSchema: NOTES_SCHEMA, maxOutputTokens: 32768 },
    });
    const out = JSON.parse(textOf(r));
    if (!out || typeof out.summary !== "string") throw new Error("Gemini's answer came back incomplete. Try again.");
    out.lang = lang;
    // times come from the original, never from the translation
    const sameTime = (list, orig) => (Array.isArray(list) ? list : []).map((x, i) => ({ ...x, time: orig?.[i]?.time ?? x.time }));
    out.topics = sameTime(out.topics, notes.topics);
    out.terms = sameTime(out.terms, notes.terms);
    out.questions = tidyQuestions(sameTime(out.questions, notes.questions));
    await writeJSON(file, out);
    res.json({ notes: out });
  } catch (e) {
    res.status(502).json({ error: friendly(e) });
  } finally { translating.delete(key); }
});

app.post("/api/lectures/:id/retry", async (req, res) => {
  if (!validId(req.params.id) || !(await getMeta(req.params.id))) return res.status(404).end();
  if (processing === req.params.id || queue.includes(req.params.id)) return res.json({ ok: true }); // already on it
  await setMeta(req.params.id, { status: "queued", error: "", notesLang: NOTES_LANG });
  enqueue(req.params.id);
  res.json({ ok: true });
});

app.delete("/api/lectures/:id", async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).end();
  const i = queue.indexOf(req.params.id); if (i >= 0) queue.splice(i, 1);
  await fs.rm(dir(req.params.id), { recursive: true, force: true });
  res.json({ ok: true });
});

app.post("/api/lectures/:id/ask", async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).end();
  if (!ai) return res.status(500).json({ error: "No Gemini key is set. Open Settings in the sidebar and add one." });
  const meta = await getMeta(req.params.id);
  const notes = await readJSON(path.join(dir(req.params.id), "notes.json"));
  if (!meta || !notes) return res.status(400).json({ error: "This lecture isn't ready yet." });
  const question = String(req.body.question || "").trim().slice(0, 600);
  if (!question) return res.status(400).json({ error: "Write a question." });
  const chatFile = path.join(dir(meta.id), "chat.json");
  const chat = await readJSON(chatFile, []);
  try {
    const r = await generate({
      contents: askPrompt(meta, notes, question, chat, LANGS[req.body.lang] ? req.body.lang : NOTES_LANG),
    });
    const answer = textOf(r);
    chat.push({ role: "user", text: question }, { role: "model", text: answer });
    await writeJSON(chatFile, chat.slice(-40));
    res.json({ answer });
  } catch (e) {
    res.status(502).json({ error: friendly(e) });
  }
});

app.delete("/api/lectures/:id/chat", async (req, res) => {
  if (!validId(req.params.id)) return res.status(404).end();
  await fs.rm(path.join(dir(req.params.id), "chat.json"), { force: true });
  res.json({ ok: true });
});

// ---------- search across every lecture's notes ----------
async function readyLectures() {
  const ids = (await fs.readdir(DATA, { withFileTypes: true })).filter(d => d.isDirectory()).map(d => d.name);
  const out = [];
  for (const id of ids) {
    const meta = await getMeta(id);
    if (!meta || meta.status !== "ready") continue;
    const notes = await readJSON(path.join(dir(id), "notes.json"));
    if (notes) out.push({ meta, notes });
  }
  return out.sort((a, b) => String(b.meta.createdAt || "").localeCompare(String(a.meta.createdAt || "")));
}

app.get("/api/search", async (req, res) => {
  const q = String(req.query.q || "").trim().toLowerCase().slice(0, 100);
  if (q.length < 2) return res.json([]);
  const words = q.split(/\s+/).filter(Boolean);
  const hit = t => { const s = String(t || "").toLowerCase(); return words.every(w => s.includes(w)); };
  const results = [];
  for (const { meta, notes } of await readyLectures()) {
    const found = [];
    if (hit(meta.title) || hit(meta.course)) found.push({ kind: "Lecture", text: notes.summary || "" });
    for (const t of notes.topics || []) if (hit(t.title + " " + t.notes)) found.push({ kind: "Topic", title: t.title, text: t.notes, time: t.time });
    for (const t of notes.terms || []) if (hit(t.term + " " + t.explanation)) found.push({ kind: "Term", title: t.term, text: t.explanation, time: t.time });
    for (const p of notes.key_points || []) if (hit(p)) found.push({ kind: "Key point", text: p.replace(/^exam:\s*/i, "") });
    if (!found.length && hit(notes.summary)) found.push({ kind: "Summary", text: notes.summary });
    if (found.length) results.push({ id: meta.id, title: meta.title, course: meta.course, createdAt: meta.createdAt, hits: found.slice(0, 6) });
  }
  res.json(results.slice(0, 30));
});

// ---------- chat across all lectures ----------
const CHAT = path.join(HOME, "chat.json");
function libraryPrompt(lectures, question, history, lang = "en") {
  const blocks = lectures.map(({ meta, notes }, i) => {
    const topics = (notes.topics || []).map(t => `  [${t.time}] ${t.title}: ${t.notes}`).join("\n");
    const terms = (notes.terms || []).map(t => `  ${t.term} [${t.time}]: ${t.explanation}`).join("\n");
    return `L${i + 1}: "${meta.title}" (course: ${meta.course || "not given"}, ${meta.createdAt.slice(0, 10)})\nSummary: ${notes.summary}\nTopics:\n${topics}\nTerms:\n${terms}`;
  }).join("\n\n");
  const past = (history || []).slice(-6).map(h => `${h.role === "user" ? "Student" : "Assistant"}: ${h.text}`).join("\n");
  return `You are a study assistant. Answer the student's question using only the notes from their lectures below.

${blocks}

Rules:
${answerLanguage(lang)}
- Keep it short and clear (up to 150 words unless more is really needed).
- Use only these notes. If the answer isn't in them, say that you couldn't find it in their lectures and suggest what is related.
- When you use a lecture, cite it with its label and a time in square brackets, for example [L2 12:40]. Use the label alone, like [L2], when there is no time.
- Keep technical terms as the lecturer used them.

${past ? `Conversation so far:\n${past}\n` : ""}
Student's question: ${question}`;
}
app.get("/api/chat", async (_req, res) => res.json(await readJSON(CHAT, [])));
app.delete("/api/chat", async (_req, res) => { await fs.rm(CHAT, { force: true }); res.json({ ok: true }); });
app.post("/api/ask", async (req, res) => {
  if (!ai) return res.status(500).json({ error: "No Gemini key is set. Open Gemini key in the sidebar and add one." });
  const question = String(req.body.question || "").trim().slice(0, 600);
  if (!question) return res.status(400).json({ error: "Write a question." });
  const lectures = (await readyLectures()).slice(0, 30);
  if (!lectures.length) return res.status(400).json({ error: "You don't have any finished lectures yet. Record or upload one first." });
  const refs = Object.fromEntries(lectures.map(({ meta }, i) => [`L${i + 1}`, { id: meta.id, title: meta.title }]));
  const chat = await readJSON(CHAT, []);
  try {
    const r = await generate({
      contents: libraryPrompt(lectures, question, chat, LANGS[req.body.lang] ? req.body.lang : NOTES_LANG),
    });
    const answer = textOf(r);
    chat.push({ role: "user", text: question }, { role: "model", text: answer, refs });
    await writeJSON(CHAT, chat.slice(-40));
    res.json({ answer, refs });
  } catch (e) {
    res.status(502).json({ error: friendly(e) });
  }
});

// errors from uploads (file too big, broken request) as a clear message instead of a web page
app.use((err, _req, res, _next) => {
  if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ error: "This file is bigger than 1 GB. Try a shorter or compressed recording." });
  console.error(err);
  res.status(err?.status || 500).json({ error: "Something went wrong. Please try again." });
});

// resume anything that was interrupted
for (const d of await fs.readdir(DATA, { withFileTypes: true })) {
  if (!d.isDirectory()) continue;
  const m = await getMeta(d.name);
  if (m && (m.status === "queued" || m.status === "processing")) enqueue(m.id);
}

// start listening; resolves with the actual port (PORT=0 picks a free one)
export function start(port = PORT) {
  return new Promise(resolve => {
    const server = app.listen(port, "127.0.0.1", () => resolve(server.address().port));
  });
}

// `node server.js` runs it in the browser; the desktop app imports start() instead
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = await start();
  console.log(`\n  LectureBuddy is running: http://localhost:${port}`);
  if (!KEY) console.log("  Open it and paste your Gemini key when asked.\n");
}
