import type { z } from 'zod';

/** Documento lido do Firestore, com o ID junto dos dados. */
export type ComId<T> = T & { id: string };

export class DocumentoInvalidoError extends Error {
  constructor(
    readonly caminho: string,
    readonly problemas: z.core.$ZodIssue[],
  ) {
    super(`Documento inválido em ${caminho}: ${problemas.map((p) => p.message).join('; ')}`);
    this.name = 'DocumentoInvalidoError';
  }
}

/**
 * Base de converter independente de SDK. Cada app adapta à assinatura do seu SDK:
 *
 * ```ts
 * const base = criarConversorBase(pacienteSchema);
 * const conversor: FirestoreDataConverter<ComId<Paciente>> = {
 *   toFirestore: (p) => base.paraFirestore(p),
 *   fromFirestore: (snap) => base.deFirestore(snap.ref.path, snap.id, snap.data()),
 * };
 * ```
 *
 * A leitura é validada com o schema. A escrita só remove o `id`: valores como
 * `serverTimestamp()` não passariam no schema, e a validação das escritas é feita
 * nos formulários (schemas *DadosSchema) e nas Security Rules.
 */
export function criarConversorBase<S extends z.ZodType<Record<string, unknown>>>(schema: S) {
  type Saida = ComId<z.output<S>>;
  return {
    paraFirestore(valor: Partial<Saida> | Record<string, unknown>): Record<string, unknown> {
      const { id: _id, ...resto } = valor as Record<string, unknown>;
      return resto;
    },
    deFirestore(caminho: string, id: string, dados: unknown): Saida {
      const resultado = schema.safeParse(dados);
      if (!resultado.success) {
        throw new DocumentoInvalidoError(caminho, resultado.error.issues);
      }
      return { ...resultado.data, id };
    },
  };
}
