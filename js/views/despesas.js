/**
 * Despesas: controle de tudo que sai (aluguel, contas, figurinos, professoras…).
 * Visão por mês, resultado (entrou − saiu), total por categoria e despesas fixas mensais.
 */
App.views.despesas = {
  title: 'Despesas',
  mes: null,
  filtro: 'todos', // todos | aberto | pago
  FORMAS: ['Pix', 'Dinheiro', 'Cartão de débito', 'Cartão de crédito', 'Boleto', 'Transferência', 'Débito automático'],

  render(el) {
    const { db, utils, ui, finance } = App;
    const { esc, money } = utils;
    if (!this.mes) this.mes = utils.monthKey();

    // A tabela ainda não foi criada no Supabase
    if (!db.available('despesas')) {
      el.innerHTML = `
        <section class="card">
          <h2>🔧 Falta um passo para usar as despesas</h2>
          <p>A tabela de despesas ainda não existe no banco de dados.</p>
          <ol class="steps">
            <li>Abra o <strong>Supabase</strong> → <strong>SQL Editor</strong> → <strong>New query</strong>.</li>
            <li>Cole o conteúdo do arquivo <code>supabase/02-despesas.sql</code> e clique em <strong>Run</strong>.</li>
            <li>Volte aqui e atualize a página.</li>
          </ol>
        </section>`;
      return;
    }

    const resumo = finance.resumoDespesas(this.mes);
    const balanco = finance.balanco(this.mes);
    const fixasPendentes = (db.config().despesasFixas || [])
      .filter(f => f.ativa !== false && (!f.inicio || f.inicio <= this.mes))
      .filter(f => !db.get('despesas', `f-${f.id}-${this.mes}`)).length;

    const lista = db.all('despesas')
      .filter(d => d.competencia === this.mes)
      .filter(d => this.filtro === 'todos' || (this.filtro === 'pago' ? d.pagoEm : !d.pagoEm))
      .sort((a, b) => {
        const ordem = { atrasado: 0, pendente: 1, pago: 2 };
        return ordem[finance.status(a)] - ordem[finance.status(b)] ||
          (a.vencimento || '').localeCompare(b.vencimento || '');
      });

    const maiorCategoria = resumo.porCategoria[0]?.valor || 1;

    el.innerHTML = `
      <div class="month-nav">
        <button class="icon-btn" data-mes="-1" aria-label="Mês anterior">‹</button>
        <h2>${esc(utils.monthLabel(this.mes))}</h2>
        <button class="icon-btn" data-mes="1" aria-label="Próximo mês">›</button>
      </div>

      <section class="card">
        <div class="card__head"><h2>📊 Resultado do mês</h2></div>
        <div class="money-row"><span>Entrou (mensalidades pagas)</span><strong class="text-ok">${money(balanco.entrou)}</strong></div>
        <div class="money-row"><span>Saiu (despesas pagas)</span><strong class="text-danger">− ${money(balanco.saiu)}</strong></div>
        <div class="money-row money-row--total"><span>Saldo</span>
          <strong class="${balanco.saldo < 0 ? 'text-danger' : 'text-ok'}">${money(balanco.saldo)}</strong></div>
        <p class="muted">Previsto para o mês, se tudo for pago: <strong>${money(balanco.saldoPrevisto)}</strong></p>
      </section>

      <section class="card">
        <div class="card__head"><h2>💸 Despesas</h2><span class="count">${resumo.quantidade}</span></div>
        <div class="money-row"><span>Total do mês</span><strong>${money(resumo.total)}</strong></div>
        <div class="money-row"><span>Já pago</span><strong class="text-ok">${money(resumo.pago)}</strong></div>
        <div class="money-row"><span>A pagar</span><strong>${money(resumo.aPagar)}</strong></div>
        ${resumo.vencido ? `<div class="money-row"><span>Vencido</span><strong class="text-danger">${money(resumo.vencido)}</strong></div>` : ''}
        ${resumo.porCategoria.length ? `
          <h3 class="sheet__subtitle">Por categoria</h3>
          <ul class="cat-bars">${resumo.porCategoria.map(c => `
            <li>
              <div class="cat-bars__label"><span>${c.icon} ${esc(c.label)}</span><strong>${money(c.valor)}</strong></div>
              <div class="cat-bars__bar"><div style="width:${Math.max(4, Math.round((c.valor / maiorCategoria) * 100))}%"></div></div>
            </li>`).join('')}
          </ul>` : ''}
      </section>

      <div class="toolbar__row">
        <button class="btn btn--ghost" data-action="fixas">📌 Despesas fixas</button>
        <button class="btn btn--primary" data-action="nova">+ Nova despesa</button>
      </div>
      ${fixasPendentes ? `<button class="btn btn--ghost btn--block" data-action="lancar-fixas">↻ Lançar ${fixasPendentes} despesa(s) fixa(s) neste mês</button>` : ''}

      <div class="segmented" role="tablist">
        ${[['todos', 'Todas'], ['aberto', 'A pagar'], ['pago', 'Pagas']].map(([v, l]) =>
          `<button role="tab" class="${this.filtro === v ? 'is-active' : ''}" data-filtro="${v}">${l}</button>`).join('')}
      </div>

      ${lista.length ? `<ul class="list list--cards">${lista.map(d => {
        const cat = finance.categoria(d.categoria);
        const st = finance.status(d);
        const rotulo = { pago: 'Paga', pendente: 'A pagar', atrasado: 'Vencida' }[st];
        return `
        <li class="list__item list__item--click" data-id="${d.id}" tabindex="0" role="button">
          <span class="avatar avatar--icon" aria-hidden="true">${cat.icon}</span>
          <div class="list__main">
            <strong>${esc(d.descricao)}${d.fixaId ? ' <span class="tag">fixa</span>' : ''}</strong>
            <small>${esc(cat.label)}${d.forma ? ` · ${esc(d.forma)}` : ''} ·${d.pagoEm ? `paga em ${utils.dateBR(d.pagoEm)}` : `vence ${utils.dateBR(d.vencimento)}`}</small>
          </div>
          <div class="right"><strong>${money(d.valor)}</strong>${ui.badge(st, rotulo)}</div>
        </li>`;
      }).join('')}</ul>`
        : ui.empty('💸', this.filtro === 'todos'
          ? 'Nenhuma despesa lançada neste mês.<br>Toque em "+ Nova despesa" para registrar um gasto.'
          : 'Nenhuma despesa com esse filtro.')}`;

    el.querySelectorAll('[data-mes]').forEach(b => b.addEventListener('click', () => {
      this.mes = utils.addMonths(this.mes, Number(b.dataset.mes));
      this.render(el);
    }));
    el.querySelectorAll('[data-filtro]').forEach(b => b.addEventListener('click', () => {
      this.filtro = b.dataset.filtro;
      this.render(el);
    }));
    el.querySelector('[data-action="nova"]').addEventListener('click', () => this.abrirDespesa());
    el.querySelector('[data-action="fixas"]').addEventListener('click', () => this.abrirFixas());
    el.querySelector('[data-action="lancar-fixas"]')?.addEventListener('click', () => {
      const n = finance.gerarDespesasFixas(this.mes);
      ui.toast(`${n} despesa(s) fixa(s) lançada(s)`);
      this.render(el);
    });
    el.querySelectorAll('[data-id]').forEach(item => {
      const open = () => this.abrirDespesa(item.dataset.id);
      item.addEventListener('click', open);
      item.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
    });
  },

  /** Lançar uma despesa nova ou editar/pagar uma existente. */
  abrirDespesa(id) {
    const { db, utils, ui, finance } = App;
    const d = id ? db.get('despesas', id) : null;
    const categorias = finance.CATEGORIAS.map(([value, label, icon]) => ({ value, label: `${icon} ${label}` }));
    const formas = this.FORMAS.map(f => ({ value: f, label: f }));
    const vencimentoPadrao = this.mes === utils.monthKey() ? utils.today() : `${this.mes}-10`;
    const paga = Boolean(d?.pagoEm);

    ui.openForm({
      title: d ? 'Editar despesa' : 'Nova despesa',
      submitLabel: d ? 'Salvar' : 'Lançar despesa',
      body: `
        ${d?.fixaId ? '<p class="notice">📌 Despesa fixa mensal. Mudanças aqui valem só para este mês.</p>' : ''}
        ${ui.field({ label: 'Descrição', name: 'descricao', value: d?.descricao || '', required: true, placeholder: 'Ex.: Conta de luz, tecido do figurino…' })}
        ${ui.select({ label: 'Categoria', name: 'categoria', options: categorias, value: d?.categoria || '', required: true })}
        ${ui.field({ label: 'Valor (R$)', name: 'valor', type: 'number', value: d?.valor ?? '', required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
        ${ui.field({ label: 'Vencimento (ou data do gasto)', name: 'vencimento', type: 'date', value: d?.vencimento || vencimentoPadrao, required: true })}
        <div class="grid-2">
          ${ui.select({ label: 'Forma de pagamento', name: 'forma', options: formas, value: d?.forma || 'Pix', required: true })}
          ${ui.field({ label: 'Pago a quem? (opcional)', name: 'fornecedor', value: d?.fornecedor || '', placeholder: 'Ex.: Coelba, loja…' })}
        </div>

        <label class="check check--big"><input type="checkbox" name="paga" ${paga ? 'checked' : ''}><span>Já está paga</span></label>
        <div data-pagamento ${paga ? '' : 'hidden'}>
          ${ui.field({ label: 'Data do pagamento', name: 'pagoEm', type: 'date', value: d?.pagoEm || utils.today() })}
        </div>

        ${ui.field({ label: 'Observações', name: 'observacoes', type: 'textarea', value: d?.observacoes || '' })}
        ${d ? '<button type="button" class="btn btn--danger btn--block" data-excluir>Excluir despesa</button>' : ''}`,
      onReady: form => {
        const bloco = form.querySelector('[data-pagamento]');
        const check = form.querySelector('[name="paga"]');
        const sync = () => {
          bloco.hidden = !check.checked;
          bloco.querySelector('[name="pagoEm"]').required = check.checked;
        };
        check.addEventListener('change', sync);
        sync();

        form.querySelector('[data-excluir]')?.addEventListener('click', () => {
          const aviso = d.fixaId ? '\n\nÉ uma despesa fixa: o botão "Lançar despesas fixas" pode criá-la de novo neste mês.' : '';
          if (!confirm(`Excluir a despesa "${d.descricao}" de ${utils.money(d.valor)}?${aviso}`)) return;
          db.remove('despesas', id);
          ui.close(); ui.toast('Despesa excluída'); App.refresh();
        });
      },
      onSubmit: values => {
        const dados = {
          descricao: values.descricao.trim(),
          categoria: values.categoria,
          valor: utils.toNumber(values.valor),
          vencimento: values.vencimento,
          competencia: values.vencimento.slice(0, 7),
          fornecedor: (values.fornecedor || '').trim(),
          pagoEm: values.paga ? values.pagoEm : null,
          forma: values.forma,
          observacoes: (values.observacoes || '').trim(),
        };
        if (d) db.update('despesas', id, dados);
        else db.insert('despesas', { ...dados, fixaId: null });
        this.mes = dados.competencia;
        ui.toast(d ? 'Despesa atualizada' : 'Despesa lançada 💸');
        App.refresh();
      },
    });
  },

  /** Despesas que se repetem todo mês (aluguel, internet, salário…). */
  abrirFixas() {
    const { db, utils, ui, finance } = App;
    const { esc, money } = utils;
    const fixas = db.config().despesasFixas || [];
    const totalAtivas = fixas.filter(f => f.ativa !== false).reduce((t, f) => t + Number(f.valor || 0), 0);

    ui.openSheet({
      title: 'Despesas fixas',
      body: `
        <p class="muted">Gastos que se repetem todo mês. Eles são lançados sozinhos no início de cada mês, e você só marca como pagos.</p>
        ${fixas.length ? `
          <ul class="list">${fixas.map(f => {
            const cat = finance.categoria(f.categoria);
            return `
            <li class="list__item list__item--click" data-fixa="${f.id}" tabindex="0" role="button">
              <span class="avatar avatar--icon" aria-hidden="true">${cat.icon}</span>
              <div class="list__main"><strong>${esc(f.descricao)}</strong>
                <small>todo dia ${esc(f.dia)} · ${esc(cat.label)}${f.forma ? ` · ${esc(f.forma)}` : ''}</small></div>
              <div class="right"><strong>${money(f.valor)}</strong>${f.ativa === false ? ui.badge('inativa', 'Pausada') : ''}</div>
            </li>`;
          }).join('')}</ul>
          <div class="money-row money-row--total"><span>Total fixo por mês</span><strong>${money(totalAtivas)}</strong></div>`
          : ui.empty('📌', 'Nenhuma despesa fixa ainda.<br>Ex.: aluguel, internet, salário da auxiliar.')}
        <button type="button" class="btn btn--primary btn--block" data-nova-fixa>+ Nova despesa fixa</button>`,
      onReady: root => {
        root.querySelector('[data-nova-fixa]').addEventListener('click', () => this.abrirFixa());
        root.querySelectorAll('[data-fixa]').forEach(item => {
          const open = () => this.abrirFixa(item.dataset.fixa);
          item.addEventListener('click', open);
          item.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
        });
      },
    });
  },

  /** Criar ou editar uma despesa fixa. */
  abrirFixa(id) {
    const { db, utils, ui, finance } = App;
    const fixas = [...(db.config().despesasFixas || [])];
    const f = id ? fixas.find(x => x.id === id) : null;
    const categorias = finance.CATEGORIAS.map(([value, label, icon]) => ({ value, label: `${icon} ${label}` }));

    ui.openForm({
      title: f ? 'Editar despesa fixa' : 'Nova despesa fixa',
      submitLabel: 'Salvar',
      body: `
        ${ui.field({ label: 'Descrição', name: 'descricao', value: f?.descricao || '', required: true, placeholder: 'Ex.: Aluguel da sala' })}
        ${ui.select({ label: 'Categoria', name: 'categoria', options: categorias, value: f?.categoria || '', required: true })}
        ${ui.field({ label: 'Valor por mês (R$)', name: 'valor', type: 'number', value: f?.valor ?? '', required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
        ${ui.field({ label: 'Dia do vencimento', name: 'dia', type: 'number', value: f?.dia || 10, required: true, attrs: 'min="1" max="31" inputmode="numeric"' })}
        ${ui.select({ label: 'Forma de pagamento', name: 'forma', value: f?.forma || 'Pix', required: true,
          options: this.FORMAS.map(x => ({ value: x, label: x })) })}
        ${ui.field({ label: 'Pago a quem? (opcional)', name: 'fornecedor', value: f?.fornecedor || '' })}
        ${ui.checkbox({ label: 'Ativa (lançar todo mês)', name: 'ativa', checked: f ? f.ativa !== false : true })}
        ${f ? '<p class="muted">Mudanças valem dos próximos lançamentos em diante. Meses já lançados não mudam.</p>' : ''}
        ${f ? '<button type="button" class="btn btn--danger btn--block" data-excluir>Excluir despesa fixa</button>' : ''}`,
      onReady: form => {
        form.querySelector('[data-excluir]')?.addEventListener('click', () => {
          if (!confirm(`Excluir a despesa fixa "${f.descricao}"?\n\nOs meses já lançados continuam na lista.`)) return;
          db.saveConfig({ despesasFixas: fixas.filter(x => x.id !== id) });
          ui.toast('Despesa fixa excluída');
          App.refresh();
          this.abrirFixas();
        });
      },
      onSubmit: values => {
        const dados = {
          descricao: values.descricao.trim(),
          categoria: values.categoria,
          valor: utils.toNumber(values.valor),
          dia: Math.min(31, Math.max(1, Number(values.dia) || 10)),
          fornecedor: (values.fornecedor || '').trim(),
          forma: values.forma,
          ativa: Boolean(values.ativa),
        };
        if (f) Object.assign(f, dados);
        // "inicio": só lança a partir do mês em que foi criada (não cria gastos no passado)
        else fixas.push({ id: utils.uid(), inicio: utils.monthKey(), ...dados });
        db.saveConfig({ despesasFixas: fixas });

        const n = finance.gerarDespesasFixas(utils.monthKey());
        ui.toast(n ? `Salva e lançada em ${utils.monthLabel(utils.monthKey())}` : 'Despesa fixa salva');
        App.refresh();
        this.abrirFixas();
        return false; // a lista de fixas já foi reaberta
      },
    });
  },
};
