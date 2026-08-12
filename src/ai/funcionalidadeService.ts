import {
  VECTOR_BUCKET,
  generateEmbedding,
  getVectorBucket,
  getVectorIndex
} from "./ragService.js";

/** Índice das funcionalidades de projetos antigos (separado das diretrizes). */
export const FUNC_INDEX = "funcionalidades";

/**
  O modelo all-MiniLM-L6-v2 corta a entrada em ~256 tokens (~1000 caracteres).
  Chunks de 900 deixam espaço para o cabeçalho de contexto sem estourar o limite.
 */
const CHUNK_SIZE = 900;
const CHUNK_OVERLAP = 150;

/** putVectors aceita de 1 a 500 vetores por requisição. */
const LOTE_MAXIMO = 100;

/** Uma funcionalidade documentada em um projeto antigo da CCE. */
export interface FuncionalidadeDoc {
  /** Título da seção no Notion, ex: "Preenchimento de Endereço com CEP" */
  titulo: string;
  /** Nome do projeto, ex: "Dev Makers" */
  projeto: string;
  /** Tags canônicas do multi-select "Funcionalidades" do Notion */
  tags?: string[];
  /** Link da página no Notion — é o entregável do comando de consulta */
  notionUrl: string;
  repoFront?: string;
  repoBack?: string;
  /** Markdown da seção inteira */
  conteudo: string;
}

/** Uma funcionalidade recuperada da busca, com seus chunks já reagrupados. */
export interface FuncionalidadeMatch {
  titulo: string;
  projeto: string;
  tags: string[];
  notionUrl: string;
  repoFront?: string;
  repoBack?: string;
  /** Trechos relevantes concatenados na ordem original */
  conteudo: string;
  /** Maior similaridade entre os chunks recuperados deste documento */
  similarity: number;
}

/** Resultado de uma inserção, no formato consumido pelo modo --json do comando. */
export interface ResultadoInsercao {
  ok: boolean;
  projeto: string;
  titulo: string;
  chunks: number;
  keys: string[];
  erro?: string;
}

/**
  Normaliza um texto para compor chaves estáveis (sem acento, minúsculo, hifenizado).
 */
function slug(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 60);
}

/**
  Prefixo determinístico das chaves de um documento.
  Sem timestamp: re-postar a mesma funcionalidade sobrescreve em vez de duplicar.
 */
function baseKey(projeto: string, titulo: string): string {
  return `func-${slug(projeto)}-${slug(titulo)}`;
}

/**
  Retorna as últimas `n` letras do texto começando em uma quebra de linha,
  para que o overlap entre chunks não corte uma frase no meio.
 */
function caudaDe(texto: string, n: number): string {
  if (texto.length <= n) return texto;
  const cauda = texto.slice(-n);
  const quebra = cauda.indexOf("\n");
  return quebra >= 0 ? cauda.slice(quebra + 1) : cauda;
}

/**
  Divide o conteúdo em pedaços que caibam na janela do modelo de embedding,
  respeitando quebras de linha e mantendo sobreposição entre pedaços vizinhos.
  @param texto - Markdown completo da seção
 */
export function chunkConteudo(
  texto: string,
  tamanho: number = CHUNK_SIZE,
  overlap: number = CHUNK_OVERLAP
): string[] {
  const limpo = texto.trim();
  if (limpo.length <= tamanho) return limpo.length > 0 ? [limpo] : [];

  const chunks: string[] = [];
  let atual = "";

  for (const linha of limpo.split("\n")) {
    // Linha única maior que o limite (tabelas, blocos de código): corta na marra
    if (linha.length > tamanho) {
      if (atual.trim()) {
        chunks.push(atual.trim());
        atual = "";
      }
      for (let i = 0; i < linha.length; i += tamanho) {
        chunks.push(linha.slice(i, i + tamanho));
      }
      continue;
    }

    if (atual.length + linha.length + 1 > tamanho) {
      chunks.push(atual.trim());
      atual = caudaDe(atual, overlap) + "\n" + linha;
    } else {
      atual += atual ? "\n" + linha : linha;
    }
  }

  if (atual.trim()) chunks.push(atual.trim());
  return chunks.filter((c) => c.length > 0);
}

/**
  Cria o índice de funcionalidades caso ainda não exista.
  Evita que o primeiro POST falhe com um erro obscuro de índice inexistente.
 */
export async function garantirIndice(): Promise<void> {
  const bucket = getVectorBucket(VECTOR_BUCKET);

  const { data } = await bucket.getIndex(FUNC_INDEX);
  if (data) return;

  const { error } = await bucket.createIndex({
    indexName: FUNC_INDEX,
    dataType: "float32",
    dimension: 384,
    distanceMetric: "cosine"
  });

  // Corrida entre dois processos criando o mesmo índice não é problema
  if (error && !String(error.message).toLowerCase().includes("exist")) {
    throw new Error(`Não foi possível criar o índice '${FUNC_INDEX}': ${error.message}`);
  }
}

/**
  Remove os chunks de uma versão anterior do documento.
  Lê o totalChunks gravado no chunk 0 para saber quantas chaves apagar — necessário
  porque uma reescrita menor deixaria chunks órfãos da versão antiga na busca.
 */
async function removerChunksAntigos(index: any, base: string): Promise<number> {
  try {
    const { data } = await index.getVectors({
      keys: [`${base}-0`],
      returnMetadata: true
    });

    const total = data?.vectors?.[0]?.metadata?.totalChunks;
    if (typeof total !== "number" || total < 1) return 0;

    const keys = Array.from({ length: total }, (_, i) => `${base}-${i}`);
    await index.deleteVectors({ keys });
    return total;
  } catch {
    // Documento ainda não existe — nada a limpar
    return 0;
  }
}

/**
  Insere (ou sobrescreve) uma funcionalidade no banco vetorial.
  O conteúdo é fatiado em chunks; cada chunk vira um vetor carregando o projeto,
  o link do Notion e os repositórios nos metadados.
  @param doc - Funcionalidade a ser gravada
 */
export async function insertFuncionalidade(doc: FuncionalidadeDoc): Promise<ResultadoInsercao> {
  const base = { projeto: doc.projeto, titulo: doc.titulo };

  try {
    const chunks = chunkConteudo(doc.conteudo);
    if (chunks.length === 0) {
      return { ...base, ok: false, chunks: 0, keys: [], erro: "Conteúdo vazio." };
    }

    const index = getVectorIndex(VECTOR_BUCKET, FUNC_INDEX);
    const prefixo = baseKey(doc.projeto, doc.titulo);
    const tags = doc.tags ?? [];

    await removerChunksAntigos(index, prefixo);

    const vetores: any[] = [];
    for (let i = 0; i < chunks.length; i++) {
      // O cabeçalho injeta projeto e tags no vetor: sem ele, um chunk do meio do
      // texto perde a associação com a funcionalidade que está descrevendo.
      const textoIndexado = `${doc.titulo} — ${doc.projeto}\n${tags.join(", ")}\n\n${chunks[i]}`;

      const metadata: Record<string, any> = {
        tipo: "funcionalidade",
        titulo: doc.titulo,
        projeto: doc.projeto,
        tags,
        notionUrl: doc.notionUrl,
        chunkIndex: i,
        totalChunks: chunks.length,
        content: chunks[i]
      };
      if (doc.repoFront) metadata.repoFront = doc.repoFront;
      if (doc.repoBack) metadata.repoBack = doc.repoBack;

      vetores.push({
        key: `${prefixo}-${i}`,
        data: { float32: await generateEmbedding(textoIndexado) },
        metadata
      });
    }

    for (let i = 0; i < vetores.length; i += LOTE_MAXIMO) {
      const { error } = await index.putVectors({ vectors: vetores.slice(i, i + LOTE_MAXIMO) });
      if (error) {
        return { ...base, ok: false, chunks: chunks.length, keys: [], erro: error.message };
      }
    }

    return {
      ...base,
      ok: true,
      chunks: chunks.length,
      keys: vetores.map((v) => v.key)
    };
  } catch (err) {
    return {
      ...base,
      ok: false,
      chunks: 0,
      keys: [],
      erro: err instanceof Error ? err.message : String(err)
    };
  }
}

