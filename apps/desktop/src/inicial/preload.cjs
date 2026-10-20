// Ponte segura entre a tela da conta inicial e o processo principal (contextIsolation ligado).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('contaInicial', {
  salvar: (pedido) => ipcRenderer.invoke('conta-inicial:salvar', pedido),
});
