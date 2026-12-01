-- =====================================================================
-- Atualização: dados de CONTATO da escola para a equipe
-- Como usar: Supabase → SQL Editor → New query → cole tudo → Run.
-- Pode rodar mais de uma vez sem problema.
--
-- A equipe não lê a tabela "config" (lá ficam as despesas fixas).
-- Esta função devolve SÓ o necessário para a mensagem de cobrança
-- no WhatsApp: nome, responsável, telefone, Pix, endereço e cidade.
-- =====================================================================

create or replace function public.config_publica()
returns jsonb
language sql stable security definer
set search_path = public
as $$
  select coalesce((
    select jsonb_strip_nulls(jsonb_build_object(
      'nome',        dados->'nome',
      'responsavel', dados->'responsavel',
      'telefone',    dados->'telefone',
      'pix',         dados->'pix',
      'endereco',    dados->'endereco',
      'cidade',      dados->'cidade'))
    from public.config where id = 'escola'
  ), '{}'::jsonb);
$$;

-- Só usuários logados (visitante sem login: nada)
revoke all on function public.config_publica() from public, anon;
grant execute on function public.config_publica() to authenticated;
