-- =====================================================================
-- Atualização: tabela de DESPESAS (controle de tudo que sai)
-- Como usar: Supabase → SQL Editor → New query → cole tudo → Run.
-- Pode rodar mais de uma vez sem problema.
-- (Também está incluída no schema.sql, para instalações novas.)
-- =====================================================================

create table if not exists public.despesas (
  id            text primary key,
  dados         jsonb not null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

-- Segurança: só usuários logados
revoke all on public.despesas from anon;
grant select, insert, update, delete on public.despesas to authenticated;
alter table public.despesas enable row level security;
drop policy if exists "equipe_logada" on public.despesas;

-- Se o 03-acessos.sql já foi rodado (existe eh_admin), despesas são SÓ do admin.
-- Nunca recriar a regra aberta "equipe_logada" nesse caso: ela liberaria
-- as despesas para a equipe.
do $$
begin
  if to_regprocedure('public.eh_admin()') is not null then
    drop policy if exists "admin_tudo" on public.despesas;
    create policy "admin_tudo" on public.despesas for all to authenticated
      using (public.eh_admin()) with check (public.eh_admin());
  else
    create policy "equipe_logada" on public.despesas
      for all to authenticated using (true) with check (true);
  end if;
end $$;

-- Tempo real
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'despesas'
  ) then
    alter publication supabase_realtime add table public.despesas;
  end if;
end $$;
