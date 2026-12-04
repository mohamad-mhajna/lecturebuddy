<p align="center">
  <img src="docs/banner.png" alt="LectureBuddy: record the lecture, get the study notes" width="100%">
</p>

<p align="center">
  <a href="https://github.com/mohamad-mhajna/lecturebuddy/releases/latest"><img src="https://img.shields.io/github/v/release/mohamad-mhajna/lecturebuddy?label=download&color=2F54D9" alt="Download"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-2F54D9" alt="Windows 10 and 11">
  <img src="https://img.shields.io/badge/Gemini-free%20tier-E5402F" alt="Gemini free tier">
  <img src="https://img.shields.io/badge/English%20%C2%B7%20%D7%A2%D7%91%D7%A8%D7%99%D7%AA%20%C2%B7%20%D8%A7%D9%84%D8%B9%D8%B1%D8%A8%D9%8A%D8%A9-notes-111827" alt="English, Hebrew, Arabic">
</p>

<p align="center">
  Press record in class. LectureBuddy turns the recording into a summary, exam-style practice questions<br>
  and a chat that answers only from what the lecturer said, in <b>English, Hebrew or Arabic</b>.
</p>

<p align="center">
  <a href="#download-windows"><b>Download</b></a> ·
  <a href="#screens">Screens</a> ·
  <a href="#what-you-get">Features</a> ·
  <a href="#under-the-hood">Under the hood</a>
</p>

<p align="center">
  <img src="docs/demo.gif" alt="Opening a lecture, switching the notes to Hebrew and Arabic, answering a practice question and asking the lecture" width="860">
</p>

## Download (Windows)

