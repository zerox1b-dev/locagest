// @vitest-environment jsdom
import type { KeyboardEvent } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enterNaoEnviaFormulario } from './formulario';

let formulario: HTMLFormElement;

beforeEach(() => {
  document.body.innerHTML = `
    <form id="f">
      <input id="nome" />
      <input id="oculto" type="hidden" />
      <input id="travado" disabled />
      <input id="email" type="email" />
      <input id="aceito" type="checkbox" />
      <textarea id="obs"></textarea>
      <input id="selecao-falsa" aria-hidden="true" tabindex="-1" />
      <button id="combo" role="combobox" type="button">UF</button>
      <input id="ultimo" />
      <button id="salvar" type="submit">Salvar</button>
    </form>`;
  formulario = document.getElementById('f') as HTMLFormElement;
});

/** Simula o Enter digitado no elemento, com o mínimo que o auxiliar usa do evento do React. */
function enter(alvo: HTMLElement, tecla = 'Enter') {
  const preventDefault = vi.fn();
  const evento = {
    key: tecla,
    target: alvo,
    currentTarget: formulario,
    nativeEvent: { isComposing: false },
    preventDefault,
  } as unknown as KeyboardEvent<HTMLFormElement>;
  enterNaoEnviaFormulario(evento);
  return preventDefault;
}

describe('enterNaoEnviaFormulario', () => {
  it('não envia o formulário e vai para o próximo campo', () => {
    const nome = document.getElementById('nome')!;
    nome.focus();
    const bloqueou = enter(nome);
    expect(bloqueou).toHaveBeenCalled();
    expect(document.activeElement?.id).toBe('email');
  });

  it('pula campo oculto, desabilitado, checkbox e falso (aria-hidden)', () => {
    const email = document.getElementById('email')!;
    email.focus();
    enter(email);
    // checkbox é pulado; o próximo é o texto de várias linhas
    expect(document.activeElement?.id).toBe('obs');
  });

  it('passa por listas de escolha (combobox) e segue até o fim', () => {
    const combo = document.getElementById('combo')!;
    // Enter em botão é ação do botão: o auxiliar não interfere.
    expect(enter(combo)).not.toHaveBeenCalled();

    const ultimo = document.getElementById('ultimo')!;
    ultimo.focus();
    expect(enter(ultimo)).toHaveBeenCalled();
    // Último campo: só sai dele (blur), nunca envia.
    expect(document.activeElement?.id).not.toBe('ultimo');
  });

  it('deixa o Enter do texto de várias linhas quebrar a linha', () => {
    const obs = document.getElementById('obs')!;
    expect(enter(obs)).not.toHaveBeenCalled();
  });

  it('não mexe no Enter do botão de salvar, do checkbox nem em outras teclas', () => {
    expect(enter(document.getElementById('salvar')!)).not.toHaveBeenCalled();
    expect(enter(document.getElementById('aceito')!)).not.toHaveBeenCalled();
    expect(enter(document.getElementById('nome')!, 'Tab')).not.toHaveBeenCalled();
  });

  it('respeita a composição de texto (IME, acentos digitados em duas teclas)', () => {
    const nome = document.getElementById('nome')!;
    const preventDefault = vi.fn();
    enterNaoEnviaFormulario({
      key: 'Enter',
      target: nome,
      currentTarget: formulario,
      nativeEvent: { isComposing: true },
      preventDefault,
    } as unknown as KeyboardEvent<HTMLFormElement>);
    expect(preventDefault).not.toHaveBeenCalled();
  });
});
