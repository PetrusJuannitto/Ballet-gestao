-- =====================================================================
-- Atualização: ACESSOS (admin × equipe)
-- Como usar: Supabase → SQL Editor → New query → cole tudo → Run.
-- Pode rodar mais de uma vez sem problema.
--
-- admin  → vê e faz tudo (como antes).
-- equipe → cadastra/edita alunas, faz chamada, dá baixa em cobranças
--          e lança cobranças de evento. NÃO vê despesas, contratos nem
--          configurações; não cria/edita turmas; não exclui nada.
--
-- Na PRIMEIRA vez que roda, todos os usuários que já existem viram admin.
-- Usuário sem linha em "perfis" é tratado como equipe (o mais seguro).
-- Instalação nova: rode o schema.sql, crie o primeiro usuário no painel
-- e só então rode este arquivo.
-- =====================================================================

create table if not exists public.perfis (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  nome      text not null default '',
  email     text not null default '',
  papel     text not null default 'equipe' check (papel in ('admin', 'equipe')),
  criado_em timestamptz not null default now()
);

-- Primeira execução: quem já usa o sistema vira admin
insert into public.perfis (user_id, email, papel)
select id, coalesce(email, ''), 'admin' from auth.users
where not exists (select 1 from public.perfis)
on conflict (user_id) do nothing;

-- O usuário logado é admin?
create or replace function public.eh_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.perfis where user_id = auth.uid() and papel = 'admin');
$$;
revoke all on function public.eh_admin() from public, anon;
grant execute on function public.eh_admin() to authenticated;

-- Perfis: cada um lê o seu; admin lê todos. Ninguém altera pela API
-- (criar/remover acesso é feito pela função "acesso", no servidor).
revoke all on public.perfis from anon;
revoke insert, update, delete on public.perfis from authenticated;
grant select on public.perfis to authenticated;
-- A função "acesso" usa o papel service_role: precisa ler e gravar perfis
-- (em projetos novos o Supabase não dá essa permissão automaticamente).
grant select, insert, update, delete on public.perfis to service_role;
alter table public.perfis enable row level security;
drop policy if exists "perfis_leitura" on public.perfis;
create policy "perfis_leitura" on public.perfis for select to authenticated
  using (user_id = auth.uid() or public.eh_admin());

-- ---------------------------------------------------------------------
-- Regras por tabela (substituem a antiga "equipe_logada")
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['turmas','alunas','pagamentos','presencas','contratos','despesas','config'] loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "equipe_logada" on public.%I', t);
    execute format('drop policy if exists "admin_tudo" on public.%I', t);
    execute format('drop policy if exists "equipe_ler" on public.%I', t);
    execute format('drop policy if exists "equipe_criar" on public.%I', t);
    execute format('drop policy if exists "equipe_editar" on public.%I', t);

    -- Admin: tudo
    execute format(
      'create policy "admin_tudo" on public.%I for all to authenticated
         using (public.eh_admin()) with check (public.eh_admin())', t);
  end loop;

  -- Equipe: ler turmas (para escolher a turma e fazer chamada)
  create policy "equipe_ler" on public.turmas for select to authenticated using (true);

  -- Equipe: ler, criar e editar alunas, cobranças e chamadas (sem excluir)
  foreach t in array array['alunas','pagamentos','presencas'] loop
    execute format('create policy "equipe_ler" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "equipe_criar" on public.%I for insert to authenticated with check (true)', t);
    execute format('create policy "equipe_editar" on public.%I for update to authenticated using (true) with check (true)', t);
  end loop;

  -- contratos, despesas e config: só admin (nenhuma regra para equipe)
end $$;
