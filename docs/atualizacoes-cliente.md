# Atualizações pedidas pelo cliente (implementadas)

Anotação de 2026-10-20. Os três itens abaixo foram implementados na `desenvolvimento` (versão beta) e aguardam teste antes de ir para a `master`.

## 1. Assinatura no orçamento

- O orçamento em PDF ganha bloco de assinaturas **no mesmo estilo do contrato** (`{{assinaturas}}`):
  linha da empresa e linha do cliente (nome e CPF/CNPJ), com local e data.
- Continua valendo: orçamento só é gerado (PDF), nunca enviado; sem assinatura eletrônica e sem anexo
  do orçamento assinado.

## 2. Marca do equipamento em coluna separada

- A `marca` já existe no produto (hoje sai colada ao nome, "Nome - Marca", via `nomeComMarca`).
- Passa a sair em **coluna própria** na tabela de itens do orçamento e do contrato (PDF e tela).
- Afeta o modelo de contrato padrão (`modelo-padrao.ts`) e a versão dos modelos instalados.
  `nomeComMarca` fica só para busca e seletores.

## 3. Deslocamento de entrega e retirada

- Valor **editável por orçamento e por contrato**; por enquanto **só o valor** é editável, sem
  tabela de regras automática. O cliente cobra taxa fixa dentro da cidade e valor x distância
  fora dela, mas isso fica para depois (possível fase 2: configuração de taxa fixa e valor por km).
- Entra como linha própria "Deslocamento de entrega e retirada" no PDF e na tela; total = subtotal - desconto + entrega.
- Valor em centavos, calculado na camada de serviço. Contrato vindo de orçamento copia a entrega.
- Já houve uma entrega no orçamento (valor e local), removida na migration `0015_remove_entrega`;
  agora volta em orçamento **e** contrato, com migration nova.
- Mudança de banco: sobe a linha de versão (ver `docs/arquitetura.md` §9).

## Ordem sugerida (um commit por etapa)

1. Assinatura no orçamento.
2. Marca em coluna separada.
3. Deslocamento de entrega e retirada (migration, serviço, testes, tela e PDF).
4. Atualizar `docs/plano.md`, `docs/arquitetura.md` e `apps/desktop/build/novidades.txt`.
