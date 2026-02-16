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

### `cce doctor`

Verifica se o ambiente de desenvolvimento está configurado corretamente.

```bash
cce doctor
```

### `cce init`

Inicializa o projeto com as configurações padrão da CCE (Jest, ESLint, etc.).

```bash
cce init
```

### `cce check`

Executa o Quality Gate completo: lint, build, testes e coverage.

```bash
cce check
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

- ✅ **Jest** - Framework de testes (suporta `.test.ts` e `.spec.ts`)
- ✅ **ESLint v9+** - Linter com flat config para TypeScript
- ✅ **Coverage** - Configurado para mínimo de 70%
- ✅ **Scripts** - Adiciona `test`, `lint` e `lint:fix` ao package.json

## 📊 Quality Gate

O comando `cce check` valida:

1. **Lint** - Verifica e corrige padrões de código automaticamente
2. **Build** - Compila o projeto TypeScript
3. **Testes** - Executa todos os testes
4. **Coverage** - Garante mínimo de 70% de cobertura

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
