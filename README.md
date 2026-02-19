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

Para usar os comandos de IA (`ai:review` e `ai:test`), configure sua API Key do Gemini:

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
