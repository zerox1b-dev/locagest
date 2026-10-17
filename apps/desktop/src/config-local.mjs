// Ajustes que valem só para ESTE computador (não ficam no banco, que pode ser compartilhado ou trocado):
// participar do beta e em que pasta ficam os dados. Arquivo `desktop.json` na pasta do aplicativo (%APPDATA%\LocaGest).
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

export const ARQUIVO_CONFIG_LOCAL = 'desktop.json';

/**
 * Lê o arquivo; qualquer campo ausente ou inválido é ignorado (nunca impede o aplicativo de abrir).
 * @returns {{ participarDoBeta?: boolean, pastaDados?: string, mover?: { de: string, para: string } }}
 */
export function lerConfigLocal(pasta) {
  const arquivo = join(pasta, ARQUIVO_CONFIG_LOCAL);
  if (!existsSync(arquivo)) return {};
  let bruto;
  try {
    bruto = JSON.parse(readFileSync(arquivo, 'utf8'));
  } catch {
    return {};
  }
  if (!bruto || typeof bruto !== 'object') return {};
  const config = {};
  if (typeof bruto.participarDoBeta === 'boolean') config.participarDoBeta = bruto.participarDoBeta;
  const caminho = (v) => typeof v === 'string' && isAbsolute(v) && v.length < 500;
  if (caminho(bruto.pastaDados)) config.pastaDados = bruto.pastaDados;
  if (bruto.mover && caminho(bruto.mover.de) && caminho(bruto.mover.para)) config.mover = { de: bruto.mover.de, para: bruto.mover.para };
  return config;
}

/** Junta `mudancas` ao que já existe; um valor `undefined` apaga o campo. A gravação é atômica (arquivo temporário e troca). */
export function salvarConfigLocal(pasta, mudancas) {
  const atual = { ...lerConfigLocal(pasta) };
  for (const [chave, valor] of Object.entries(mudancas)) {
    if (valor === undefined) delete atual[chave];
    else atual[chave] = valor;
  }
  const arquivo = join(pasta, ARQUIVO_CONFIG_LOCAL);
  const temporario = `${arquivo}.tmp`;
  writeFileSync(temporario, JSON.stringify(atual, null, 2));
  renameSync(temporario, arquivo);
  return atual;
}
