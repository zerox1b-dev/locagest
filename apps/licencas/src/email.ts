// Envio de e-mail pelo Resend (API HTTP; o Worker não abre conexão SMTP).

export interface ConfigEmail {
  /** Chave de API do Resend (segredo do Worker). */
  RESEND_API_KEY?: string;
  /** Remetente, no formato `LocaGest <licencas@seu-dominio.com.br>`; o domínio precisa estar verificado no Resend. */
  EMAIL_REMETENTE?: string;
  /** Só em desenvolvimento local (.dev.vars): em vez de enviar, escreve o e-mail no log do Worker. */
  EMAIL_MODO_TESTE?: string;
}

export interface Mensagem {
  para: string;
  assunto: string;
  texto: string;
}

function escapar(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Devolve `true` se o e-mail foi aceito para envio. Nunca lança: quem chama decide o que dizer ao usuário. */
export async function enviarEmail(env: ConfigEmail, mensagem: Mensagem): Promise<boolean> {
  if (!env.RESEND_API_KEY) {
    if (env.EMAIL_MODO_TESTE === '1') {
      console.log(`[e-mail de teste] para=${mensagem.para} assunto=${mensagem.assunto}\n${mensagem.texto}`);
      return true;
    }
    console.error('E-mail não enviado: RESEND_API_KEY não configurada.');
    return false;
  }
  if (!env.EMAIL_REMETENTE) {
    console.error('E-mail não enviado: EMAIL_REMETENTE não configurado.');
    return false;
  }
  try {
    const resposta = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: env.EMAIL_REMETENTE,
        to: [mensagem.para],
        subject: mensagem.assunto,
        text: mensagem.texto,
        html: `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#1f2937">${escapar(mensagem.texto).replace(/\n/g, '<br>')}</div>`,
      }),
    });
    if (!resposta.ok) console.error('Resend recusou o envio:', resposta.status, await resposta.text());
    return resposta.ok;
  } catch (e) {
    console.error('Falha ao chamar o Resend:', e);
    return false;
  }
}

export function emailDeRecuperacao(codigo: string, minutos: number): Pick<Mensagem, 'assunto' | 'texto'> {
  return {
    assunto: 'LocaGest: código para recuperar a senha',
    texto: [
      'Recebemos um pedido para recuperar a senha do administrador do LocaGest.',
      '',
      `Código: ${codigo}`,
      '',
      `Ele vale por ${minutos} minutos e só pode ser usado uma vez. Se você não pediu, ignore este e-mail: a senha continua a mesma.`,
    ].join('\n'),
  };
}

export function emailDeConfirmacaoDeTroca(codigo: string, minutos: number): Pick<Mensagem, 'assunto' | 'texto'> {
  return {
    assunto: 'LocaGest: confirme o novo e-mail',
    texto: [
      'Este endereço foi informado como o novo e-mail de recuperação de senha do LocaGest.',
      '',
      `Código de confirmação: ${codigo}`,
      '',
      `Ele vale por ${minutos} minutos. Se você não pediu, ignore este e-mail: nada será alterado.`,
    ].join('\n'),
  };
}

export function emailDeAvisoDeTroca(novoMascarado: string): Pick<Mensagem, 'assunto' | 'texto'> {
  return {
    assunto: 'LocaGest: pedido para trocar o e-mail de recuperação',
    texto: [
      `Alguém pediu para trocar o e-mail de recuperação de senha do LocaGest para ${novoMascarado}.`,
      '',
      'A troca só vale depois que o código enviado ao novo endereço for informado no sistema. Se não foi você, nenhuma ação é necessária.',
    ].join('\n'),
  };
}
