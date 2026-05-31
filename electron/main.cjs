const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, shell, net } = require("electron");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const acceptedFileExtensions = [".md", ".png", ".jpg", ".jpeg", ".gif", ".svg"];
const imageFileExtensions = [".png", ".jpg", ".jpeg", ".gif", ".svg"];
let mainWindow;
let workspaceRoot;
let realWorkspaceRoot;
let settingsPath;
let settings = {};
let pendingOpenPath;

const gotSingleInstanceLock = app.requestSingleInstanceLock();

if (!gotSingleInstanceLock) {
  app.quit();
}

async function loadSettings() {
  settingsPath = path.join(app.getPath("userData"), "settings.json");
  try {
    settings = JSON.parse(await fs.readFile(settingsPath, "utf8"));
  } catch {
    settings = {};
  }
}

async function saveSettings() {
  if (!settingsPath) return;
  await fs.mkdir(path.dirname(settingsPath), { recursive: true });
  await fs.writeFile(settingsPath, JSON.stringify(settings, null, 2), "utf8");
}

function addRecentWorkspace(directoryPath) {
  settings.recentWorkspaces = [
    directoryPath,
    ...(settings.recentWorkspaces || []).filter((workspacePath) => workspacePath !== directoryPath),
  ].slice(0, 8);
}

function sendMenuAction(action) {
  mainWindow?.webContents.send("menu:action", action);
}

async function sendOpenPathAction(targetPath) {
  const payload = await getWorkspacePayloadForPath(targetPath);
  if (!payload) return;

  if (!mainWindow || mainWindow.webContents.isLoading()) {
    pendingOpenPath = targetPath;
    return;
  }

  mainWindow.webContents.send("menu:action", {
    type: "open-workspace",
    payload,
  });
}

