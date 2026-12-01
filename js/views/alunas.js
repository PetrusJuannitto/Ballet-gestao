/**
 * Alunas: lista com busca, cadastro completo e ficha individual.
 */
App.views.alunas = {
  title: 'Alunas',
  filtro: { busca: '', turma: '', mostrarInativas: false },
  selecionados: new Set(),

  render(el) {
    const { db, utils, ui, finance } = App;
    const { esc } = utils;
    const turmas = db.all('turmas');
    const mes = utils.monthKey();
    const f = this.filtro;

    const termo = f.busca.trim().toLowerCase();
    const alunas = db.all('alunas')
      .filter(a => f.mostrarInativas || a.ativa !== false)
      .filter(a => !f.turma || a.turmaId === f.turma)
      .filter(a => !termo || a.nome.toLowerCase().includes(termo) || (a.responsavel?.nome || '').toLowerCase().includes(termo))
      .sort((a, b) => a.nome.localeCompare(b.nome));

    // Seleção: só vale para as alunas que estão na tela
    const visiveis = new Set(alunas.map(a => a.id));
    [...this.selecionados].forEach(id => { if (!visiveis.has(id)) this.selecionados.delete(id); });
    const qtdSel = this.selecionados.size;
    const todosMarcados = alunas.length > 0 && qtdSel === alunas.length;
    const marcadas = alunas.filter(a => this.selecionados.has(a.id));
    const algumaAtiva = marcadas.some(a => a.ativa !== false);
    const algumaInativa = marcadas.some(a => a.ativa === false);

    el.innerHTML = `
      <div class="toolbar">
        <input type="search" class="search" placeholder="🔍 Buscar aluna ou responsável" value="${esc(f.busca)}" data-busca>
        <div class="toolbar__row">
          <select data-turma>
            <option value="">Todas as turmas</option>
            ${turmas.map(t => `<option value="${t.id}" ${f.turma === t.id ? 'selected' : ''}>${esc(t.nome)}</option>`).join('')}
          </select>
          <button class="btn btn--primary" data-action="nova">+ Aluna</button>
        </div>
        <label class="check"><input type="checkbox" data-inativas ${f.mostrarInativas ? 'checked' : ''}><span>Mostrar inativas</span></label>
      </div>
      ${!turmas.length ? (db.isAdmin()
        ? `<p class="notice">💡 Dica: cadastre as <a href="#/turmas">turmas</a> antes, para escolher a turma de cada aluna.</p>`
        : `<p class="notice">💡 Ainda não há turmas. Peça para a administração cadastrar as turmas.</p>`) : ''}
      ${alunas.length ? `
      <div class="select-bar ${qtdSel ? 'is-active' : ''}">
        <label class="check"><input type="checkbox" data-todos ${todosMarcados ? 'checked' : ''}>
          <span>${qtdSel ? `<strong>${qtdSel}</strong> selecionada(s)` : 'Selecionar todas'}</span></label>
        ${qtdSel ? `
          <div class="select-bar__actions">
            ${algumaAtiva ? '<button class="btn btn--small" data-lote="inativar">Inativar</button>' : ''}
            ${algumaInativa ? '<button class="btn btn--small" data-lote="ativar">Reativar</button>' : ''}
            ${db.isAdmin() ? '<button class="btn btn--small btn--danger" data-lote="excluir">🗑 Excluir</button>' : ''}
          </div>` : ''}
      </div>
      <ul class="list list--cards">${alunas.map(a => {
        const turma = db.get('turmas', a.turmaId);
        const idade = utils.age(a.nascimento);
        const pag = db.all('pagamentos').find(p => p.alunaId === a.id && p.competencia === mes && !p.descricao);
        const status = a.ativa === false ? 'inativa' : (pag ? finance.status(pag) : null);
        return `
        <li class="list__item list__item--click ${this.selecionados.has(a.id) ? 'is-selected' : ''}" data-id="${a.id}" tabindex="0" role="button">
          <input type="checkbox" class="list__check" data-sel="${a.id}" ${this.selecionados.has(a.id) ? 'checked' : ''}
                 aria-label="Selecionar ${esc(a.nome)}">
          <div class="avatar">${esc(a.nome.charAt(0).toUpperCase())}</div>
          <div class="list__main">
            <strong>${esc(a.nome)}</strong>
            <small>${esc(turma?.nome || 'Sem turma')}${idade !== null ? ` · ${idade} anos` : ''}</small>
          </div>
          ${status ? ui.badge(status) : ''}
        </li>`;
      }).join('')}</ul>
      <p class="muted center">${alunas.length} aluna${alunas.length === 1 ? '' : 's'}</p>`
        : ui.empty('🩰', termo || f.turma ? 'Nenhuma aluna encontrada com esse filtro.' : 'Nenhuma aluna cadastrada ainda.')}`;

    el.querySelector('[data-busca]').addEventListener('input', e => {
      f.busca = e.target.value;
      this.render(el);
      const input = el.querySelector('[data-busca]');
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    });
    el.querySelector('[data-turma]').addEventListener('change', e => { f.turma = e.target.value; this.render(el); });
    el.querySelector('[data-inativas]').addEventListener('change', e => { f.mostrarInativas = e.target.checked; this.render(el); });
    el.querySelector('[data-action="nova"]').addEventListener('click', () => this.abrirFormulario());
    el.querySelectorAll('[data-id]').forEach(item => {
      const open = () => this.abrirFicha(item.dataset.id);
      item.addEventListener('click', e => { if (!e.target.closest('[data-sel]')) open(); });
      item.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.target.closest('[data-sel]')) open(); });
    });

    // Seleção individual e "selecionar todas"
    el.querySelectorAll('[data-sel]').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) this.selecionados.add(cb.dataset.sel); else this.selecionados.delete(cb.dataset.sel);
      this.render(el);
    }));
    el.querySelector('[data-todos]')?.addEventListener('change', e => {
      if (e.target.checked) alunas.forEach(a => this.selecionados.add(a.id)); else this.selecionados.clear();
      this.render(el);
    });

    // Ações em lote
    const lote = (acao, fn) => el.querySelector(`[data-lote="${acao}"]`)?.addEventListener('click', fn);
    lote('inativar', () => {
      const ids = marcadas.filter(a => a.ativa !== false).map(a => a.id);
      if (!confirm(`Inativar ${ids.length} aluna(s)?\n\nElas saem das listas e das próximas mensalidades, mas o histórico fica guardado.`)) return;
      ids.forEach(id => db.update('alunas', id, { ativa: false }));
      this.selecionados.clear(); ui.toast(`${ids.length} aluna(s) inativada(s)`); App.refresh();
    });
    lote('ativar', () => {
      const ids = marcadas.filter(a => a.ativa === false).map(a => a.id);
      ids.forEach(id => db.update('alunas', id, { ativa: true }));
      this.selecionados.clear(); ui.toast(`${ids.length} aluna(s) reativada(s)`); App.refresh();
    });
    lote('excluir', () => {
      const ids = marcadas.map(a => a.id);
      if (!confirm(`Excluir ${ids.length} aluna(s) e todo o histórico delas (pagamentos e contratos)?\n\nEsta ação não pode ser desfeita. Para quem saiu da escola, prefira "Inativar".`)) return;
      ids.forEach(id => this.excluirAluna(id));
      this.selecionados.clear(); ui.toast(`${ids.length} aluna(s) excluída(s)`); App.refresh();
    });
  },

  /** Exclui a aluna e tudo ligado a ela (pagamentos, contratos e presenças). */
  excluirAluna(id) {
    const { db } = App;
    db.removeWhere('pagamentos', p => p.alunaId === id);
    db.removeWhere('contratos', c => c.alunaId === id);
    db.all('presencas').forEach(p => {
      if (p.presentes.includes(id)) db.update('presencas', p.id, { presentes: p.presentes.filter(x => x !== id) });
    });
    db.remove('alunas', id);
  },

  abrirFormulario(id) {
    const { db, utils, ui } = App;
    const a = id ? db.get('alunas', id) : { diaVencimento: 10, dataMatricula: utils.today(), ativa: true, responsavel: {} };
    const r = a.responsavel || {};
    const turmas = db.all('turmas').map(t => ({ value: t.id, label: `${t.nome} (${utils.money(t.mensalidade)})` }));

    ui.openForm({
      title: id ? 'Editar aluna' : 'Nova aluna',
      body: `
        <h3 class="sheet__subtitle">🩰 Aluna</h3>
        ${ui.field({ label: 'Nome completo', name: 'nome', value: a.nome, required: true })}
        ${ui.field({ label: 'Data de nascimento', name: 'nascimento', type: 'date', value: a.nascimento })}
        ${ui.select({ label: 'Turma', name: 'turmaId', options: turmas, value: a.turmaId, empty: turmas.length ? 'Selecione…' : 'Cadastre uma turma primeiro' })}

        <h3 class="sheet__subtitle">👩 Responsável</h3>
        ${ui.field({ label: 'Nome do responsável', name: 'respNome', value: r.nome, required: true, hint: 'Se a aluna for adulta, repita o nome dela.' })}
        ${ui.field({ label: 'WhatsApp', name: 'respTelefone', type: 'tel', value: r.telefone, required: true, placeholder: '(77) 99999-9999', attrs: 'inputmode="tel"' })}
        ${ui.field({ label: 'CPF', name: 'respCpf', value: r.cpf, placeholder: '000.000.000-00', attrs: 'inputmode="numeric"', hint: 'Usado no contrato.' })}
        ${ui.field({ label: 'E-mail', name: 'respEmail', type: 'email', value: r.email })}
        ${ui.field({ label: 'Endereço', name: 'endereco', value: a.endereco })}

        <h3 class="sheet__subtitle">💰 Mensalidade</h3>
        <div class="grid-2">
          ${ui.field({ label: 'Valor próprio (R$)', name: 'mensalidade', type: 'number', value: a.mensalidade, attrs: 'min="0" step="0.01" inputmode="decimal"', hint: 'Vazio = valor da turma' })}
          ${ui.field({ label: 'Dia do vencimento', name: 'diaVencimento', type: 'number', value: a.diaVencimento, required: true, attrs: 'min="1" max="31"' })}
        </div>
        ${ui.field({ label: 'Data da matrícula', name: 'dataMatricula', type: 'date', value: a.dataMatricula, required: true })}

        <h3 class="sheet__subtitle">📝 Outras informações</h3>
        ${ui.field({ label: 'Saúde (alergias, restrições, medicamentos)', name: 'saude', type: 'textarea', value: a.saude })}
        ${ui.checkbox({ label: 'Autoriza uso de imagem em fotos e vídeos da escola', name: 'autorizaImagem', checked: a.autorizaImagem })}
        ${ui.field({ label: 'Observações', name: 'observacoes', type: 'textarea', value: a.observacoes })}
        ${id ? ui.checkbox({ label: 'Aluna ativa', name: 'ativa', checked: a.ativa !== false }) : ''}`,
      onSubmit: values => {
        const aluna = {
          nome: values.nome.trim(),
          nascimento: values.nascimento,
          turmaId: values.turmaId,
          responsavel: {
            nome: values.respNome.trim(),
            telefone: values.respTelefone.trim(),
            cpf: values.respCpf.trim(),
            email: values.respEmail.trim(),
          },
          endereco: values.endereco.trim(),
          mensalidade: values.mensalidade ? utils.toNumber(values.mensalidade) : '',
          diaVencimento: Number(values.diaVencimento) || 10,
          dataMatricula: values.dataMatricula,
          saude: values.saude.trim(),
          autorizaImagem: values.autorizaImagem === 'on',
          observacoes: values.observacoes.trim(),
          ativa: id ? values.ativa === 'on' : true,
        };
        if (id) {
          db.update('alunas', id, aluna);
        } else {
          db.insert('alunas', aluna);
          App.finance.gerarMes(utils.monthKey()); // já cria a mensalidade do mês
        }
        ui.toast(id ? 'Dados atualizados' : 'Aluna cadastrada 🩰');
        App.refresh();
      },
    });
  },

  abrirFicha(id) {
    const { db, utils, ui, finance } = App;
    const { esc, money } = utils;
    const admin = db.isAdmin(); // equipe: sem valores, histórico, contrato nem exclusão
    const a = db.get('alunas', id);
    const r = a.responsavel || {};
    const turma = db.get('turmas', a.turmaId);

    const pagamentos = db.all('pagamentos').filter(p => p.alunaId === id)
      .sort((x, y) => y.vencimento.localeCompare(x.vencimento));
    const emAberto = pagamentos.filter(p => finance.status(p) !== 'pago')
      .reduce((t, p) => t + Number(p.valor || 0), 0);

    const chamadas = db.all('presencas').filter(p => p.turmaId === a.turmaId && (!a.dataMatricula || p.data >= a.dataMatricula));
    const presencas = chamadas.filter(p => p.presentes.includes(id)).length;
    const frequencia = chamadas.length ? Math.round((presencas / chamadas.length) * 100) : null;

    const wpp = utils.whatsappLink(r.telefone, `Olá, ${(r.nome || '').split(' ')[0]}! `);
    const linha = (rotulo, valor) => valor ? `<div class="info"><span>${rotulo}</span><strong>${esc(valor)}</strong></div>` : '';

    ui.openSheet({
      title: a.nome,
      body: `
        <div class="profile">
          <div class="avatar avatar--big">${esc(a.nome.charAt(0).toUpperCase())}</div>
          <div>
            <p><strong>${esc(turma?.nome || 'Sem turma')}</strong></p>
            <p class="muted">${a.nascimento ? `${utils.age(a.nascimento)} anos · nasceu em ${utils.dateBR(a.nascimento)}` : ''}</p>
            ${a.ativa === false ? ui.badge('inativa') : ''}
          </div>
        </div>

        <div class="stats stats--small">
          <div class="stat"><strong>${frequencia === null ? '—' : frequencia + '%'}</strong><span>frequência</span></div>
          ${admin ? `<div class="stat"><strong class="${emAberto ? 'text-danger' : 'text-ok'}">${money(emAberto)}</strong><span>em aberto</span></div>` : ''}
        </div>

        <h3 class="sheet__subtitle">👩 Responsável</h3>
        ${linha('Nome', r.nome)}${linha('WhatsApp', r.telefone)}${linha('CPF', r.cpf)}${linha('E-mail', r.email)}${linha('Endereço', a.endereco)}

        <h3 class="sheet__subtitle">💰 Matrícula</h3>
        ${admin ? linha('Mensalidade', money(finance.valorMensalidade(a))) : ''}
        ${linha('Vencimento', `todo dia ${a.diaVencimento}`)}
        ${linha('Matrícula', utils.dateBR(a.dataMatricula))}
        ${linha('Uso de imagem', a.autorizaImagem ? 'Autorizado' : 'Não autorizado')}
        ${a.saude ? `<div class="notice notice--health">🩺 <strong>Saúde:</strong> ${esc(a.saude)}</div>` : ''}
        ${a.observacoes ? `<p class="muted">📝 ${esc(a.observacoes)}</p>` : ''}

        <div class="actions actions--wrap">
          ${wpp ? `<a class="btn btn--whatsapp" href="${wpp}" target="_blank" rel="noopener">WhatsApp</a>` : ''}
          <button class="btn btn--ghost" data-acao="editar">Editar</button>
          ${admin ? '<button class="btn btn--ghost" data-acao="contrato">📄 Contrato</button>' : ''}
        </div>

        ${admin ? `
        <h3 class="sheet__subtitle">Histórico de pagamentos</h3>
        ${pagamentos.length ? `<ul class="list list--compact">${pagamentos.slice(0, 12).map(p => `
          <li class="list__item">
            <div><span>${esc(p.descricao || utils.monthLabel(p.competencia))}</span>
            <small>${p.pagoEm ? `pago em ${utils.dateBR(p.pagoEm)}${p.forma ? ' · ' + esc(p.forma) : ''}` : `vence ${utils.dateBR(p.vencimento)}`}</small></div>
            <div class="right"><strong>${money(p.valor)}</strong>${ui.badge(finance.status(p))}</div>
          </li>`).join('')}</ul>` : '<p class="muted">Nenhum pagamento lançado.</p>'}

        <button class="btn btn--danger btn--block" data-acao="excluir">Excluir aluna</button>` : ''}`,
      onReady: root => {
        root.querySelector('[data-acao="editar"]').addEventListener('click', () => this.abrirFormulario(id));
        root.querySelector('[data-acao="contrato"]')?.addEventListener('click', () => App.views.contratos.abrirFormulario(id));
        root.querySelector('[data-acao="excluir"]')?.addEventListener('click', () => {
          if (!confirm(`Excluir ${a.nome} e todo o histórico dela (pagamentos e contratos)?\n\nDica: para quem saiu da escola, use "Editar" e desmarque "Aluna ativa". Assim o histórico fica guardado.`)) return;
          this.excluirAluna(id);
          this.selecionados.delete(id);
          ui.close(); ui.toast('Aluna excluída'); App.refresh();
        });
      },
    });
  },
};
