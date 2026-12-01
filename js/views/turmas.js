/**
 * Turmas: cadastro (dias, horário, mensalidade) e lista de chamada.
 */
App.views.turmas = {
  title: 'Turmas',
  selecionados: new Set(),

  render(el) {
    const { db, utils, ui } = App;
    const { esc, money } = utils;
    const turmas = [...db.all('turmas')].sort((a, b) => a.nome.localeCompare(b.nome));
    const ids = new Set(turmas.map(t => t.id));
    [...this.selecionados].forEach(id => { if (!ids.has(id)) this.selecionados.delete(id); });
    const qtdSel = this.selecionados.size;
    const admin = db.isAdmin(); // equipe: só vê as turmas e faz a chamada

    el.innerHTML = `
      ${admin ? `<div class="toolbar">
        <button class="btn btn--primary btn--block" data-action="nova">+ Nova turma</button>
      </div>` : ''}
      ${turmas.length ? `
      ${admin ? `<div class="select-bar ${qtdSel ? 'is-active' : ''}">
        <label class="check"><input type="checkbox" data-todos ${qtdSel === turmas.length ? 'checked' : ''}>
          <span>${qtdSel ? `<strong>${qtdSel}</strong> selecionada(s)` : 'Selecionar todas'}</span></label>
        ${qtdSel ? `
          <div class="select-bar__actions">
            <button class="btn btn--small btn--danger" data-lote="excluir">🗑 Excluir</button>
          </div>` : ''}
      </div>` : ''}
      <ul class="list list--cards list--acoes-abaixo list--linhas list--turmas">${turmas.map(t => {
        const qtd = db.all('alunas').filter(a => a.turmaId === t.id && a.ativa !== false).length;
        const dias = utils.DIAS_SEMANA.every(d => (t.dias || []).includes(d.id))
          ? 'Seg a sex'
          : (t.dias || []).map(d => utils.DIAS_SEMANA.find(x => x.id === d)?.nome).filter(Boolean).join(', ');
        const horario = t.horaInicio ? `${t.horaInicio}${t.horaFim ? ' às ' + t.horaFim : ''}` : '—';
        const marcada = this.selecionados.has(t.id);
        return `
        <li class="list__item ${marcada ? 'is-selected' : ''}">
          ${admin ? `<input type="checkbox" class="list__check" data-sel="${t.id}" ${marcada ? 'checked' : ''}
                 aria-label="Selecionar ${esc(t.nome)}">` : ''}
          <dl class="list__main resumo">
            <div><dt>Turma:</dt><dd title="${esc(t.nome)}"><strong>${esc(t.nome)}</strong></dd></div>
            <div><dt>Nível:</dt><dd>${esc(t.nivel || '—')}</dd></div>
            <div><dt>Dias:</dt><dd title="${esc(dias)}">${esc(dias || '—')}</dd></div>
            <div><dt>Horário:</dt><dd>${esc(horario)}</dd></div>
            <div><dt>Alunas:</dt><dd>${qtd}</dd></div>
            ${admin ? `<div><dt>Mensalidade:</dt><dd>${money(t.mensalidade)}</dd></div>` : ''}
          </dl>
          <div class="row-actions">
            <button class="btn btn--small btn--primary" data-action="chamada" data-id="${t.id}">✔ Chamada</button>
            ${admin ? `<button class="icon-btn icon-btn--small" data-action="editar" data-id="${t.id}" aria-label="Editar" title="Editar">✏️</button>` : ''}
          </div>
        </li>`;      }).join('')}</ul>`
        : ui.empty('📅', admin
          ? 'Nenhuma turma cadastrada ainda.<br>Comece criando as turmas: Iniciante, Pré-intermediário, Intermediário e Avançado.'
          : 'Nenhuma turma cadastrada ainda.<br>Peça para a administração cadastrar as turmas.')}`;

    el.querySelector('[data-action="nova"]')?.addEventListener('click', () => this.abrirFormulario());
    el.querySelectorAll('[data-action="editar"]').forEach(b => b.addEventListener('click', () => this.abrirFormulario(b.dataset.id)));
    el.querySelectorAll('[data-action="chamada"]').forEach(b => b.addEventListener('click', () => this.abrirChamada(b.dataset.id)));

    // Seleção individual, "selecionar todas" e exclusão em lote
    el.querySelectorAll('[data-sel]').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) this.selecionados.add(cb.dataset.sel); else this.selecionados.delete(cb.dataset.sel);
      this.render(el);
    }));
    el.querySelector('[data-todos]')?.addEventListener('change', e => {
      if (e.target.checked) turmas.forEach(t => this.selecionados.add(t.id)); else this.selecionados.clear();
      this.render(el);
    });
    el.querySelector('[data-lote="excluir"]')?.addEventListener('click', () => {
      const sel = [...this.selecionados];
      const qtdAlunas = db.all('alunas').filter(a => sel.includes(a.turmaId)).length;
      const aviso = qtdAlunas ? `\n\n${qtdAlunas} aluna(s) ficarão sem turma.` : '';
      if (!confirm(`Excluir ${sel.length} turma(s)?${aviso}`)) return;
      sel.forEach(id => this.excluirTurma(id));
      this.selecionados.clear();
      ui.toast(`${sel.length} turma(s) excluída(s)`);
      App.refresh();
    });
  },

  /** Exclui a turma: as alunas ficam sem turma e as chamadas dela são apagadas. */
  excluirTurma(id) {
    const { db } = App;
    db.all('alunas').filter(a => a.turmaId === id).forEach(a => db.update('alunas', a.id, { turmaId: '' }));
    db.removeWhere('presencas', p => p.turmaId === id);
    db.remove('turmas', id);
  },

  abrirFormulario(id) {
    const { db, utils, ui } = App;
    const t = id ? db.get('turmas', id) : {};
    const NIVEIS = ['Iniciante', 'Pré-intermediário', 'Intermediário', 'Avançado'];
    // Turma antiga com outro nível: mantém o valor até ser trocado
    if (t.nivel && !NIVEIS.includes(t.nivel)) NIVEIS.push(t.nivel);
    const niveis = NIVEIS.map(n => ({ value: n, label: n }));

    ui.openForm({
      title: id ? 'Editar turma' : 'Nova turma',
      body: `
        ${ui.field({ label: 'Nome da turma', name: 'nome', value: t.nome, required: true, placeholder: 'Ex.: Iniciante – Terça e Quinta' })}
        ${ui.select({ label: 'Nível', name: 'nivel', options: niveis, value: t.nivel })}
        <fieldset class="field"><legend>Dias de aula</legend>
          <div class="weekdays">
            <label class="weekday weekday--todos"><input type="checkbox" data-todos-dias
              ${utils.DIAS_SEMANA.every(d => (t.dias || []).includes(d.id)) ? 'checked' : ''}><span>Todos os dias</span></label>
            ${utils.DIAS_SEMANA.map(d => `
            <label class="weekday"><input type="checkbox" name="dias" value="${d.id}" ${(t.dias || []).includes(d.id) ? 'checked' : ''}><span>${d.nome}</span></label>`).join('')}
          </div>
        </fieldset>
        <div class="grid-2">
          ${ui.field({ label: 'Início', name: 'horaInicio', type: 'time', value: t.horaInicio })}
          ${ui.field({ label: 'Fim', name: 'horaFim', type: 'time', value: t.horaFim })}
        </div>
        ${ui.field({ label: 'Mensalidade (R$)', name: 'mensalidade', type: 'number', value: t.mensalidade, required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
        ${ui.field({ label: 'Professora', name: 'professora', value: t.professora ?? db.config().responsavel })}
        ${id ? '<button type="button" class="btn btn--danger btn--block" data-excluir>Excluir turma</button>' : ''}`,
      onReady: form => {
        // "Todos os dias" marca/desmarca seg a sex, e acompanha as marcações individuais
        const todos = form.querySelector('[data-todos-dias]');
        const dias = [...form.querySelectorAll('[name="dias"]')];
        todos.addEventListener('change', () => dias.forEach(d => { d.checked = todos.checked; }));
        dias.forEach(d => d.addEventListener('change', () => { todos.checked = dias.every(x => x.checked); }));

        form.querySelector('[data-excluir]')?.addEventListener('click', () => {
          const qtd = db.all('alunas').filter(a => a.turmaId === id).length;
          const aviso = qtd ? `\n\n${qtd} aluna(s) ficarão sem turma.` : '';
          if (!confirm(`Excluir a turma "${t.nome}"?${aviso}`)) return;
          this.excluirTurma(id);
          this.selecionados.delete(id);
          ui.close(); ui.toast('Turma excluída'); App.refresh();
        });
      },
      onSubmit: (values, formData) => {
        const turma = {
          nome: values.nome.trim(),
          nivel: values.nivel,
          dias: formData.getAll('dias'),
          horaInicio: values.horaInicio,
          horaFim: values.horaFim,
          mensalidade: utils.toNumber(values.mensalidade),
          professora: values.professora.trim(),
        };
        if (id) db.update('turmas', id, turma); else db.insert('turmas', turma);
        ui.toast(id ? 'Turma atualizada' : 'Turma criada 🩰');
        App.refresh();
      },
    });
  },

  /** Lista de chamada de uma turma em uma data. */
  abrirChamada(turmaId, data = App.utils.today()) {
    const { db, utils, ui } = App;
    const { esc } = utils;
    const turma = db.get('turmas', turmaId);
    const alunas = db.all('alunas')
      .filter(a => a.turmaId === turmaId && a.ativa !== false)
      .sort((a, b) => a.nome.localeCompare(b.nome));
    const registro = db.all('presencas').find(p => p.turmaId === turmaId && p.data === data);
    const presentes = registro ? registro.presentes : alunas.map(a => a.id); // padrão: todas presentes

    const historico = db.all('presencas')
      .filter(p => p.turmaId === turmaId)
      .sort((a, b) => b.data.localeCompare(a.data))
      .slice(0, 5);

    ui.openForm({
      title: `Chamada – ${turma.nome}`,
      submitLabel: 'Salvar chamada',
      body: `
        ${ui.field({ label: 'Data da aula', name: 'data', type: 'date', value: data, required: true })}
        ${alunas.length ? `
          <p class="muted">Desmarque quem <strong>faltou</strong>:</p>
          <ul class="attendance">${alunas.map(a => `
            <li><label class="check check--big">
              <input type="checkbox" name="presentes" value="${a.id}" ${presentes.includes(a.id) ? 'checked' : ''}>
              <span>${esc(a.nome)}</span></label></li>`).join('')}
          </ul>` : '<p class="muted">Esta turma ainda não tem alunas.</p>'}
        ${historico.length ? `<h3 class="sheet__subtitle">Últimas chamadas</h3><ul class="list list--compact">${historico.map(h =>
          `<li class="list__item"><span>${utils.dateBR(h.data)}</span><span>${h.presentes.length}/${alunas.length} presentes</span></li>`).join('')}</ul>` : ''}`,
      onReady: form => {
        // Ao trocar a data, recarrega a chamada daquele dia
        form.elements.data.addEventListener('change', e => this.abrirChamada(turmaId, e.target.value));
      },
      onSubmit: (values, formData) => {
        const dados = { turmaId, data: values.data, presentes: formData.getAll('presentes') };
        const existente = db.all('presencas').find(p => p.turmaId === turmaId && p.data === values.data);
        if (existente) db.update('presencas', existente.id, dados); else db.insert('presencas', dados);
        ui.toast(`Chamada salva: ${dados.presentes.length} presente(s)`);
      },
    });
  },
};
