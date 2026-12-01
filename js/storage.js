/**
 * Camada de dados — Supabase (online, com login e tempo real).
 * ------------------------------------------------------------------
 * Como funciona:
 *  1. Depois do login, carrega tudo do banco para a memória (cache).
 *  2. As telas leem do cache (rápido, funções síncronas: all/get).
 *  3. Ao salvar, o cache muda na hora e a alteração é enviada ao banco.
 *  4. Mudanças feitas em OUTRO aparelho chegam pelo "tempo real"
 *     e a tela é atualizada sozinha.
 *
 * Coleções (formato do objeto guardado em "dados"):
 *   turmas      { id, nome, nivel, dias[], horaInicio, horaFim, mensalidade, professora }
 *   alunas      { id, nome, nascimento, turmaId, responsavel{nome,cpf,telefone,email},
 *                 endereco, mensalidade, diaVencimento, dataMatricula, saude,
 *                 autorizaImagem, observacoes, ativa }
 *   pagamentos  { id, alunaId, competencia(AAAA-MM), descricao, valor, vencimento, pagoEm, forma }
 *   presencas   { id, turmaId, data, presentes[] }
 *   contratos   { id, alunaId, inicio, fim, valor, diaVencimento, criadoEm }
 *   despesas    { id, descricao, categoria, valor, competencia(AAAA-MM), vencimento,
 *                 pagoEm, forma, fornecedor, observacoes, fixaId }
 *   config      { ...dados da escola, despesasFixas[{ id, descricao, categoria, valor, dia, ativa }] }
 *
 * Perfis de acesso (tabela "perfis", ver supabase/03-acessos.sql):
 *   admin  → tudo.
 *   equipe → alunas, chamada, baixa de cobranças e cobranças de evento.
 *            Despesas, contratos e config nem são carregados (o banco também bloqueia).
 */
