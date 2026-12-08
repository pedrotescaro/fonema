import type { User } from '@react-native-firebase/auth';
import Constants from 'expo-constants';
import {
  ArrowLeft,
  Check,
  CircleCheck,
  Info,
  KeyRound,
  Languages,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Palette,
  ShieldCheck,
  Sun,
  UserRound,
} from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { metodoDeEntrada, pedirRedefinicao, sairDaConta } from '../autenticacao';
import { chaveDoErro } from '../erros';
import { nomesIdiomas, type Chave } from '../i18n-textos';
import {
  ESCALAS,
  IDIOMAS,
  definirPreferencia,
  usePreferencias,
  type Escala,
  type Tema,
} from '../preferencias';
import { useT, useTema } from '../tema';
import {
  Aviso,
  Botao,
  Cartao,
  Divisor,
  Linha,
  Secao,
  Segmentado,
  Texto,
  Titulo,
  Voltar,
  estilos as base,
} from '../ui';

export type RotaConta = 'raiz' | 'perfil' | 'aparencia' | 'idioma' | 'seguranca';

const chaveTema: Record<Tema, Chave> = {
  claro: 'tema.claro',
  escuro: 'tema.escuro',
  sistema: 'tema.sistema',
};

const chaveEscala = (e: Escala) => `escala.${e}` as Chave;

export function Conta({
  user,
  rota,
  abrir,
  pendentes,
  voltarApresentacao,
}: {
  user: User;
  rota: RotaConta;
  abrir: (r: RotaConta) => void;
  pendentes: number;
  voltarApresentacao: () => void;
}) {
  const t = useT();
  const prefs = usePreferencias();
  const metodo = metodoDeEntrada(user);
  const voltar = () => {
    abrir('raiz');
  };

  if (rota === 'perfil') return <Perfil user={user} voltar={voltar} />;
  if (rota === 'aparencia') return <Aparencia voltar={voltar} />;
  if (rota === 'idioma') return <Idioma voltar={voltar} />;
  if (rota === 'seguranca') return <Seguranca user={user} voltar={voltar} />;

  function sair() {
    const texto =
      pendentes > 0
        ? `${t('conta.sairTexto')}\n\n${t.plural('conta.sairPendentes', pendentes)}`
        : t('conta.sairTexto');
    Alert.alert(t('conta.sairPergunta'), texto, [
      { text: t('comum.cancelar'), style: 'cancel' },
      {
        text: t('conta.sair'),
        style: 'destructive',
        onPress: () => {
          void sairDaConta(user);
        },
      },
    ]);
  }

  const idioma = nomesIdiomas[prefs.idioma];
  return (
    <View style={estilos.tela}>
      <Titulo>{t('conta.titulo')}</Titulo>
      <Cartao>
        <Linha
          icone={UserRound}
          titulo={t('grupo.perfil')}
          valor={user.displayName || user.email || t('perfil.semNome')}
          onPress={() => {
            abrir('perfil');
          }}
        />
        <Divisor />
        <Linha
          icone={Palette}
          titulo={t('grupo.aparencia')}
          valor={t(chaveTema[prefs.tema])}
          descricao={t('aparencia.resumo', {
            titulos: t(chaveEscala(prefs.escalaTitulos)).toLowerCase(),
            textos: t(chaveEscala(prefs.escalaTextos)).toLowerCase(),
          })}
          onPress={() => {
            abrir('aparencia');
          }}
        />
        <Divisor />
        <Linha
          icone={Languages}
          titulo={t('grupo.idioma')}
          valor={`${idioma.bandeira} ${idioma.nome}`}
          onPress={() => {
            abrir('idioma');
          }}
        />
        <Divisor />
        <Linha
          icone={ShieldCheck}
          titulo={t('grupo.seguranca')}
          valor={metodo === 'google' ? t('metodo.google') : t('seguranca.senha')}
          onPress={() => {
            abrir('seguranca');
          }}
        />
      </Cartao>
      <Botao titulo={t('conta.sair')} icone={LogOut} variante="secundario" onPress={sair} />
      <Botao
        titulo={t('conta.voltarApresentacao')}
        icone={ArrowLeft}
        variante="fantasma"
        onPress={voltarApresentacao}
      />
      <Texto tipo="pequeno" cor="suave" style={estilos.versao}>
        {t('comum.versao', { versao: Constants.expoConfig?.version ?? '' })}
      </Texto>
    </View>
  );
}

function Perfil({ user, voltar }: { user: User; voltar: () => void }) {
  const t = useT();
  const metodo = metodoDeEntrada(user);
  return (
    <View style={estilos.tela}>
      <Voltar titulo={t('conta.titulo')} onPress={voltar} />
      <Titulo>{t('grupo.perfil')}</Titulo>
      <Cartao>
        <Linha
          icone={UserRound}
          titulo={user.displayName || t('perfil.semNome')}
          descricao={t('perfil.nome')}
        />
        <Divisor />
        <Linha icone={Mail} titulo={user.email ?? '—'} descricao={t('perfil.email')} />
        <Divisor />
        <Linha
          icone={KeyRound}
          titulo={t(
            metodo === 'google'
              ? 'metodo.google'
              : metodo === 'ambos'
                ? 'metodo.ambos'
                : 'metodo.senha',
          )}
          descricao={t('perfil.metodo')}
        />
      </Cartao>
    </View>
  );
}

