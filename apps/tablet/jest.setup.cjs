// MMKV usa Nitro Modules nativos; nos testes, um armazenamento em memória basta.
jest.mock('react-native-mmkv', () => ({
  createMMKV: () => {
    const dados = new Map();
    return {
      getString: (chave) => dados.get(chave),
      set: (chave, valor) => dados.set(chave, String(valor)),
      getAllKeys: () => [...dados.keys()],
      remove: (chave) => dados.delete(chave),
      contains: (chave) => dados.has(chave),
    };
  },
}));
