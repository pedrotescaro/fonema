import { useNetInfo } from '@react-native-community/netinfo';
import {
  collection,
  getCountFromServer,
  onSnapshot,
  query,
  where,
  type Query,
} from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';
import { chaveDoErro } from './erros';
import { db } from './firebase';
import type { Chave } from './i18n-textos';

export function useConectado() {
  const internet = useNetInfo();
  return internet.isConnected === true && internet.isInternetReachable !== false;
}

/** Assina uma consulta do Firestore (funciona do cache quando está sem conexão). */
export function useLista<T>(consulta: Query<T> | null) {
  const [resultado, setResultado] = useState<{
    consulta: Query<T>;
    itens: T[];
    erro?: Chave;
  }>();
  useEffect(() => {
    if (!consulta) return;
    return onSnapshot(
      consulta,
      (snap) => {
        try {
          setResultado({ consulta, itens: snap.docs.map((d) => d.data()) });
        } catch {
          setResultado({ consulta, itens: [], erro: 'erro.dadosInvalidos' });
        }
      },
      (e) => {
        setResultado({ consulta, itens: [], erro: chaveDoErro(e) });
      },
    );
  }, [consulta]);
  if (!consulta) return { itens: [] as T[], carregando: false, erro: undefined };
  if (resultado?.consulta !== consulta)
    return { itens: [] as T[], carregando: true, erro: undefined };
  return { ...resultado, carregando: false };
}

export interface Contagem {
  respondidas: number;
  gravacoes: number;
  revisadas: number;
}

const contagens = new Map<string, Contagem>();

export function esquecerContagem(avaliacaoId: string) {
  contagens.delete(avaliacaoId);
}

/**
 * Progresso de uma avaliação enviada contado no servidor (uma leitura por contagem),
 * sem baixar as respostas. Sem conexão, fica indisponível.
 */
export function useContagem(avaliacaoId: string, ativo: boolean) {
  const [valor, setValor] = useState(() => contagens.get(avaliacaoId) ?? null);
  useEffect(() => {
    if (!ativo || contagens.has(avaliacaoId)) return;
    let vivo = true;
    const respostas = collection(db, 'avaliacoes', avaliacaoId, 'respostas');
    void Promise.all([
      getCountFromServer(respostas),
      getCountFromServer(query(respostas, where('pulado', '==', false))),
      getCountFromServer(query(respostas, where('revisado', '==', true))),
    ])
      .then(([total, gravadas, revisadas]) => {
        const c = {
          respondidas: total.data().count,
          gravacoes: gravadas.data().count,
          revisadas: revisadas.data().count,
        };
        contagens.set(avaliacaoId, c);
        if (vivo) setValor(c);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [avaliacaoId, ativo]);
  return valor;
}
