; Telas do instalador (só na primeira instalação): o usuário escolhe o login e a senha do administrador.
; Os dados vão para %APPDATA%\LocaGest\admin-inicial.txt e o sistema os lê na primeira abertura,
; cria o administrador e apaga o arquivo.

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    !include nsDialogs.nsh
    !include LogicLib.nsh

    Var LoginAdmin
    Var SenhaAdmin
    Var SenhaAdmin2
    Var EmailAdmin
    Var CampoLogin
    Var CampoSenha
    Var CampoSenha2
    Var CampoEmail
    Var VersaoAnterior

    Function PaginaAdminCriar
      ; Reinstalação ou atualização: já existe banco, então o administrador já existe.
      IfFileExists "$APPDATA\LocaGest\dados\locagest.db" 0 +2
        Abort
      !insertmacro MUI_HEADER_TEXT "Administrador do sistema" "Escolha o login, a senha e o e-mail de quem vai gerenciar o LocaGest."
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateLabel} 0 0 100% 10u "Login (letras, números, ponto, hífen ou sublinhado; de 3 a 40 caracteres):"
      Pop $0
      ${NSD_CreateText} 0 11u 100% 12u "$LoginAdmin"
      Pop $CampoLogin
      ${NSD_CreateLabel} 0 27u 100% 10u "Senha (mínimo de 8 caracteres):"
      Pop $0
      ${NSD_CreatePassword} 0 38u 100% 12u ""
      Pop $CampoSenha
      ${NSD_CreateLabel} 0 54u 100% 10u "Repita a senha:"
      Pop $0
      ${NSD_CreatePassword} 0 65u 100% 12u ""
      Pop $CampoSenha2
      ${NSD_CreateLabel} 0 81u 100% 10u "E-mail (para recuperar a senha do administrador):"
      Pop $0
      ${NSD_CreateText} 0 92u 100% 12u "$EmailAdmin"
      Pop $CampoEmail
      ${NSD_CreateLabel} 0 108u 100% 20u "O e-mail fica vinculado à licença do sistema. Se você esquecer a senha, um código de recuperação é enviado para ele."
      Pop $0
      nsDialogs::Show
    FunctionEnd

    Function PaginaAdminSair
      ${NSD_GetText} $CampoLogin $LoginAdmin
      ${NSD_GetText} $CampoSenha $SenhaAdmin
      ${NSD_GetText} $CampoSenha2 $SenhaAdmin2

      StrLen $0 $LoginAdmin
      ${If} $0 < 3
      ${OrIf} $0 > 40
        MessageBox MB_ICONEXCLAMATION "O login precisa ter de 3 a 40 caracteres."
        Abort
      ${EndIf}

      StrCpy $1 0
      CharLoop:
        ${If} $1 >= $0
          Goto CharsOk
        ${EndIf}
        StrCpy $2 $LoginAdmin 1 $1
        StrCpy $4 0
        AllowedLoop:
          StrCpy $5 "abcdefghijklmnopqrstuvwxyz0123456789._-" 1 $4
          ${If} $5 == ""
            MessageBox MB_ICONEXCLAMATION "No login, use apenas letras sem acento, números, ponto, hífen e sublinhado."
            Abort
          ${EndIf}
          ${If} $5 == $2
            IntOp $1 $1 + 1
            Goto CharLoop
          ${EndIf}
          IntOp $4 $4 + 1
          Goto AllowedLoop
      CharsOk:

      StrLen $0 $SenhaAdmin
      ${If} $0 < 8
        MessageBox MB_ICONEXCLAMATION "A senha precisa ter pelo menos 8 caracteres."
        Abort
      ${EndIf}
      ${If} $0 > 128
        MessageBox MB_ICONEXCLAMATION "A senha é longa demais (máximo de 128 caracteres)."
        Abort
      ${EndIf}
      ${If} $SenhaAdmin S!= $SenhaAdmin2
        MessageBox MB_ICONEXCLAMATION "As duas senhas não são iguais."
        Abort
      ${EndIf}

      ; E-mail: sem espaços, com um único @ (não no começo) e um ponto depois dele (não no fim).
      ${NSD_GetText} $CampoEmail $EmailAdmin
      StrLen $0 $EmailAdmin
      ${If} $0 < 6
      ${OrIf} $0 > 254
        Goto EmailRuim
      ${EndIf}
      StrCpy $1 0
      StrCpy $3 0
      StrCpy $6 0
      EmailLoop:
        ${If} $1 >= $0
          Goto EmailFim
        ${EndIf}
        StrCpy $2 $EmailAdmin 1 $1
        ${If} $2 == " "
          Goto EmailRuim
        ${EndIf}
        ${If} $2 == "@"
          ${If} $3 != 0
            Goto EmailRuim
          ${EndIf}
          ${If} $1 == 0
            Goto EmailRuim
          ${EndIf}
          IntOp $3 $1 + 1
        ${ElseIf} $2 == "."
          ${If} $3 != 0
            ${If} $1 > $3
              StrCpy $6 1
            ${EndIf}
          ${EndIf}
        ${EndIf}
        IntOp $1 $1 + 1
        Goto EmailLoop
      EmailFim:
      StrCpy $2 $EmailAdmin 1 -1
      ${If} $3 == 0
      ${OrIf} $6 == 0
      ${OrIf} $2 == "."
        Goto EmailRuim
      ${EndIf}
      Goto EmailOk
      EmailRuim:
        MessageBox MB_ICONEXCLAMATION "Informe um e-mail válido (exemplo: nome@empresa.com.br)."
        Abort
      EmailOk:
    FunctionEnd

    Function ResumoCriar
      ; Já existe o LocaGest instalado? Então a tela vira "atualizar", com as novidades da versão.
      ReadRegStr $VersaoAnterior HKCU "${UNINSTALL_REGISTRY_KEY}" "DisplayVersion"
      ${If} $VersaoAnterior != ""
        !insertmacro MUI_HEADER_TEXT "Atualização" "Já existe uma instalação do LocaGest neste computador."
        nsDialogs::Create 1018
        Pop $0
        GetDlgItem $0 $HWNDPARENT 1
        SendMessage $0 ${WM_SETTEXT} 0 "STR:Atualizar"
        ${NSD_CreateLabel} 0 0 100% 36u "O LocaGest versão $VersaoAnterior será atualizado para a versão ${VERSION}. Seus cadastros e configurações são mantidos.$\r$\nLocal: $INSTDIR"
        Pop $0
        ${NSD_CreateLabel} 0 40u 100% 10u "Novidades desta versão:"
        Pop $0
        nsDialogs::CreateControl EDIT "${DEFAULT_STYLES}|${WS_TABSTOP}|${WS_VSCROLL}|${ES_MULTILINE}|${ES_READONLY}" ${__NSD_Text_EXSTYLE} 0 52u 100% 72u "${NOVIDADES}"
        Pop $0
        nsDialogs::Show
        Return
      ${EndIf}
      !insertmacro MUI_HEADER_TEXT "Confirme a instalação" "Confira os dados abaixo. Para corrigir algo, clique em Voltar."
      nsDialogs::Create 1018
      Pop $0
      ; O botão desta tela é o que dá início à cópia dos arquivos.
      GetDlgItem $0 $HWNDPARENT 1
      SendMessage $0 ${WM_SETTEXT} 0 "STR:Instalar"
      ${NSD_CreateLabel} 0 0 100% 12u "Local de instalação:"
      Pop $0
      ${NSD_CreateLabel} 8u 13u 95% 24u "$INSTDIR"
      Pop $0
      ${NSD_CreateLabel} 0 44u 100% 12u "Administrador do sistema:"
      Pop $0
      ${If} $LoginAdmin != ""
        ${NSD_CreateLabel} 8u 57u 95% 24u "Login: $LoginAdmin  (a senha foi definida e não é exibida)$\r$\nE-mail: $EmailAdmin"
      ${Else}
        ${NSD_CreateLabel} 8u 57u 95% 24u "Já existe um administrador de uma instalação anterior; ele será mantido."
      ${EndIf}
      Pop $0
      ${NSD_CreateLabel} 0 94u 100% 24u "Clique em Instalar para confirmar. Os cadastros ficam na pasta do seu usuário e são apagados se o programa for desinstalado."
      Pop $0
      nsDialogs::Show
    FunctionEnd

    Function ResumoSair
    FunctionEnd
  !endif
!macroend

!macro customPageAfterChangeDir
  !ifndef BUILD_UNINSTALLER
    Page custom PaginaAdminCriar PaginaAdminSair
    Page custom ResumoCriar ResumoSair
  !endif
!macroend

!macro customInstall
  ; A marca do antigo modo "sem login" não existe mais: remove se sobrou de uma versão anterior.
  Delete "$APPDATA\LocaGest\sem-login.flag"
  ${If} $LoginAdmin != ""
    CreateDirectory "$APPDATA\LocaGest"
    FileOpen $0 "$APPDATA\LocaGest\admin-inicial.txt" w
    FileWriteUTF16LE /BOM $0 "$LoginAdmin$\r$\n$SenhaAdmin$\r$\n$EmailAdmin"
    FileClose $0
  ${EndIf}
!macroend
