import { collection, orderBy, query } from '@react-native-firebase/firestore';
import {
  consentimentoSchema,
  idadeEmMeses,
  itemTesteSchema,
  type ComId,
  type Consentimento,
  type Paciente,
  type Teste,
} from '@fono/shared';
import {
  CalendarDays,
  Check,
  ClipboardList,
  Info,
  LockKeyhole,
  Minus,
  Phone,
  Play,
  Plus,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  UserRound,
  WifiOff,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  criarPaciente,
  figurasProntas,
  prepararAplicacao,
  registrarConsentimento,
} from '../aplicacoes';
import { useLista } from '../dados';
import { chaveDoErro } from '../erros';
import type { Aplicacao } from '../fila';
import { converter, db } from '../firebase';
import type { Chave } from '../i18n-textos';
import {
  dataParaIso,
  descreverIdade,
  isoParaData,
  mascararData,
  normalizar,
  type LinhaAvaliacao,
} from '../modelo';
import { fontes, useT, useTema } from '../tema';
import {
  Aviso,
  Botao,
  Campo,
  Cartao,
  Divisor,
  Linha,
  Secao,
  Texto,
  Titulo,
  Voltar,
  estilos as base,
} from '../ui';
import { ItemAvaliacao } from './ItemAvaliacao';

/** Limite de figuras por aplicação, escolhido pelo profissional. */
export const MAXIMO_FIGURAS = 30;

function idadeSegura(dataNascimento: string) {
  try {
    return idadeEmMeses(dataNascimento);
  } catch {
    return null;
  }
}

