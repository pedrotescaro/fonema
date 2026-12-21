import {
  avaliacaoSchema,
  pacienteSchema,
  profissionalSchema,
  profissionalDadosSchema,
  configNormasIdadeSchema,
  formatarIdade,
  roleSchema,
  PROCESSOS_FONOLOGICOS,
  type Avaliacao,
  type ComId,
  type Paciente,
} from '@fono/shared';
import { QueryClient, QueryClientProvider, useMutation } from '@tanstack/react-query';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { collection, doc, onSnapshot, orderBy, query, updateDoc, where } from 'firebase/firestore';
import type { Query } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getBlob, ref } from 'firebase/storage';
import { zipSync, strToU8 } from 'fflate';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link, Route, Routes, useParams } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';
import { auth, converter, db, functions, storage } from './firebase';
import { Revisao } from './revisao';
import { Catalogo } from './catalogo';
import marcaGoogle from './assets-google-g.png';
import './clinica.css';

const queryClient = new QueryClient();
const useFiltros = create<{ busca: string; setBusca: (busca: string) => void }>((set) => ({
  busca: '',
  setBusca: (busca) => {
    set({ busca });
  },
}));

export const statusLabels = {
  em_andamento: 'Em aplicação',
  aguardando_analise: 'Sincronizando',
  em_revisao: 'Para revisão',
  concluida: 'Concluída',
} as const;

export function mensagem(erro: unknown) {
  if (!(erro instanceof Error)) return 'Algo falhou. Tente novamente.';
  const code = 'code' in erro ? erro.code : '';
  if (typeof code === 'string' && code.startsWith('functions/')) return erro.message;
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password')
    return 'Confira o e-mail e a senha.';
  if (code === 'auth/email-already-in-use') return 'Já existe uma conta com este e-mail.';
  if (code === 'auth/popup-blocked')
    return 'Permita a abertura da janela do Google e tente novamente.';
  if (code === 'auth/account-exists-with-different-credential')
    return 'Este e-mail já usa outro método de entrada. Entre com e-mail e senha.';
  if (code === 'auth/weak-password') return 'Use uma senha com pelo menos seis caracteres.';
  if (code === 'permission-denied' || code === 'storage/unauthorized')
    return 'Sua conta não tem acesso a este registro.';
  if (code === 'unavailable' || code === 'auth/network-request-failed')
    return 'Conexão indisponível. Confira o serviço e tente novamente.';
  return 'Não foi possível completar a ação. Confira os dados e tente novamente.';
}

export function useLista<T>(consulta: Query<T>) {
  const [estado, setEstado] = useState<{ consulta: Query<T>; itens: T[]; erro?: string }>();
  useEffect(
    () =>
      onSnapshot(
        consulta,
        (snap) => {
          try {
            setEstado({ consulta, itens: snap.docs.map((documento) => documento.data()) });
          } catch (e) {
            setEstado({ consulta, itens: [], erro: mensagem(e) });
          }
        },
        (e) => {
          setEstado({ consulta, itens: [], erro: mensagem(e) });
        },
      ),
    [consulta],
  );
  if (estado?.consulta !== consulta) return { itens: [], erro: undefined, carregando: true };
  return { ...estado, carregando: false };
}

export async function baixarArquivo(path: string) {
  return getBlob(ref(storage, path));
}

function baixar(blob: Blob, nome: string) {
  const uri = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = uri;
  link.download = nome;
  link.click();
  setTimeout(() => {
    URL.revokeObjectURL(uri);
  }, 30_000);
}

function Login() {
  const [cadastro, setCadastro] = useState(false);
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const login = useMutation({
    mutationFn: async (metodo: 'email' | 'google') => {
      if (metodo === 'google') {
        const provedor = new GoogleAuthProvider();
        provedor.setCustomParameters({ prompt: 'select_account' });
        try {
          return await signInWithPopup(auth, provedor);
        } catch (erro) {
          if (erro instanceof Error && 'code' in erro && erro.code === 'auth/popup-closed-by-user')
            return;
          throw erro;
        }
      }
      return cadastro
        ? createUserWithEmailAndPassword(auth, email.trim(), senha)
        : signInWithEmailAndPassword(auth, email.trim(), senha);
    },
  });
  return (
    <section className="surface clinic-card clinic-login">
      <h1>{cadastro ? 'Criar conta' : 'Área profissional'}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate('email');
        }}
      >
        <label>
          E-mail
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
            }}
          />
        </label>
        <label>
          Senha
          <input
            type="password"
            minLength={6}
            autoComplete={cadastro ? 'new-password' : 'current-password'}
            required
            value={senha}
            onChange={(e) => {
              setSenha(e.target.value);
            }}
          />
        </label>
        <button type="submit" className="button primary" disabled={login.isPending}>
          {login.isPending && login.variables === 'email'
            ? 'Aguarde…'
            : cadastro
              ? 'Cadastrar'
              : 'Entrar'}
        </button>
      </form>
      <button
        type="button"
        className="button clinic-google"
        disabled={login.isPending}
        onClick={() => {
          login.mutate('google');
        }}
      >
        <img src={marcaGoogle} alt="" width={18} height={18} />
        {login.isPending && login.variables === 'google' ? 'Aguarde…' : 'Entrar com Google'}
      </button>
      {login.error && <p role="alert">{mensagem(login.error)}</p>}
      <button
        type="button"
        className="header-link"
        disabled={login.isPending}
        onClick={() => {
          login.reset();
          setCadastro(!cadastro);
        }}
      >
        {cadastro ? 'Já tenho conta' : 'Criar conta profissional'}
      </button>
    </section>
  );
}

