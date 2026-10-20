// Ponte segura entre o sistema (janela principal) e o aplicativo desktop (contextIsolation ligado).
// O sistema web só enxerga `window.locagestDesktop` quando roda dentro do app instalado.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('locagestDesktop', {
  licenca: {
    info: () => ipcRenderer.invoke('licenca:info'),
    desativar: () => ipcRenderer.invoke('licenca:desativar'),
  },
  janela: {
    /** Ajusta a cor dos botões da janela ao tema do sistema ('claro' ou 'escuro'). */
    aplicarTema: (modo) => ipcRenderer.invoke('janela:tema', modo),
    /** O Windows desta máquina tem o material Mica (fundo translúcido)? */
    material: () => ipcRenderer.invoke('janela:material'),
  },
  dados: {
    info: () => ipcRenderer.invoke('dados:info'),
    inspecionar: (pasta) => ipcRenderer.invoke('dados:inspecionar', pasta),
    escolherPasta: () => ipcRenderer.invoke('dados:escolher'),
    aplicar: (pedido) => ipcRenderer.invoke('dados:aplicar', pedido),
  },
  backup: {
    /** Abre a janela do Windows e devolve o caminho da pasta escolhida (ou null se cancelar). */
    escolherPasta: () => ipcRenderer.invoke('backup:escolher-pasta'),
  },
  aplicativo: {
    reiniciar: () => ipcRenderer.invoke('aplicativo:reiniciar'),
  },
  atualizacao: {
    beta: () => ipcRenderer.invoke('atualizacao:beta'),
    definirBeta: (participar) => ipcRenderer.invoke('atualizacao:definir-beta', participar),
    estado: () => ipcRenderer.invoke('atualizacao:estado'),
    verificar: () => ipcRenderer.invoke('atualizacao:verificar'),
    baixar: () => ipcRenderer.invoke('atualizacao:baixar'),
    instalar: () => ipcRenderer.invoke('atualizacao:instalar'),
    /** Chama `funcao` a cada mudança de estado; devolve a função que cancela. */
    aoMudar: (funcao) => {
      const ouvinte = (_evento, estado) => funcao(estado);
      ipcRenderer.on('atualizacao:mudou', ouvinte);
      return () => ipcRenderer.removeListener('atualizacao:mudou', ouvinte);
    },
  },
});
