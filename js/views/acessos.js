/**
 * Acessos da equipe (só ADMIN; aberta pelo botão no Início).
 * Lista quem entra no sistema, cria acesso de equipe, troca senha e remove.
 * Tudo passa pela função "acesso" no Supabase (App.db.acessos), porque
 * criar login exige a chave secreta, que nunca fica no site.
 */
App.views.acessos = {
  title: 'Acessos da equipe',
  lista: null,   // null = carregando
  erro: '',

  render(el) {
    const { ui, utils } = App;
    const { esc } = utils;

    el.innerHTML = `
      <div class="toolbar">
        <a class="btn btn--ghost" href="#/inicio">‹ Início</a>
        <button class="btn btn--primary" data-action="novo">+ Criar acesso</button>
      </div>

      <section class="card">
        <h3>O que o acesso de equipe pode fazer</h3>
        <ul class="acessos__regras">
          <li>✅ Cadastrar e editar alunas</li>
          <li>✅ Registrar pagamentos e lançar cobranças de evento</li>
          <li>✅ Cobrar mensalidades em aberto pelo WhatsApp (sem ver totais)</li>
          <li>✅ Fazer a chamada das turmas</li>
          <li>🚫 Ver totais e resumos, mensalidades, despesas, contratos e configurações</li>
          <li>🚫 Criar ou editar turmas e excluir alunas ou cobranças</li>
        </ul>
      </section>

      ${this.erro ? `<p class="acessos__erro">⚠️ ${esc(this.erro)}</p>` : ''}
      ${this.lista === null ? '<div class="loading">Carregando acessos…</div>'
        : this.lista.length ? `<ul class="list list--cards">${this.lista.map(a => `
          <li class="list__item">
            <div class="avatar">${esc((a.nome || a.email || '?').charAt(0).toUpperCase())}</div>
            <div class="list__main"><strong>${esc(a.nome || a.email)}</strong><small>Entra com: <strong>${esc(utils.emailParaLogin(a.email))}</strong></small></div>
            ${ui.badge(a.papel, a.papel === 'admin' ? 'Admin' : 'Equipe')}
            ${a.papel === 'equipe' ? `
            <div class="row-actions">
              <button class="icon-btn icon-btn--small" data-senha="${a.user_id}" aria-label="Trocar senha" title="Trocar senha">🔑</button>
              <button class="icon-btn icon-btn--small icon-btn--danger" data-remover="${a.user_id}" aria-label="Remover acesso" title="Remover acesso">🗑️</button>
            </div>` : ''}
          </li>`).join('')}</ul>`
        : ui.empty('👥', 'Nenhum acesso encontrado.')}`;

    el.querySelector('[data-action="novo"]').addEventListener('click', () => this.abrirNovo());
    el.querySelectorAll('[data-senha]').forEach(b => b.addEventListener('click', () => this.abrirSenha(b.dataset.senha)));
    el.querySelectorAll('[data-remover]').forEach(b => b.addEventListener('click', () => this.remover(b.dataset.remover)));

    if (this.lista === null && !this.carregando) this.carregar();
  },

  /** Busca a lista no servidor e redesenha. */
  async carregar() {
    this.carregando = true;
    try {
      const { acessos } = await App.db.acessos('listar');
      this.lista = acessos;
      this.erro = '';
    } catch (err) {
      console.error(err);
      this.lista = [];
      this.erro = err.message;
    }
    this.carregando = false;
    if (location.hash.startsWith('#/acessos')) App.refresh();
  },

  /**
   * Envia um pedido ao servidor sem fechar o formulário até dar certo.
   * Em caso de erro, mostra a mensagem dentro do próprio formulário.
   */
  enviar(form, rotuloEnviando, pedido, sucesso) {
    const botao = form.querySelector('[type="submit"]');
    const aviso = form.querySelector('[data-erro]');
    const rotulo = botao.textContent;
    botao.disabled = true;
    botao.textContent = rotuloEnviando;
    aviso.hidden = true;
    pedido()
      .then(() => { App.ui.close(); App.ui.toast(sucesso); this.lista = null; App.refresh(); })
      .catch(err => {
        aviso.textContent = `⚠️ ${err.message}`;
        aviso.hidden = false;
        botao.disabled = false;
        botao.textContent = rotulo;
      });
    return false; // mantém aberto até o servidor responder
  },

  abrirNovo() {
    const { ui } = App;
    ui.openForm({
      title: 'Criar acesso de equipe',
      submitLabel: 'Criar acesso',
      body: `
        ${ui.field({ label: 'Nome', name: 'nome', required: true, placeholder: 'Ex.: Maria (recepção)' })}
        ${ui.field({ label: 'Usuário (para entrar no sistema)', name: 'usuario', required: true, placeholder: 'Ex.: maria',
          attrs: 'autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" pattern="[a-z0-9._\\-]+"',
          hint: 'Só letras minúsculas sem acento, números, ponto ou hífen. Sem espaço e sem @.' })}
        ${ui.field({ label: 'Senha', name: 'senha', type: 'text', required: true, attrs: 'minlength="6" autocomplete="new-password"', hint: 'Mínimo de 6 caracteres. Passe para a pessoa junto com o link do sistema.' })}
        <p class="acessos__erro" data-erro hidden></p>`,
      onReady: form => {
        // Sugere o usuário a partir do primeiro nome (sem acento, minúsculo)
        const nome = form.elements.nome;
        const usuario = form.elements.usuario;
        let editado = false;
        usuario.addEventListener('input', () => { editado = true; });
        nome.addEventListener('input', () => {
          if (editado) return;
          usuario.value = (nome.value.trim().split(/\s+/)[0] || '')
            .normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
        });
      },
      onSubmit: (values, _fd, form) => {
        const usuario = values.usuario.trim().toLowerCase();
        if (!App.utils.USUARIO_VALIDO.test(usuario)) {
          const aviso = form.querySelector('[data-erro]');
          aviso.textContent = '⚠️ Usuário inválido: use só letras minúsculas sem acento, números, ponto ou hífen.';
          aviso.hidden = false;
          return false;
        }
        return this.enviar(form, 'Criando…',
          () => App.db.acessos('criar', { nome: values.nome.trim(), email: App.utils.loginParaEmail(usuario), senha: values.senha }),
          `Acesso criado ✅ Usuário: ${usuario}`);
      },
    });
  },

  abrirSenha(userId) {
    const { ui } = App;
    const a = this.lista.find(x => x.user_id === userId);
    ui.openForm({
      title: `Nova senha – ${a?.nome || App.utils.emailParaLogin(a?.email)}`,
      submitLabel: 'Trocar senha',
      body: `
        ${ui.field({ label: 'Nova senha', name: 'senha', type: 'text', required: true, attrs: 'minlength="6" autocomplete="new-password"', hint: 'Mínimo de 6 caracteres.' })}
        <p class="acessos__erro" data-erro hidden></p>`,
      onSubmit: (values, _fd, form) => this.enviar(form, 'Salvando…',
        () => App.db.acessos('senha', { user_id: userId, senha: values.senha }),
        'Senha trocada 🔑'),
    });
  },

  async remover(userId) {
    const a = this.lista.find(x => x.user_id === userId);
    if (!confirm(`Remover o acesso de ${a?.nome || a?.email}?\n\nA pessoa não vai mais conseguir entrar no sistema. Os cadastros que ela fez continuam guardados.`)) return;
    try {
      await App.db.acessos('remover', { user_id: userId });
      App.ui.toast('Acesso removido');
      this.lista = null;
      App.refresh();
    } catch (err) {
      App.ui.toast(`⚠️ ${err.message}`);
    }
  },
};
