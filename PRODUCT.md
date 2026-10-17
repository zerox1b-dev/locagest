# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack
React + Vite + TypeScript no front, API Node + Fastify (ver `docs/arquitetura.md` §1). UI com Tailwind + shadcn/ui, ícones Lucide (`lucide-react`) e fonte Inter hospedada no projeto (sem CDN, o sistema roda em rede interna).

## Users
O **dono** da empresa de locação é quem mais usa o sistema; hoje há 1 usuário (o administrador), podendo crescer. Usa em três situações: no **balcão**, com o cliente na frente; no **escritório**, em computador com tela grande; e em **tablet ou celular** no depósito/pátio, na devolução de equipamentos. O uso do dono tende a ser de consulta rápida (o que está alugado, o que vence) além de montar orçamentos e contratos.

## Product Purpose
Controle interno de uma empresa de locação de equipamentos (a maioria de obra): o que existe para alugar, o que já está alugado, para quem, por quanto tempo e quando cada contrato vence. Hoje isso não tem sistema. Sucesso é o dono saber a situação do estoque e dos contratos de relance, e gerar orçamento e contrato em PDF sem retrabalho.

## Positioning
Sistema sob medida para um negócio só, interno e local (rede da empresa, SQLite), sem nota fiscal, sem nuvem e sem envio de mensagens. O diferencial é o ciclo completo e simples de uma locação: produto por unidade ou quantidade, orçamento que reserva estoque ao ser aprovado, contrato em passo a passo com PDF e aviso de vencimento dentro do sistema.

## Operating Context
- Rede interna da empresa, sem exposição à internet; só a consulta de CNPJ precisa de internet.
- Fluxo: produtos → cliente (CPF/CNPJ, com pasta de histórico) → orçamento (PDF) → aprovação (reserva 7 dias) → contrato (modelo, multa/juros/caução, PDF) → assinatura fora do sistema → ativação → avisos de vencimento.
- PDFs de orçamento e contrato são gerados pelo Chromium e precisam ficar iguais à tela.
- Dois perfis: administrador (único que gerencia usuários) e usuário.
- Textos e mensagens em pt-BR; valores em R$; datas no calendário.

## Capabilities and Constraints
Funcionalidades confirmadas em `docs/plano.md`. Restrições: só web, sem Electron; sem backup por decisão do cliente (pode mudar); dados pessoais (CPF/CNPJ) sob LGPD, nunca em log nem em dado real no repositório; escalar sem reescrever (API sem estado, listagens paginadas). Em aberto: texto do modelo padrão de contrato, valores padrão de multa/juros/caução.

## Brand Commitments
O cliente tem logotipo, que aparece no topo do sistema e nos PDFs; o arquivo ainda não foi fornecido e é preenchido por ele em Configurações (dados da empresa são opcionais). A interface em si é livre: não há cores nem identidade obrigatórias.

Direção visual (substitui a de 2026-10-06, que foi descartada): **Nativo Windows**, escolhida pelo usuário em 2026-10-17 entre quatro estilos propostos do zero. O sistema deve parecer parte do Windows 11 (fonte do sistema, material Mica no aplicativo, controles de 32 px, cantos de 4 a 8 px, rótulo à esquerda e controle à direita em cartões de largura total). O detalhe está em `DESIGN.md`. Registro: produto. Antirreferências: visual genérico de "painel feito por IA" (gradientes, brilho, cartões iguais com número gigante, roxo, barras coloridas laterais, emoji). Vale como compromisso permanente para o sistema todo, salvo mudança pedida pelo usuário.

Regras de identidade confirmadas: **nunca usar emoji** (interface, PDFs, mensagens); todo símbolo é um ícone de biblioteca (Lucide). Cor de destaque (azul do Windows) e fonte (do sistema, com Inter hospedada como substituta e opção) são o padrão, guardados em tokens centralizados, e o **cliente pode editar a aparência no painel** (Configurações > Aparência: cor de destaque, fonte, arredondamento e afins), com botão de restaurar o padrão. O design precisa funcionar bem com qualquer cor de destaque que passe na validação de contraste.

## Evidence on Hand
Nenhuma ainda: não há logotipo, nome da empresa, dados reais, capturas de tela nem código. Não inventar clientes, preços ou números como se fossem reais; qualquer dado de demonstração deve ser fictício e marcado como tal.

## Product Principles
- Mostrar a situação de relance: o que está alugado, disponível, em manutenção e o que vence.
- Poucos cliques para o que se faz com o cliente na frente: achar cliente, montar orçamento, gerar PDF.
- Nada se perde nem se sobrescreve: histórico e versões de PDF sempre visíveis.
- Funcionar bem no balcão, no escritório e no tablet do depósito, sem telas diferentes para aprender.
- Linguagem do negócio, em português simples; sem jargão de sistema.
