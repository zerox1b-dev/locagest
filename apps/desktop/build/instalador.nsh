; Tela do instalador: o usuário escolhe o login e a senha do administrador (só na primeira instalação).
; Os dados vão para %APPDATA%\LocaGest\admin-inicial.txt e o sistema os lê na primeira abertura,
; cria o administrador e apaga o arquivo.

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    !include nsDialogs.nsh
    !include LogicLib.nsh

    Var LoginAdmin
    Var SenhaAdmin
    Var SenhaAdmin2
    Var CampoLogin
    Var CampoSenha
    Var CampoSenha2

    Function PaginaAdminCriar
      ; Reinstalação ou atualização: já existe banco, então o administrador já existe.
      IfFileExists "$APPDATA\LocaGest\dados\locagest.db" 0 +2
        Abort
      !insertmacro MUI_HEADER_TEXT "Administrador do sistema" "Escolha o login e a senha de quem vai gerenciar o LocaGest."
      nsDialogs::Create 1018
      Pop $0
      ${NSD_CreateLabel} 0 0 100% 12u "Login (letras, números, ponto, hífen ou sublinhado; de 3 a 40 caracteres):"
      Pop $0
      ${NSD_CreateText} 0 14u 100% 12u "$LoginAdmin"
      Pop $CampoLogin
      ${NSD_CreateLabel} 0 36u 100% 12u "Senha (mínimo de 8 caracteres):"
      Pop $0
      ${NSD_CreatePassword} 0 50u 100% 12u ""
      Pop $CampoSenha
      ${NSD_CreateLabel} 0 72u 100% 12u "Repita a senha:"
      Pop $0
      ${NSD_CreatePassword} 0 86u 100% 12u ""
      Pop $CampoSenha2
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
    FunctionEnd
  !endif
!macroend

!macro customPageAfterChangeDir
  !ifndef BUILD_UNINSTALLER
    Page custom PaginaAdminCriar PaginaAdminSair
  !endif
!macroend

!macro customInstall
  ${If} $LoginAdmin != ""
    CreateDirectory "$APPDATA\LocaGest"
    FileOpen $0 "$APPDATA\LocaGest\admin-inicial.txt" w
    FileWriteUTF16LE /BOM $0 "$LoginAdmin$\r$\n$SenhaAdmin"
    FileClose $0
  ${EndIf}
!macroend
