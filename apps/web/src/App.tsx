import type { ConfiguracoesDto } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Carregando } from '@/componentes/Carregando';
import { Protegida, podeAlguma } from '@/lib/permissoes';
import { Ajuda } from '@/paginas/configuracoes/Ajuda';
import { gruposVisiveis } from '@/paginas/configuracoes/secoes';
import { ponteDesktop } from '@/lib/desktop';
import { Layout } from '@/componentes/Layout';
import { api } from '@/lib/api';
import { useSessao } from '@/lib/sessao';
import { useTemaDoSistema } from '@/lib/tema';
import { Aparencia } from '@/paginas/configuracoes/Aparencia';
import { Atualizacao } from '@/paginas/configuracoes/Atualizacao';
import { Dados } from '@/paginas/configuracoes/Dados';
import { Auditoria } from '@/paginas/configuracoes/Auditoria';
import { EmailRecuperacao } from '@/paginas/configuracoes/EmailRecuperacao';
import { Empresa } from '@/paginas/configuracoes/Empresa';
import { Licenca } from '@/paginas/configuracoes/Licenca';
import { LayoutConfiguracoes } from '@/paginas/configuracoes/LayoutConfiguracoes';
import { Padroes } from '@/paginas/configuracoes/Padroes';
import { AssistenteInicial } from '@/paginas/configuracao-inicial/AssistenteInicial';
import { Inicio } from '@/paginas/Inicio';
import { Login } from '@/paginas/Login';
import { RecuperarSenha } from '@/paginas/RecuperarSenha';
import { TrocarSenha } from '@/paginas/TrocarSenha';
import { EditorModelo } from '@/paginas/modelos-contrato/EditorModelo';
import { ListaModelos } from '@/paginas/modelos-contrato/ListaModelos';
import { AssistenteContrato } from '@/paginas/contratos/assistente/AssistenteContrato';
import { DetalheContrato } from '@/paginas/contratos/DetalheContrato';
import { ListaContratos } from '@/paginas/contratos/ListaContratos';
import { DetalheOrcamento } from '@/paginas/orcamentos/DetalheOrcamento';
import { FormOrcamento } from '@/paginas/orcamentos/FormOrcamento';
import { ListaOrcamentos } from '@/paginas/orcamentos/ListaOrcamentos';
import { DetalheCliente } from '@/paginas/clientes/DetalheCliente';
import { FormCliente } from '@/paginas/clientes/FormCliente';
import { ListaClientes } from '@/paginas/clientes/ListaClientes';
import { DetalheProduto } from '@/paginas/produtos/DetalheProduto';
import { FormProduto } from '@/paginas/produtos/FormProduto';
import { ListaProdutos } from '@/paginas/produtos/ListaProdutos';
import { Usuarios } from '@/paginas/Usuarios';

export function App() {
  const { usuario, carregando } = useSessao();
  useTemaDoSistema();

  // Só o administrador vê a configuração inicial; num banco novo ela começa pendente e abre o assistente no primeiro acesso.
  const ehAdmin = usuario?.perfil === 'admin' && !usuario.trocarSenha;
  const configuracoes = useQuery({ queryKey: ['configuracoes'], queryFn: () => api<ConfiguracoesDto>('/configuracoes'), enabled: ehAdmin });

  // Configurações abre na primeira seção que o perfil libera; sem nenhuma, a área nem existe.
  const primeiraSecao = gruposVisiveis(ponteDesktop() !== undefined, usuario)[0]?.secoes[0]?.para;

  if (carregando || (ehAdmin && configuracoes.isPending)) return <Carregando tela />;

  if (!usuario) {
    return (
      <Routes>
        <Route path="/entrar" element={<Login />} />
        <Route path="/recuperar-senha" element={<RecuperarSenha />} />
        <Route path="*" element={<Navigate to="/entrar" replace />} />
      </Routes>
    );
  }

  // Senha provisória: nada funciona até a troca.
  if (usuario.trocarSenha) {
    return (
      <Routes>
        <Route path="*" element={<TrocarSenha obrigatoria />} />
      </Routes>
    );
  }

  if (ehAdmin && configuracoes.data?.configuracaoInicial === 'pendente') {
    return (
      <Routes>
        <Route path="*" element={<AssistenteInicial />} />
      </Routes>
    );
  }

  return (
    <Routes>
      {/* Fora do menu: dá para refazer a configuração inicial quando quiser. */}
      {usuario.perfil === 'admin' && <Route path="configuracao-inicial" element={<AssistenteInicial />} />}
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="orcamentos" element={<ListaOrcamentos />} />
        <Route path="orcamentos/novo" element={<FormOrcamento />} />
        <Route path="orcamentos/:id" element={<DetalheOrcamento />} />
        <Route path="orcamentos/:id/editar" element={<FormOrcamento />} />
        <Route path="contratos" element={<ListaContratos />} />
        <Route path="contratos/novo" element={<AssistenteContrato />} />
        <Route path="contratos/:id" element={<DetalheContrato />} />
        <Route path="contratos/:id/editar" element={<AssistenteContrato />} />
        <Route path="modelos-contrato" element={<ListaModelos />} />
        <Route path="modelos-contrato/novo" element={<Protegida permissao="modelos_contrato.editar"><EditorModelo /></Protegida>} />
        <Route path="modelos-contrato/:id" element={<EditorModelo />} />
        <Route path="clientes" element={<ListaClientes />} />
        <Route path="clientes/novo" element={<FormCliente />} />
        <Route path="clientes/:id" element={<DetalheCliente />} />
        <Route path="clientes/:id/editar" element={<FormCliente />} />
        <Route path="produtos" element={<ListaProdutos />} />
        <Route path="produtos/novo" element={<Protegida permissao="produtos.criar"><FormProduto /></Protegida>} />
        <Route path="produtos/:id" element={<DetalheProduto />} />
        <Route path="produtos/:id/editar" element={<Protegida permissao="produtos.editar"><FormProduto /></Protegida>} />
        <Route path="minha-senha" element={<TrocarSenha />} />
        {podeAlguma(usuario, 'admin.usuarios') && <Route path="usuarios" element={<Usuarios />} />}
        {primeiraSecao && (
          <Route path="configuracoes" element={<LayoutConfiguracoes />}>
            <Route index element={<Navigate to={primeiraSecao} replace />} />
            <Route path="empresa" element={<Protegida permissao="admin.configuracoes"><Empresa /></Protegida>} />
            <Route path="aparencia" element={<Protegida permissao="admin.configuracoes"><Aparencia /></Protegida>} />
            <Route path="padroes" element={<Protegida permissao="admin.configuracoes"><Padroes /></Protegida>} />
            <Route path="email" element={<Protegida permissao="admin.configuracoes"><EmailRecuperacao /></Protegida>} />
            <Route path="licenca" element={<Protegida permissao="admin.configuracoes"><Licenca /></Protegida>} />
            <Route path="atualizacao" element={<Protegida permissao="admin.configuracoes"><Atualizacao /></Protegida>} />
            <Route path="dados" element={<Protegida permissao="admin.dados"><Dados /></Protegida>} />
            <Route path="ajuda" element={<Ajuda />} />
            <Route path="auditoria" element={<Protegida permissao="admin.auditoria"><Auditoria /></Protegida>} />
          </Route>
        )}
        <Route path="entrar" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
