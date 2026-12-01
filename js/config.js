/**
 * Conexão com o Supabase.
 * Pegue os valores em: Supabase → Project Settings → API (ou "API Keys").
 *
 * - SUPABASE_URL: "Project URL"
 * - SUPABASE_ANON_KEY: chave "anon" / "publishable" (pública).
 *
 * ⚠️ NUNCA coloque aqui a chave "service_role" / "secret".
 * A chave anon pode ficar no código: quem protege os dados é o login
 * e as regras de segurança (RLS) criadas pelo supabase/schema.sql.
 */
window.App = window.App || { views: {} };

App.config = {
  SUPABASE_URL: 'https://crzrwfnsgeodmlogrdyv.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_nCiv53RoX_Qkarh2r4IncQ_4RZK6ya8',

  // Login só com o usuário: "maria" vira "maria@<DOMINIO_LOGIN>".
  // Os acessos da equipe são criados com este domínio (nenhum e-mail é enviado).
  // Quem tem e-mail próprio (ex.: admin) continua entrando com o e-mail completo.
  DOMINIO_LOGIN: 'balletgabriellabomfim.com.br',
};