function Perfil({ uid }: { uid: string }) {
  const [perfil, setPerfil] = useState({ nome: '', registroCrfa: '' });
  const [erro, setErro] = useState('');
  const salvar = useMutation({
    mutationFn: async () =>
      updateDoc(doc(db, 'profissionais', uid), profissionalDadosSchema.parse(perfil)),
  });
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'profissionais', uid).withConverter(converter(profissionalSchema)),
        (snap) => {
          const p = snap.data();
          if (p) setPerfil({ nome: p.nome, registroCrfa: p.registroCrfa });
        },
        (e) => {
          setErro(mensagem(e));
        },
      ),
    [uid],
  );
  return (
    <section className="surface clinic-card">
      <h1>Perfil profissional</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          salvar.mutate();
        }}
      >
        <label>
          Nome
          <input
            required
            maxLength={120}
            value={perfil.nome}
            onChange={(e) => {
              setPerfil({ ...perfil, nome: e.target.value });
            }}
          />
        </label>
        <label>
          Registro CRFa
          <input
            maxLength={30}
            value={perfil.registroCrfa}
            onChange={(e) => {
              setPerfil({ ...perfil, registroCrfa: e.target.value });
            }}
          />
        </label>
        {(erro || salvar.error) && <p role="alert">{erro || mensagem(salvar.error)}</p>}
        {salvar.isSuccess && <p role="status">Perfil salvo.</p>}
        <button type="submit" className="button primary" disabled={salvar.isPending}>
          Salvar perfil
        </button>
      </form>
    </section>
  );
}

function Avaliacoes({ itens }: { itens: ComId<Avaliacao>[] }) {
  return itens.length ? (
    <ul className="clinic-list">
      {itens.map((a) => (
        <li key={a.id}>
          <Link to={`/painel/avaliacoes/${a.id}`}>
            <span>
              {a.aplicadaEm.toDate().toLocaleDateString('pt-BR')} ·{' '}
              {formatarIdade(a.idadeNaAvaliacaoMeses)} anos;meses
            </span>
            <strong>{statusLabels[a.status]}</strong>
          </Link>
        </li>
      ))}
    </ul>
  ) : (
    <p>Nenhuma avaliação registrada.</p>
  );
}

type ArquivoExportado = {
  paciente: object;
  consentimentos: { arquivoPath?: string | null }[];
  avaliacoes: { respostas: { audioPath?: string | null }[] }[];
};

