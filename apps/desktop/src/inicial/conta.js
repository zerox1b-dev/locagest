// Tela da conta inicial (Linux, sem instalador). Fala com o processo principal pelo `window.contaInicial` (ver preload.cjs).
const $ = (id) => document.getElementById(id);

function mostrarErro(texto) {
  $('erro').textContent = texto;
  $('erro').hidden = !texto;
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pedido = { login: $('login').value.trim(), senha: $('senha').value, email: $('email').value.trim() };
  if ($('senha').value !== $('confirmar').value) return mostrarErro('As senhas não são iguais.');
  $('salvar').disabled = true;
  mostrarErro('');
  try {
    const r = await window.contaInicial.salvar(pedido);
    if (!r.ok) mostrarErro(r.erro ?? 'Não foi possível salvar. Tente novamente.');
  } catch {
    mostrarErro('Não foi possível salvar. Tente novamente.');
  } finally {
    $('salvar').disabled = false;
  }
});

$('login').focus();
