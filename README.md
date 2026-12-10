# Portal de Notas IBADI (Edição 2026)

Portal mobile-first para divulgação segura das notas e pareceres do **Seminário Teológico IBADI** (*Bibliologia* e *Livros Históricos do Antigo Testamento*), pronto para publicação gratuita no **GitHub Pages**.

## Principais Recursos

- **Design estilo aplicativo mobile:** cabeçalho geométrico com ondas SVG fluidas em 60 FPS, cartões em estilo bento com barras visuais por critério, orbe líquido proporcional à nota e barra de navegação flutuante inferior.
- **Privacidade real em site estático:** o arquivo público `data/vault.js` armazena os boletins criptografados individualmente (`PBKDF2` + `HMAC-SHA256` + `AES-GCM 256`). Nenhum nome, nota, parecer ou PIN aparece em texto claro no código público, e o antigo "Modo Professor" foi removido do site dos alunos.
- **Cartão Oficial em JPG para WhatsApp:** geração em alta definição (`1080px`) via Canvas HTML5 com prévia em modal, botão de download, botão nativo de compartilhamento (`navigator.share`) e instrução para salvar direto na Galeria no navegador interno do WhatsApp.
- **Áudio ambiente suave + efeitos táteis:** trilha contemplativa sintetizada em tempo real via Web Audio API (sem arquivos MP3 externos) com controles independentes de **Música** e **Efeitos Sonoros** e pausa automática ao minimizar a aba.

---

## Estrutura do Projeto

- `index.html`, `css/styles.css`, `js/` — Interface e lógica pública do portal.
- `data/vault.js` — Cofre criptografado gerado automaticamente (vai para o GitHub Pages).
- `tools/build-vault.mjs` — Script Node.js (sem dependências externas) que gera `data/vault.js` e o painel local do professor.
- `private/students-source.json` *(ignorado pelo Git)* — Fonte única dos alunos, PINs e notas.
- `private/painel-professor.html` *(ignorado pelo Git)* — Painel local para o professor consultar e copiar os PINs para o WhatsApp.
- `backend/google-apps-script.gs` — Template opcional caso queira migrar no futuro para Google Planilhas.

---

## Como Rodar Localmente

> **Importante:** A Web Crypto API exige contexto seguro (`http://localhost` ou `https://`). Não abra o `index.html` dando duplo clique (`file://`).

Na pasta do projeto, execute um servidor local simples:

```bash
python -m http.server 8090
```

Depois acesse no navegador: `http://localhost:8090`

---

## Como Atualizar Notas ou Adicionar Alunos

1. Edite o arquivo `private/students-source.json`.
2. Gere novamente o cofre criptografado e o painel do professor:

```bash
node tools/build-vault.mjs
```

3. Abra `private/painel-professor.html` no seu computador caso precise copiar os PINs atualizados para enviar aos alunos no WhatsApp.
4. Faça o `git push` para o GitHub (a pasta `private/` já está bloqueada no `.gitignore` e nunca será enviada).

---

## Como Publicar no GitHub Pages

1. Crie um repositório no GitHub e envie os arquivos do projeto (`private/` ficará apenas no seu computador).
2. No GitHub, acesse **Settings → Pages**.
3. Em **Build and deployment**, selecione **Deploy from a branch**, escolha a branch `main` e a pasta `/ (root)`, e clique em **Save**.
4. Em poucos minutos o link HTTPS oficial ficará disponível para enviar aos alunos no WhatsApp.
