# CCE CLI

CLI interna da coordenação de CCE para garantir qualidade de código antes de push, com recursos avançados de IA e RAG (*Retrieval-Augmented Generation*) integrados.

## 🚀 Instalação

### 1. Configure o GitHub Packages

Crie ou edite o arquivo `.npmrc` no seu diretório home:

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

---

## ⚙️ Configuração da IA e RAG

Para utilizar os recursos inteligentes da CLI (`ai:*` e `rag:*`), configure sua API Key do Gemini (ou OpenRouter) e o acesso à base vetorial do Supabase.

### 1. API Key da IA (Gemini / OpenRouter)

Você pode salvar a chave globalmente na CLI:

```bash
cce config set api-key SUA_CHAVE_GEMINI
```

Ou definir via variáveis de ambiente:

```bash
# Gemini API Key
export GEMINI_API_KEY="SUA_CHAVE_GEMINI"

# Ou OpenRouter (compatível com chaves no formato sk-or-...)
export OPENROUTER_API_KEY="SUA_CHAVE_OPENROUTER"
```

#### Configurar modelo (opcional)

Por padrão, a CLI utiliza `gemini-1.5-flash` (com suporte a fallback automático de cota). Para alterar:

```bash
cce config set model gemini-1.5-pro
# ou via variável de ambiente:
export GEMINI_MODEL=gemini-1.5-pro
```

### 2. Configuração do RAG (Base Vetorial Supabase)

Os comandos de RAG (`ai:ask`, `ai:analyze` e `rag:*`) utilizam o banco de dados vetorial no Supabase para consultar e gerenciar as diretrizes técnicas da CCE. Configure as variáveis no seu `.env` ou no ambiente:

```bash
export SUPABASE_URL="https://sua-instancia.supabase.co"
export SUPABASE_KEY="sua-chave-anon-ou-service-role"
```

> Configurações salvas via `cce config set` são persistidas em `~/.cce/config.json`.

---

## 📋 Comandos

### 🛠️ Inicialização & Qualidade

#### `cce init`

Inicializa o projeto com as configurações padrão da CCE (Jest, ESLint, CI/CD, etc.).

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

#### `cce doctor`

Verifica se o ambiente de desenvolvimento (Node, npm/yarn/pnpm, Git, TypeScript, Jest, etc.) está pronto para uso.

```bash
cce doctor
```

#### `cce check`

Executa o Quality Gate completo: lint, build, testes unitários e validação de cobertura.

```bash
cce check
```

#### `cce enforce`

Executa as regras obrigatórias para o CI (verificação de cobertura mínima de 70% e garantia de testes em novos arquivos `.ts`).

```bash
cce enforce
```

#### `cce pre-commit`