1. Go to [**Releases**](https://github.com/mohamad-mhajna/lecturebuddy/releases/latest) and download **`LectureBuddy-1.0.9-Windows.zip`**
2. Right-click the zip → **Extract All…**
3. Double-click **`LectureBuddy-1.0.9.exe`**. Nothing to install
4. If Windows shows "Windows protected your PC", click **More info → Run anyway** (the app isn't signed with a paid certificate)
5. Get a free Gemini key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey), paste it in the app, and press **Record**

Your lectures stay on your computer in `%APPDATA%\LectureBuddy`, so they're kept when you update the app.

## Screens

<table>
  <tr>
    <td width="50%"><img src="docs/screens/notes-en.png" alt="Notes"><br><b>Notes</b>: summary, key points marked <i>Exam</i>, topics and terms. Click any time to hear that moment.</td>
    <td width="50%"><img src="docs/screens/record.png" alt="Recorder"><br><b>Record</b>: one button. Saved to disk every 10 seconds, so nothing is lost if the laptop dies.</td>
  </tr>
  <tr>
    <td><img src="docs/screens/notes-he.png" alt="Notes in Hebrew"><br><b>עברית</b>: the same notes in Hebrew, right to left, with technical terms kept in English.</td>
    <td><img src="docs/screens/notes-ar.png" alt="Notes in Arabic"><br><b>العربية</b>: or in Arabic. Switch on any lecture; each translation is made once, then saved.</td>
  </tr>
  <tr>
    <td><img src="docs/screens/practice.png" alt="Practice questions"><br><b>Practice</b>: exam-style questions built from what was actually said, with the answer and the time.</td>
    <td><img src="docs/screens/ask.png" alt="Ask the lecture"><br><b>Ask</b>: answers only from the lecture, with times you can click to listen.</td>
  </tr>
  <tr>
    <td><img src="docs/screens/chat.png" alt="Chat across lectures"><br><b>Chat</b>: ask across all your lectures. Answers link to the lecture and the minute.</td>
    <td><img src="docs/screens/home.png" alt="Home"><br><b>Home</b>: recent lectures, quick actions and "Ask anything" in one short page.</td>
  </tr>
</table>

## What you get

- **Notes**: summary, key points (marked *Exam* when the lecturer said so), topics and terms, each with a timestamp you can click to hear that moment
- **Practice**: exam-style questions with answers
- **Ask**: questions answered only from what was said in the lecture
- **Chat across lectures** and **Search** through all your notes
- **Arabic, Hebrew or English notes**: pick a language in the sidebar or on any lecture and the notes switch right away (older lectures are translated once, then saved). Answers in Ask and Chat come in the selected language too, whatever language you type the question in. The app itself stays in English.

Made to be hard to get wrong:

- **Recordings can't get lost.** Audio is saved to disk every 10 seconds. If the app crashes or the laptop dies mid-lecture, LectureBuddy offers to recover it next time.
- **Silent-mic warning** if nothing is heard for 12 seconds while recording.
- **Clear progress** while notes are made, and a Windows notification when they're ready.
- **Rename** a lecture by clicking its title, **export** notes as Markdown, **drop** a file anywhere to upload it.
- The course name is filled in from your last lecture.

Runs locally on your computer. Uses the Gemini API (free tier is enough).
Built for lectures given mostly in Hebrew with some English and Arabic. The interface is in English; the notes, practice questions and answers come in the language you pick, with technical terms kept in English next to the translation.


## Under the hood

<details>
<summary><b>How it works</b></summary>



1. The audio is compressed to a small mono MP3 (about 20 MB for 90 minutes) with ffmpeg.
2. The file is uploaded to Gemini, and **one request** returns everything: summary, key points, topics with timestamps, terms and quiz questions, as structured JSON.
3. Everything is saved in the `data/` folder on your computer.
4. "Ask the lecture" questions are answered from the saved notes, which costs very few tokens.

Lectures are processed one at a time in a queue. If Google retires a model or is overloaded, the app switches to the next Gemini model by itself and remembers the one that works.

</details>

<details>
<summary><b>Run it</b></summary>



You need **Node.js 20 or newer** (https://nodejs.org).

```bash
git clone https://github.com/mohamad-mhajna/lecturebuddy.git
cd lecturebuddy
npm install
```

**As a desktop app (recommended):**

```bash
npm run app
```

The first time, it asks for your Gemini key. Get a free one at https://aistudio.google.com/apikey, paste it, and you're done. It's saved only on your computer.

**Build a Windows installer:**

```bash
npm run dist
```

This creates `dist/LectureBuddy Setup.exe` (installer with a desktop shortcut) and `dist/LectureBuddy-<version>.exe` (runs without installing). The app isn't code-signed, so Windows SmartScreen or Smart App Control may warn about it or block it.

**In the browser instead:**

```bash
npm start
```

Then open http://localhost:3000.

Your lectures are saved in `%APPDATA%\LectureBuddy\data` (desktop app) or in the `data/` folder (browser version).

</details>

<details>
<summary><b>Recording in class</b></summary>



- Press the big record button and keep the app open until the lecture ends. If you try to close it while recording, it asks first.
- To record on your phone, use the phone's recorder app and upload the file afterwards (m4a, mp3, wav and more are supported).

</details>

<details>
<summary><b>Project structure</b></summary>



```
main.js            Desktop app (Electron): starts the server and opens the window
server.js          Express server: upload, ffmpeg compression, Gemini calls, queue
public/index.html  The interface
public/style.css
public/app.js      Recording, upload, notes, quiz, chat, languages
build/             App icon and the step that puts it into the .exe
brand/             Logo and mascot (SVG)
data/              Your lectures (ignored by git)
```

</details>

<details>
<summary><b>Prompt engineering used</b></summary>



- **Persona**: an experienced teaching assistant preparing study material.
- **Context**: course, title, recording length and the languages spoken.
- **Clear rules**: only what was said in the recording, no outside knowledge, timestamps inside the recording length, flag unclear audio.
- **Structured output**: a JSON schema (`responseSchema`), so the app can always read the answer.
- **Step by step**: the model first maps the structure of the lecture, then writes.
- **Grounded answers**: chat answers use only the lecture notes, cite timestamps, and say so when the answer isn't there.
- **Language control**: notes are written in the language the student picks, with technical terms kept in English next to the translation; chat answers come in the selected language.

</details>

<details>
<summary><b>Privacy</b></summary>



On the Gemini free tier, Google may use what you send to improve its products. Record only lectures you're allowed to record, and don't upload private conversations.

</details>
