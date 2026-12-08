import { useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, Appearance, useColorScheme } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { criarTradutor } from './i18n-textos';
import { usePreferencias, type Escala } from './preferencias';

const claro = {
  fundo: '#f7f7f7',
  superficie: '#ffffff',
  superficieAlt: '#f0f0f0',
  tinta: '#141414',
  suave: '#5a5a5a',
  borda: '#e3e3e3',
  bordaForte: '#b4b4b4',
  primario: '#141414',
  sobrePrimario: '#ffffff',
  player: '#171717',
  sobrePlayer: '#ffffff',
  suavePlayer: '#cfcfcf',
  trilhoPlayer: '#5e5e5e',
  atencao: '#8a5300',
  atencaoFundo: '#fff3df',
  erro: '#b3261e',
  erroFundo: '#fdeceb',
  sucesso: '#1d6b3a',
  sucessoFundo: '#e6f4eb',
  info: '#1f4f8f',
  infoFundo: '#e8f0fb',
  sombra: '#000000',
};

export type Cores = typeof claro;

const escuro: Cores = {
  fundo: '#0e0e0e',
  superficie: '#181818',
  superficieAlt: '#232323',
  tinta: '#f3f3f3',
  suave: '#ababab',
  borda: '#2d2d2d',
  bordaForte: '#555555',
  primario: '#f3f3f3',
  sobrePrimario: '#121212',
  player: '#2a2a2a',
  sobrePlayer: '#ffffff',
  suavePlayer: '#c9c9c9',
  trilhoPlayer: '#5a5a5a',
  atencao: '#f4c06a',
  atencaoFundo: '#33270f',
  erro: '#ff9b93',
  erroFundo: '#3a1714',
  sucesso: '#86d6a0',
  sucessoFundo: '#12301d',
  info: '#a5c8ff',
  infoFundo: '#142740',
  sombra: '#000000',
};

export const fontes = {
  marca: 'Comfortaa_700Bold',
  regular: 'Inter_400Regular',
  forte: 'Inter_600SemiBold',
};

function criarTipos(titulos: Escala, textos: Escala) {
  return {
    display: { fontFamily: fontes.marca, fontSize: 34 * titulos, lineHeight: 42 * titulos },
    titulo: { fontFamily: fontes.marca, fontSize: 26 * titulos, lineHeight: 33 * titulos },
    subtitulo: { fontFamily: fontes.marca, fontSize: 20 * titulos, lineHeight: 26 * titulos },
    secao: { fontFamily: fontes.forte, fontSize: 13 * textos, lineHeight: 18 * textos },
    corpo: { fontFamily: fontes.regular, fontSize: 15 * textos, lineHeight: 22 * textos },
    forte: { fontFamily: fontes.forte, fontSize: 15 * textos, lineHeight: 21 * textos },
    pequeno: { fontFamily: fontes.regular, fontSize: 13 * textos, lineHeight: 18 * textos },
    rotulo: { fontFamily: fontes.forte, fontSize: 14 * textos, lineHeight: 19 * textos },
  };
}

export type Tipos = ReturnType<typeof criarTipos>;

export interface TemaApp {
  escuro: boolean;
  cores: Cores;
  tipos: Tipos;
}

export function useTema(): TemaApp {
  const { tema, escalaTitulos, escalaTextos } = usePreferencias(
    useShallow((s) => ({
      tema: s.tema,
      escalaTitulos: s.escalaTitulos,
      escalaTextos: s.escalaTextos,
    })),
  );
  const sistema = useColorScheme();
  const ehEscuro = tema === 'sistema' ? sistema === 'dark' : tema === 'escuro';
  return useMemo(
    () => ({
      escuro: ehEscuro,
      cores: ehEscuro ? escuro : claro,
      tipos: criarTipos(escalaTitulos, escalaTextos),
    }),
    [ehEscuro, escalaTitulos, escalaTextos],
  );
}

/** Aplica o tema escolhido também aos componentes nativos (diálogos, teclado). */
export function useSincronizarAparencia() {
  const tema = usePreferencias((s) => s.tema);
  useEffect(() => {
    Appearance.setColorScheme(
      tema === 'claro' ? 'light' : tema === 'escuro' ? 'dark' : 'unspecified',
    );
  }, [tema]);
}

export function useT() {
  const idioma = usePreferencias((s) => s.idioma);
  return useMemo(() => criarTradutor(idioma), [idioma]);
}

/** Segue a opção "Remover animações" do Android. */
export function useMovimentoReduzido() {
  const [reduzido, setReduzido] = useState(false);
  useEffect(() => {
    let ativo = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((valor) => {
      if (ativo) setReduzido(valor);
    });
    const assinatura = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduzido);
    return () => {
      ativo = false;
      assinatura.remove();
    };
  }, []);
  return reduzido;
}
