// Ponte segura entre a tela de ativação e o processo principal (contextIsolation ligado).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('licenca', {
  nomeSugerido: () => ipcRenderer.invoke('licenca:nome'),
  ativar: (pedido) => ipcRenderer.invoke('licenca:ativar', pedido),
  // Primeira abertura: `precisaConta` diz se a janela começa pelas boas-vindas e pela criação do administrador.
  estado: () => ipcRenderer.invoke('licenca:estado'),
  salvarConta: (pedido) => ipcRenderer.invoke('licenca:salvar-conta', pedido),
});
