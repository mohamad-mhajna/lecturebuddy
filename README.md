<img src="brand/final-horizontal.svg" alt="LectureBuddy" height="56">

# LectureBuddy

Record a lecture with one button (or upload a recording) and get study notes, practice questions and a chat that answers only from the lecture, in Hebrew, Arabic or English.

<img src="docs/screenshot-notes.png" alt="LectureBuddy notes screen" width="820">

## Download (Windows)

1. Go to the [**Releases**](https://github.com/mohamad-mhajna/lecturebuddy/releases/latest) page and download the **LectureBuddy Windows zip** (for example `LectureBuddy-1.0.9-Windows.zip`)
2. Right-click the zip → **Extract All…**
3. Open the folder and double-click the **LectureBuddy** `.exe` file. Nothing to install
4. If Windows shows "Windows protected your PC", click **More info → Run anyway** (the app isn't signed with a paid certificate)
5. Get a free Gemini key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey), paste it in the app, and press **Record**

Your lectures are saved on your computer in `%APPDATA%\LectureBuddy`, so they stay even if you move or update the app.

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

## How it works

1. The audio is compressed to a small mono MP3 (about 20 MB for 90 minutes) with ffmpeg.
2. The file is uploaded to Gemini, and **one request** returns everything: summary, key points, topics with timestamps, terms and quiz questions, as structured JSON.
3. Everything is saved in the `data/` folder on your computer.
4. "Ask the lecture" questions are answered from the saved notes, which costs very few tokens.

Lectures are processed one at a time in a queue. If Google retires a model or is overloaded, the app switches to the next Gemini model by itself and remembers the one that works.

## Run it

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

## Recording in class

- Press the big record button and keep the app open until the lecture ends. If you try to close it while recording, it asks first.
- To record on your phone, use the phone's recorder app and upload the file afterwards (m4a, mp3, wav and more are supported).

## Project structure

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

## Prompt engineering used

- **Persona**: an experienced teaching assistant preparing study material.
- **Context**: course, title, recording length and the languages spoken.
- **Clear rules**: only what was said in the recording, no outside knowledge, timestamps inside the recording length, flag unclear audio.
- **Structured output**: a JSON schema (`responseSchema`), so the app can always read the answer.
- **Step by step**: the model first maps the structure of the lecture, then writes.
- **Grounded answers**: chat answers use only the lecture notes, cite timestamps, and say so when the answer isn't there.
- **Language control**: notes are written in the language the student picks, with technical terms kept in English next to the translation; chat answers come in the selected language.

## Privacy

On the Gemini free tier, Google may use what you send to improve its products. Record only lectures you're allowed to record, and don't upload private conversations.
