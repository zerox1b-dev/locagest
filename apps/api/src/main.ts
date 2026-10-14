import { existsSync } from 'node:fs';
import { criarApp } from './app';
import { ArmazenamentoEmDisco } from './armazenamento/armazenamento';
import { GeradorPdfChromium } from './pdf/gerador';
import { carregarArquivoEnv, carregarConfig } from './config';
import { abrirBanco } from './db/conexao';
import { aplicarMigrations } from './db/migrar';
import { garantirModeloPadrao } from './modulos/modelos-contrato/modelo-padrao';
import { iniciarAgendadorDeAvisos } from './modulos/avisos/agendador';
import { criarAdminInformado, criarAdminPadrao, garantirUsuarioLocal, LOGIN_ADMIN_PADRAO } from './seed';

carregarArquivoEnv();
const config = carregarConfig();

const caminhoBanco = `${config.dataDir}/locagest.db`;
const bancoJaExistia = existsSync(caminhoBanco);
const { db } = abrirBanco(caminhoBanco);
aplicarMigrations(db);

if (garantirModeloPadrao(db)) console.log('Modelo de contrato padrão instalado.');

const gerador = new GeradorPdfChromium();
const { fastify, usuariosRepo, avisos } = criarApp(db, config, {
  armazenamento: new ArmazenamentoEmDisco(`${config.dataDir}/storage`),
  gerador,
  pastaWeb: config.pastaWeb,
  versao: config.versao,
});

// Desktop: o administrador pode ter sido escolhido durante a instalação (arquivo apagado logo após o uso).
const arquivoAdmin = process.env.ADMIN_INICIAL_ARQUIVO;
const adminInformado = arquivoAdmin ? await criarAdminInformado(usuariosRepo, arquivoAdmin) : false;
if (adminInformado) console.log('Administrador criado com o login e a senha informados na instalação.');

// Sem login: o administrador padrão com senha provisória não faz sentido; basta o usuário local.
if (config.semLogin) {
  await garantirUsuarioLocal(usuariosRepo);
  console.log('Modo sem login: o sistema abre direto, sem tela de entrada.');
}
const senhaInicial = config.semLogin ? null : await criarAdminPadrao(usuariosRepo);
if (senhaInicial) {
  console.log('');
  console.log('============================================================');
  console.log(' Administrador padrão criado (mostrado uma única vez):');
  console.log(`   login: ${LOGIN_ADMIN_PADRAO}`);
  console.log(`   senha provisória: ${senhaInicial}`);
  console.log(' A troca da senha é obrigatória no primeiro acesso.');
  console.log('============================================================');
  console.log('');
}

console.log(`Dados em: ${config.dataDir} (${bancoJaExistia ? 'banco existente, nada foi apagado' : 'banco novo criado'})`);
iniciarAgendadorDeAvisos(avisos, {
  aoRodar: (novos) => novos > 0 && console.log(`Avisos de vencimento: ${novos} contrato${novos === 1 ? '' : 's'} com aviso novo.`),
  aoFalhar: (erro) => console.error('Falha ao verificar os vencimentos (tenta de novo em alguns minutos):', erro),
});
await fastify.listen({ port: config.port, host: config.host });
console.log(`API do LocaGest em http://localhost:${config.port}`);

// Em segundo plano: confere o Chromium dos PDFs e baixa se faltar, sem atrasar o sistema nem exigir nada do cliente.
void gerador.preparar();
