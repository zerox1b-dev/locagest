import type { ConfiguracoesDto } from '@locagest/shared';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Carregando } from '@/componentes/Carregando';
import { Protegida, podeAlguma } from '@/lib/permissoes';
import { gruposVisiveis } from '@/paginas/configuracoes/secoes';
import { ponteDesktop } from '@/lib/desktop';
import { Layout } from '@/componentes/Layout';
import { api } from '@/lib/api';
import { useSessao } from '@/lib/sessao';
import { useTemaDoSistema } from '@/lib/tema';
import { LayoutConfiguracoes } from '@/paginas/configuracoes/LayoutConfiguracoes';

const Ajuda = lazy(() => import('@/paginas/configuracoes/Ajuda').then((m) => ({ default: m.Ajuda })));
const Aparencia = lazy(() => import('@/paginas/configuracoes/Aparencia').then((m) => ({ default: m.Aparencia })));
const Atualizacao = lazy(() => import('@/paginas/configuracoes/Atualizacao').then((m) => ({ default: m.Atualizacao })));
const Dados = lazy(() => import('@/paginas/configuracoes/Dados').then((m) => ({ default: m.Dados })));
const Auditoria = lazy(() => import('@/paginas/configuracoes/Auditoria').then((m) => ({ default: m.Auditoria })));
const EmailRecuperacao = lazy(() => import('@/paginas/configuracoes/EmailRecuperacao').then((m) => ({ default: m.EmailRecuperacao })));
const Empresa = lazy(() => import('@/paginas/configuracoes/Empresa').then((m) => ({ default: m.Empresa })));
const Padroes = lazy(() => import('@/paginas/configuracoes/Padroes').then((m) => ({ default: m.Padroes })));
const AssistenteInicial = lazy(() => import('@/paginas/configuracao-inicial/AssistenteInicial').then((m) => ({ default: m.AssistenteInicial })));
const Inicio = lazy(() => import('@/paginas/Inicio').then((m) => ({ default: m.Inicio })));
const Login = lazy(() => import('@/paginas/Login').then((m) => ({ default: m.Login })));
const RecuperarSenha = lazy(() => import('@/paginas/RecuperarSenha').then((m) => ({ default: m.RecuperarSenha })));
const TrocarSenha = lazy(() => import('@/paginas/TrocarSenha').then((m) => ({ default: m.TrocarSenha })));
const EditorModelo = lazy(() => import('@/paginas/modelos-contrato/EditorModelo').then((m) => ({ default: m.EditorModelo })));
const ListaModelos = lazy(() => import('@/paginas/modelos-contrato/ListaModelos').then((m) => ({ default: m.ListaModelos })));
const AssistenteContrato = lazy(() => import('@/paginas/contratos/assistente/AssistenteContrato').then((m) => ({ default: m.AssistenteContrato })));
const DetalheContrato = lazy(() => import('@/paginas/contratos/DetalheContrato').then((m) => ({ default: m.DetalheContrato })));
const ListaContratos = lazy(() => import('@/paginas/contratos/ListaContratos').then((m) => ({ default: m.ListaContratos })));
const DetalheOrcamento = lazy(() => import('@/paginas/orcamentos/DetalheOrcamento').then((m) => ({ default: m.DetalheOrcamento })));
const FormOrcamento = lazy(() => import('@/paginas/orcamentos/FormOrcamento').then((m) => ({ default: m.FormOrcamento })));
const ListaOrcamentos = lazy(() => import('@/paginas/orcamentos/ListaOrcamentos').then((m) => ({ default: m.ListaOrcamentos })));
const DetalheCliente = lazy(() => import('@/paginas/clientes/DetalheCliente').then((m) => ({ default: m.DetalheCliente })));
const FormCliente = lazy(() => import('@/paginas/clientes/FormCliente').then((m) => ({ default: m.FormCliente })));
const ListaClientes = lazy(() => import('@/paginas/clientes/ListaClientes').then((m) => ({ default: m.ListaClientes })));
const DetalheProduto = lazy(() => import('@/paginas/produtos/DetalheProduto').then((m) => ({ default: m.DetalheProduto })));
const FormProduto = lazy(() => import('@/paginas/produtos/FormProduto').then((m) => ({ default: m.FormProduto })));
const ListaProdutos = lazy(() => import('@/paginas/produtos/ListaProdutos').then((m) => ({ default: m.ListaProdutos })));
const Usuarios = lazy(() => import('@/paginas/Usuarios').then((m) => ({ default: m.Usuarios })));

function RotasLazy({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Carregando tela />}>{children}</Suspense>;
}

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
      <RotasLazy>
        <Routes>
          <Route path="/entrar" element={<Login />} />
          <Route path="/recuperar-senha" element={<RecuperarSenha />} />
          <Route path="*" element={<Navigate to="/entrar" replace />} />
        </Routes>
      </RotasLazy>
    );
  }

  // Senha provisória: nada funciona até a troca.
  if (usuario.trocarSenha) {
    return (
      <RotasLazy>
        <Routes>
          <Route path="*" element={<TrocarSenha obrigatoria />} />
        </Routes>
      </RotasLazy>
    );
  }

  if (ehAdmin && configuracoes.data?.configuracaoInicial === 'pendente') {
    return (
      <RotasLazy>
        <Routes>
          <Route path="*" element={<AssistenteInicial />} />
        </Routes>
      </RotasLazy>
    );
  }

  return (
    <RotasLazy>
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
    </RotasLazy>
  );
}
