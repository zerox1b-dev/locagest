// Ponte segura entre a tela de ativação e o processo principal (contextIsolation ligado).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('licenca', {
  // Primeira abertura: `precisaConta` diz se a janela começa pelas boas-vindas e pela criação do administrador.
  estado: () => ipcRenderer.invoke('configuracao:estado'),
  salvarConta: (pedido) => ipcRenderer.invoke('configuracao:salvar-conta', pedido),
  // Etapa em que o sistema está sendo preparado ('banco', 'sistema', 'entrando').
  aoProgresso: (ouvinte) => ipcRenderer.on('configuracao:progresso', (_evento, etapa) => ouvinte(etapa)),
});
