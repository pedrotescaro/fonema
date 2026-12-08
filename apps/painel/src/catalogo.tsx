import {
  caminhos,
  itemTesteSchema,
  estruturaAvaliadaSchema,
  testeSchema,
  type ComId,
  type ItemTeste,
  type Teste,
} from '@fono/shared';
import { useMutation } from '@tanstack/react-query';
import { collection, doc, orderBy, query, setDoc } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { useMemo, useState } from 'react';
import { converter, db, storage } from './firebase';
import { mensagem, useLista } from './clinica';

function CadastroItem({ testeId, item }: { testeId: string; item?: ComId<ItemTeste> }) {
  const [palavra, setPalavra] = useState(item?.palavra ?? '');
  const [ordem, setOrdem] = useState(String(item?.ordem ?? ''));
  const [ipa, setIpa] = useState(item?.transcricaoEsperada ?? '');
  const [estruturas, setEstruturas] = useState(
    item?.estruturasAvaliadas.map((e) => `${e.posicao} ${e.segmento}`).join('\n') ?? '',
  );
  const [figura, setFigura] = useState<File>();
  const [novo] = useState(() => doc(collection(db, 'testes', testeId, 'itens')).id);
  const salvar = useMutation({
    mutationFn: async () => {
      const id = item?.id ?? novo;
      const imagemPath = caminhos.imagemItem(testeId, id);
      const dados = itemTesteSchema.parse({
        ordem: Number(ordem),
        palavra,
        transcricaoEsperada: ipa,
        imagemPath,
        estruturasAvaliadas: estruturas
          .split('\n')
          .filter((s) => s.trim())
          .map((s) => {
            const [posicao, segmento] = s.trim().split(/\s+/u);
            return estruturaAvaliadaSchema.parse({ posicao, segmento });
          }),
      });
      if (figura) await uploadBytes(ref(storage, imagemPath), figura, { contentType: 'image/png' });
      await setDoc(doc(db, 'testes', testeId, 'itens', id), dados);
    },
  });
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salvar.mutate();
      }}
    >
      <h2>{item ? 'Editar item' : 'Novo item'}</h2>
      <label>
        Palavra
        <input
          value={palavra}
          onChange={(e) => {
            setPalavra(e.target.value);
          }}
          required
          maxLength={60}
        />
      </label>
      <label>
        Ordem
        <input
          type="number"
          min="1"
          value={ordem}
          onChange={(e) => {
            setOrdem(e.target.value);
          }}
          required
        />
      </label>
      <label>
        Transcrição esperada (IPA)
        <input
          value={ipa}
          onChange={(e) => {
            setIpa(e.target.value);
          }}
          required
          maxLength={64}
        />
      </label>
      <label>
        Estruturas avaliadas, uma por linha
        <textarea
          placeholder="onset_inicial k"
          rows={3}
          value={estruturas}
          onChange={(e) => {
            setEstruturas(e.target.value);
          }}
        />
      </label>
      <small>Posições aceitas: onset_inicial, onset_medial, coda_medial e coda_final.</small>
      <label>
        Figura PNG
        <input
          type="file"
          accept="image/png"
          required={!item}
          onChange={(e) => {
            setFigura(e.target.files?.[0]);
          }}
        />
      </label>
      <button type="submit" className="button primary" disabled={salvar.isPending}>
        Salvar item
      </button>
      {salvar.error && <p role="alert">{mensagem(salvar.error)}</p>}
      {salvar.isSuccess && <p role="status">Item salvo.</p>}
    </form>
  );
}

function CadastroTeste({ teste }: { teste?: ComId<Teste> }) {
  const [id, setId] = useState(teste?.id ?? '');
  const [nome, setNome] = useState(teste?.nome ?? '');
  const [versao, setVersao] = useState(teste?.versao ?? '');
  const [descricao, setDescricao] = useState(teste?.descricao ?? '');
  const [ativo, setAtivo] = useState(teste?.ativo ?? false);
  const salvar = useMutation({
    mutationFn: async () => {
      const alvo = id || doc(collection(db, 'testes')).id;
      await setDoc(doc(db, 'testes', alvo), testeSchema.parse({ nome, versao, descricao, ativo }));
      setId(alvo);
    },
  });
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          salvar.mutate();
        }}
      >
        <h2>{teste ? 'Editar teste' : 'Novo teste'}</h2>
        <label>
          Nome
          <input
            required
            value={nome}
            maxLength={120}
            onChange={(e) => {
              setNome(e.target.value);
            }}
          />
        </label>
        <label>
          Versão
          <input
            required
            value={versao}
            maxLength={30}
            onChange={(e) => {
              setVersao(e.target.value);
            }}
          />
        </label>
        <label>
          Descrição
          <textarea
            value={descricao}
            maxLength={2000}
            onChange={(e) => {
              setDescricao(e.target.value);
            }}
          />
        </label>
        <label>
          <span className="catalogo-check">
            <input
              type="checkbox"
              checked={ativo}
              onChange={(e) => {
                setAtivo(e.target.checked);
              }}
            />
            Ativo para aplicação
          </span>
        </label>
        <button type="submit" className="button primary" disabled={salvar.isPending}>
          Salvar teste
        </button>
        {salvar.error && <p role="alert">{mensagem(salvar.error)}</p>}
        {salvar.isSuccess && <p role="status">Teste salvo.</p>}
      </form>
      {id && <Itens testeId={id} />}
    </>
  );
}

function Itens({ testeId }: { testeId: string }) {
  const consulta = useMemo(
    () =>
      query(
        collection(db, 'testes', testeId, 'itens').withConverter(converter(itemTesteSchema)),
        orderBy('ordem'),
      ),
    [testeId],
  );
  const lista = useLista(consulta);
  const [selecionado, setSelecionado] = useState('');
  const item = lista.itens.find((i) => i.id === selecionado);
  return (
    <>
      <label>
        Item do teste
        <select
          value={selecionado}
          onChange={(e) => {
            setSelecionado(e.target.value);
          }}
        >
          <option value="">Novo item</option>
          {lista.itens.map((i) => (
            <option key={i.id} value={i.id}>
              {i.ordem}. {i.palavra}
            </option>
          ))}
        </select>
      </label>
      {lista.erro && <p role="alert">{lista.erro}</p>}
      <CadastroItem key={selecionado} testeId={testeId} item={item} />
    </>
  );
}

export function Catalogo() {
  const consulta = useMemo(
    () => query(collection(db, 'testes').withConverter(converter(testeSchema)), orderBy('nome')),
    [],
  );
  const lista = useLista(consulta);
  const [id, setId] = useState('');
  return (
    <section className="surface clinic-card">
      <h1>Catálogo de testes</h1>
      <label>
        Teste
        <select
          value={id}
          onChange={(e) => {
            setId(e.target.value);
          }}
        >
          <option value="">Novo teste</option>
          {lista.itens.map((teste) => (
            <option key={teste.id} value={teste.id}>
              {teste.nome} · {teste.versao}
            </option>
          ))}
        </select>
      </label>
      {lista.erro && <p role="alert">{lista.erro}</p>}
      <CadastroTeste key={id} teste={lista.itens.find((t) => t.id === id)} />
    </section>
  );
}
