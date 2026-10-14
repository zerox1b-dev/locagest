# Licenciamento e proteção da versão desktop

Documento de estudo e proposta. **Status:** ideia em avaliação, nada implementado. **Branch:** `desktop`.

## 1. Objetivo

Evitar que o instalador do LocaGest seja levado a outro computador e instalado sem controle, e dificultar a cópia do código. O sistema usa banco de dados local, então a licença não pode depender de um valor guardado no banco: o usuário consegue editá-lo.

Premissa honesta: nenhuma proteção no lado do cliente é inquebrável. A meta é impedir a cópia casual e o uso fora do contrato, não parar um atacante dedicado.

## 2. Decisões já tomadas

- A licença fica para uma etapa posterior; este documento só registra o desenho.
- Os dados do cliente continuam 100% locais (decisão do cliente: sem nuvem, sem backup remoto).
- Qualquer comunicação com servidor, se existir, leva apenas chave de licença e código da máquina, nunca dados de clientes, contratos ou CPF.

## 3. Licença assinada, verificada offline

### 3.1 Princípio

Usa um par de chaves Ed25519. A chave privada fica só com o desenvolvedor e assina as licenças. A chave pública vai embutida no app e só consegue conferir assinaturas, nunca criá-las. O app não precisa de internet nem de servidor.

### 3.2 Conteúdo da licença

```
{ cliente, cnpj, idDaMaquina, validade, plano, maxMaquinas }  +  assinatura
```

A licença é autoverificável, por isso pode ficar em um arquivo (por exemplo `%APPDATA%\LocaGest\license.lic`) e não no banco. Se o conteúdo for alterado, a assinatura deixa de bater.

### 3.3 Código da máquina

O app gera um identificador a partir de um hash do `MachineGuid` do Windows (podendo combinar com outro dado de hardware). Ele aparece na tela de ativação. Instalar em outro PC gera outro código e a licença não confere.

### 3.4 Fluxo de ativação

1. O cliente instala e abre o app; aparece a tela "Sistema não ativado" com o código da máquina.
2. O cliente envia o código ao desenvolvedor.
3. O desenvolvedor roda a ferramenta de emissão (CLI separada, fora do app) informando cliente, código da máquina e validade.
4. O texto/arquivo da licença volta ao cliente, que cola na tela de ativação.
5. O app confere a assinatura, o código da máquina e a validade, e salva a licença. Nas aberturas seguintes repete a conferência.

### 3.5 Detalhes de apoio

- **Teste:** período de teste (por exemplo 15 dias) e, depois, modo somente leitura.
- **Relógio:** guardar a maior data já vista (protegida por HMAC) para detectar quem volta o relógio do Windows.
- **Onde verificar:** no processo principal do Electron e na API, não só na tela.
- **Segredo:** a chave privada nunca entra no repositório. A ferramenta de emissão fica em local privado.

## 4. Ativação com servidor no Cloudflare (opcional)

### 4.1 Peças

- **Worker:** API de licenças com os caminhos `/ativar` e `/verificar`.
- **Banco D1:** tabela de licenças (chave, cliente, validade, máquinas permitidas, máquinas ativadas, revogada).
- **Secret:** a chave privada de assinatura fica como secret do Worker. O Worker assina Ed25519 com a API de criptografia nativa.
- **Administração:** painel simples protegido por Cloudflare Access, ou uso direto do console do D1 e do `wrangler`.

### 4.2 Fluxo

1. O desenvolvedor cadastra a licença no banco e entrega ao cliente uma chave curta (ex.: `LOCA-8K2F-Q91D-XT47`).
2. O cliente digita a chave no app. O app envia chave e código da máquina para `/ativar`.
3. O Worker confere se a chave existe, não foi revogada e ainda tem vaga de máquina; registra a máquina e devolve um token assinado.
4. O app guarda o token e o valida localmente (offline) com a chave pública.
5. A cada período (por exemplo 7 dias, com internet) o app chama `/verificar` e renova o token. Se a licença foi revogada, o app trava após uma tolerância offline (por exemplo 15 dias).

### 4.3 Custos e limites

- O plano gratuito de Workers e D1 cobre dezenas ou centenas de clientes.
- Aplicar limite de requisições em `/ativar` para impedir tentativa de adivinhar chaves.
- Avisar o cliente de que o app faz uma consulta periódica ao servidor de licenças.

## 5. Comparativo

| Aspecto | Offline puro | Com Cloudflare (híbrido) |
|---|---|---|
| Precisa de internet | Nunca | Só para ativar e renovar |
| Revogar antes da validade | Não | Sim |
| Limitar número de máquinas | Amarrado a uma máquina por licença emitida | Sim, controlado no servidor |
| Renovar | Emitir e enviar nova licença | Automático |
| Infraestrutura | Nenhuma | Worker + D1 |
| Alinhado a "sem nuvem" | Totalmente | Sim para dados; há consulta de licença |

**Recomendação:** começar com o modelo offline (seção 3) e deixar a verificação online (seção 4) como evolução. O app sempre valida a assinatura localmente; assim, uma queda do Cloudflare ou da internet do cliente não derruba o sistema.

## 6. Proteção do código

Hoje o `app.asar` do Electron pode ser extraído e o código lido. Camadas, da mais simples à mais pesada:

1. **Electron Fuses:** habilitar `OnlyLoadAppFromAsar` e `EnableEmbeddedAsarIntegrityValidation`. Impede trocar ou adulterar o asar. Sem custo.
2. **Bytenode:** compilar o JS do processo principal e da API para bytecode V8. Esconde bastante o código; não é criptografia.
3. **javascript-obfuscator:** ofuscação do que restar em JS. Pode deixar o código mais lento e dificulta a depuração.
4. **Criptografar o asar:** chave escondida em módulo nativo. Mais trabalho e ganho de segurança pequeno.

O front (React) sempre será legível. A proteção real está em manter regra de negócio e checagem de licença no lado Node, compilados. O repositório do GitHub precisa ser privado.

Para um sistema interno vendido a poucas empresas, licença assinada + amarração à máquina + Fuses + Bytenode cobre o risco realista.

## 7. Limitações conhecidas

- Quem remover a checagem do próprio código do app consegue burlar; as camadas da seção 6 aumentam o custo disso.
- Sem servidor, não há como revogar antes da validade; por isso licenças com validade e renovação.
- Troca de computador exige nova licença (offline) ou liberação de vaga (servidor).

## 8. Privacidade (LGPD)

O código da máquina é um hash e não permite identificar pessoa. A chave de licença e o código da máquina são os únicos dados que podem trafegar. Dados de clientes, contratos e documentos permanecem no computador do usuário.

## 9. Perguntas em aberto

- Licença perpétua ou com validade (assinatura anual)?
- Uma máquina por licença ou mais de uma?
- Período de teste: quantos dias e o que fica liberado depois?
- Tolerância offline na verificação periódica: quantos dias?
- Começar só com o modelo offline ou já com o Cloudflare?
