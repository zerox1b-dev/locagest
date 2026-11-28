// Configuração inicial. Fala com o processo principal pelo `window.licenca`.
const $ = (id) => document.getElementById(id);

const passos = {
  'boas-vindas': $('passo-boas-vindas'),
  conta: $('passo-conta'),
  pronto: $('passo-pronto'),
};

function mostrar(passo) {
  for (const [nome, el] of Object.entries(passos)) el.hidden = nome !== passo;
  $('trilha').hidden = passo === 'pronto';
  for (const li of $('trilha').children) {
    const atual = passo === 'boas-vindas' ? 0 : 1;
    const indice = [...$('trilha').children].indexOf(li);
    li.classList.toggle('atual', indice === atual);
    li.classList.toggle('feito', indice < atual);
  }
}

function mostrarErro(el, texto) {
  el.textContent = texto;
  el.hidden = !texto;
}

$('comecar').addEventListener('click', () => {
  mostrar('conta');
  $('login').focus();
});
$('voltar-boas-vindas').addEventListener('click', () => mostrar('boas-vindas'));

$('form-conta').addEventListener('submit', async (e) => {
  e.preventDefault();
  const erro = $('erro-conta');
  if ($('senha').value !== $('confirmar').value) return mostrarErro(erro, 'As senhas não são iguais.');
  $('salvar-conta').disabled = true;
  mostrarErro(erro, '');
  try {
    const r = await window.licenca.salvarConta({
      login: $('login').value.trim(),
      senha: $('senha').value,
      email: $('email').value.trim(),
    });
    if (!r.ok) return mostrarErro(erro, r.erro ?? 'Não foi possível salvar. Tente novamente.');
    mostrar('pronto');
  } catch {
    mostrarErro(erro, 'Não foi possível salvar. Tente novamente.');
  } finally {
    $('salvar-conta').disabled = false;
  }
});

const MENSAGENS = {
  banco: 'Criando o banco de dados...',
  sistema: 'Iniciando o sistema...',
  entrando: 'Entrando com o seu usuário...',
};
window.licenca.aoProgresso((etapa) => {
  if (MENSAGENS[etapa]) $('texto-progresso').textContent = MENSAGENS[etapa];
});

window.licenca.estado().then((estado) => {
  if (estado.precisaConta) mostrar('boas-vindas');
});
