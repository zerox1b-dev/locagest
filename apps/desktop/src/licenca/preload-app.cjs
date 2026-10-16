// Ponte segura entre o sistema (janela principal) e o aplicativo desktop (contextIsolation ligado).
// O sistema web só enxerga `window.locagestDesktop` quando roda dentro do app instalado.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('locagestDesktop', {
  licenca: {
    info: () => ipcRenderer.invoke('licenca:info'),
    desativar: () => ipcRenderer.invoke('licenca:desativar'),
  },
});
