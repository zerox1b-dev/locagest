import { comMarcaHtml, markdownParaHtml, normalizarBusca } from '@locagest/shared';
import type { Db } from '../../db/conexao';
import { ModelosContratoRepositorio } from './repositorio';

export const NOME_MODELO_PADRAO = 'Locação de equipamentos de obra (padrão)';

/**
 * Texto base do modelo que vem instalado. É genérico e provisório: o cliente decide o texto final,
 * de preferência com revisão de um advogado (ver pendências em docs/plano.md).
 *
 * Cláusulas e itens opcionais ficam dentro de {{#se campo}}, no fim de cada cláusula, para a
 * numeração não ter "buracos" quando o campo está vazio.
 */
export const CORPO_MODELO_PADRAO = `# Contrato de locação de equipamentos nº {{contrato.numero}}

Pelo presente instrumento particular, de um lado {{empresa.qualificacao}}, doravante denominada **LOCADORA**; e, de outro lado, {{cliente.qualificacao}}, doravante denominado(a) **LOCATÁRIO(A)**, têm entre si justo e acordado o presente contrato de locação de equipamentos, que se regerá pelas cláusulas e condições a seguir.

## Cláusula 1ª – Do objeto

1.1. O objeto deste contrato é a locação, pela LOCADORA ao LOCATÁRIO(A), dos equipamentos abaixo relacionados, de propriedade da LOCADORA e identificados pelo número de patrimônio quando houver:

{{tabela_itens}}

1.2. O LOCATÁRIO(A) declara receber os equipamentos em perfeitas condições de uso e funcionamento, comprometendo-se a devolvê-los no mesmo estado, ressalvado o desgaste natural decorrente do uso adequado.

## Cláusula 2ª – Do prazo

2.1. A locação terá início, com a retirada dos equipamentos, em **{{contrato.retirada}}** e término em **{{contrato.data_fim}}**, pelo prazo de {{contrato.prazo}}, data em que os equipamentos deverão ser devolvidos à LOCADORA.

2.2. A prorrogação da locação depende de acordo prévio e por escrito entre as partes, mantidas as condições deste contrato, salvo ajuste em contrário.

## Cláusula 3ª – Do valor, do pagamento e da caução

3.1. Pela locação, o LOCATÁRIO(A) pagará à LOCADORA o valor total de **{{contrato.valor_total}}** ({{contrato.valor_total_extenso}}), conforme discriminado na tabela da Cláusula 1ª.

3.2. O pagamento será feito na forma e nas datas combinadas entre as partes, mediante recibo.

3.3. O valor da locação não inclui frete, instalação, combustíveis, insumos nem consumíveis, que correm por conta do LOCATÁRIO(A), salvo se ajustado de outra forma por escrito.

{{#se contrato.caucao}}
3.4. Como garantia das obrigações assumidas, o LOCATÁRIO(A) entregará à LOCADORA caução no valor de {{contrato.caucao}}, que será devolvida após a devolução e a conferência dos equipamentos, descontados eventuais valores devidos pelo LOCATÁRIO(A) a este contrato.
{{/se}}

{{#se contrato.caucao_condicoes}}
Condições de devolução da caução: {{contrato.caucao_condicoes}}.
{{/se}}

## Cláusula 4ª – Das obrigações da LOCADORA

4.1. Entregar os equipamentos em bom estado de funcionamento e conservação, na data combinada.

4.2. Prestar ao LOCATÁRIO(A) as informações necessárias ao uso correto dos equipamentos.

4.3. Reparar ou substituir o equipamento que apresentar defeito não causado por mau uso, desde que comunicado imediatamente pelo LOCATÁRIO(A).

## Cláusula 5ª – Das obrigações do LOCATÁRIO(A)

5.1. Utilizar os equipamentos somente para a finalidade a que se destinam, conforme as instruções do fabricante e da LOCADORA, por pessoas habilitadas e com os equipamentos de proteção necessários, observadas as normas de segurança aplicáveis.

5.2. Zelar pela guarda e pela conservação dos equipamentos, mantendo-os sob sua responsabilidade e vigilância durante toda a locação.

5.3. Não ceder, emprestar, sublocar, vender, dar em garantia nem transferir os equipamentos a terceiros, nem removê-los do local de uso informado sem autorização prévia e por escrito da LOCADORA.

5.4. Não consertar, modificar nem retirar as identificações (inclusive o número de patrimônio) dos equipamentos.

5.5. Comunicar imediatamente à LOCADORA qualquer defeito, acidente, furto, roubo ou perda.

5.6. Devolver os equipamentos limpos, completos e com todos os acessórios, na data e no local combinados.

## Cláusula 6ª – Da responsabilidade por danos, perda, furto e roubo

6.1. O LOCATÁRIO(A) responde por danos, perda, furto, roubo ou extravio dos equipamentos desde o recebimento até a efetiva devolução, ressalvado o desgaste natural decorrente do uso adequado.

6.2. Em caso de dano, o LOCATÁRIO(A) arcará com o custo do reparo. Em caso de perda total, furto, roubo ou extravio, pagará à LOCADORA o valor de reposição de equipamento equivalente, sem prejuízo dos valores de locação devidos até a comunicação formal do fato à LOCADORA.

6.3. O LOCATÁRIO(A) responde, ainda, pelos danos que o uso dos equipamentos causar a terceiros ou a bens de terceiros.

## Cláusula 7ª – Da devolução e do atraso

7.1. Os equipamentos serão devolvidos na data de término da locação, no estabelecimento da LOCADORA ou em outro local combinado por escrito, mediante conferência do estado e dos acessórios.

7.2. Em caso de atraso na devolução, o LOCATÁRIO(A) pagará a locação proporcional ao período excedente, acrescida dos encargos abaixo, quando previstos:

{{#se contrato.multa_atraso}}
- multa por atraso de {{contrato.multa_atraso}}
{{/se}}
{{#se contrato.juros_mora}}
- juros de mora de {{contrato.juros_mora}}
{{/se}}

## Cláusula 8ª – Da rescisão

8.1. Qualquer das partes poderá rescindir este contrato, mediante comunicação por escrito, se a outra descumprir qualquer obrigação e não a corrigir no prazo indicado na comunicação.

8.2. Rescindido o contrato, o LOCATÁRIO(A) devolverá imediatamente os equipamentos e pagará os valores devidos até a data da efetiva devolução.

8.3. A rescisão antecipada por conveniência do LOCATÁRIO(A) depende de acordo entre as partes.

## Cláusula 9ª – Das disposições gerais

9.1. Este contrato é firmado em caráter pessoal, não podendo ser cedido sem a concordância da outra parte.

9.2. A tolerância de uma parte quanto ao descumprimento de qualquer cláusula não constitui renúncia nem novação.

9.3. Qualquer alteração deste contrato só terá validade se feita por escrito e assinada pelas partes.

{{#se contrato.condicoes_extras}}
Condições adicionais: {{contrato.condicoes_extras}}
{{/se}}

{{#se contrato.observacoes}}
Observações: {{contrato.observacoes}}
{{/se}}

## Cláusula 10ª – Do foro

10.1. As partes elegem o foro da comarca do domicílio da LOCADORA para dirimir quaisquer dúvidas ou controvérsias decorrentes deste contrato, com renúncia a qualquer outro, por mais privilegiado que seja.

E, por estarem de pleno acordo, as partes assinam este contrato em 2 (duas) vias de igual teor, na presença de duas testemunhas.

{{contrato.data_emissao_extenso}}.

{{assinaturas}}`;

