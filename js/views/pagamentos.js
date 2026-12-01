/**
 * Pagamentos (tela da EQUIPE). Duas abas:
 *  - Buscar aluna: dar baixa nas cobranças dela e lançar cobrança de evento.
 *  - Cobrar: quem está devendo, com lembrete pronto no WhatsApp.
 * Sem resumos nem totais da escola.
 * A baixa e o lançamento reaproveitam os formulários da tela Mensalidades.
 */
App.views.pagamentos = {
  title: 'Pagamentos',
  aba: 'buscar',          // buscar | cobrar
  busca: '',
  alunaId: '',
  situacao: 'atrasado',   // atrasado | aberto (aba Cobrar)

  render(el) {
    const aluna = this.alunaId && App.db.get('alunas', this.alunaId);
    if (aluna) { this.renderAluna(el, aluna); return; }
    if (this.aba === 'cobrar') this.renderCobrar(el); else this.renderBusca(el);
  },

  /** Abas do topo (Buscar aluna × Cobrar). */
  htmlAbas() {
    const aba = (id, rotulo) =>
      `<button class="btn ${this.aba === id ? 'btn--primary' : 'btn--ghost'}" data-aba="${id}" aria-pressed="${this.aba === id}">${rotulo}</button>`;
    return `<div class="abas">${aba('buscar', '🔍 Buscar aluna')}${aba('cobrar', '📣 Cobrar')}</div>`;
  },

  bindAbas(el) {
    el.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => {
      this.aba = b.dataset.aba;
      this.render(el);
    }));
  },

  /** Abre a baixa de uma cobrança ao tocar no item (menos no botão do WhatsApp). */
  bindCobrancas(el) {
    el.querySelectorAll('[data-pag]').forEach(li => {
      const abrir = e => {
        if (e.target.closest('[data-wpp]')) return;
        App.views.mensalidades.abrirPagamento(li.dataset.pag);
      };
      li.addEventListener('click', abrir);
      li.addEventListener('keydown', e => { if (e.key === 'Enter') abrir(e); });
    });
  },

  /**
   * Aba Cobrar: cobranças em aberto até o mês atual (as futuras ainda não vencem),
   * atrasadas primeiro. Cada uma com botão de lembrete no WhatsApp.
   */
  renderCobrar(el) {
    const { db, utils, ui, finance } = App;
    const { esc, money } = utils;
    const mes = utils.monthKey();

    const lista = db.all('pagamentos')
      .filter(p => !p.pagoEm && p.competencia <= mes)
      .filter(p => this.situacao === 'aberto' || finance.status(p) === 'atrasado')
      .map(p => ({ p, aluna: db.get('alunas', p.alunaId) }))
      .filter(({ aluna }) => aluna)
      .sort((x, y) => x.p.vencimento.localeCompare(y.p.vencimento) || x.aluna.nome.localeCompare(y.aluna.nome));

    el.innerHTML = `
      ${this.htmlAbas()}
      <div class="toolbar">
        <select data-situacao aria-label="Situação">
          <option value="atrasado" ${this.situacao === 'atrasado' ? 'selected' : ''}>Só atrasadas</option>
          <option value="aberto" ${this.situacao === 'aberto' ? 'selected' : ''}>Todas em aberto (até este mês)</option>
        </select>
      </div>
      <p class="muted">Toque em <strong>💬 Cobrar</strong> para abrir o WhatsApp com a mensagem pronta. Quando pagar, toque na cobrança para dar baixa.</p>
      ${lista.length ? `<ul class="list list--cards">${lista.map(({ p, aluna }) => {
        const wpp = utils.whatsappLink(aluna.responsavel?.telefone, finance.mensagemCobranca(p));
        return `
        <li class="list__item list__item--click" data-pag="${p.id}" tabindex="0" role="button">
          <div class="list__main"><strong>${esc(aluna.nome)}</strong>
            <small>${esc(p.descricao || `Mensalidade de ${utils.monthLabel(p.competencia)}`)} · vence ${utils.dateBR(p.vencimento)}</small></div>
          <div class="right"><strong>${money(p.valor)}</strong>${ui.badge(finance.status(p))}</div>
          <div class="row-actions">
            ${wpp ? `<a class="btn btn--small btn--whatsapp" data-wpp href="${wpp}" target="_blank" rel="noopener">💬 Cobrar</a>`
                  : '<small class="muted">sem WhatsApp no cadastro</small>'}
          </div>
        </li>`;
      }).join('')}</ul>`
        : ui.empty('🎉', this.situacao === 'atrasado' ? 'Nenhuma cobrança atrasada.' : 'Nenhuma cobrança em aberto.')}`;

    this.bindAbas(el);
    el.querySelector('[data-situacao]').addEventListener('change', e => { this.situacao = e.target.value; this.render(el); });
    this.bindCobrancas(el);
  },

  /** Aba Buscar: escolher a aluna. */
  renderBusca(el) {
    const { db, utils, ui } = App;
    const { esc } = utils;
    const termo = this.busca.trim().toLowerCase();
    const alunas = db.all('alunas')
      .filter(a => a.ativa !== false)
      .filter(a => !termo || a.nome.toLowerCase().includes(termo) || (a.responsavel?.nome || '').toLowerCase().includes(termo))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    el.innerHTML = `
      ${this.htmlAbas()}
      <div class="toolbar">
        <input type="search" class="search" placeholder="🔍 Buscar aluna ou responsável" value="${esc(this.busca)}" data-busca>
        <button class="btn btn--primary btn--block" data-action="evento">🎭 Cobrança de evento</button>
      </div>
      <p class="muted">Toque na aluna para ver as cobranças dela e registrar o pagamento.</p>
      ${alunas.length ? `<ul class="list list--cards">${alunas.map(a => `
        <li class="list__item list__item--click" data-id="${a.id}" tabindex="0" role="button">
          <div class="avatar">${esc(a.nome.charAt(0).toUpperCase())}</div>
          <div class="list__main"><strong>${esc(a.nome)}</strong>
            <small>${esc(a.responsavel?.nome || '')}</small></div>
        </li>`).join('')}</ul>`
        : ui.empty('🔍', termo ? 'Nenhuma aluna encontrada.' : 'Nenhuma aluna cadastrada ainda.')}`;

    el.querySelector('[data-busca]').addEventListener('input', e => {
      this.busca = e.target.value;
      this.render(el);
      const input = el.querySelector('[data-busca]');
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
    this.bindAbas(el);
    el.querySelector('[data-action="evento"]').addEventListener('click', () => App.views.mensalidades.abrirAvulsa());
    el.querySelectorAll('[data-id]').forEach(item => {
      const abrir = () => { this.alunaId = item.dataset.id; this.render(el); window.scrollTo(0, 0); };
      item.addEventListener('click', abrir);
      item.addEventListener('keydown', e => { if (e.key === 'Enter') abrir(); });
    });
  },

  /** Passo 2: cobranças da aluna escolhida (em aberto primeiro). */
  renderAluna(el, aluna) {
    const { db, utils, ui, finance } = App;
    const { esc, money } = utils;
    const cobrancas = db.all('pagamentos').filter(p => p.alunaId === aluna.id);
    const abertas = cobrancas.filter(p => !p.pagoEm).sort((a, b) => a.vencimento.localeCompare(b.vencimento));
    const pagas = cobrancas.filter(p => p.pagoEm).sort((a, b) => b.pagoEm.localeCompare(a.pagoEm)).slice(0, 6);

    const item = p => {
      const wpp = !p.pagoEm && utils.whatsappLink(aluna.responsavel?.telefone, finance.mensagemCobranca(p));
      return `
      <li class="list__item list__item--click" data-pag="${p.id}" tabindex="0" role="button">
        <div class="list__main"><strong>${esc(p.descricao || `Mensalidade de ${utils.monthLabel(p.competencia)}`)}</strong>
          <small>${p.pagoEm ? `pago em ${utils.dateBR(p.pagoEm)}${p.forma ? ' · ' + esc(p.forma) : ''}` : `vence ${utils.dateBR(p.vencimento)}`}</small></div>
        <div class="right"><strong>${money(p.valor)}</strong>${ui.badge(finance.status(p))}</div>
        ${wpp ? `<div class="row-actions"><a class="btn btn--small btn--whatsapp" data-wpp href="${wpp}" target="_blank" rel="noopener">💬 Cobrar</a></div>` : ''}
      </li>`;
    };

    el.innerHTML = `
      <div class="toolbar">
        <button class="btn btn--ghost" data-action="voltar">‹ Outra aluna</button>
      </div>
      <section class="card">
        <div class="profile">
          <div class="avatar avatar--big">${esc(aluna.nome.charAt(0).toUpperCase())}</div>
          <div><p><strong>${esc(aluna.nome)}</strong></p>
            <p class="muted">${esc(db.get('turmas', aluna.turmaId)?.nome || 'Sem turma')}</p></div>
        </div>
        <button class="btn btn--primary btn--block" data-action="evento">🎭 Cobrança de evento para ${esc(aluna.nome.split(' ')[0])}</button>
      </section>

      <h3 class="sheet__subtitle">Em aberto</h3>
      ${abertas.length ? `<p class="muted">Toque na cobrança para registrar o pagamento.</p>
        <ul class="list list--cards">${abertas.map(item).join('')}</ul>`
        : '<p class="muted">Nenhuma cobrança em aberto. 🎉</p>'}

      ${pagas.length ? `<h3 class="sheet__subtitle">Últimos pagamentos</h3>
        <ul class="list list--cards">${pagas.map(item).join('')}</ul>` : ''}`;

    el.querySelector('[data-action="voltar"]').addEventListener('click', () => { this.alunaId = ''; this.render(el); });
    el.querySelector('[data-action="evento"]').addEventListener('click', () => App.views.mensalidades.abrirAvulsa(aluna.id));
    this.bindCobrancas(el);
  },
};