function Aparencia({ voltar }: { voltar: () => void }) {
  const t = useT();
  const { cores, tipos } = useTema();
  const prefs = usePreferencias();
  const opcoesEscala = ESCALAS.map((e) => ({ valor: e, rotulo: t(chaveEscala(e)) }));
  return (
    <View style={estilos.tela}>
      <Voltar titulo={t('conta.titulo')} onPress={voltar} />
      <Titulo>{t('grupo.aparencia')}</Titulo>
      <Secao titulo={t('aparencia.tema')}>
        <Segmentado<Tema>
          rotuloA11y={t('aparencia.tema')}
          valor={prefs.tema}
          aoMudar={(v) => {
            definirPreferencia('tema', v);
          }}
          opcoes={[
            { valor: 'claro', rotulo: t('tema.claro'), icone: Sun },
            { valor: 'escuro', rotulo: t('tema.escuro'), icone: Moon },
            { valor: 'sistema', rotulo: t('tema.sistema'), icone: Monitor },
          ]}
        />
      </Secao>
      <Secao titulo={t('aparencia.titulos')}>
        <Segmentado<Escala>
          rolagem
          rotuloA11y={t('aparencia.titulos')}
          valor={prefs.escalaTitulos}
          aoMudar={(v) => {
            definirPreferencia('escalaTitulos', v);
          }}
          opcoes={opcoesEscala}
        />
      </Secao>
      <Secao titulo={t('aparencia.textos')}>
        <Segmentado<Escala>
          rolagem
          rotuloA11y={t('aparencia.textos')}
          valor={prefs.escalaTextos}
          aoMudar={(v) => {
            definirPreferencia('escalaTextos', v);
          }}
          opcoes={opcoesEscala}
        />
      </Secao>
      <Secao titulo={t('aparencia.previa')}>
        <Cartao>
          <Text accessibilityRole="header" style={[tipos.subtitulo, { color: cores.tinta }]}>
            {t('aparencia.previaTitulo')}
          </Text>
          <Text style={[tipos.corpo, { color: cores.suave }]}>{t('aparencia.previaTexto')}</Text>
          <Botao titulo={t('aplicar.gravar')} onPress={() => undefined} />
        </Cartao>
      </Secao>
      <Aviso icone={Info} texto={t('aparencia.ajuda')} />
    </View>
  );
}

function Idioma({ voltar }: { voltar: () => void }) {
  const t = useT();
  const { cores, tipos } = useTema();
  const idioma = usePreferencias((s) => s.idioma);
  return (
    <View style={estilos.tela}>
      <Voltar titulo={t('conta.titulo')} onPress={voltar} />
      <Titulo>{t('grupo.idioma')}</Titulo>
      <Cartao>
        <View accessibilityRole="radiogroup" accessibilityLabel={t('grupo.idioma')}>
          {IDIOMAS.map((codigo, i) => {
            const { bandeira, nome } = nomesIdiomas[codigo];
            const ativo = codigo === idioma;
            return (
              <View key={codigo}>
                {i > 0 && <Divisor />}
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ checked: ativo }}
                  accessibilityLabel={nome}
                  accessibilityLanguage={codigo}
                  onPress={() => {
                    definirPreferencia('idioma', codigo);
                  }}
                  style={({ pressed }) => [estilos.opcaoIdioma, pressed && base.pressionado]}
                >
                  <Text style={estilos.bandeira} accessible={false}>
                    {bandeira}
                  </Text>
                  <Text style={[tipos.forte, base.flex, { color: cores.tinta }]}>{nome}</Text>
                  {ativo && <Check size={22} color={cores.tinta} accessible={false} />}
                </Pressable>
              </View>
            );
          })}
        </View>
      </Cartao>
      <Aviso icone={Info} texto={t('idioma.ajuda')} />
    </View>
  );
}

function Seguranca({ user, voltar }: { user: User; voltar: () => void }) {
  const t = useT();
  const metodo = metodoDeEntrada(user);
  const [estado, setEstado] = useState<'parado' | 'enviando' | 'enviado'>('parado');
  const [erro, setErro] = useState<Chave | null>(null);
  async function enviar() {
    if (!user.email) return;
    setEstado('enviando');
    setErro(null);
    try {
      await pedirRedefinicao(user.email);
      setEstado('enviado');
    } catch (e) {
      setErro(chaveDoErro(e));
      setEstado('parado');
    }
  }
  return (
    <View style={estilos.tela}>
      <Voltar titulo={t('conta.titulo')} onPress={voltar} />
      <Titulo>{t('grupo.seguranca')}</Titulo>
      {/* O retorno fica logo abaixo do título para aparecer mesmo em telas baixas. */}
      {estado === 'enviado' && user.email && (
        <Aviso
          alerta
          tom="sucesso"
          icone={CircleCheck}
          texto={t('seguranca.enviado', { email: user.email })}
        />
      )}
      {erro && <Aviso alerta tom="erro" icone={Info} texto={t(erro)} />}
      {metodo === 'google' ? (
        <Aviso
          tom="info"
          icone={ShieldCheck}
          titulo={t('seguranca.google')}
          texto={t('seguranca.googleTexto')}
        />
      ) : (
        <Cartao>
          <Linha icone={KeyRound} titulo={t('seguranca.alterar')} />
          {user.email ? (
            <>
              <Texto cor="suave">{t('seguranca.alterarTexto', { email: user.email })}</Texto>
              <Botao
                titulo={t(estado === 'enviando' ? 'seguranca.enviando' : 'seguranca.enviar')}
                icone={Mail}
                carregando={estado === 'enviando'}
                variante={estado === 'enviado' ? 'secundario' : 'primario'}
                onPress={() => {
                  void enviar();
                }}
              />
            </>
          ) : (
            <Texto cor="suave">{t('seguranca.semEmail')}</Texto>
          )}
        </Cartao>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  tela: { gap: 18 },
  versao: { textAlign: 'center' },
  opcaoIdioma: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60 },
  bandeira: { fontSize: 26 },
});