/**
 * Instala o modelo padrão se ele ainda não existe (primeira execução). Não mexe em nada que o
 * cliente já tenha editado: roda em toda inicialização e só cria quando falta.
 * Devolve true se criou.
 */
/** O mesmo texto no formato do editor Normal (estilo Word): é o que o modelo padrão passa a ser. */
export const CORPO_MODELO_PADRAO_NORMAL = comMarcaHtml(markdownParaHtml(CORPO_MODELO_PADRAO));

/**
 * Instala o modelo padrão (já no formato do editor Normal) e, em instalações antigas, converte o padrão que ainda estiver
 * com o texto original em Markdown. A conversão gera o mesmo contrato; contratos já gerados guardam o próprio texto e não mudam.
 * Devolve true só quando instalou o modelo.
 */
export function garantirModeloPadrao(db: Db): boolean {
  const repo = new ModelosContratoRepositorio(db);
  if (repo.existePadrao()) {
    repo.converterCorpoDoPadrao(CORPO_MODELO_PADRAO, CORPO_MODELO_PADRAO_NORMAL);
    return false;
  }
  const agora = new Date().toISOString();
  repo.inserir({
    nome: NOME_MODELO_PADRAO,
    nomeBusca: normalizarBusca(NOME_MODELO_PADRAO),
    corpo: CORPO_MODELO_PADRAO_NORMAL,
    ativo: true,
    padrao: true,
    versao: 1,
    criadoPor: null,
    criadoEm: agora,
    atualizadoEm: agora,
  });
  return true;
}
