import { existsSync } from 'node:fs';
import { criarApp } from './app';
import { ArmazenamentoEmDisco } from './armazenamento/armazenamento';
import { GeradorPdfChromium } from './pdf/gerador';
import { carregarArquivoEnv, carregarConfig } from './config';
import { abrirBanco } from './db/conexao';
import { aplicarRestauracaoPendente } from './modulos/backup/restauracao';
import { aplicarMigrations } from './db/migrar';
import { garantirModeloPadrao } from './modulos/modelos-contrato/modelo-padrao';
import { ServidorLicencasHttp } from './modulos/recuperacao/servidor-licencas';
import { iniciarAgendadorDeAvisos } from './modulos/avisos/agendador';
import { iniciarAgendadorDeBackup } from './modulos/backup/agendador';
import { iniciarLimpezaSessoesExpiradas } from './modulos/auth/sessoes';
import { criarAdminInformado, criarAdminPadrao, LOGIN_ADMIN_PADRAO, marcarConfiguracaoInicialPendente } from './seed';

carregarArquivoEnv();
const config = carregarConfig();

// Backup restaurado pelo administrador: troca o banco e os arquivos antes de abrir qualquer coisa.
const dadosAnteriores = aplicarRestauracaoPendente(config.dataDir);
if (dadosAnteriores) console.log(`Backup restaurado. Os dados que existiam antes ficaram guardados em: ${dadosAnteriores}`);

const caminhoBanco = `${config.dataDir}/locagest.db`;
const bancoJaExistia = existsSync(caminhoBanco);
const { db } = abrirBanco(caminhoBanco);
aplicarMigrations(db);

if (garantirModeloPadrao(db)) console.log('Modelo de contrato padrão instalado.');

const gerador = new GeradorPdfChromium();
const { fastify, usuariosRepo, sessoesRepo, avisos, backup } = criarApp(db, config, {
  armazenamento: new ArmazenamentoEmDisco(`${config.dataDir}/storage`),
  gerador,
  pastaWeb: config.pastaWeb,
  versao: config.versao,
  // Só o desktop ativado informa isto (variáveis definidas pelo app): é o que habilita "Esqueci a senha".
  servidorLicencas:
    process.env.LICENCAS_URL && process.env.LICENCA_ARQUIVO
      ? new ServidorLicencasHttp(process.env.LICENCAS_URL, process.env.LICENCA_ARQUIVO)
      : undefined,
});

// Desktop: o administrador pode ter sido escolhido durante a instalação (arquivo apagado logo após o uso).
const arquivoAdmin = process.env.ADMIN_INICIAL_ARQUIVO;
const adminInformado = arquivoAdmin ? await criarAdminInformado(usuariosRepo, arquivoAdmin) : false;
if (adminInformado) console.log('Administrador criado com o login e a senha informados na instalação.');

const senhaInicial = await criarAdminPadrao(usuariosRepo);
// Instalação nova (o primeiro administrador acabou de ser criado): o assistente de configuração inicial abre no primeiro acesso.
if (adminInformado || senhaInicial) marcarConfiguracaoInicialPendente(db);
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
iniciarLimpezaSessoesExpiradas(sessoesRepo);
iniciarAgendadorDeAvisos(avisos, {
  aoRodar: (novos) => novos > 0 && console.log(`Avisos de vencimento: ${novos} contrato${novos === 1 ? '' : 's'} com aviso novo.`),
  aoFalhar: (erro) => console.error('Falha ao verificar os vencimentos (tenta de novo em alguns minutos):', erro),
});
// Backup automático na pasta escolhida pelo administrador (Configurações > Dados e backup): confere a agenda a cada minuto.
if (backup) {
  iniciarAgendadorDeBackup(backup, {
    aoGravar: () => console.log('Backup automático gravado.'),
    aoFalhar: (erro) => console.error('Falha no backup automático (tenta de novo em 30 minutos):', erro),
  });
}
await fastify.listen({ port: config.port, host: config.host });
console.log(`API do LocaGest em http://localhost:${config.port}`);

// Em segundo plano: confere o Chromium dos PDFs e baixa se faltar, sem atrasar o sistema nem exigir nada do cliente.
void gerador.preparar();