App.db = (() => {
  const COLLECTIONS = ['turmas', 'alunas', 'pagamentos', 'presencas', 'contratos', 'despesas'];
  // Tabelas criadas depois da primeira versão: se ainda não existirem no banco,
  // o app abre mesmo assim (e a tela avisa que falta rodar o SQL).
  const OPTIONAL = ['despesas'];
  const missing = new Set();
  // Tabelas que a equipe não acessa (o banco bloqueia; o app nem pede)
  const SO_ADMIN = ['despesas', 'contratos'];

  // Perfil do usuário logado: 'admin' | 'equipe'
  let papel = 'admin';
  let nomeUsuario = '';

  const DEFAULT_CONFIG = {
    nome: 'Ballet Gabriella Bomfim',
    responsavel: 'Gabriella Bomfim',
    documento: '',
    endereco: 'Praça Coronel Zeca Leite, nº 236, 1º andar, Centro',
    cidade: 'Brumado – BA',
    telefone: '(77) 99994-0091',
    pix: '',
  };

  // Só conecta se o js/config.js estiver preenchido (senão o app mostra um aviso)
  const configured = /^https:\/\//.test(App.config.SUPABASE_URL);
  const client = configured
    ? window.supabase.createClient(App.config.SUPABASE_URL, App.config.SUPABASE_ANON_KEY)
    : null;

  let cache = emptyCache();
  let onRemoteChange = () => {};

  function emptyCache() {
    const base = { config: { ...DEFAULT_CONFIG } };
    COLLECTIONS.forEach(c => { base[c] = []; });
    return base;
  }

  /** Linha do banco → objeto do app. */
  const fromRow = row => ({ ...row.dados, id: row.id });

  /** Objeto do app → linha do banco. */
  function toRow(record) {
    const { id, ...dados } = record;
    return { id, dados, atualizado_em: new Date().toISOString() };
  }

  /** Envia ao banco em segundo plano e avisa se der erro. */
  async function send(request, acao) {
    const { error } = await request;
    if (error) {
      console.error(`Erro ao ${acao}:`, error);
      App.ui.toast(`⚠️ Erro ao ${acao}. Verifique a internet.`);
    }
  }

  /** Aplica no cache uma mudança vinda de outro aparelho. */
  function applyRemote(table, payload) {
    if (table === 'config') {
      if (payload.new?.dados) cache.config = { ...DEFAULT_CONFIG, ...payload.new.dados };
      return;
    }
    const list = cache[table];
    if (payload.eventType === 'DELETE') {
      cache[table] = list.filter(item => item.id !== payload.old.id);
      return;
    }
    const record = fromRow(payload.new);
    const index = list.findIndex(item => item.id === record.id);
    if (index >= 0) list[index] = record; else list.push(record);
  }

  return {
    // ---------- Login ----------
    async session() {
      const { data } = await client.auth.getSession();
      return data.session;
    },

    async signIn(email, password) {
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },

    async signOut() {
      await client.auth.signOut();
      cache = emptyCache();
    },

    async userEmail() {
      const { data } = await client.auth.getUser();
      return data.user?.email || '';
    },

    /**
     * Descobre o perfil do usuário logado.
     * Sem a tabela "perfis" (SQL 03 ainda não rodado) todos continuam admin, como antes.
     * Com a tabela, quem não tem perfil é equipe (o mais seguro).
     */
    async loadPerfil() {
      const { data: u } = await client.auth.getUser();
      const { data, error } = await client.from('perfis')
        .select('papel, nome').eq('user_id', u.user?.id).maybeSingle();
      if (error) {
        console.warn('Tabela "perfis" indisponível: todos são admin.', error);
        papel = 'admin';
      } else {
        papel = data?.papel === 'admin' ? 'admin' : 'equipe';
      }
      nomeUsuario = data?.nome || u.user?.user_metadata?.nome || '';
    },

    isAdmin() {
      return papel === 'admin';
    },

    nomeUsuario() {
      return nomeUsuario;
    },

    /** Gerenciar acessos (só admin): chama a função "acesso" no servidor. */
    async acessos(acao, dados = {}) {
      const { data, error } = await client.functions.invoke('acesso', { body: { acao, ...dados } });
      if (error) {
        // A função devolve { erro } com a explicação; tenta mostrar essa mensagem
        let msg = 'Não foi possível falar com o servidor.';
        try { msg = (await error.context.json()).erro || msg; } catch { /* sem corpo */ }
        throw new Error(msg);
      }
      return data;
    },

    // ---------- Carga inicial e tempo real ----------
    async loadAll() {
      await this.loadPerfil();
      missing.clear();
      const admin = papel === 'admin';
      if (!admin) SO_ADMIN.forEach(t => missing.add(t));

      // Equipe: não pede ao banco o que não pode ver (fica vazio no cache)
      const tables = [...COLLECTIONS, 'config'];
      const results = await Promise.all(tables.map(t =>
        admin || !(SO_ADMIN.includes(t) || t === 'config')
          ? client.from(t).select('id, dados')
          : Promise.resolve({ data: [], error: null })));

      results.forEach((r, i) => {
        if (r.error && OPTIONAL.includes(tables[i])) {
          console.warn(`Tabela "${tables[i]}" indisponível:`, r.error);
          missing.add(tables[i]);
          r.error = null;
          r.data = [];
        }
      });
      const erro = results.find(r => r.error);
      if (erro) throw erro.error;

      COLLECTIONS.forEach((t, i) => { cache[t] = results[i].data.map(fromRow); });
      const escola = results[COLLECTIONS.length].data.find(r => r.id === 'escola');
      cache.config = { ...DEFAULT_CONFIG, ...(escola?.dados || {}) };

      // Equipe: só os dados de contato (nome, telefone, Pix…) para a mensagem de cobrança.
      // Sem o SQL 04 rodado, fica com os dados padrão (a mensagem sai sem o Pix).
      if (!admin) {
        const { data: contato, error } = await client.rpc('config_publica');
        if (error) console.warn('Função "config_publica" indisponível:', error);
        else cache.config = { ...DEFAULT_CONFIG, ...(contato || {}) };
      }
    },

    /** Escuta mudanças feitas em outros aparelhos. */
    subscribe(callback) {
      onRemoteChange = callback;
      const channel = client.channel('alteracoes');
      [...COLLECTIONS, ...(papel === 'admin' ? ['config'] : [])].filter(t => !missing.has(t)).forEach(table => {
        channel.on('postgres_changes', { event: '*', schema: 'public', table }, payload => {
          applyRemote(table, payload);
          onRemoteChange();
        });
      });
      channel.subscribe();
    },

    // ---------- Leitura (do cache) ----------
    /** A tabela existe no banco? (false = falta rodar o SQL de atualização) */
    available(collection) {
      return !missing.has(collection);
    },

    all(collection) {
      return cache[collection];
    },

    get(collection, id) {
      return cache[collection].find(item => item.id === id) || null;
    },

    config() {
      return cache.config;
    },

    // ---------- Escrita (cache + banco) ----------
    /** Cria um registro. Se vier com id e ele já existir no banco, não duplica. */
    insert(collection, record) {
      const saved = { ...record, id: record.id || App.utils.uid() };
      if (this.get(collection, saved.id)) return this.get(collection, saved.id);
      cache[collection].push(saved);
      send(client.from(collection).upsert(toRow(saved), { onConflict: 'id', ignoreDuplicates: true }), 'salvar');
      return saved;
    },

    update(collection, id, changes) {
      const item = this.get(collection, id);
      if (!item) return null;
      Object.assign(item, changes);
      send(client.from(collection).update(toRow(item)).eq('id', id), 'atualizar');
      return item;
    },

    remove(collection, id) {
      cache[collection] = cache[collection].filter(item => item.id !== id);
      send(client.from(collection).delete().eq('id', id), 'excluir');
    },

    removeWhere(collection, predicate) {
      const ids = cache[collection].filter(predicate).map(item => item.id);
      if (!ids.length) return;
      cache[collection] = cache[collection].filter(item => !ids.includes(item.id));
      send(client.from(collection).delete().in('id', ids), 'excluir');
    },

    saveConfig(changes) {
      cache.config = { ...cache.config, ...changes };
      send(client.from('config').upsert(toRow({ id: 'escola', ...cache.config })), 'salvar os dados da escola');
    },

    // ---------- Backup ----------
    exportJSON() {
      return JSON.stringify({ ...cache, exportadoEm: new Date().toISOString() }, null, 2);
    },

    /** Envia um backup para o banco (adiciona/atualiza; não apaga o que já existe). */
    async importJSON(text) {
      const parsed = JSON.parse(text);
      // Backups antigos não têm as tabelas novas (ex.: despesas): tudo bem
      const required = COLLECTIONS.filter(c => !OPTIONAL.includes(c));
      if (!required.every(c => Array.isArray(parsed[c]))) {
        throw new Error('Arquivo de backup inválido.');
      }
      for (const c of COLLECTIONS) {
        if (Array.isArray(parsed[c]) && parsed[c].length && !missing.has(c)) {
          const { error } = await client.from(c).upsert(parsed[c].map(toRow));
          if (error) throw error;
        }
      }
      if (parsed.config) {
        const { error } = await client.from('config').upsert(toRow({ id: 'escola', ...parsed.config }));
        if (error) throw error;
      }
      await this.loadAll();
    },
  };
})();
