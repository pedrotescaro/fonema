/**
 * Inventário de símbolos do português brasileiro usado nas transcrições do sistema.
 *
 * Convenções (transcrição fonológica ampla):
 * - "R" representa o R forte (carro /ˈka.Ro/), como na notação clínica usual.
 *   O serviço Python converte para um símbolo IPA equivalente ao calcular traços (panphon).
 * - "ɾ" é o tepe (prato /ˈpɾa.to/) e também o R em coda (flor /ˈfloɾ/).
 * - "ˈ" marca a sílaba tônica e "." separa sílabas (opcional na transcrição produzida).
 * - Vogais átonas finais são transcritas na forma fonológica (/o/, /e/).
 */
export const CONSOANTES = [
  'p',
  'b',
  't',
  'd',
  'k',
  'g',
  'f',
  'v',
  's',
  'z',
  'ʃ',
  'ʒ',
  'm',
  'n',
  'ɲ',
  'l',
  'ʎ',
  'ɾ',
  'R',
] as const;

export const SEMIVOGAIS = ['j', 'w'] as const;

export const VOGAIS = ['a', 'e', 'ɛ', 'i', 'o', 'ɔ', 'u', 'ã', 'ẽ', 'ĩ', 'õ', 'ũ', 'ɐ'] as const;

export const MARCAS = {
  tonica: 'ˈ',
  separadorSilaba: '.',
} as const;

export type Consoante = (typeof CONSOANTES)[number];
export type Vogal = (typeof VOGAIS)[number];

/** Sem espaços: a transcrição é uma única palavra. */
export const REGEX_TRANSCRICAO = /^\S+$/u;
