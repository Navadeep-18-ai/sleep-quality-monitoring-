const { app, BrowserWindow, Menu, shell } = require('electron');
const { startServer } = require('./backend/server');

let mainWindow = null;
let httpServer = null;

async function bootServer() {
  const preferredPort = Number(process.env.PORT) || 5000;
  try {
    httpServer = await startServer(preferredPort);
    return preferredPort;
  } catch (err) {
    if (err && err.code === 'EADDRINUSE') {
      httpServer = await startServer(0);
      return httpServer.address().port;
    }
    throw err;
  }
}

function createWindow(port) {
  Menu.setApplicationMenu(null);

  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 920,
    minHeight: 640,
    title: 'SleepAI Pro — Sleep & Health Intelligence',
    backgroundColor: '#03040e',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.loadURL(`http://localhost:${port}`);

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  try {
    const port = await bootServer();
    createWindow(port);
  } catch (err) {
    console.error('Failed to launch SleepAI Pro:', err);
    app.quit();
  }
});

app.on('activate', async () => {
  if (BrowserWindow.getAllWindows().length === 0 && httpServer) {
    createWindow(httpServer.address().port);
  }
});

app.on('window-all-closed', () => {
  if (httpServer) {
    httpServer.close();
    httpServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