function PacienteDetalhe({
  pacientes,
  avaliacoes,
}: {
  pacientes: ComId<Paciente>[];
  avaliacoes: ComId<Avaliacao>[];
}) {
  const { id } = useParams();
  const paciente = pacientes.find((p) => p.id === id);
  const registros = avaliacoes.filter((a) => a.pacienteId === id);
  const [confirmar, setConfirmar] = useState(false);
  const [processo, setProcesso] = useState<string>(PROCESSOS_FONOLOGICOS[0]?.codigo ?? '');
  const excluir = useMutation({
    mutationFn: async () => httpsCallable(functions, 'excluirPaciente')({ pacienteId: id }),
  });
  const exportar = useMutation({
    mutationFn: async () => {
      const { data } = await httpsCallable<{ pacienteId: string | undefined }, ArquivoExportado>(
        functions,
        'exportarPaciente',
      )({ pacienteId: id });
      const objetos = [
        ...data.consentimentos.map((c) => c.arquivoPath),
        ...data.avaliacoes.flatMap((a) => a.respostas.map((r) => r.audioPath)),
      ].filter((path): path is string => Boolean(path));
      const arquivos = { 'paciente.json': strToU8(JSON.stringify(data, null, 2)) } as Record<
        string,
        Uint8Array
      >;
      for (const path of new Set(objetos))
        arquivos[path] = new Uint8Array(await (await baixarArquivo(path)).arrayBuffer());
      baixar(
        new Blob([new Uint8Array(zipSync(arquivos, { level: 0 }))], { type: 'application/zip' }),
        'dados-fonema.zip',
      );
    },
  });
  const pontos = registros
    .filter((a) => a.status === 'concluida' && a.resumo)
    .reverse()
    .flatMap((a) => {
      const resultado = a.resumo?.processos.find((p) => p.processoCodigo === processo);
      return resultado?.possibilidades
        ? [
            {
              data: a.aplicadaEm.toDate().toLocaleDateString('pt-BR'),
              valor: Math.round(resultado.produtividade),
            },
          ]
        : [];
    });
  if (!paciente)
    return (
      <section className="surface clinic-card">
        <Link to="/painel">Voltar aos pacientes</Link>
        <p>{excluir.isSuccess ? 'Paciente excluído.' : 'Paciente indisponível.'}</p>
      </section>
    );
  return (
    <section className="surface clinic-card">
      <Link to="/painel">Voltar aos pacientes</Link>
      <h1>{paciente.apelido}</h1>
      <p>Data de nascimento: {paciente.dataNascimento.split('-').reverse().join('/')}</p>
      <h2>Avaliações</h2>
      <Avaliacoes itens={registros} />
      <h2>Evolução da produtividade</h2>
      <label>
        Processo
        <select
          value={processo}
          onChange={(e) => {
            setProcesso(e.target.value);
          }}
        >
          {PROCESSOS_FONOLOGICOS.map((p) => (
            <option key={p.codigo} value={p.codigo}>
              {p.nome}
            </option>
          ))}
        </select>
      </label>
      {pontos.length >= 2 ? (
        <div className="clinic-chart" aria-label="Produtividade por avaliação">
          <ResponsiveContainer width="100%" height={230}>
            <AreaChart data={pontos}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="data" />
              <YAxis domain={[0, 100]} unit="%" />
              <Tooltip />
              <Area dataKey="valor" name="Produtividade (%)" stroke="#141414" fill="#ddd" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p>
          Este processo precisa de duas avaliações concluídas com possibilidades de ocorrência para
          exibir a evolução.
        </p>
      )}
      <div className="clinic-actions">
        <button
          className="button secondary"
          type="button"
          disabled={exportar.isPending}
          onClick={() => {
            exportar.mutate();
          }}
        >
          {exportar.isPending ? 'Preparando arquivos…' : 'Exportar dados do paciente'}
        </button>
        <button
          className="button secondary"
          type="button"
          onClick={() => {
            setConfirmar(true);
          }}
        >
          Excluir paciente
        </button>
      </div>
      {confirmar && (
        <div className="clinic-notice">
          <p>Excluir permanentemente o paciente, os consentimentos, as avaliações e os áudios?</p>
          <div className="clinic-actions">
            <button
              className="button secondary"
              type="button"
              disabled={excluir.isPending}
              onClick={() => {
                setConfirmar(false);
              }}
            >
              Cancelar
            </button>
            <button
              className="button primary"
              type="button"
              disabled={excluir.isPending}
              onClick={() => {
                excluir.mutate();
              }}
            >
              {excluir.isPending ? 'Excluindo…' : 'Confirmar exclusão'}
            </button>
          </div>
        </div>
      )}
      {(exportar.error || excluir.error) && (
        <p role="alert">{mensagem(exportar.error ?? excluir.error)}</p>
      )}
    </section>
  );
}

