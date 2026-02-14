# CCE CLI

CLI interna da coordenação de CCE para garantir qualidade de código antes de push.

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

## 🔧 O que o `cce init` configura?

- ✅ **Jest** - Framework de testes
- ✅ **ESLint** - Linter para TypeScript
- ✅ **Coverage** - Configurado para mínimo de 70%
- ✅ **Scripts** - Adiciona `test`, `lint` e `lint:fix` ao package.json

## 📊 Quality Gate

O comando `cce check` valida:

1. **Lint** - Verifica padrões de código
2. **Build** - Compila o projeto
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
