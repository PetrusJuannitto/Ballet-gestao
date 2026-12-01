# Gestão — Ballet Gabriella Bomfim

Sistema web (mobile first) para a gestão da escola de ballet: **alunas, turmas, chamada, mensalidades, despesas e contratos**, com dados online e atualização em tempo real entre aparelhos.

## Funcionalidades
- **Início:** resumo financeiro do mês, pagamentos atrasados, aulas do dia e aniversariantes.
- **Alunas:** cadastro completo (responsável, saúde, autorização de imagem), busca, filtro por turma, ficha com frequência e histórico.
- **Turmas:** dias, horários e valor; **lista de chamada** por data.
- **Mensalidades:** geração automática a cada mês, baixa de pagamento (Pix, dinheiro…), cobranças avulsas (figurino, festival), **lembrete pronto pelo WhatsApp**.
- **Despesas:** controle de tudo que sai, por categoria (aluguel, contas, figurinos, professoras…), com **despesas fixas** lançadas sozinhas todo mês e o **resultado do mês** (entrou − saiu).
- **Contratos:** contrato de matrícula preenchido automaticamente, para imprimir ou salvar em PDF.
- **Login** com e-mail e senha, e **tempo real**: o que um usuário altera aparece na hora para o outro.
- **Acessos da equipe** (botão no Início, só para admin): cria logins limitados que cadastram/editam alunas, fazem chamada, dão baixa em cobranças, cobram as em aberto pelo WhatsApp e lançam cobranças de evento, sem ver totais, mensalidades, despesas, contratos ou configurações. O bloqueio vale também no banco (RLS).

## Tecnologias
- HTML, CSS e JavaScript puro (sem framework)
- [Supabase](https://supabase.com): banco Postgres, autenticação, Row Level Security e Realtime

## Arquitetura
```
ballet-gestao/
├── index.html              # Estrutura (barra superior, menu lateral, conteúdo)
├── css/style.css           # Estilos, organizados por seção
├── js/
│   ├── config.js           # URL e chave pública do Supabase
│   ├── utils.js            # Datas, dinheiro, textos
│   ├── storage.js          # Camada de dados (Supabase + cache + tempo real)
│   ├── finance.js          # Regras de negócio das mensalidades
│   ├── ui.js               # Componentes: janela, campos, avisos
│   ├── app.js              # Login, carga inicial e navegação (#/tela)
│   └── views/              # Uma tela por arquivo
│       ├── inicio.js  alunas.js  turmas.js
│       ├── mensalidades.js  despesas.js  contratos.js
│       ├── pagamentos.js   # Tela da equipe: baixa e cobrança de evento
│       ├── acessos.js      # Admin: criar/remover acessos da equipe
│       └── config.js  login.js
└── supabase/
    ├── schema.sql          # Tabelas, segurança (RLS) e tempo real (instalação nova)
    ├── 02-despesas.sql     # Atualização: tabela de despesas (para quem já tinha o banco)
    ├── 03-acessos.sql      # Atualização: perfis admin × equipe e regras por perfil
    ├── 04-config-publica.sql # Atualização: nome/telefone/Pix da escola para a equipe (mensagem de cobrança)
    └── functions/acesso/   # Função no servidor que cria/remove logins (usa a chave secreta lá, nunca no site)
```
As telas não sabem nada do banco: só usam `App.db.all/get/insert/update/remove`. Para trocar de banco, muda-se apenas o `storage.js`.

## Como configurar (uma vez)
1. Crie uma conta e um projeto em [supabase.com](https://supabase.com) (região **South America (São Paulo)**).
2. Em **SQL Editor**, cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. Em **Authentication → Sign In / Providers**, desative **Allow new users to sign up**.
4. Em **Authentication → Users → Add user**, crie um usuário para cada pessoa (marque **Auto Confirm User**).
5. Em **Project Settings → API**, copie a **Project URL** e a chave **anon / publishable** para o `js/config.js`.
   ⚠️ Nunca use a chave `service_role` / `secret` no código.
6. No **SQL Editor**, rode `supabase/03-acessos.sql` e depois `supabase/04-config-publica.sql` (na primeira vez, os usuários existentes viram **admin**).
7. Instale a função de acessos: `npx supabase login` e depois
   `npx supabase functions deploy acesso --project-ref <id-do-projeto>`.
   Depois disso, novos acessos de equipe são criados pelo próprio app (Início → 👥 Acessos da equipe).

## Como rodar
- Localmente: abra a pasta no VS Code e use a extensão **Live Server**.
- Online: publique com o **GitHub Pages** e acesse pelo celular (dá para "Adicionar à tela inicial").

## Privacidade
O sistema guarda dados pessoais de menores (LGPD). Por isso:
- O acesso exige login, e o cadastro público fica desativado.
- As regras de segurança (RLS) bloqueiam qualquer acesso sem login.
- Compartilhe a senha só com quem trabalha na escola.

---
Desenvolvido por [Petrus Juannitto](https://github.com/PetrusJuannitto).
