// Ponte segura entre a tela de ativação e o processo principal (contextIsolation ligado).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('licenca', {
  nomeSugerido: () => ipcRenderer.invoke('licenca:nome'),
  ativar: (pedido) => ipcRenderer.invoke('licenca:ativar', pedido),
});
