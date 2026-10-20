// Tela de ativação. Fala com o processo principal pelo `window.licenca` (ver preload.cjs).
const $ = (id) => document.getElementById(id);

const passos = { 'boas-vindas': $('passo-boas-vindas'), conta: $('passo-conta'), chave: $('passo-chave'), limite: $('passo-limite'), pronto: $('passo-pronto') };
// Trilha de progresso: só os passos que valem para esta abertura (sem usuário a criar ou sem chave a pedir, some o que não se aplica).
const ORDEM = ['boas-vindas', 'conta', 'chave'];
const trilha = { visiveis: new Set(ORDEM) };
function atualizarTrilha(passo) {
  const atual = passo === 'limite' ? 'chave' : passo;
  const indice = passo === 'pronto' ? ORDEM.length : ORDEM.indexOf(atual);
  $('trilha').hidden = trilha.visiveis.size < 2;
  for (const li of $('trilha').children) {
    const i = ORDEM.indexOf(li.dataset.passo);
    li.hidden = !trilha.visiveis.has(li.dataset.passo);
    li.classList.toggle('atual', i === indice);
    li.classList.toggle('feito', i < indice);
  }
  // Numeração sequencial só entre os passos visíveis; o último não leva o traço de ligação.
  const visiveis = [...$('trilha').children].filter((li) => !li.hidden);
  visiveis.forEach((li, i) => {
    li.querySelector('.numero-passo').textContent = String(i + 1);
    li.classList.toggle('ultimo', i === visiveis.length - 1);
  });
}

function mostrar(passo) {
  for (const [nome, el] of Object.entries(passos)) el.hidden = nome !== passo;
  atualizarTrilha(passo);
}

function mostrarErro(el, texto) {
  el.textContent = texto;
  el.hidden = !texto;
}

// Mostra a chave já com hífens (XXXX-XXXX-XXXX) enquanto digita.
$('chave').addEventListener('input', (e) => {
  const limpa = e.target.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 12);
  e.target.value = limpa.replace(/(.{4})(?=.)/g, '$1-');
});

const SVG_MONITOR =
  '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/></svg>';

let pedido = null;

function dataCurta(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR');
}

function mostrarLimite(r) {
  $('texto-limite').textContent =
    `Esta chave já está em uso em ${r.maximo} computadores. Escolha qual deseja remover para ativar este (${pedido.nome}).`;
  const lista = $('lista-maquinas');
  lista.replaceChildren();
  for (const m of r.maquinas) {
    const rotulo = document.createElement('label');
    rotulo.className = 'maquina';
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'remover';
    radio.value = m.id;
    const texto = document.createElement('span');
    const nome = document.createElement('span');
    nome.className = 'nome';
    nome.textContent = m.nome;
    const data = document.createElement('span');
    data.className = 'data';
    data.textContent = `Ativado em ${dataCurta(m.ativadaEm)}`;
    texto.append(nome, data);
    rotulo.insertAdjacentHTML('beforeend', SVG_MONITOR);
    rotulo.prepend(radio);
    rotulo.append(texto);
    lista.append(rotulo);
  }
  $('trocar').disabled = true;
  mostrarErro($('erro-limite'), '');
  mostrar('limite');
}

async function enviar(dados, botao, alvoErro) {
  botao.disabled = true;
  mostrarErro(alvoErro, '');
  try {
    const r = await window.licenca.ativar(dados);
    if (r.ok) return mostrar('pronto');
    if (r.limite) return mostrarLimite(r);
    mostrarErro(alvoErro, r.erro ?? 'Não foi possível ativar. Tente novamente.');
  } catch {
    mostrarErro(alvoErro, 'Não foi possível ativar. Tente novamente.');
  } finally {
    botao.disabled = botao === $('trocar') && !document.querySelector('input[name="remover"]:checked');
  }
}

$('form-chave').addEventListener('submit', (e) => {
  e.preventDefault();
  const chave = $('chave').value.trim();
  const nome = $('nome').value.trim();
  if (chave.replace(/-/g, '').length !== 12) return mostrarErro($('erro'), 'Informe a chave completa (12 caracteres).');
  if (!nome) return mostrarErro($('erro'), 'Informe um nome para este computador.');
  pedido = { chave, nome };
  enviar(pedido, $('ativar'), $('erro'));
});

$('lista-maquinas').addEventListener('change', () => {
  $('trocar').disabled = false;
});

$('form-limite').addEventListener('submit', (e) => {
  e.preventDefault();
  const escolhida = document.querySelector('input[name="remover"]:checked');
  if (!escolhida) return;
  enviar({ ...pedido, substituir: escolhida.value }, $('trocar'), $('erro-limite'));
});

$('voltar').addEventListener('click', () => mostrar('chave'));

// Boas-vindas e criação do administrador (só na primeira abertura, sem usuário).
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
    const r = await window.licenca.salvarConta({ login: $('login').value.trim(), senha: $('senha').value, email: $('email').value.trim() });
    if (!r.ok) return mostrarErro(erro, r.erro ?? 'Não foi possível salvar. Tente novamente.');
    if (r.licenciado) return mostrar('pronto');
    mostrar('chave');
    $('chave').focus();
  } catch {
    mostrarErro(erro, 'Não foi possível salvar. Tente novamente.');
  } finally {
    $('salvar-conta').disabled = false;
  }
});

// O que o app está fazendo enquanto a tela "terminando de configurar" aparece.
const MENSAGENS = {
  banco: 'Criando o banco de dados...',
  sistema: 'Iniciando o sistema...',
  entrando: 'Entrando com o seu usuário...',
};
window.licenca.aoProgresso((etapa) => {
  if (MENSAGENS[etapa]) $('texto-progresso').textContent = MENSAGENS[etapa];
});

window.licenca.nomeSugerido().then((nome) => {
  if (!$('nome').value) $('nome').value = nome;
});
window.licenca.estado().then((estado) => {
  if (estado.precisaConta) {
    // Rodando do código-fonte não há chave de acesso: só a criação do administrador.
    $('etapa-licenca').hidden = !estado.precisaLicenca;
    if (!estado.precisaLicenca) {
      $('apoio-boas-vindas').textContent = 'Leva menos de um minuto: um passo rápido e o sistema está pronto.';
      trilha.visiveis = new Set(['boas-vindas', 'conta']);
    }
    return mostrar('boas-vindas');
  }
  // Só a chave a pedir (já existe usuário): sem trilha.
  trilha.visiveis = new Set(['chave']);
  mostrar('chave');
  $('chave').focus();
});
