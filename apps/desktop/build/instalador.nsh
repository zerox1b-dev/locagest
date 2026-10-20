; Tela do instalador: confirmação da instalação (ou da atualização, com as novidades da versão).
; O administrador não é mais criado aqui: o sistema abre uma tela de boas-vindas na primeira abertura.

!macro customHeader
  !ifndef BUILD_UNINSTALLER
    !include nsDialogs.nsh
    !include LogicLib.nsh

    Var VersaoAnterior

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
      ${NSD_CreateLabel} 0 44u 100% 36u "Na primeira abertura, o LocaGest recebe você com uma tela de boas-vindas: nela você cria o usuário administrador e informa a chave de acesso."
      Pop $0
      ${NSD_CreateLabel} 0 88u 100% 24u "Clique em Instalar para confirmar. Os cadastros ficam na pasta do seu usuário e são apagados se o programa for desinstalado."
      Pop $0
      nsDialogs::Show
    FunctionEnd

    Function ResumoSair
    FunctionEnd
  !endif
!macroend

!macro customPageAfterChangeDir
  !ifndef BUILD_UNINSTALLER
    Page custom ResumoCriar ResumoSair
  !endif
!macroend

!macro customInstall
  ; A marca do antigo modo "sem login" não existe mais: remove se sobrou de uma versão anterior.
  Delete "$APPDATA\LocaGest\sem-login.flag"
!macroend