export function ListaPacientes({
  pacientes,
  carregando,
  erro,
  ultimaAvaliacao,
  conectado,
  escolher,
  abrir,
  cadastrar,
}: {
  pacientes: ComId<Paciente>[];
  carregando: boolean;
  erro?: Chave;
  ultimaAvaliacao: (pacienteId: string) => number | undefined;
  conectado: boolean;
  escolher: boolean;
  abrir: (id: string) => void;
  cadastrar: () => void;
}) {
  const t = useT();
  const [busca, setBusca] = useState('');
  const filtrados = useMemo(() => {
    const termo = normalizar(busca);
    return termo ? pacientes.filter((p) => normalizar(p.apelido).includes(termo)) : pacientes;
  }, [pacientes, busca]);
  return (
    <View style={estilos.tela}>
      <Titulo>{t('pacientes.titulo')}</Titulo>
      {escolher && <Aviso tom="info" icone={Info} texto={t('pacientes.escolher')} />}
      <Botao
        titulo={t('pacientes.novo')}
        icone={UserPlus}
        variante="secundario"
        disabled={!conectado}
        dica={conectado ? undefined : t('pacientes.novoOffline')}
        onPress={cadastrar}
      />
      {!conectado && <Aviso tom="atencao" icone={WifiOff} texto={t('pacientes.novoOffline')} />}
      {pacientes.length > 5 && (
        <Campo
          label={t('pacientes.buscar')}
          value={busca}
          onChangeText={setBusca}
          autoCorrect={false}
          returnKeyType="search"
        />
      )}
      {erro && <Aviso alerta tom="erro" icone={Info} texto={t(erro)} />}
      <Cartao>
        {carregando ? (
          <Texto cor="suave">{t('pacientes.carregando')}</Texto>
        ) : filtrados.length === 0 ? (
          <Texto cor="suave">
            {t(pacientes.length ? 'pacientes.semResultado' : 'pacientes.vazio')}
          </Texto>
        ) : (
          filtrados.map((p, i) => {
            const meses = idadeSegura(p.dataNascimento);
            const ultima = ultimaAvaliacao(p.id);
            return (
              <View key={p.id}>
                {i > 0 && <Divisor />}
                <Linha
                  icone={UserRound}
                  titulo={p.apelido}
                  descricao={[
                    meses === null ? null : descreverIdade(meses, t),
                    ultima
                      ? t('pacientes.ultima', { data: t.data(ultima) })
                      : t('pacientes.semAvaliacao'),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => {
                    abrir(p.id);
                  }}
                />
              </View>
            );
          })
        )}
      </Cartao>
    </View>
  );
}

export function CadastroPaciente({
  uid,
  voltar,
  criado,
}: {
  uid: string;
  voltar: () => void;
  criado: (id: string) => void;
}) {
  const t = useT();
  const [dados, setDados] = useState({
    apelido: '',
    nascimento: '',
    responsavelNome: '',
    responsavelContato: '',
  });
  const [erros, setErros] = useState<Partial<Record<keyof typeof dados, Chave>>>({});
  const [erro, setErro] = useState<Chave | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const formato = t('formato.data');

  function validar() {
    const novos: typeof erros = {};
    if (!dados.apelido.trim()) novos.apelido = 'val.obrigatorio';
    if (!dados.responsavelNome.trim()) novos.responsavelNome = 'val.obrigatorio';
    if (!dados.responsavelContato.trim()) novos.responsavelContato = 'val.obrigatorio';
    const iso = dataParaIso(dados.nascimento, t.idioma);
    if (!dados.nascimento.trim()) novos.nascimento = 'val.obrigatorio';
    else if (!iso) novos.nascimento = 'val.dataInvalida';
    else if (new Date(`${iso}T00:00:00`).getTime() > Date.now())
      novos.nascimento = 'val.dataFutura';
    else if (idadeEmMeses(iso) > 216) novos.nascimento = 'val.idadeLimite';
    setErros(novos);
    return Object.keys(novos).length ? null : iso;
  }

  async function salvar() {
    const iso = validar();
    if (!iso) return;
    setOcupado(true);
    setErro(null);
    try {
      const id = await criarPaciente({
        profissionalId: uid,
        apelido: dados.apelido.trim(),
        dataNascimento: iso,
        responsavelNome: dados.responsavelNome.trim(),
        responsavelContato: dados.responsavelContato.trim(),
      });
      criado(id);
    } catch (e) {
      setErro(chaveDoErro(e));
    } finally {
      setOcupado(false);
    }
  }

  function campo(nome: keyof typeof dados) {
    return {
      value: dados[nome],
      erro: erros[nome] ? t(erros[nome], { formato }) : undefined,
      onChangeText: (valor: string) => {
        setDados({ ...dados, [nome]: nome === 'nascimento' ? mascararData(valor) : valor });
        if (erros[nome]) setErros({ ...erros, [nome]: undefined });
      },
    };
  }

  return (
    <View style={estilos.tela}>
      <Voltar titulo={t('pacientes.titulo')} onPress={voltar} />
      <Titulo>{t('cadastro.titulo')}</Titulo>
      <Cartao>
        <Campo
          label={t('campo.apelido')}
          ajuda={t('campo.apelidoAjuda')}
          maxLength={60}
          autoCapitalize="words"
          {...campo('apelido')}
        />
        <Campo
          label={t('campo.nascimento')}
          ajuda={t('campo.nascimentoAjuda', { formato })}
          placeholder={formato}
          keyboardType="number-pad"
          maxLength={10}
          {...campo('nascimento')}
        />
        <Campo
          label={t('campo.responsavel')}
          maxLength={120}
          autoCapitalize="words"
          autoComplete="name"
          {...campo('responsavelNome')}
        />
        <Campo
          label={t('campo.contato')}
          ajuda={t('campo.contatoAjuda')}
          maxLength={120}
          autoCapitalize="none"
          {...campo('responsavelContato')}
        />
        {erro && <Aviso alerta tom="erro" icone={Info} texto={t(erro)} />}
        <Botao
          titulo={t(ocupado ? 'cadastro.salvando' : 'cadastro.salvar')}
          icone={Check}
          carregando={ocupado}
          onPress={() => {
            void salvar();
          }}
        />
      </Cartao>
    </View>
  );
}

function Dado({ icone, rotulo, valor }: { icone: typeof Phone; rotulo: string; valor: string }) {
  return (
    <Linha icone={icone} titulo={valor} descricao={rotulo} rotuloA11y={`${rotulo}: ${valor}`} />
  );
}

export function FichaPaciente({
  paciente,
  avaliacoes,
  rascunho,
  conectado,
  testes,
  voltar,
  iniciar,
  retomar,
  abrirAvaliacao,
}: {
  paciente: ComId<Paciente>;
  avaliacoes: LinhaAvaliacao[];
  rascunho: Aplicacao | undefined;
  conectado: boolean;
  testes: ComId<Teste>[];
  voltar: () => void;
  iniciar: (a: Aplicacao) => void;
  retomar: (a: Aplicacao) => void;
  abrirAvaliacao: (id: string) => void;
}) {
  const t = useT();
  const { cores } = useTema();
  const consulta = useMemo(
    () =>
      query(
        collection(db, 'pacientes', paciente.id, 'consentimentos').withConverter(
          converter(consentimentoSchema),
        ),
        orderBy('aceitoEm', 'desc'),
      ),
    [paciente.id],
  );
  const consentimentos = useLista<ComId<Consentimento>>(consulta);
  const [registrado, setRegistrado] = useState<{ id: string; nome: string } | null>(null);
  const [preparar, setPreparar] = useState(false);
  const ultimo = consentimentos.itens[0];
  const consentimentoId = ultimo?.id ?? registrado?.id ?? null;
  const meses = idadeSegura(paciente.dataNascimento);

  if (preparar && consentimentoId)
    return (
      <Preparar
        paciente={paciente}
        consentimentoId={consentimentoId}
        conectado={conectado}
        testes={testes}
        voltar={() => {
          setPreparar(false);
        }}
        iniciar={iniciar}
      />
    );

  return (
    <View style={estilos.tela}>
      <Voltar titulo={t('pacientes.titulo')} onPress={voltar} />
      <View style={estilos.cabecalhoFicha}>
        <Titulo>{paciente.apelido}</Titulo>
        {meses !== null && <Texto cor="suave">{descreverIdade(meses, t)}</Texto>}
      </View>

      {rascunho ? (
        <Botao
          titulo={t('ficha.retomar')}
          icone={Play}
          onPress={() => {
            retomar(rascunho);
          }}
        />
      ) : (
        <Botao
          titulo={t('ficha.iniciar')}
          icone={Play}
          disabled={!consentimentoId}
          dica={consentimentoId ? undefined : t('ficha.iniciarBloqueado')}
          onPress={() => {
            setPreparar(true);
          }}
        />
      )}

      <Secao titulo={t('ficha.consentimento')}>
        {consentimentos.carregando && !registrado ? (
          <Cartao>
            <Texto cor="suave">{t('ficha.carregandoConsentimento')}</Texto>
          </Cartao>
        ) : consentimentoId ? (
          <Aviso
            tom="sucesso"
            icone={ShieldCheck}
            titulo={t('ficha.consentimentoRegistrado')}
            texto={t('ficha.consentimentoOk', {
              data: t.data(ultimo ? ultimo.aceitoEm.toMillis() : Date.now()),
              nome: ultimo?.aceitoPor ?? registrado?.nome ?? '',
            })}
          />
        ) : (
          <RegistrarConsentimento
            paciente={paciente}
            conectado={conectado}
            aoRegistrar={setRegistrado}
          />
        )}
        {consentimentos.erro && (
          <Aviso alerta tom="erro" icone={Info} texto={t(consentimentos.erro)} />
        )}
      </Secao>

      <Secao titulo={t('ficha.dados')}>
        <Cartao>
          <Dado
            icone={CalendarDays}
            rotulo={t('ficha.nascimento')}
            valor={isoParaData(paciente.dataNascimento, t.idioma)}
          />
          <Divisor />
          <Dado
            icone={UserRound}
            rotulo={t('ficha.responsavel')}
            valor={paciente.responsavelNome}
          />
          <Divisor />
          <Dado icone={Phone} rotulo={t('ficha.contato')} valor={paciente.responsavelContato} />
          <View style={estilos.privacidade}>
            <LockKeyhole size={14} color={cores.suave} accessible={false} />
            <Texto tipo="pequeno" cor="suave" style={base.flex}>
              {t('ficha.privacidade')}
            </Texto>
          </View>
        </Cartao>
      </Secao>

      <Secao titulo={t('ficha.historico')}>
        {avaliacoes.length === 0 ? (
          <Cartao>
            <Texto cor="suave">{t('ficha.historicoVazio')}</Texto>
          </Cartao>
        ) : (
          avaliacoes.map((linha) => (
            <ItemAvaliacao
              key={linha.id}
              semPaciente
              linha={linha}
              conectado={conectado}
              paciente={paciente.apelido}
              onPress={() => {
                abrirAvaliacao(linha.id);
              }}
            />
          ))
        )}
      </Secao>
    </View>
  );
}

function RegistrarConsentimento({
  paciente,
  conectado,
  aoRegistrar,
}: {
  paciente: ComId<Paciente>;
  conectado: boolean;
  aoRegistrar: (registro: { id: string; nome: string }) => void;
}) {
  const t = useT();
  const { cores, tipos } = useTema();
  const [nome, setNome] = useState(paciente.responsavelNome);
  const [aceito, setAceito] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<Chave | null>(null);
  async function registrar() {
    setOcupado(true);
    setErro(null);
    try {
      const id = await registrarConsentimento(paciente.id, paciente.profissionalId, nome.trim());
      aoRegistrar({ id, nome: nome.trim() });
    } catch (e) {
      setErro(chaveDoErro(e));
    } finally {
      setOcupado(false);
    }
  }
  return (
    <>
      <Aviso tom="atencao" icone={ShieldAlert} titulo={t('ficha.consentimentoPendente')}>
        <Text style={[tipos.forte, { color: cores.atencao }]}>{t('ficha.regularizar')}</Text>
        {(
          ['ficha.regularizarPasso1', 'ficha.regularizarPasso2', 'ficha.regularizarPasso3'] as const
        ).map((passo, i) => (
          <Text key={passo} style={[tipos.corpo, { color: cores.atencao }]}>
            {i + 1}. {t(passo)}
          </Text>
        ))}
      </Aviso>
      <Cartao>
        <Texto cor="suave">{t('ficha.termo')}</Texto>
        <Campo
          label={t('campo.autorizou')}
          value={nome}
          onChangeText={setNome}
          maxLength={120}
          autoCapitalize="words"
        />
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: aceito }}
          onPress={() => {
            setAceito(!aceito);
          }}
          style={({ pressed }) => [
            estilos.aceite,
            { backgroundColor: cores.superficieAlt },
            pressed && base.pressionado,
          ]}
        >
          <View
            style={[
              estilos.caixa,
              {
                borderColor: cores.tinta,
                backgroundColor: aceito ? cores.primario : 'transparent',
              },
            ]}
          >
            {aceito && <Check size={16} color={cores.sobrePrimario} accessible={false} />}
          </View>
          <Texto tipo="forte" style={base.flex}>
            {t('ficha.aceite')}
          </Texto>
        </Pressable>
        {!conectado && (
          <Aviso tom="atencao" icone={WifiOff} texto={t('ficha.consentimentoOffline')} />
        )}
        {erro && <Aviso alerta tom="erro" icone={Info} texto={t(erro)} />}
        <Botao
          titulo={t(ocupado ? 'ficha.registrando' : 'ficha.registrar')}
          icone={ShieldCheck}
          carregando={ocupado}
          disabled={!nome.trim() || !aceito || !conectado}
          onPress={() => {
            void registrar();
          }}
        />
      </Cartao>
    </>
  );
}

