# Sincronizar os computadores (serviço e casa)

Rode no início de toda sessão, no computador que for usar, na pasta do projeto.

## Instrução para o Claude Code

```
Antes de qualquer alteração, sincronize este computador com o remoto, seguindo o CLAUDE.md:
1. Rode `git status` e `git branch --show-current`. Se houver alterações locais não commitadas, me avise e pare.
2. Busque as branches do remoto:
   git -c credential.helper= -c credential.helper="!gh auth git-credential" fetch https://github.com/zerox1b-dev/locagest.git master desenvolvimento
3. Para cada branch (master, desenvolvimento), compare com o remoto e traga o que veio de lá com `git merge --ff-only`. Se houver divergência, não force nada: me mostre e pare.
4. Mostre o resultado: branch atual, último commit de cada branch e se está igual ao remoto.
5. Só então comece o trabalho. Ao terminar, commite (Conventional Commits em pt-BR, sem Co-Authored-By) e dê push na branch em que trabalhou.
```

## Comandos manuais (PowerShell)

```powershell
cd C:\caminho\para\locagest
git status
gh auth status   # precisa estar logado como jbug0x; se não, rode: gh auth login

$u = "https://github.com/zerox1b-dev/locagest.git"
git -c credential.helper= -c credential.helper="!gh auth git-credential" fetch $u desenvolvimento
git checkout desenvolvimento
git merge --ff-only FETCH_HEAD
```

Ao terminar a sessão, publique o que fez:

```powershell
git add -A
git commit -m "feat: descrição do que mudou"
git -c credential.helper= -c credential.helper="!gh auth git-credential" push $u desenvolvimento
```

## Observações

- Para trabalhar na `master`, troque o nome da branch nos comandos e repita o fetch para ela.
- O `push` precisa da mesma URL (`$u`) usada no `fetch`.
- Banco (`apps/api/data`), `.env` e a chave de assinatura (`.chave-privada.txt`) não vão pelo git. Para levar os dados de um computador ao outro, use o backup manual em Configurações > Dados e backup. A chave privada precisa ser copiada separadamente.
- Rode `npm install` depois do merge se o `package.json` ou o lockfile mudaram.
- A branch `desktop` foi encerrada: o código do desktop já está na `master` e na `desenvolvimento`.
