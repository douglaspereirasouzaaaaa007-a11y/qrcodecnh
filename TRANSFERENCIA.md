# Transferir o código

Este pacote contém o código-fonte e as configurações necessárias ao projeto.
Não contém o histórico Git, senhas, arquivo `.env`, banco de dados, documentos
dos usuários, sessões ou chaves de API.

1. Extraia o ZIP em uma pasta vazia e envie os arquivos para um novo repositório.
   Não copie a pasta `.git` do repositório antigo.
2. Instale o Bun e execute `bun install --frozen-lockfile`.
3. Configure `DATABASE_URL` e `SESSION_SECRET` no gerenciador de segredos da
   hospedagem. Não coloque valores secretos no código ou no repositório.
4. Para um banco PostgreSQL novo e vazio fora deste projeto, aplique
   `database/schema.sql`. Nunca substitua o banco existente sem um backup.
5. Execute `bun run dev` para desenvolvimento. Para produção:
   `bun run build && bun patch-cjs-helpers.mjs`, seguido de
   `bun .output/server/index.mjs`.
6. Restaure os documentos usando um backup ZIP baixado pelo painel do dono.
   O ZIP de código não substitui o backup dos dados.

No projeto atual no Replit, publique novamente para aplicar o código e as novas
tabelas de preparação de importação pelo fluxo de publicação. Não selecione a
opção de sobrescrever os dados de produção.

## Backup atualizado

- Formato ZIP v2, com dados divididos por registro, fotos e QR Codes em SVG.
- Exportação transmitida em partes; restauração processada fora da interface,
  com envios pequenos e uma confirmação final atômica.
- Compatível com ZIPs v1 exportados anteriormente (JSON antigo até 256 MB).
- Limites de proteção: ZIP de 2 GB, conteúdo expandido de 4 GB,
  25.000 registros, 12 MB por parte. Não há mais um teto total de 64 MB.
- IDs e códigos públicos são preservados; restauração não remove nem
  substitui registros existentes. Conflitos abortam a transação completa.
- Chaves de API e sessões não são exportadas. Gere novas chaves ao migrar.
- Para preservar links já impressos, mantenha o mesmo domínio no destino.

## Verificações

`bun run test:qr` verifica a codificação e leitura dos QR Codes.

`bun test tests/backup.test.mjs` utiliza exclusivamente um schema temporário
isolado no banco de desenvolvimento e o remove ao terminar. Nunca execute testes
com credenciais de produção.