function createApplicationMenu() {
  const recentWorkspaces = settings.recentWorkspaces || [];
  const template = [
    ...(process.platform === "darwin"
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" },
              { type: "separator" },
              { role: "services" },
              { type: "separator" },
              { role: "hide" },
              { role: "hideOthers" },
              { role: "unhide" },
              { type: "separator" },
              { role: "quit" },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "Open Workspace...",
          accelerator: "CmdOrCtrl+O",
          click: () => sendMenuAction("open-folder"),
        },
        {
          label: "Open Recent",
          submenu: recentWorkspaces.length
            ? [
                ...recentWorkspaces.map((workspacePath) => ({
                  label: path.basename(workspacePath) || workspacePath,
                  sublabel: workspacePath,
                  click: () => sendOpenPathAction(workspacePath),
                })),
                { type: "separator" },
                {
                  label: "Clear Menu",
                  click: () => {
                    settings.recentWorkspaces = [];
                    saveSettings();
                    createApplicationMenu();
                  },
                },
              ]
            : [{ label: "No Recent Workspaces", enabled: false }],
        },
        {
          label: "Close Workspace",
          accelerator: "Shift+CmdOrCtrl+W",
          click: () => sendMenuAction("close-workspace"),
        },
        { type: "separator" },
        {
          label: "New Note",
          accelerator: "CmdOrCtrl+N",
          click: () => sendMenuAction("new-note"),
        },
        {
          label: "New Folder",
          accelerator: "Shift+CmdOrCtrl+N",
          click: () => sendMenuAction("new-folder"),
        },
        { type: "separator" },
        process.platform === "darwin" ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        {
          label: "Toggle Sidebar",
          accelerator: "CmdOrCtrl+B",
          click: () => sendMenuAction("toggle-sidebar"),
        },
        { type: "separator" },
        { role: "reload" },
        { role: "forceReload" },
        { role: "toggleDevTools" },
        { type: "separator" },
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Window",
      submenu: [{ role: "minimize" }, { role: "zoom" }],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function isInside(realPath, realRoot) {
  return realPath === realRoot || realPath.startsWith(realRoot + path.sep);
}

async function setWorkspaceRoot(directoryPath) {
  workspaceRoot = directoryPath;
  realWorkspaceRoot = await fs.realpath(directoryPath);
}

async function getWorkspacePayloadForPath(targetPath) {
  if (!targetPath) return null;

  const stat = await fs.stat(targetPath);
  const directoryPath = stat.isDirectory() ? targetPath : path.dirname(targetPath);
  await setWorkspaceRoot(directoryPath);
  settings.lastWorkspacePath = workspaceRoot;
  addRecentWorkspace(workspaceRoot);
  saveSettings();
  createApplicationMenu();

  return {
    tree: await readDirectoryTree(workspaceRoot),
    selectedPath: stat.isDirectory() ? null : targetPath,
  };
}

async function assertExistingPathInsideWorkspace(filePath) {
  if (!realWorkspaceRoot) {
    throw new Error("No workspace selected");
  }

  const realPath = await fs.realpath(filePath);
  if (!isInside(realPath, realWorkspaceRoot)) {
    throw new Error("Path is outside the selected workspace");
  }

  return realPath;
}

async function assertParentInsideWorkspace(filePath) {
  await assertExistingPathInsideWorkspace(path.dirname(filePath));
}

async function assertNotWorkspaceRoot(filePath) {
  const realPath = await assertExistingPathInsideWorkspace(filePath);
  if (realPath === realWorkspaceRoot) {
    throw new Error("Cannot modify the workspace root");
  }
}

function shouldSkipDirectory(name) {
  return name === "node_modules" || name.startsWith(".");
}

function isAcceptedFile(name) {
  return acceptedFileExtensions.some((extension) => name.toLowerCase().endsWith(extension));
}

function validateName(name, options = {}) {
  if (
    typeof name !== "string" ||
    name.trim() === "" ||
    name === "." ||
    name === ".." ||
    name.startsWith(".") ||
    name.includes("/") ||
    name.includes("\\")
  ) {
    throw new Error("Invalid file or folder name");
  }

  if (options.file && !isAcceptedFile(name)) {
    throw new Error("Unsupported file extension");
  }

  if (options.image && !isImageFile(name)) {
    throw new Error("Unsupported image extension");
  }
}

async function readDirectoryTree(directoryPath, parentPath = null) {
  await assertExistingPathInsideWorkspace(directoryPath);
  const name = path.basename(directoryPath);
  if (shouldSkipDirectory(name)) return null;

  const entries = await fs.readdir(directoryPath, { withFileTypes: true });
  const children = [];

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;

    const entryPath = path.join(directoryPath, entry.name);
    if (entry.isDirectory()) {
      const child = await readDirectoryTree(entryPath, directoryPath);
      if (child) children.push(child);
      continue;
    }

    if (!entry.isFile() || !isAcceptedFile(entry.name)) continue;

    children.push({
      name: entry.name,
      kind: "file",
      path: entryPath,
      parentPath: directoryPath,
      blobUrl: isImageFile(entry.name) ? toNotedFileUrl(entryPath) : undefined,
      children: [],
    });
  }

  children.sort((a, b) => a.name.localeCompare(b.name));

  return {
    name,
    kind: "directory",
    path: directoryPath,
    parentPath,
    children,
  };
}

function isImageFile(fileName) {
  return imageFileExtensions.includes(path.extname(fileName).toLowerCase());
}

function toNotedFileUrl(filePath) {
  return `noted-file://local/${encodeURIComponent(filePath)}`;
}

async function createWindow() {
  const windowBounds = settings.windowBounds || { width: 1200, height: 800 };
  mainWindow = new BrowserWindow({
    ...windowBounds,
    icon: path.join(__dirname, "..", "build", "icon.svg"),
    ...(process.platform === "darwin"
      ? {
          titleBarStyle: "hiddenInset",
          trafficLightPosition: { x: 14, y: 14 },
        }
      : {}),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    openExternalUrl(url);
    return { action: "deny" };
  });

  mainWindow.on("close", () => {
    settings.windowBounds = mainWindow.getBounds();
    saveSettings();
  });

  mainWindow.webContents.on("did-finish-load", () => {
    if (!pendingOpenPath) return;
    const targetPath = pendingOpenPath;
    pendingOpenPath = undefined;
    sendOpenPathAction(targetPath);
  });

  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    await mainWindow.loadURL(devServerUrl);
  } else {
    await mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

async function openExternalUrl(url) {
  const parsedUrl = new URL(url);
  if (!["https:", "http:", "mailto:"].includes(parsedUrl.protocol)) {
    throw new Error("Unsupported external URL scheme");
  }

  await shell.openExternal(parsedUrl.toString());
}

app.whenReady().then(async () => {
  await loadSettings();
  createApplicationMenu();

  protocol.handle("noted-file", async (request) => {
    const url = new URL(request.url);
    const filePath = decodeURIComponent(url.pathname.slice(1));
    await assertExistingPathInsideWorkspace(filePath);
    if (!isImageFile(filePath)) {
      throw new Error("Only image files can be loaded through noted-file");
    }
    return net.fetch(pathToFileURL(filePath).toString());
  });

  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("open-file", (event, filePath) => {
  event.preventDefault();
  if (app.isReady()) {
    sendOpenPathAction(filePath);
  } else {
    pendingOpenPath = filePath;
  }
});

app.on("second-instance", (_event, commandLine) => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }

  const targetPath = commandLine.find((argument) => {
    if (argument.startsWith("-")) return false;
    return path.isAbsolute(argument);
  });

  if (targetPath) {
    sendOpenPathAction(targetPath);
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("fs:selectDirectory", async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ["openDirectory"],
  });

  if (result.canceled || result.filePaths.length === 0) return null;

  await setWorkspaceRoot(result.filePaths[0]);
  settings.lastWorkspacePath = workspaceRoot;
  addRecentWorkspace(workspaceRoot);
  saveSettings();
  createApplicationMenu();
  return readDirectoryTree(workspaceRoot);
});

ipcMain.handle("fs:openLastDirectory", async () => {
  if (!settings.lastWorkspacePath) return null;

  try {
    await setWorkspaceRoot(settings.lastWorkspacePath);
    return readDirectoryTree(workspaceRoot);
  } catch {
    delete settings.lastWorkspacePath;
    saveSettings();
    return null;
  }
});

ipcMain.handle("fs:readFile", async (_event, filePath) => {
  await assertExistingPathInsideWorkspace(filePath);
  if (path.extname(filePath).toLowerCase() !== ".md") {
    throw new Error("Only markdown files can be read as text");
  }
  return fs.readFile(filePath, "utf8");
});

ipcMain.handle("fs:writeFile", async (_event, filePath, content) => {
  await assertExistingPathInsideWorkspace(filePath);
  if (path.extname(filePath).toLowerCase() !== ".md") {
    throw new Error("Only markdown files can be written as text");
  }
  await fs.writeFile(filePath, content ?? "", "utf8");
});

ipcMain.handle("fs:writeBinaryFile", async (_event, parentPath, fileName, bytes) => {
  validateName(fileName, { image: true });
  await assertExistingPathInsideWorkspace(parentPath);
  const filePath = path.join(parentPath, fileName);
  await assertParentInsideWorkspace(filePath);
  await fs.writeFile(filePath, Buffer.from(bytes), { flag: "wx" });
  return toNotedFileUrl(filePath);
});

ipcMain.handle("fs:createFile", async (_event, parentPath, fileName) => {
  validateName(fileName, { file: true });
  if (path.extname(fileName).toLowerCase() !== ".md") {
    throw new Error("Only markdown notes can be created here");
  }
  await assertExistingPathInsideWorkspace(parentPath);
  const filePath = path.join(parentPath, fileName);
  await assertParentInsideWorkspace(filePath);
  await fs.writeFile(filePath, "", { flag: "wx" });
  return { name: fileName, kind: "file", path: filePath, parentPath, children: [] };
});

ipcMain.handle("fs:createFolder", async (_event, parentPath, folderName) => {
  validateName(folderName);
  await assertExistingPathInsideWorkspace(parentPath);
  const folderPath = path.join(parentPath, folderName);
  await assertParentInsideWorkspace(folderPath);
  await fs.mkdir(folderPath);
  return { name: folderName, kind: "directory", path: folderPath, parentPath, children: [] };
});

ipcMain.handle("fs:renameFile", async (_event, filePath, newName) => {
  validateName(newName, { file: true });
  if (path.extname(newName).toLowerCase() !== ".md") {
    throw new Error("Only markdown notes can be renamed here");
  }
  await assertNotWorkspaceRoot(filePath);
  const newPath = path.join(path.dirname(filePath), newName);
  await assertParentInsideWorkspace(newPath);
  await fs.rename(filePath, newPath);
  return newPath;
});

ipcMain.handle("fs:renameFolder", async (_event, folderPath, newName, newParentPath) => {
  validateName(newName);
  await assertNotWorkspaceRoot(folderPath);
  const parentPath = newParentPath || path.dirname(folderPath);
  await assertExistingPathInsideWorkspace(parentPath);
  const newPath = path.join(parentPath, newName);
  await assertParentInsideWorkspace(newPath);
  await fs.rename(folderPath, newPath);
  return readDirectoryTree(newPath, parentPath);
});

ipcMain.handle("fs:move", async (_event, sourcePath, destinationParentPath, name) => {
  validateName(name || path.basename(sourcePath));
  await assertNotWorkspaceRoot(sourcePath);
  await assertExistingPathInsideWorkspace(destinationParentPath);
  const newPath = path.join(destinationParentPath, name || path.basename(sourcePath));
  await assertParentInsideWorkspace(newPath);
  await fs.rename(sourcePath, newPath);
  return newPath;
});

ipcMain.handle("fs:delete", async (_event, targetPath) => {
  await assertNotWorkspaceRoot(targetPath);
  await fs.rm(targetPath, { recursive: true, force: false });
});

ipcMain.handle("shell:openExternal", async (_event, url) => {
  await openExternalUrl(url);
});

ipcMain.handle("dialog:confirmDelete", async (_event, name) => {
  const result = await dialog.showMessageBox(mainWindow, {
    type: "warning",
    buttons: ["Delete", "Cancel"],
    defaultId: 1,
    cancelId: 1,
    message: `Delete ${name}?`,
    detail: "This cannot be undone.",
  });

  return result.response === 0;
});

ipcMain.handle("dialog:showError", async (_event, message) => {
  await dialog.showMessageBox(mainWindow, {
    type: "error",
    message,
  });
});

ipcMain.handle("settings:get", async (_event, key) => settings[key]);

ipcMain.handle("settings:set", async (_event, key, value) => {
  settings[key] = value;
  await saveSettings();
});

ipcMain.handle("settings:delete", async (_event, key) => {
  delete settings[key];
  await saveSettings();
  createApplicationMenu();
});

ipcMain.handle("google:authenticate", async (_event, clientId) => {
  const verifier = base64Url(crypto.randomBytes(32));
  const challenge = base64Url(crypto.createHash("sha256").update(verifier).digest());
  const state = base64Url(crypto.randomBytes(16));
  const server = http.createServer();

  const accessToken = await new Promise((resolve, reject) => {
    server.on("request", async (request, response) => {
      try {
        const requestUrl = new URL(request.url, "http://127.0.0.1");
        const code = requestUrl.searchParams.get("code");
        const returnedState = requestUrl.searchParams.get("state");

        if (!code || returnedState !== state) {
          response.writeHead(400);
          response.end("Google Drive authorization failed.");
          reject(new Error("Google Drive authorization failed"));
          return;
        }

        const redirectUri = `http://127.0.0.1:${server.address().port}`;
        const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            client_id: clientId,
            code,
            code_verifier: verifier,
            grant_type: "authorization_code",
            redirect_uri: redirectUri,
          }),
        });

        if (!tokenResponse.ok) {
          throw new Error(await tokenResponse.text());
        }

        const token = await tokenResponse.json();
        response.writeHead(200, { "Content-Type": "text/html" });
        response.end("<p>Google Drive connected. You can close this window.</p>");
        resolve(token.access_token);
      } catch (error) {
        reject(error);
      } finally {
        server.close();
      }
    });

    server.listen(0, "127.0.0.1", () => {
      const redirectUri = `http://127.0.0.1:${server.address().port}`;
      const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      authUrl.searchParams.set("client_id", clientId);
      authUrl.searchParams.set("redirect_uri", redirectUri);
      authUrl.searchParams.set("response_type", "code");
      authUrl.searchParams.set("scope", "https://www.googleapis.com/auth/drive.file");
      authUrl.searchParams.set("code_challenge", challenge);
      authUrl.searchParams.set("code_challenge_method", "S256");
      authUrl.searchParams.set("state", state);
      shell.openExternal(authUrl.toString());
    });
  });

  return accessToken;
});

function base64Url(buffer) {
  return buffer
    .toString("base64")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
