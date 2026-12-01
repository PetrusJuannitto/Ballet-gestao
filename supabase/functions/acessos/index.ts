/**
 * Função "acessos" (Supabase Edge Function).
 * Só o ADMIN usa: listar, criar e remover acessos da equipe, e trocar senha.
 *
 * Roda no servidor do Supabase, onde a chave secreta (service_role) fica
 * guardada. Ela NUNCA vai para o site.
 *
 * Corpo esperado (JSON):
 *   { acao: 'listar' }
 *   { acao: 'criar', nome, email, senha }
 *   { acao: 'senha', user_id, senha }
 *   { acao: 'remover', user_id }
 */
import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const resposta = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const erro = (mensagem: string, status = 400) => resposta({ erro: mensagem }, status);

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return erro('Método não permitido', 405);

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Quem está chamando? Precisa estar logado e ser admin.
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: quem } = await admin.auth.getUser(token);
  if (!quem?.user) return erro('Faça login novamente.', 401);

  const { data: perfil } = await admin.from('perfis').select('papel').eq('user_id', quem.user.id).maybeSingle();
  if (perfil?.papel !== 'admin') return erro('Só a administração pode gerenciar acessos.', 403);

  let corpo: Record<string, string>;
  try { corpo = await req.json(); } catch { return erro('Pedido inválido.'); }

  /** Confere se o alvo é um acesso de equipe (admin não é alterado por aqui). */
  async function alvoEquipe(userId: string) {
    if (!userId) return 'Acesso não informado.';
    if (userId === quem.user!.id) return 'Você não pode alterar o seu próprio acesso por aqui.';
    const { data } = await admin.from('perfis').select('papel').eq('user_id', userId).maybeSingle();
    if (data?.papel === 'admin') return 'Acessos de administração não podem ser alterados por aqui.';
    return null;
  }

  switch (corpo.acao) {
    case 'listar': {
      const { data, error } = await admin.from('perfis')
        .select('user_id, nome, email, papel, criado_em').order('criado_em');
      if (error) return erro(error.message, 500);
      return resposta({ acessos: data });
    }

    case 'criar': {
      const nome = (corpo.nome || '').trim();
      const email = (corpo.email || '').trim().toLowerCase();
      const senha = corpo.senha || '';
      if (!nome || !email) return erro('Preencha nome e e-mail.');
      if (senha.length < 6) return erro('A senha precisa ter pelo menos 6 caracteres.');

      const { data, error } = await admin.auth.admin.createUser({
        email, password: senha, email_confirm: true, user_metadata: { nome },
      });
      if (error) {
        const jaExiste = /already|registered|exists/i.test(error.message);
        return erro(jaExiste ? 'Já existe um acesso com esse e-mail.' : error.message);
      }

      const { error: e2 } = await admin.from('perfis')
        .insert({ user_id: data.user.id, nome, email, papel: 'equipe' });
      if (e2) {
        await admin.auth.admin.deleteUser(data.user.id); // não deixa login sem perfil
        return erro(e2.message, 500);
      }
      return resposta({ ok: true });
    }

    case 'senha': {
      const problema = await alvoEquipe(corpo.user_id);
      if (problema) return erro(problema);
      if ((corpo.senha || '').length < 6) return erro('A senha precisa ter pelo menos 6 caracteres.');
      const { error } = await admin.auth.admin.updateUserById(corpo.user_id, { password: corpo.senha });
      if (error) return erro(error.message);
      return resposta({ ok: true });
    }

    case 'remover': {
      const problema = await alvoEquipe(corpo.user_id);
      if (problema) return erro(problema);
      const { error } = await admin.auth.admin.deleteUser(corpo.user_id); // o perfil sai junto
      if (error) return erro(error.message);
      return resposta({ ok: true });
    }

    default:
      return erro('Ação desconhecida.');
  }
});
