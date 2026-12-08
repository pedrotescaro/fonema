import { createMMKV } from 'react-native-mmkv';
import { create } from 'zustand';
import {
  ESCALAS,
  IDIOMAS,
  TEMAS,
  preferenciasPadrao,
  validarPreferencias,
  type Escala,
  type Idioma,
  type Preferencias,
  type Tema,
} from './preferencias-modelo';

export { ESCALAS, IDIOMAS, TEMAS };
export type { Escala, Idioma, Preferencias, Tema };

const armazenamento = createMMKV({ id: 'fonema-preferencias' });
const CHAVE = 'preferencias';

function ler(): Preferencias {
  const bruto = armazenamento.getString(CHAVE);
  if (!bruto) return preferenciasPadrao;
  try {
    return validarPreferencias(JSON.parse(bruto));
  } catch {
    return preferenciasPadrao;
  }
}

export const usePreferencias = create<Preferencias>(ler);

usePreferencias.subscribe((estado) => {
  armazenamento.set(CHAVE, JSON.stringify(estado));
});

export function definirPreferencia<K extends keyof Preferencias>(chave: K, valor: Preferencias[K]) {
  usePreferencias.setState({ [chave]: valor } as Pick<Preferencias, K>);
}