function Preparar({
  paciente,
  consentimentoId,
  conectado,
  testes,
  voltar,
  iniciar,
}: {
  paciente: ComId<Paciente>;
  consentimentoId: string;
  conectado: boolean;
  testes: ComId<Teste>[];
  voltar: () => void;
  iniciar: (a: Aplicacao) => void;
}) {
  const t = useT();
  const [teste, setTeste] = useState<ComId<Teste> | undefined>(
    testes.length === 1 ? testes[0] : undefined,
  );
  return (
    <View style={estilos.tela}>
      <Voltar titulo={paciente.apelido} onPress={voltar} />
      <Titulo>{t('preparar.titulo')}</Titulo>
      {!conectado && <Aviso tom="atencao" icone={WifiOff} texto={t('preparar.offline')} />}
      {!teste ? (
        <Secao titulo={t('preparar.catalogo')}>
          <Cartao>
            {testes.length === 0 && <Texto cor="suave">{t('preparar.semTestes')}</Texto>}
            {testes.map((item, i) => (
              <View key={item.id}>
                {i > 0 && <Divisor />}
                <Linha
                  icone={ClipboardList}
                  titulo={item.nome}
                  descricao={item.versao}
                  onPress={() => {
                    setTeste(item);
                  }}
                />
              </View>
            ))}
          </Cartao>
        </Secao>
      ) : (
        <Quantidade
          key={teste.id}
          teste={teste}
          conectado={conectado}
          trocar={
            testes.length > 1
              ? () => {
                  setTeste(undefined);
                }
              : undefined
          }
          comecar={(quantidade) =>
            prepararAplicacao(teste.id, paciente, consentimentoId, conectado, quantidade).then(
              iniciar,
            )
          }
        />
      )}
    </View>
  );
}

