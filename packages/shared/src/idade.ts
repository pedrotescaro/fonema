/**
 * Idade em meses completos na data de referência.
 * @param dataNascimento AAAA-MM-DD
 */
export function idadeEmMeses(dataNascimento: string, referencia: Date = new Date()): number {
  const [a, m, d] = dataNascimento.split('-').map(Number);
  if (a === undefined || m === undefined || d === undefined || [a, m, d].some(Number.isNaN)) {
    throw new Error(`Data de nascimento inválida: ${dataNascimento}`);
  }
  let meses = (referencia.getFullYear() - a) * 12 + (referencia.getMonth() + 1 - m);
  if (referencia.getDate() < d) meses -= 1;
  return Math.max(0, meses);
}

/** Formata meses no padrão clínico "anos;meses" (ex.: 54 → "4;6"). */
export function formatarIdade(meses: number): string {
  return `${Math.floor(meses / 12)};${meses % 12}`;
}
