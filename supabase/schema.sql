-- =====================================================================
-- Gestão Ballet Gabriella Bomfim — estrutura do banco (Supabase/Postgres)
-- Como usar: Supabase → SQL Editor → New query → cole tudo → Run.
-- Pode rodar mais de uma vez sem problema.
-- =====================================================================

-- Cada tabela guarda o registro inteiro em "dados" (JSON),
-- no mesmo formato usado pelo app (ver js/storage.js).

create table if not exists public.turmas (
  id            text primary key,
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.alunas (
  id            text primary key,
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.pagamentos (
  id            text primary key,
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.presencas (
  id            text primary key,
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.despesas (
  id            text primary key,
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table if not exists public.contratos (
  id            text primary key,
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Dados da escola (uma única linha, id = 'escola')
create table if not exists public.config (
  id            text primary key,
  dados         jsonb not null,
  atualizado_em timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Segurança (RLS): só usuários logados acessam.
-- Os usuários são criados manualmente no painel (cadastro público desligado).
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['turmas','alunas','pagamentos','presencas','contratos','despesas','config'] loop
    -- Acesso pela API só para usuários logados (visitantes anônimos: nada)
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "equipe_logada" on public.%I', t);
    -- Se o 03-acessos.sql já foi rodado (existe eh_admin), as regras por perfil
    -- dele valem e NÃO se recria a regra aberta (ela liberaria tudo para a equipe).
    if to_regprocedure('public.eh_admin()') is null then
      execute format(
        'create policy "equipe_logada" on public.%I for all to authenticated using (true) with check (true)', t);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- Tempo real: avisa os aparelhos conectados quando algo muda.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['turmas','alunas','pagamentos','presencas','contratos','despesas','config'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
