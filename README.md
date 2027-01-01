# Chácara Girassol

Site público em `/` e administração em `/admin`. Node.js 24 com SQLite integrado, sem instalação de dependências.

## Executar localmente

No Bash, use uma senha exclusiva de pelo menos 12 caracteres.

```bash
read -rs -p "Senha do proprietário " ADMIN_PASSWORD
export ADMIN_PASSWORD
npm start
```

Abra http://localhost:3000 e http://localhost:3000/admin. Rode `npm test` para verificar conflitos e privacidade em banco temporário.

## Operação

- Cadastre primeiro os bloqueios e as reservas antigas na Agenda. O calendário começa vazio. Cada período inclui o primeiro e o último dia, para a chácara inteira. Para uma única data, toque só nela.
- O visitante registra o pedido e pode continuar pelo WhatsApp. O link abre uma mensagem para envio manual. Acompanhe os pedidos pelo painel, sem notificações automáticas.
- Em Pedidos, confirme para ocupar as datas. Ao sair de Confirmado, o período volta a ficar livre. Liberar na Agenda só remove bloqueios manuais.
- Em Editar site, altere dados e preços em reais, adicione fotos, revise legendas e publique. Remover da galeria não elimina o arquivo físico. O arquivo site.json inicializa somente o primeiro banco.
- A área de hóspede e os logins sociais do site anterior não estão integrados.

## Hospedar

Uma instância Node 24 com volume persistente em DATA_DIR (padrão data), HTTPS e NODE_ENV=production. Configure ADMIN_PASSWORD como segredo no servidor. Reiniciar encerra sessões. O proxy deve preservar Host. A porta usa PORT ou 3000. Não use hospedagem estática ou armazenamento efêmero. Faça backup consistente do SQLite e das fotos, com acesso restrito. O limite de tentativas por IP considera o endereço da conexão, compartilhado atrás de proxy. Configure limites na borda antes de abrir ao público. Revise a disponibilidade, os dados comerciais e o aviso de privacidade com o proprietário.

## Demonstração na Vercel

Use Node 24, instalação com npm ci, saída public, armazenamento Vercel Blob privado com BLOB_READ_WRITE_TOKEN e ADMIN_PASSWORD no ambiente de produção. Na Vercel o padrão é demonstração, sem links comerciais e com dados de contato fictícios. O painel e as fotos persistem no Blob. A função abre uma cópia temporária do SQLite por requisição e verifica o ETag antes de salvar para evitar sobrescrever mudanças concorrentes. Esse modelo serve para testes de baixo volume. Não compartilhe o token com prévias de código não confiável.

Para operação comercial use plano compatível, revise a agenda e o armazenamento e só então habilite GIRASSOL_LIVE=true. Esse modo usa um prefixo de dados separado e começa sem reservas. O modo local continua usando disco e requer npm ci antes de iniciar.