function Quantidade({
  teste,
  conectado,
  trocar,
  comecar,
}: {
  teste: ComId<Teste>;
  conectado: boolean;
  trocar?: () => void;
  comecar: (quantidade: number) => Promise<void>;
}) {
  const t = useT();
  const { cores, tipos } = useTema();
  const consulta = useMemo(
    () =>
      query(
        collection(db, 'testes', teste.id, 'itens').withConverter(converter(itemTesteSchema)),
        orderBy('ordem'),
      ),
    [teste.id],
  );
  const { itens, carregando, erro } = useLista(consulta);
  const [entrada, setEntrada] = useState<string>();
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState<Chave | null>(null);
  // Sem conexão, só valem as figuras que já estão salvas no aparelho.
  const prontas = useMemo(
    () =>
      conectado
        ? itens.length
        : figurasProntas(
            teste.id,
            itens.map((i) => i.id),
          ),
    [conectado, itens, teste.id],
  );
  const total = Math.min(MAXIMO_FIGURAS, prontas);
  const texto = entrada ?? String(Math.min(5, total));
  const quantidade = Number(texto);
  const valido = Number.isInteger(quantidade) && quantidade >= 1 && quantidade <= total;

  function ajustar(delta: number) {
    setEntrada(String(Math.max(1, Math.min(total, (valido ? quantidade : 1) + delta))));
  }

  async function iniciar() {
    setOcupado(true);
    setFalha(null);
    try {
      await comecar(quantidade);
    } catch (e) {
      setFalha(chaveDoErro(e));
      setOcupado(false);
    }
  }

  const opcoes = [...new Set([1, 5, 10, 20, total])].filter((n) => n <= total);

  return (
    <Cartao>
      <View style={estilos.cabecalhoFicha}>
        <Texto tipo="forte">{teste.nome}</Texto>
        <Texto tipo="pequeno" cor="suave">
          {carregando ? t('preparar.carregando') : t.plural('preparar.disponiveis', prontas)}
        </Texto>
      </View>
      {(erro || (!carregando && !total)) && (
        <Aviso
          alerta
          tom={erro || conectado ? 'erro' : 'atencao'}
          icone={erro || conectado ? Info : WifiOff}
          texto={t(erro ?? (conectado ? 'preparar.vazio' : 'preparar.semFigurasOffline'))}
        />
      )}
      {total > 0 && (
        <>
          <Texto tipo="rotulo">{t('preparar.quantidade')}</Texto>
          <View style={estilos.contador}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('preparar.diminuir')}
              disabled={ocupado || quantidade <= 1}
              onPress={() => {
                ajustar(-1);
              }}
              style={({ pressed }) => [
                estilos.ajuste,
                { borderColor: cores.bordaForte, backgroundColor: cores.superficie },
                (pressed || ocupado || quantidade <= 1) && base.desativado,
              ]}
            >
              <Minus color={cores.tinta} size={20} />
            </Pressable>
            <TextInput
              accessibilityLabel={t('preparar.quantidade')}
              accessibilityHint={t('preparar.faixa', { n: total })}
              style={[
                tipos.subtitulo,
                estilos.quantidade,
                {
                  backgroundColor: cores.superficieAlt,
                  color: cores.tinta,
                  fontFamily: fontes.forte,
                },
              ]}
              keyboardType="number-pad"
              editable={!ocupado}
              maxLength={2}
              value={texto}
              onChangeText={(valor) => {
                setEntrada(valor.replace(/\D/gu, ''));
              }}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('preparar.aumentar')}
              disabled={ocupado || quantidade >= total}
              onPress={() => {
                ajustar(1);
              }}
              style={({ pressed }) => [
                estilos.ajuste,
                { borderColor: cores.bordaForte, backgroundColor: cores.superficie },
                (pressed || ocupado || quantidade >= total) && base.desativado,
              ]}
            >
              <Plus color={cores.tinta} size={20} />
            </Pressable>
          </View>
          <View style={estilos.opcoes}>
            {opcoes.map((n) => {
              const ativo = quantidade === n;
              return (
                <Pressable
                  key={n}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: ativo }}
                  accessibilityLabel={
                    n === total && total > 1
                      ? t('preparar.todasA11y', { n })
                      : t.plural('preparar.figuras', n)
                  }
                  disabled={ocupado}
                  onPress={() => {
                    setEntrada(String(n));
                  }}
                  style={({ pressed }) => [
                    estilos.opcao,
                    {
                      backgroundColor: ativo ? cores.primario : cores.superficieAlt,
                    },
                    pressed && base.pressionado,
                  ]}
                >
                  <Text
                    style={[tipos.rotulo, { color: ativo ? cores.sobrePrimario : cores.tinta }]}
                  >
                    {n === total && total > 20 ? `${t('preparar.todas')} (${n})` : n}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {!valido && (
            <Texto tipo="pequeno" cor="erro" accessibilityLiveRegion="polite">
              {t('preparar.faixa', { n: total })}
            </Texto>
          )}
          {falha && <Aviso alerta tom="erro" icone={Info} texto={t(falha)} />}
          <Botao
            titulo={t(ocupado ? 'preparar.preparando' : 'preparar.comecar')}
            icone={Play}
            carregando={ocupado}
            disabled={!valido}
            onPress={() => {
              void iniciar();
            }}
          />
        </>
      )}
      {trocar && (
        <Botao
          titulo={t('preparar.trocar')}
          variante="secundario"
          disabled={ocupado}
          onPress={trocar}
        />
      )}
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  tela: { gap: 18 },
  cabecalhoFicha: { gap: 4 },
  privacidade: { flexDirection: 'row', gap: 6, alignItems: 'center', paddingTop: 4 },
  aceite: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    borderRadius: 14,
    padding: 12,
    minHeight: 56,
  },
  caixa: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contador: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ajuste: {
    width: 52,
    height: 52,
    borderWidth: 1,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantidade: { flex: 1, minHeight: 52, textAlign: 'center', borderRadius: 14 },
  opcoes: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opcao: {
    minWidth: 52,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
