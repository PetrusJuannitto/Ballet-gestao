/**
 * Mensalidades: visão por mês, separada em Mensalidades × Eventos,
 * baixa de pagamento, seleção de vários itens (pagar/excluir em lote),
 * editar/excluir cada item e lembrete pelo WhatsApp.
 */
App.views.mensalidades = {
  title: 'Mensalidades',
  mes: null,
  filtro: 'todos',     // todos | aberto | pago
  tipo: 'todos',       // todos | mensalidade | evento
  selecionados: new Set(),

  /** Cobranças visíveis com os filtros atuais. */
  visiveis() {
    const { db, finance } = App;
    return db.all('pagamentos')
      .filter(p => p.competencia === this.mes)
      .filter(p => this.tipo === 'todos' || finance.tipoCobranca(p) === this.tipo)
      .filter(p => this.filtro === 'todos' || (this.filtro === 'pago' ? p.pagoEm : !p.pagoEm));
  },

  render(el) {
    const { db, utils, ui, finance } = App;
    const { esc, money } = utils;
    if (!this.mes) this.mes = utils.monthKey();

    const resumo = finance.resumoMes(this.mes);
    const tipos = finance.porTipo(this.mes);
    const lista = this.visiveis()
      .map(p => ({ p, aluna: db.get('alunas', p.alunaId) }))
      .sort((x, y) => {
        const ordem = { atrasado: 0, pendente: 1, pago: 2 };
        return ordem[finance.status(x.p)] - ordem[finance.status(y.p)] ||
          (x.aluna?.nome || '').localeCompare(y.aluna?.nome || '');
      });

    // Seleção só vale para o que está na tela
    const idsVisiveis = new Set(lista.map(({ p }) => p.id));
    [...this.selecionados].forEach(id => { if (!idsVisiveis.has(id)) this.selecionados.delete(id); });
    const selecionados = lista.filter(({ p }) => this.selecionados.has(p.id));
    const todosMarcados = lista.length > 0 && selecionados.length === lista.length;
    const totalSelecionado = selecionados.reduce((t, { p }) => t + Number(p.valor || 0), 0);

    const percentual = resumo.previsto ? Math.round((resumo.recebido / resumo.previsto) * 100) : 0;

    el.innerHTML = `
      <div class="month-nav">
        <button class="icon-btn" data-mes="-1" aria-label="Mês anterior">‹</button>
        <h2>${esc(utils.monthLabel(this.mes))}</h2>
        <button class="icon-btn" data-mes="1" aria-label="Próximo mês">›</button>
      </div>

      <div class="dash">
        <section class="split__item dash__resumo">
          <h3>Resumo do mês</h3>
          <div class="kpis">
            <div class="kpi"><span>Recebido</span><strong class="text-ok">${money(resumo.recebido)}</strong></div>
            <div class="kpi"><span>Em aberto</span><strong>${money(resumo.emAberto)}</strong></div>
            <div class="kpi"><span>Atrasado</span><strong class="${resumo.atrasado ? 'text-danger' : ''}">${money(resumo.atrasado)}</strong></div>
            <div class="kpi"><span>Previsto</span><strong>${money(resumo.previsto)}</strong></div>
          </div>
          <div class="progress"><div style="width:${percentual}%"></div></div>
          <p class="muted">${resumo.pagos} de ${resumo.total} recebidos (${percentual}%)</p>
        </section>
        ${this.htmlTipos(tipos)}
      </div>

      <div class="controls">
        <button class="btn btn--ghost btn--small" data-action="gerar">↻ Gerar mensalidades</button>
        <button class="btn btn--primary btn--small" data-action="avulsa">+ Cobrança de evento</button>
        <label class="filters__item"><span>Tipo</span>
          <select data-tipo>
            ${[['todos', 'Todos'], ['mensalidade', 'Mensalidades'], ['evento', 'Eventos']].map(([v, l]) =>
              `<option value="${v}" ${this.tipo === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </label>
        <label class="filters__item"><span>Situação</span>
          <select data-filtro>
            ${[['todos', 'Todas'], ['aberto', 'Em aberto'], ['pago', 'Pagas']].map(([v, l]) =>
              `<option value="${v}" ${this.filtro === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </label>
      </div>

      ${lista.length ? `
        <div class="select-bar ${selecionados.length ? 'is-active' : ''}">
          <label class="check"><input type="checkbox" data-todos ${todosMarcados ? 'checked' : ''}>
            <span>${selecionados.length
              ? `<strong>${selecionados.length}</strong> selecionado(s) · ${money(totalSelecionado)}`
              : 'Selecionar todos'}</span></label>
          ${selecionados.length ? `
            <div class="select-bar__actions">
              <button class="btn btn--small btn--primary" data-lote="pagar">✓ Pagos</button>
              <button class="btn btn--small btn--danger" data-lote="excluir">🗑 Excluir</button>
            </div>` : ''}
        </div>

        <ul class="list list--cards list--grid">${lista.map(({ p, aluna }) => {
          const status = finance.status(p);
          const marcado = this.selecionados.has(p.id);
          return `
          <li class="list__item list__item--click ${marcado ? 'is-selected' : ''}" data-id="${p.id}">
            <input type="checkbox" class="list__check" data-sel="${p.id}" ${marcado ? 'checked' : ''}
                   aria-label="Selecionar ${esc(aluna?.nome || 'cobrança')}">
            <div class="list__main" tabindex="0" role="button" data-open>
              <strong>${esc(aluna?.nome || 'Aluna removida')}</strong>
              <small>${p.descricao ? esc(p.descricao) : 'Mensalidade'} · ${p.pagoEm ? `pago em ${utils.dateBR(p.pagoEm)}` : `vence ${utils.dateBR(p.vencimento)}`}</small>
            </div>
            <div class="right" data-open><strong>${money(p.valor)}</strong>${ui.badge(status)}</div>
            <div class="row-actions">
              <button class="icon-btn icon-btn--small" data-editar="${p.id}" aria-label="Editar" title="Editar">✏️</button>
              <button class="icon-btn icon-btn--small icon-btn--danger" data-excluir="${p.id}" aria-label="Excluir" title="Excluir">🗑️</button>
            </div>
          </li>`;
        }).join('')}</ul>`
        : ui.empty('💰', db.all('alunas').length
          ? 'Nenhuma cobrança neste mês com esses filtros.<br>Toque em "Gerar mensalidades" para criar as do mês.'
          : 'Cadastre alunas para as mensalidades aparecerem aqui.')}`;

    this.bind(el);
  },

  /** Quadro Mensalidades × Eventos (usado aqui e na tela inicial). */
  htmlTipos(tipos) {
    const { money } = App.utils;
    return `
      <section class="split">
        ${tipos.map(t => `
          <div class="split__item">
            <h3>${t.label}</h3>
            <div class="money-row"><span>Recebido</span><strong class="text-ok">${money(t.recebido)}</strong></div>
            <div class="money-row"><span>Em aberto</span><strong>${money(t.emAberto)}</strong></div>
            <div class="money-row"><span>Despesas</span><strong class="text-danger">− ${money(t.gastoPago)}</strong></div>
            <div class="money-row money-row--total"><span>Saldo</span>
              <strong class="${t.saldo < 0 ? 'text-danger' : 'text-ok'}">${money(t.saldo)}</strong></div>
          </div>`).join('')}
      </section>`;
  },

  bind(el) {
    const { utils, ui, finance, db } = App;

    el.querySelectorAll('[data-mes]').forEach(b => b.addEventListener('click', () => {
      this.mes = utils.addMonths(this.mes, Number(b.dataset.mes));
      this.selecionados.clear();
      this.render(el);
    }));
    el.querySelector('[data-filtro]').addEventListener('change', e => {
      this.filtro = e.target.value;
      this.render(el);
    });
    el.querySelector('[data-tipo]').addEventListener('change', e => {
      this.tipo = e.target.value;
      this.render(el);
    });
    el.querySelector('[data-action="gerar"]').addEventListener('click', () => {
      const n = finance.gerarMes(this.mes);
      ui.toast(n ? `${n} mensalidade(s) criada(s)` : 'Todas as mensalidades do mês já existem');
      this.render(el);
    });
    el.querySelector('[data-action="avulsa"]').addEventListener('click', () => this.abrirAvulsa());

    // Seleção individual e "selecionar todos"
    el.querySelectorAll('[data-sel]').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) this.selecionados.add(cb.dataset.sel); else this.selecionados.delete(cb.dataset.sel);
      this.render(el);
    }));
    el.querySelector('[data-todos]')?.addEventListener('change', e => {
      const ids = this.visiveis().map(p => p.id);
      if (e.target.checked) ids.forEach(id => this.selecionados.add(id)); else this.selecionados.clear();
      this.render(el);
    });

    // Ações em lote
    el.querySelector('[data-lote="pagar"]')?.addEventListener('click', () => this.pagarSelecionados());
    el.querySelector('[data-lote="excluir"]')?.addEventListener('click', () => {
      const ids = [...this.selecionados];
      if (!confirm(`Excluir ${ids.length} cobrança(s) selecionada(s)?\n\nMensalidades excluídas podem ser criadas de novo em "Gerar mensalidades".`)) return;
      db.removeWhere('pagamentos', p => ids.includes(p.id));
      this.selecionados.clear();
      ui.toast(`${ids.length} cobrança(s) excluída(s)`);
      App.refresh();
    });

    // Cada item: abrir pagamento, editar, excluir
    el.querySelectorAll('[data-id]').forEach(item => {
      const id = item.dataset.id;
      item.querySelectorAll('[data-open]').forEach(area => {
        area.addEventListener('click', () => this.abrirPagamento(id));
        area.addEventListener('keydown', e => { if (e.key === 'Enter') this.abrirPagamento(id); });
      });
    });
    el.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => this.abrirEdicao(b.dataset.editar)));
    el.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', () => this.excluir(b.dataset.excluir)));
  },

  /** Excluir uma cobrança. */
  excluir(id) {
    const { db, utils, ui } = App;
    const p = db.get('pagamentos', id);
    const aluna = db.get('alunas', p.alunaId);
    if (!confirm(`Excluir a cobrança de ${utils.money(p.valor)} de ${aluna?.nome || 'aluna removida'}?\n\nSe for uma mensalidade, "Gerar mensalidades" pode criá-la de novo.`)) return;
    db.remove('pagamentos', id);
    this.selecionados.delete(id);
    ui.close(); ui.toast('Cobrança excluída'); App.refresh();
  },

  /** Marcar várias cobranças como pagas de uma vez. */
  pagarSelecionados() {
    const { db, utils, ui } = App;
    const abertas = [...this.selecionados].map(id => db.get('pagamentos', id)).filter(p => p && !p.pagoEm);
    if (!abertas.length) { ui.toast('As selecionadas já estão pagas'); return; }
    const total = abertas.reduce((t, p) => t + Number(p.valor || 0), 0);
    const formas = ['Pix', 'Dinheiro', 'Cartão', 'Transferência'].map(f => ({ value: f, label: f }));

    ui.openForm({
      title: 'Marcar como pagas',
      submitLabel: `Confirmar ${abertas.length} pagamento(s)`,
      body: `
        <div class="info"><span>Cobranças em aberto selecionadas</span><strong>${abertas.length}</strong></div>
        <div class="info"><span>Total</span><strong>${utils.money(total)}</strong></div>
        ${ui.field({ label: 'Data do pagamento', name: 'pagoEm', type: 'date', value: utils.today(), required: true })}
        ${ui.select({ label: 'Forma de pagamento', name: 'forma', options: formas, value: 'Pix', required: true })}`,
      onSubmit: values => {
        abertas.forEach(p => db.update('pagamentos', p.id, { pagoEm: values.pagoEm, forma: values.forma }));
        this.selecionados.clear();
        ui.toast(`${abertas.length} pagamento(s) registrado(s) ✅`);
        App.refresh();
      },
    });
  },

  /** Editar os dados da cobrança (valor, vencimento, descrição, tipo). */
  abrirEdicao(id) {
    const { db, utils, ui, finance } = App;
    const p = db.get('pagamentos', id);
    const aluna = db.get('alunas', p.alunaId);
    const ehMensalidade = finance.tipoCobranca(p) === 'mensalidade' && !p.descricao;

    ui.openForm({
      title: `Editar – ${aluna?.nome || 'cobrança'}`,
      submitLabel: 'Salvar alterações',
      body: `
        ${ehMensalidade
          ? `<div class="info"><span>Referente a</span><strong>Mensalidade de ${utils.esc(utils.monthLabel(p.competencia))}</strong></div>`
          : `${ui.field({ label: 'Descrição', name: 'descricao', value: p.descricao || '', required: true })}
             ${ui.select({ label: 'Tipo', name: 'tipo', value: finance.tipoCobranca(p), required: true,
               options: Object.entries(finance.TIPOS_COBRANCA).map(([value, t]) => ({ value, label: t.label })) })}`}
        ${ui.field({ label: 'Valor (R$)', name: 'valor', type: 'number', value: p.valor, required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
        ${ui.field({ label: 'Vencimento', name: 'vencimento', type: 'date', value: p.vencimento, required: true })}
        <button type="button" class="btn btn--danger btn--block" data-excluir-form>🗑️ Excluir cobrança</button>`,
      onReady: form => form.querySelector('[data-excluir-form]').addEventListener('click', () => this.excluir(id)),
      onSubmit: values => {
        const changes = { valor: utils.toNumber(values.valor), vencimento: values.vencimento };
        if (!ehMensalidade) {
          changes.descricao = values.descricao.trim();
          changes.tipo = values.tipo;
          changes.competencia = values.vencimento.slice(0, 7);
        }
        db.update('pagamentos', id, changes);
        ui.toast('Cobrança atualizada');
        App.refresh();
      },
    });
  },

  /** Registrar (ou desfazer) o pagamento de uma cobrança. */
  abrirPagamento(id) {
    const { db, utils, ui, finance } = App;
    const { esc } = utils;
    const p = db.get('pagamentos', id);
    const aluna = db.get('alunas', p.alunaId);
    const formas = ['Pix', 'Dinheiro', 'Cartão', 'Transferência'].map(f => ({ value: f, label: f }));
    const wpp = !p.pagoEm && aluna ? utils.whatsappLink(aluna.responsavel?.telefone, finance.mensagemCobranca(p)) : null;

    ui.openForm({
      title: aluna?.nome || 'Pagamento',
      submitLabel: p.pagoEm ? 'Salvar alterações' : 'Confirmar pagamento',
      body: `
        <div class="info"><span>Referente a</span><strong>${esc(p.descricao || utils.monthLabel(p.competencia))}</strong></div>
        <div class="info"><span>Vencimento</span><strong>${utils.dateBR(p.vencimento)}</strong></div>
        <div class="info"><span>Situação</span>${ui.badge(finance.status(p))}</div>
        ${wpp ? `<a class="btn btn--whatsapp btn--block" href="${wpp}" target="_blank" rel="noopener">💬 Enviar lembrete no WhatsApp</a>` : ''}
        <h3 class="sheet__subtitle">Registrar pagamento</h3>
        ${ui.field({ label: 'Valor (R$)', name: 'valor', type: 'number', value: p.valor, required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
        ${ui.field({ label: 'Data do pagamento', name: 'pagoEm', type: 'date', value: p.pagoEm || utils.today(), required: true })}
        ${ui.select({ label: 'Forma de pagamento', name: 'forma', options: formas, value: p.forma || 'Pix', required: true })}
        ${p.pagoEm ? '<button type="button" class="btn btn--ghost btn--block" data-desfazer>↩ Marcar como não pago</button>' : ''}`,
      onReady: form => {
        form.querySelector('[data-desfazer]')?.addEventListener('click', () => {
          db.update('pagamentos', id, { pagoEm: null, forma: '' });
          ui.close(); ui.toast('Pagamento desfeito'); App.refresh();
        });
      },
      onSubmit: values => {
        db.update('pagamentos', id, {
          valor: utils.toNumber(values.valor),
          pagoEm: values.pagoEm,
          forma: values.forma,
        });
        ui.toast('Pagamento registrado ✅');
        App.refresh();
      },
    });
  },

  /**
   * Cobrança fora da mensalidade (festival, figurino, espetáculo…).
   * alunaPadrao: já deixa a aluna escolhida (usado na tela Pagamentos).
   */
  abrirAvulsa(alunaPadrao = '') {
    const { db, utils, ui } = App;
    if (!this.mes) this.mes = utils.monthKey(); // aberto de outra tela (Início/Pagamentos)
    const alunas = db.all('alunas').filter(a => a.ativa !== false)
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map(a => ({ value: a.id, label: a.nome }));
    const vencimentoPadrao = this.mes === utils.monthKey() ? utils.today() : `${this.mes}-10`;

    ui.openForm({
      title: 'Cobrança de evento',
      submitLabel: 'Lançar cobrança',
      body: `
        <label class="field"><span>Para quem? *</span>
          <select name="alunaId" required>
            <option value="">Selecione…</option>
            <option value="__todas">Todas as alunas ativas</option>
            ${alunas.map(a => `<option value="${a.value}" ${a.value === alunaPadrao ? 'selected' : ''}>${utils.esc(a.label)}</option>`).join('')}
          </select>
        </label>
        ${ui.field({ label: 'Descrição', name: 'descricao', required: true, placeholder: 'Ex.: Figurino do festival, ingresso do espetáculo' })}
        ${ui.field({ label: 'Valor (R$)', name: 'valor', type: 'number', required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
        ${ui.field({ label: 'Vencimento', name: 'vencimento', type: 'date', value: vencimentoPadrao, required: true })}`,
      onSubmit: values => {
        const ids = values.alunaId === '__todas' ? alunas.map(a => a.value) : [values.alunaId];
        ids.forEach(alunaId => db.insert('pagamentos', {
          alunaId,
          tipo: 'evento',
          competencia: values.vencimento.slice(0, 7),
          descricao: values.descricao.trim(),
          valor: utils.toNumber(values.valor),
          vencimento: values.vencimento,
          pagoEm: null,
          forma: '',
        }));
        this.mes = values.vencimento.slice(0, 7);
        ui.toast(`${ids.length} cobrança(s) lançada(s)`);
        App.refresh();
      },
    });
  },
};
