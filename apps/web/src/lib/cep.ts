import { somenteDigitos, type EnderecoPorCepDto } from '@locagest/shared';
import { useRef, useState } from 'react';
import { api, ApiError } from './api';

export type EstadoBuscaCep =
  | { situacao: 'parado' }
  | { situacao: 'buscando' }
  | { situacao: 'ok' }
  | { situacao: 'erro'; mensagem: string };

/**
 * Busca o endereço assim que os 8 dígitos do CEP são digitados.
 * `aoAchar` recebe o endereço para preencher os campos. Pedidos antigos que chegam atrasados
 * são descartados, para o endereço de um CEP anterior nunca sobrescrever o atual.
 */
export function useBuscaCep(aoAchar: (endereco: EnderecoPorCepDto) => void) {
  const [estado, setEstado] = useState<EstadoBuscaCep>({ situacao: 'parado' });
  const ultimoBuscado = useRef('');
  const numeroDoPedido = useRef(0);

  function aoDigitar(cepDigitado: string) {
    const cep = somenteDigitos(cepDigitado);
    if (cep.length !== 8) {
      // CEP incompleto: cancela o que estiver em andamento e limpa o aviso.
      numeroDoPedido.current++;
      ultimoBuscado.current = '';
      setEstado({ situacao: 'parado' });
      return;
    }
    if (cep === ultimoBuscado.current) return;
    ultimoBuscado.current = cep;

    const pedido = ++numeroDoPedido.current;
    setEstado({ situacao: 'buscando' });
    api<EnderecoPorCepDto>(`/cep/${cep}`)
      .then((endereco) => {
        if (pedido !== numeroDoPedido.current) return;
        setEstado({ situacao: 'ok' });
        aoAchar(endereco);
      })
      .catch((e: unknown) => {
        if (pedido !== numeroDoPedido.current) return;
        // Permite tentar de novo o mesmo CEP depois (ex.: voltou a internet).
        ultimoBuscado.current = '';
        setEstado({
          situacao: 'erro',
          mensagem: e instanceof ApiError ? e.message : 'Não foi possível consultar o CEP. Preencha o endereço manualmente.',
        });
      });
  }

  return { estado, aoDigitar };
}
