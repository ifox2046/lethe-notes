const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('letheDesktop', {
  isDesktop: true,
  request: (payload) => ipcRenderer.invoke('lethe:llm-request', payload),
});
