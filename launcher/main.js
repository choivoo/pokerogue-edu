// SeonPig Games Launcher — 런처 창 + 게임 창(공식 사이트의 /play/)
const { app, BrowserWindow, ipcMain, shell, Menu } = require("electron");
const path = require("node:path");

const BASE = process.env.SEONPIG_BASE || "https://choivoo.github.io/pokerogue-edu";
const GAME_URL = `${BASE}/play/`;
const NEWS_URL = `${BASE}/`;
let launcher = null;
let game = null;

function createLauncher() {
  launcher = new BrowserWindow({
    width: 1100, height: 680, minWidth: 900, minHeight: 560,
    backgroundColor: "#0b1020", title: "SeonPig Games Launcher", autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  launcher.loadFile(path.join(__dirname, "renderer", "index.html"));
  launcher.on("closed", () => { launcher = null; });
}

function launchGame(opts = {}) {
  if (game && !game.isDestroyed()) { game.focus(); return; }
  game = new BrowserWindow({
    width: 1280, height: 760, backgroundColor: "#000", title: "포케로그 국영수(초등)", autoHideMenuBar: true,
    fullscreen: !!opts.fullscreen,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, partition: "persist:pokerogue-edu" }
  });
  game.loadURL(GAME_URL);
  game.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: "deny" }; });
  game.on("closed", () => { game = null; launcher?.webContents.send("game-closed"); });
}

ipcMain.handle("game:launch", (_e, opts) => { launchGame(opts); return true; });
ipcMain.handle("app:info", () => ({ version: app.getVersion(), base: BASE, platform: process.platform }));
ipcMain.handle("app:open", (_e, which) => { shell.openExternal(which === "news" ? NEWS_URL : GAME_URL); return true; });
ipcMain.handle("update:check", async () => {
  try {
    const r = await fetch(`${BASE}/launcher.json`, { cache: "no-store" });
    if (!r.ok) return { ok: false };
    const j = await r.json();
    return { ok: true, latest: j.version, current: app.getVersion(), newer: j.version !== app.getVersion(), url: j.url };
  } catch { return { ok: false }; }
});
ipcMain.handle("net:ping", async () => {
  try { const r = await fetch(GAME_URL, { method: "HEAD" }); return r.ok; } catch { return false; }
});

app.whenReady().then(() => { Menu.setApplicationMenu(null); createLauncher(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });
