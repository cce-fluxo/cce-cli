# CCE CLI

CLI interna da coordenação de CCE para garantir qualidade de código antes de push, com recursos de IA integrados.

## 🚀 Instalação

### 1. Configure o GitHub Packages

Crie ou edite o arquivo `.npmrc` na sua home:

**Windows:**
```
C:\Users\SeuUsuario\.npmrc
```

**Mac/Linux:**
```
~/.npmrc
```

Adicione o seguinte conteúdo:

```properties
@cce-fluxo:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=SEU_TOKEN_AQUI
```

### 2. Gere um token do GitHub

1. Acesse: [GitHub Settings → Developer settings → Personal access tokens](https://github.com/settings/tokens)
2. Clique em **Generate new token (classic)**
3. Marque a permissão: `read:packages`
4. Copie o token gerado
5. Substitua `SEU_TOKEN_AQUI` no arquivo `.npmrc`

### 3. Instale a CLI globalmente

```bash
npm install -g @cce-fluxo/cli
```

### 4. Verifique a instalação

```bash
cce --version
```

## ⚙️ Configuração da IA

Para usar os comandos de IA (`ai:review`, `ai:test` e `funcionalidade`), configure sua API Key do Gemini:

```bash
cce config set api-key SUA_CHAVE_GEMINI
```

Ou via variável de ambiente:

```bash
# Windows PowerShell
$env:GEMINI_API_KEY="SUA_CHAVE_GEMINI"

# Linux/Mac
export GEMINI_API_KEY=SUA_CHAVE_GEMINI
```

### Configurar modelo (opcional)

Por padrão, usa `gemini-2.0-flash-exp`. Para mudar:

```bash
cce config set model gemini-1.5-pro
```

## 📋 Comandos

### `cce init`

Inicializa o projeto com as configurações padrão da CCE (Jest, ESLint, CI, etc.).

```bash
cce init                  # Configuração genérica
cce init --preset nest    # NestJS + Prisma
cce init --preset next    # Next.js
cce init --preset expo    # Expo (React Native)
```

**Presets disponíveis:**

| Preset | Build | Testes | Jest Env | Extras |
|--------|-------|--------|----------|--------|
| *(genérico)* | `tsc` | `.test.ts` | `node` | — |
| `nest` | `nest build` | `.spec.ts` | `node` | `prisma generate` no CI |
| `next` | `next build` | `.test.tsx` | `jsdom` | `@testing-library/react` |
| `expo` | `expo export` | `.test.tsx` | `jsdom` | `@testing-library/react-native`, `jest-expo` |

### `cce doctor`

Verifica se o ambiente de desenvolvimento está configurado corretamente.

```bash
cce doctor
```

### `cce check`

Executa o Quality Gate completo: lint, build, testes e coverage.

```bash
cce check
```

### `cce pre-commit`

Configura [Husky](https://typicode.github.io/husky/) para rodar `cce check` automaticamente antes de cada commit.

```bash
cce pre-commit
```

Após rodar, todo `git commit` passará pelo Quality Gate automaticamente. Se falhar, o commit é bloqueado.

### `cce report`

Gera um relatório de saúde do projeto no terminal.

```bash
cce report
```

**Exibe:**
- 📊 Coverage com barras visuais por métrica (lines, branches, functions, statements)
- 📁 Arquivos sem teste correspondente (`.test.ts` ou `.spec.ts`)
- 🔍 Quantidade de erros e warnings do ESLint

### `cce upgrade`

Atualiza a CCE CLI para a versão mais recente.

```bash
cce upgrade
```

### `cce ai:review`

Executa code review automático com IA nos arquivos alterados (git diff).

```bash
cce ai:review           # Gera relatório em .cce/reviews/*.md e abre no VS Code
cce ai:review --terminal # Exibe resultado no terminal
```

**Analisa:**
- Problemas de arquitetura e design patterns
- Code smells e complexidade
- Possíveis bugs e race conditions
- Violações de SOLID/Clean Code
- Performance e segurança

### `cce ai:test`

Gera testes automaticamente para arquivos TypeScript alterados.

```bash
cce ai:test        # Gera testes para arquivos do git diff
cce ai:test --run  # Gera e executa os testes
```

**Características:**
- Detecta automaticamente padrão `.spec.ts` (NestJS) ou `.test.ts`
- Lê o schema Prisma para gerar mocks corretos
- Usa arquivos de teste existentes como referência de estilo
- Inclui contexto de DTOs e interfaces importadas

### `cce funcionalidade`

Pergunta como uma funcionalidade já foi implementada em projetos anteriores da CCE. Retorna **o projeto**, **um resumo de como foi feito** e **o link da documentação no Notion**.

```bash
cce funcionalidade "como fazer pagamento online com pagbank?"
cce func "como ler qr code no app?"          # alias curto
cce funcionalidade "..." --json               # saída estruturada
```

**Saída:**

```
PROJETO  Dev Makers
O QUE    API da PagSeguro

COMO FOI FEITO
──────────────────────────────────────────
  (resumo gerado pela IA a partir da doc)
──────────────────────────────────────────

DOCUMENTAÇÃO
  1. API da PagSeguro 62%
     Dev Makers
     https://www.notion.so/...
```

**Como funciona:** a pergunta vira um embedding, a busca vetorial traz os 4 documentos mais próximos e o Gemini **relê todos** e escolhe qual responde de fato — a ordem da similaridade sozinha erra com frequência.

> Se nenhum documento responder à pergunta, a CLI diz explicitamente que **não há documentação** e mostra o que chegou perto. Ela nunca responde por conhecimento próprio do modelo: só afirma o que a CCE documentou.

### `cce func:add`

Adiciona uma funcionalidade de projeto antigo à base vetorial. Tem dois modos.

**Interativo** (para uso humano):

```bash
cce func:add
```

Pergunta projeto, título, link do Notion, tags (texto livre, separadas por vírgula) e abre um editor para colar o conteúdo em Markdown.

**Via arquivo** (para uso por agente ou script):

```bash
cce func:add --from-json funcionalidades.json
cce func:add --from-json funcionalidades.json --dry-run   # valida, não grava
cce func:add --from-json funcionalidades.json --json      # saída em JSON
```

O arquivo aceita **um objeto ou um array**:

```json
[
  {
    "titulo": "API da PagSeguro",
    "projeto": "Dev Makers",
    "notionUrl": "https://www.notion.so/...",
    "tags": ["Pagamento online"],
    "repoFront": "https://github.com/...",
    "repoBack": "https://github.com/...",
    "conteudo": "# Markdown da seção inteira..."
  }
]
```

| Campo | Obrigatório | Observação |
|---|---|---|
| `titulo` | ✅ | |
| `projeto` | ✅ | |
| `notionUrl` | ✅ | Precisa ser `http(s)` — é o link devolvido na consulta |
| `conteudo` | ✅ | Markdown, mínimo de 20 caracteres |
| `tags` | — | Texto livre. Tags fora do vocabulário do Notion geram **aviso**, nunca erro |
| `repoFront` / `repoBack` | — | |

**Detalhes importantes:**

- **Arquivo em vez de argumento** porque o conteúdo é Markdown com aspas, crases e quebras de linha — inviável passar pela linha de comando.
- **Chunking automático:** o conteúdo é fatiado em ~900 caracteres com 150 de sobreposição, quebrando em limites de linha. O modelo de embedding corta em ~256 tokens, então documentos longos sem chunking entrariam quase vazios no vetor.
- **Idempotente:** a chave é determinística (`func-<projeto>-<titulo>-<n>`). Re-postar a mesma funcionalidade **sobrescreve** em vez de duplicar, e chunks órfãos da versão anterior são apagados se o conteúdo encolher.
- Sai com código ≠ 0 em qualquer falha.

### `cce func:list`

Lista o que já foi gravado, agrupado por projeto.

```bash
cce func:list
cce func:list --json    # para auditoria antes de re-postar
```

### `cce func:remove`

Remove uma funcionalidade da base. Interativo: lista o que existe, você seleciona e confirma.

```bash
cce func:remove
cce func:rm       # alias
```

## 🧩 Ingestão a partir do Notion

A CLI **não fala com o Notion**. Quem lê as páginas é um agente (Claude Code com o MCP do Notion), que monta o JSON e chama `cce func:add --from-json`. Por isso o comando POST tem modo não-interativo e saída em `--json`: sem isso o agente travaria no prompt.

O fluxo é:

1. O agente abre o database **Projetos** → *Funcionalidades de projetos antigos* no Notion.
2. Quebra o corpo da página por seção, uma funcionalidade por bloco.
3. Monta o JSON com `titulo`, `projeto`, `notionUrl`, `tags`, repositórios e o Markdown.
4. Roda `cce func:add --from-json arquivo.json --json` e confere o resultado.

> **Índice separado:** as funcionalidades vivem no índice `funcionalidades`, não no `ragacceurance` das diretrizes. Misturar faria um tutorial de PagSeguro aparecer como "diretriz da CCE" dentro do prompt do `cce ai:analyze`. O bucket é o mesmo (`ragpadronizacao`) — toda busca é feita no escopo do índice, então não há vazamento entre os dois acervos.

> **⚠️ Credenciais:** os comandos de funcionalidade precisam de `SUPABASE_URL` e `SUPABASE_KEY` no `.env`. Rodando fora da pasta do projeto sem essas variáveis, a busca retorna vazio em vez de erro — se `cce func:list` disser que a base está vazia, verifique o `.env` antes de suspeitar da base.

### `cce config`

Gerencia configurações da CLI.

```bash
cce config set api-key SUA_CHAVE  # Define API Key do Gemini
cce config set model gemini-1.5-pro  # Define modelo
cce config get api-key            # Exibe valor configurado
```

## 🔧 O que o `cce init` configura?

- ✅ **Jest** - Framework de testes (customizado por preset)
- ✅ **ESLint v9+** - Linter com flat config para TypeScript
- ✅ **Coverage** - Configurado para mínimo de 70%
- ✅ **Scripts** - Adiciona `test`, `lint`, `lint:fix` e `build` ao package.json
- ✅ **CI/CD** - Gera `.github/workflows/ci.yml` com Quality Gate automatizado

## 📊 Quality Gate

O comando `cce check` valida:

1. **Lint** - Verifica e corrige padrões de código automaticamente
2. **Build** - Compila o projeto TypeScript
3. **Testes** - Executa todos os testes
4. **Coverage** - Garante mínimo de 70% de cobertura

O comando `cce enforce` adiciona regras de CI:

1. **Coverage** - Verifica se está acima de 70%
2. **Testes obrigatórios** - Todo arquivo `.ts` alterado em `src/` precisa de teste correspondente (ignora DTOs, modules, entities, etc.)

## 🔄 CI/CD com GitHub Actions

O `cce init` gera automaticamente um workflow em `.github/workflows/ci.yml` que:

1. Instala a `@cce-fluxo/cli` via GitHub Packages
2. Roda `cce check` (lint → build → test → coverage)
3. Roda `cce enforce` (coverage + verifica testes)

> **⚠️ Importante:** Configure o secret `GH_PACKAGES_TOKEN` nas Settings → Secrets do repositório no GitHub para o CI conseguir instalar a CLI.

## 🛠️ Desenvolvimento

### Clonar o repositório

```bash
git clone https://github.com/cce-fluxo/cce-cli.git
cd cce-cli
npm install
```

### Build local

```bash
npm run build
```

### Testar localmente

```bash
npm run testbuild
cce doctor
```

### Publicar nova versão

```bash
npm version patch  # ou minor, ou major
npm run build
npm publish
```

## 📝 Licença

ISC