Configura o [Husky](https://typicode.github.io/husky/) no repositório para rodar `cce check` automaticamente antes de cada commit.

```bash
cce pre-commit
```

Após a execução, todo `git commit` passará pelo Quality Gate. Se falhar, o commit é bloqueado.

#### `cce report`

Gera um relatório de saúde do projeto no terminal.

```bash
cce report
```

**Exibe:**
- 📊 Coverage com barras visuais por métrica (lines, branches, functions, statements)
- 📁 Arquivos sem teste correspondente (`.test.ts` ou `.spec.ts`)
- 🔍 Quantidade de erros e warnings do ESLint

#### `cce upgrade`

Verifica e atualiza a CCE CLI para a versão mais recente publicada no GitHub Packages.

```bash
cce upgrade
```

---

### 🤖 Inteligência Artificial & Code Review

#### `cce ai:review`

Executa code review automático com IA nas alterações atuais do repositório (`git diff`).

```bash
cce ai:review           # Gera relatório Markdown em .cce/reviews/*.md e abre no VS Code
cce ai:review --terminal # Exibe o resultado do review diretamente no terminal
```

**Analisa:**
- Problemas de arquitetura e design patterns
- Code smells e complexidade
- Possíveis bugs e race conditions
- Violações de SOLID / Clean Code
- Performance e segurança

#### `cce ai:test`

Gera testes unitários automaticamente para os arquivos TypeScript alterados.

```bash
cce ai:test        # Gera testes para os arquivos alterados (git diff)
cce ai:test --run  # Gera e executa os testes criados via npm test
```

**Características:**
- Detecta automaticamente o padrão `.spec.ts` (NestJS) ou `.test.ts`
- Lê o schema do Prisma para gerar mocks precisos
- Utiliza arquivos de teste existentes como referência de estilo
- Inclui contexto de DTOs e interfaces importadas

#### `cce ai:analyze` *(Alias: `cce analyze`)*

Executa análise via IA em um arquivo específico, confrontando o código contra as diretrizes técnicas e padrões RAG da CCE.

```bash
cce ai:analyze src/services/user.service.ts
cce ai:analyze --terminal src/services/user.service.ts # Exibe resultado no terminal
cce ai:analyze                                        # Abre um navegador interativo de arquivos no terminal
```

#### `cce ai:ask <pergunta>`

Consulta a base de conhecimento RAG da CCE com IA generativa para responder dúvidas técnicas e arquiteturais.

```bash
cce ai:ask "Como funciona a autenticação e o padrão de DTOs no backend?"
```

---

### 📚 RAG & Base de Conhecimento (Diretrizes CCE)

#### `cce rag:add`

Adiciona uma nova diretriz técnica ou boa prática à base vetorial RAG da CCE através de um assistente interativo no terminal.

```bash
cce rag:add
```

**Fluxo:**
1. Solicita o título da diretriz
2. Define a criticidade (1 - Informacional, 2 - Atenção, 3 - Crítico/Bloqueante)
3. Abre o editor de texto temporário para escrever a diretriz em Markdown
4. Gera embeddings (`all-MiniLM-L6-v2`) e salva o vetor no Supabase Vector Bucket

#### `cce rag:search` *(Alias: `cce rag:edit`)*

Pesquisa semântica, leitura e edição de diretrizes existentes na base RAG da CCE.

```bash
cce rag:search
```

**Fluxo:**
1. Pesquisa semântica por assunto ou palavra-chave
2. Exibe lista de resultados ordenados por relevância
3. Permite selecionar e visualizar o conteúdo Markdown completo
4. Oferece opção de editar título, nível de criticidade e texto diretamente no editor

#### `cce rag:remove` *(Alias: `cce rag:rm`)*

Busca e remove uma diretriz da base vetorial RAG com confirmação de segurança.

```bash
cce rag:remove
```

---

### ⚙️ Configurações da CLI

#### `cce config`

Gerencia as configurações da CLI.

```bash
cce config set api-key SUA_CHAVE   # Define a API Key do Gemini/OpenRouter
cce config set model gemini-1.5-pro # Define o modelo de IA
cce config get api-key             # Exibe a API Key salva
cce config get model               # Exibe o modelo configurado
```

---

## 🔧 O que o `cce init` configura?

- ✅ **Jest** - Framework de testes (customizado por preset)
- ✅ **ESLint v9+** - Linter com flat config para TypeScript
- ✅ **Coverage** - Configurado para mínimo de 70%
- ✅ **Scripts** - Adiciona `test`, `lint`, `lint:fix` e `build` ao `package.json`
- ✅ **CI/CD** - Gera `.github/workflows/ci.yml` com Quality Gate automatizado

---

## 📊 Quality Gate

O comando `cce check` valida:

1. **Lint** - Verifica e corrige padrões de código automaticamente
2. **Build** - Compila o projeto TypeScript
3. **Testes** - Executa todos os testes unitários
4. **Coverage** - Garante o mínimo de 70% de cobertura

O comando `cce enforce` adiciona regras estritas de CI:

1. **Coverage** - Valida que a cobertura total está acima de 70%
2. **Testes obrigatórios** - Todo arquivo `.ts` criado/alterado em `src/` precisa de um teste correspondente (ignora DTOs, modules, entities, interfaces, layouts, etc.)

---

## 🔄 CI/CD com GitHub Actions

O `cce init` gera automaticamente um workflow em `.github/workflows/ci.yml` que:

1. Instala a `@cce-fluxo/cli` via GitHub Packages
2. Roda `cce check` (lint → build → test → coverage)
3. Roda `cce enforce` (coverage + verificação de testes)

> **⚠️ Importante:** Configure o secret `GH_PACKAGES_TOKEN` nas Settings → Secrets do repositório no GitHub para o CI conseguir instalar a CLI.

---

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

---

## 📝 Licença

ISC
