import fs from "node:fs";
// LectureBuddy desktop app (Electron): runs the local server and opens it in its own window.
import { app, BrowserWindow, shell, session, dialog } from "electron";
import path from "node:path";

app.setAppUserModelId("com.mohamadmahajna.lecturebuddy"); // needed for Windows notifications

// one window only; a second launch focuses the existing one
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;

async function createWindow() {
  // lectures and the saved key live in the user's app-data folder,
  // e.g. C:\Users\<you>\AppData\Roaming\LectureBuddy
  // Lectures saved under the app's old name (Machberet) are kept and still used.
  const legacy = path.join(app.getPath("appData"), "Machberet", "data");
  process.env.LECTUREBUDDY_HOME = fs.existsSync(legacy) ? legacy : path.join(app.getPath("userData"), "data");
  const { start } = await import("./server.js");
  const port = await start(0); // any free port on 127.0.0.1

  // allow the microphone and notifications for our own page only
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb) => {
    const ours = wc.getURL().startsWith(`http://127.0.0.1:${port}`);
    cb(ours && (permission === "media" || permission === "notifications"));
  });

  win = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    title: "LectureBuddy",
    backgroundColor: "#F6F4EF",
    autoHideMenuBar: true,
    icon: path.join(app.getAppPath(), "build", "icon.png"),
    webPreferences: { contextIsolation: true, sandbox: true },
  });

  // links like Google AI Studio open in the normal browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(`http://127.0.0.1:${port}`)) { e.preventDefault(); shell.openExternal(url); }
  });

  // closing while recording: ask instead of silently refusing
  win.webContents.on("will-prevent-unload", e => {
    const choice = dialog.showMessageBoxSync(win, {
      type: "question", buttons: ["Keep recording", "Quit"], defaultId: 0, cancelId: 0,
      message: "A lecture is still recording", detail: "If you quit now, this recording will be lost.",
    });
    if (choice === 1) e.preventDefault();
  });

  await win.loadURL(`http://127.0.0.1:${port}/`);
}

app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
