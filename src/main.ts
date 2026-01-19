import { app, BrowserWindow, ipcMain, dialog, shell } from "electron";
import Store from "electron-store";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type WindowState = {
  bounds: Electron.Rectangle;
  isMaximized: boolean;
};

const store = new Store<{ windowState: WindowState }>();

const loadWindowState = (): WindowState | null => {
  const state = store.get("windowState");
  if (!state?.bounds || typeof state.isMaximized !== "boolean") {
    return null;
  }
  return state;
};

const saveWindowState = (win: BrowserWindow) => {
  const bounds = win.isMaximized() ? win.getNormalBounds() : win.getBounds();
  store.set("windowState", {
    bounds,
    isMaximized: win.isMaximized()
  });
};

const getAppIcon = () => {
  const iconName = process.platform === "linux" ? "icon.png" : "icon.ico";
  return path.join(app.getAppPath(), "icons", iconName);
};

const createWindow = () => {
  const priorState = loadWindowState();
  const win = new BrowserWindow({
    width: priorState?.bounds.width ?? 1200,
    height: priorState?.bounds.height ?? 800,
    x: priorState?.bounds.x,
    y: priorState?.bounds.y,
    frame: false,
    icon: getAppIcon(),
    webPreferences: {
      preload: path.join(app.getAppPath(), "dist", "main", "preload.js"),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  if (priorState) {
    if (priorState.isMaximized) {
      win.maximize();
    }
  } else {
    win.maximize();
  }

  win.on("close", () => {
    saveWindowState(win);
  });

  win.loadFile(path.join(app.getAppPath(), "dist", "renderer", "index.html"));
  win.webContents.on("before-input-event", (event, input) => {
    if (input.type === "keyDown" && input.key === "F12") {
      event.preventDefault();
      win.webContents.toggleDevTools();
    }
  });
  return win;
};

app.whenReady().then(() => {
  const win = createWindow();

  ipcMain.on("window:minimize", () => {
    win.minimize();
  });

  ipcMain.on("window:maximize", () => {
    if (win.isMaximized()) {
      win.unmaximize();
    } else {
      win.maximize();
    }
  });

  ipcMain.on("window:close", () => {
    win.close();
  });

  ipcMain.handle("file:save-wvsp", async (_event, payload: string) => {
    const result = await dialog.showSaveDialog(win, {
      title: "Save WebVSP File",
      defaultPath: "model.wvsp",
      filters: [{ name: "WebVSP", extensions: ["wvsp"] }]
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    const outPath = result.filePath.toLowerCase().endsWith(".wvsp")
      ? result.filePath
      : `${result.filePath}.wvsp`;
    try {
      await writeFile(outPath, payload, "utf8");
      return { canceled: false, path: outPath };
    } catch (err) {
      return { canceled: false, path: outPath, error: String(err) };
    }
  });

  ipcMain.handle("file:load-wvsp", async () => {
    const result = await dialog.showOpenDialog(win, {
      title: "Open WebVSP File",
      filters: [{ name: "WebVSP", extensions: ["wvsp"] }],
      properties: ["openFile"]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true };
    }
    const filePath = result.filePaths[0];
    try {
      const data = await readFile(filePath, "utf8");
      return { canceled: false, path: filePath, data };
    } catch (err) {
      return { canceled: false, path: filePath, error: String(err) };
    }
  });

  ipcMain.handle("file:export-stl", async (_event, payload: ArrayBuffer) => {
    const result = await dialog.showSaveDialog(win, {
      title: "Export STL",
      defaultPath: "model.stl",
      filters: [{ name: "STL", extensions: ["stl"] }]
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    const outPath = result.filePath.toLowerCase().endsWith(".stl")
      ? result.filePath
      : `${result.filePath}.stl`;
    try {
      await writeFile(outPath, Buffer.from(payload));
      return { canceled: false, path: outPath };
    } catch (err) {
      return { canceled: false, path: outPath, error: String(err) };
    }
  });

  ipcMain.handle("file:export-glb", async (_event, payload: ArrayBuffer) => {
    const result = await dialog.showSaveDialog(win, {
      title: "Export GLB",
      defaultPath: "model.glb",
      filters: [{ name: "GLB", extensions: ["glb"] }]
    });
    if (result.canceled || !result.filePath) {
      return { canceled: true };
    }
    const outPath = result.filePath.toLowerCase().endsWith(".glb")
      ? result.filePath
      : `${result.filePath}.glb`;
    try {
      await writeFile(outPath, Buffer.from(payload));
      return { canceled: false, path: outPath };
    } catch (err) {
      return { canceled: false, path: outPath, error: String(err) };
    }
  });

  ipcMain.handle("app:get-info", () => ({
    name: app.getName(),
    version: app.getVersion()
  }));

  ipcMain.handle("open:external", async (_event, url: string) => {
    await shell.openExternal(url);
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