/**
  Busca funcionalidades semelhantes à pergunta e reagrupa os chunks por documento.
  @param query - Pergunta ou termo de busca
  @param maxDocs - Quantidade de funcionalidades distintas a retornar
  @param threshold - Similaridade mínima aceita
 */
export async function searchFuncionalidades(
  query: string,
  maxDocs: number = 3,
  threshold: number = 0.3
): Promise<FuncionalidadeMatch[]> {
  try {
    const embedding = await generateEmbedding(query);
    const index = getVectorIndex(VECTOR_BUCKET, FUNC_INDEX);

    // Busca mais chunks do que documentos porque vários podem vir do mesmo projeto
    const { data, error } = await index.queryVectors({
      queryVector: { float32: embedding },
      topK: Math.max(maxDocs * 4, 12),
      returnDistance: true,
      returnMetadata: true
    });

    if (error) {
      console.warn("⚠️  Aviso: falha ao consultar as funcionalidades:", error.message);
      return [];
    }
    if (!data?.vectors) return [];

    // Agrupa os chunks recuperados por documento (projeto + título)
    const porDoc = new Map<string, { match: FuncionalidadeMatch; trechos: Array<{ i: number; texto: string }> }>();

    for (const v of data.vectors) {
      const similarity = 1 - v.distance;
      if (similarity < threshold) continue;

      const m = v.metadata ?? {};
      const id = `${m.projeto}::${m.titulo}`;
      const existente = porDoc.get(id);

      if (existente) {
        existente.match.similarity = Math.max(existente.match.similarity, similarity);
        existente.trechos.push({ i: m.chunkIndex ?? 0, texto: m.content ?? "" });
        continue;
      }

      porDoc.set(id, {
        match: {
          titulo: m.titulo,
          projeto: m.projeto,
          tags: m.tags ?? [],
          notionUrl: m.notionUrl,
          repoFront: m.repoFront,
          repoBack: m.repoBack,
          conteudo: "",
          similarity
        },
        trechos: [{ i: m.chunkIndex ?? 0, texto: m.content ?? "" }]
      });
    }

    return Array.from(porDoc.values())
      .map(({ match, trechos }) => ({
        ...match,
        conteudo: trechos
          .sort((a, b) => a.i - b.i)
          .map((t) => t.texto)
          .join("\n\n[...]\n\n")
      }))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, maxDocs);
  } catch (err) {
    console.warn(
      "⚠️  Aviso: erro ao conectar ao banco vetorial:",
      err instanceof Error ? err.message : String(err)
    );
    return [];
  }
}

/**
  Lista todas as funcionalidades gravadas, agrupadas por documento.
 */
export async function listFuncionalidades(): Promise<
  Array<{ projeto: string; titulo: string; notionUrl: string; tags: string[]; chunks: number }>
> {
  const index = getVectorIndex(VECTOR_BUCKET, FUNC_INDEX);
  const docs = new Map<string, { projeto: string; titulo: string; notionUrl: string; tags: string[]; chunks: number }>();

  let nextToken: string | undefined;
  do {
    const { data, error } = await index.listVectors({
      maxResults: 500,
      returnMetadata: true,
      ...(nextToken ? { nextToken } : {})
    });

    if (error) throw new Error(error.message);
    if (!data?.vectors) break;

    for (const v of data.vectors) {
      const m = v.metadata ?? {};
      const id = `${m.projeto}::${m.titulo}`;
      const existente = docs.get(id);
      if (existente) {
        existente.chunks++;
      } else {
        docs.set(id, {
          projeto: m.projeto,
          titulo: m.titulo,
          notionUrl: m.notionUrl,
          tags: m.tags ?? [],
          chunks: 1
        });
      }
    }

    nextToken = data.nextToken;
  } while (nextToken);

  return Array.from(docs.values()).sort(
    (a, b) => a.projeto.localeCompare(b.projeto) || a.titulo.localeCompare(b.titulo)
  );
}

/**
  Remove todos os chunks de uma funcionalidade.
  @returns Quantidade de chunks apagados
 */
export async function deleteFuncionalidade(projeto: string, titulo: string): Promise<number> {
  const index = getVectorIndex(VECTOR_BUCKET, FUNC_INDEX);
  return removerChunksAntigos(index, baseKey(projeto, titulo));
}
