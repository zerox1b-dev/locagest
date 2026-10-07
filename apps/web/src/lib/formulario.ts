import type { KeyboardEvent } from 'react';

const TIPOS_QUE_NAO_PULAM = new Set(['checkbox', 'radio', 'submit', 'button', 'file', 'hidden']);

const CAMPOS =
  'input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]):not([type=submit]):not([type=button]), textarea, [role=combobox]';

/**
 * Em formulários com vários campos, o Enter não envia o formulário inteiro: confirma o campo
 * em que a pessoa está (o foco sai dele, então máscaras e formatações são aplicadas) e passa
 * para o próximo. Para salvar, usa-se o botão. Em texto de várias linhas o Enter segue quebrando
 * a linha, e nos botões segue ativando o botão.
 *
 * Uso: `<form onKeyDown={enterNaoEnviaFormulario}>`.
 */
export function enterNaoEnviaFormulario(e: KeyboardEvent<HTMLFormElement>): void {
  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
  const alvo = e.target as HTMLElement;
  if (alvo.tagName !== 'INPUT') return;
  if (TIPOS_QUE_NAO_PULAM.has((alvo as HTMLInputElement).type)) return;

  e.preventDefault();

  const campos = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(CAMPOS)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true' && el.tabIndex !== -1,
  );
  const proximo = campos[campos.indexOf(alvo) + 1];
  if (proximo) proximo.focus();
  else alvo.blur();
}

/**
 * Teclas de um formulário com botão de salvar fixo: Ctrl+S (ou Cmd+S) salva sem rolar até o botão
 * e sem abrir o "Salvar página" do navegador; o Enter segue a regra de `enterNaoEnviaFormulario`.
 * `podeSalvar` é falso enquanto já está salvando ou quando não há o que salvar.
 *
 * Uso: `<form onKeyDown={(e) => teclasDoFormulario(e, podeSalvar)}>`.
 */
export function teclasDoFormulario(e: KeyboardEvent<HTMLFormElement>, podeSalvar: boolean): void {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (podeSalvar) e.currentTarget.requestSubmit();
    return;
  }
  enterNaoEnviaFormulario(e);
}
