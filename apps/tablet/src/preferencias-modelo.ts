/** Modelo puro das preferências (sem dependências nativas, testável no Vitest). */

export const TEMAS = ['claro', 'escuro', 'sistema'] as const;
export type Tema = (typeof TEMAS)[number];

export const IDIOMAS = ['pt-BR', 'en-US'] as const;
export type Idioma = (typeof IDIOMAS)[number];

/** Passos de tamanho para títulos e textos, somados à escala de fonte do Android. */
export const ESCALAS = [0.9, 1, 1.15, 1.3] as const;
export type Escala = (typeof ESCALAS)[number];

export interface Preferencias {
  tema: Tema;
  idioma: Idioma;
  escalaTitulos: Escala;
  escalaTextos: Escala;
}

export const preferenciasPadrao: Preferencias = {
  tema: 'sistema',
  idioma: 'pt-BR',
  escalaTitulos: 1,
  escalaTextos: 1,
};

function escolher<T>(opcoes: readonly T[], valor: unknown, padrao: T): T {
  return opcoes.includes(valor as T) ? (valor as T) : padrao;
}

/** Aceita apenas valores conhecidos; o que vier corrompido volta ao padrão. */
export function validarPreferencias(valor: unknown): Preferencias {
  const v = typeof valor === 'object' && valor ? (valor as Record<string, unknown>) : {};
  return {
    tema: escolher(TEMAS, v.tema, preferenciasPadrao.tema),
    idioma: escolher(IDIOMAS, v.idioma, preferenciasPadrao.idioma),
    escalaTitulos: escolher(ESCALAS, v.escalaTitulos, preferenciasPadrao.escalaTitulos),
    escalaTextos: escolher(ESCALAS, v.escalaTextos, preferenciasPadrao.escalaTextos),
  };
}