function AreaProfissional({ user, role }: { user: User; role: 'profissional' | 'admin' }) {
  const pq = useMemo(
    () =>
      query(
        collection(db, 'pacientes').withConverter(converter(pacienteSchema)),
        where('profissionalId', '==', user.uid),
        orderBy('apelido'),
      ),
    [user.uid],
  );
  const aq = useMemo(
    () =>
      query(
        collection(db, 'avaliacoes').withConverter(converter(avaliacaoSchema)),
        where('profissionalId', '==', user.uid),
        orderBy('aplicadaEm', 'desc'),
      ),
    [user.uid],
  );
  const pacientes = useLista(pq);
  const avaliacoes = useLista(aq);
  const [normasProvisorias, setProvisorias] = useState(true);
  const busca = useFiltros((s) => s.busca);
  const setBusca = useFiltros((s) => s.setBusca);
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'config', 'normasIdade'),
        (snap) => {
          setProvisorias(configNormasIdadeSchema.safeParse(snap.data()).data?.provisorio ?? true);
        },
        () => {
          setProvisorias(true);
        },
      ),
    [],
  );
  return (
    <>
      <nav className="clinic-nav" aria-label="Painel">
        <Link to="/painel">Pacientes</Link>
        <Link to="/painel/perfil">Perfil</Link>
        {role === 'admin' && <Link to="/painel/testes">Testes</Link>}
        <button
          type="button"
          className="header-link"
          onClick={() => {
            void signOut(auth);
          }}
        >
          Sair
        </button>
      </nav>
      {(pacientes.erro || avaliacoes.erro) && (
        <p role="alert">{pacientes.erro || avaliacoes.erro}</p>
      )}
      <Routes>
        <Route
          index
          element={
            <section className="surface clinic-card">
              <h1>Pacientes</h1>
              <label>
                Buscar por apelido
                <input
                  type="search"
                  value={busca}
                  onChange={(e) => {
                    setBusca(e.target.value);
                  }}
                />
              </label>
              {pacientes.carregando ? (
                <p role="status">Carregando pacientes…</p>
              ) : (
                <>
                  <ul className="clinic-list">
                    {pacientes.itens
                      .filter((p) =>
                        p.apelido
                          .toLocaleLowerCase('pt-BR')
                          .includes(busca.trim().toLocaleLowerCase('pt-BR')),
                      )
                      .map((p) => (
                        <li key={p.id}>
                          <Link to={`/painel/pacientes/${p.id}`}>{p.apelido}</Link>
                        </li>
                      ))}
                  </ul>
                  {!pacientes.itens.length && (
                    <p>Os pacientes cadastrados no tablet aparecem aqui.</p>
                  )}
                </>
              )}
              <h2>Avaliações recentes</h2>
              {avaliacoes.carregando ? (
                <p role="status">Carregando avaliações…</p>
              ) : (
                <Avaliacoes itens={avaliacoes.itens} />
              )}
            </section>
          }
        />
        <Route
          path="pacientes/:id"
          element={<PacienteDetalhe pacientes={pacientes.itens} avaliacoes={avaliacoes.itens} />}
        />
        <Route
          path="avaliacoes/:id"
          element={
            <Revisao
              registros={avaliacoes.itens}
              pacientes={pacientes.itens}
              normasProvisorias={normasProvisorias}
              carregando={avaliacoes.carregando}
            />
          }
        />
        <Route path="perfil" element={<Perfil uid={user.uid} />} />
        {role === 'admin' && <Route path="testes" element={<Catalogo />} />}
        <Route
          path="*"
          element={
            <p>
              Área indisponível. <Link to="/painel">Voltar ao painel</Link>
            </p>
          }
        />
      </Routes>
    </>
  );
}

function Sessao() {
  const [sessao, setSessao] = useState<{ user: User | null; role?: 'profissional' | 'admin' }>();
  const [erro, setErro] = useState('');
  useEffect(() => {
    let versao = 0;
    const unsubscribe = onIdTokenChanged(auth, (user) => {
      const atual = ++versao;
      setErro('');
      setSessao(undefined);
      queryClient.clear();
      if (!user) {
        setSessao({ user });
        return;
      }
      void user
        .getIdTokenResult()
        .then(({ claims }) => {
          if (versao === atual) setSessao({ user, role: roleSchema.safeParse(claims.role).data });
        })
        .catch((e: unknown) => {
          if (versao === atual) setErro(mensagem(e));
        });
    });
    return () => {
      versao++;
      unsubscribe();
    };
  }, []);
  if (erro) return <p role="alert">{erro}</p>;
  if (!sessao) return <p role="status">Carregando sessão…</p>;
  if (!sessao.user) return <Login />;
  if (!sessao.role)
    return (
      <section className="surface clinic-card">
        <p role="alert">Conta sem acesso profissional.</p>
        <button
          type="button"
          className="button secondary"
          onClick={() => {
            void signOut(auth);
          }}
        >
          Sair
        </button>
      </section>
    );
  return <AreaProfissional key={sessao.user.uid} user={sessao.user} role={sessao.role} />;
}

export function Clinica() {
  return (
    <QueryClientProvider client={queryClient}>
      <header className="site-header">
        <div className="shell header-inner">
          <Link className="brand" to="/">
            <span className="brand-icon">
              <img src={`${import.meta.env.BASE_URL}monograma.png`} alt="" width="29" height="29" />
            </span>
            fonema
          </Link>
        </div>
      </header>
      <main className="shell clinic min-w-0">
        <Sessao />
      </main>
    </QueryClientProvider>
  );
}
