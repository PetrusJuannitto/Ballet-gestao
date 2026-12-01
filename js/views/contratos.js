/**
 * Contratos de matrícula: geração a partir dos dados da aluna e impressão/PDF.
 * ATENÇÃO: o texto é um MODELO. Revise com um advogado antes de usar.
 */
App.views.contratos = {
  title: 'Contratos',
  busca: '',
  situacao: 'todos', // todos | vigente | futuro | encerrado
  selecionados: new Set(),

  /** Situação do contrato hoje. */
  situacaoDe(c) {
    const hoje = App.utils.today();
    if (c.inicio > hoje) return 'futuro';
    if (c.fim && c.fim < hoje) return 'encerrado';
    return 'vigente';
  },

  /** Contratos que aparecem com a busca e o filtro atuais. */
  visiveis() {
    const { db } = App;
    const termo = this.normalizar(this.busca);
    return db.all('contratos')
      .map(c => {
        const aluna = db.get('alunas', c.alunaId);
        const turma = aluna ? db.get('turmas', aluna.turmaId) : null;
        return { c, aluna, turma };
      })
      .filter(({ c }) => this.situacao === 'todos' || this.situacaoDe(c) === this.situacao)
      .filter(({ aluna, turma }) => !termo || [aluna?.nome, aluna?.responsavel?.nome, turma?.nome]
        .some(t => this.normalizar(t).includes(termo)))
      .sort((x, y) => (y.c.criadoEm || '').localeCompare(x.c.criadoEm || ''));
  },

  /** Minúsculas e sem acentos, para a busca achar "Ines" em "Inês". */
  normalizar(texto) {
    return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  },

  render(el) {
    const { db, utils, ui } = App;
    const { esc, money } = utils;
    const todos = db.all('contratos');
    const contagem = { vigente: 0, futuro: 0, encerrado: 0 };
    todos.forEach(c => { contagem[this.situacaoDe(c)]++; });

    const lista = this.visiveis();
    const idsVisiveis = new Set(lista.map(({ c }) => c.id));
    [...this.selecionados].forEach(id => { if (!idsVisiveis.has(id)) this.selecionados.delete(id); });
    const qtdSel = this.selecionados.size;
    const todosMarcados = lista.length > 0 && qtdSel === lista.length;
    const rotulos = { vigente: 'Vigente', futuro: 'Futuro', encerrado: 'Encerrado' };
    const classes = { vigente: 'pago', futuro: 'pendente', encerrado: 'inativa' };

    el.innerHTML = `
      <section class="stats stats--4">
        <div class="stat"><strong>${todos.length}</strong><span>contratos</span></div>
        <div class="stat"><strong class="text-ok">${contagem.vigente}</strong><span>vigentes</span></div>
        <div class="stat"><strong>${contagem.futuro}</strong><span>futuros</span></div>
        <div class="stat"><strong>${contagem.encerrado}</strong><span>encerrados</span></div>
      </section>

      <div class="controls controls--contratos">
        <label class="filters__item filters__item--busca"><span>Buscar</span>
          <input type="search" class="search" data-busca value="${esc(this.busca)}"
                 placeholder="Nome da aluna, responsável ou turma" autocomplete="off">
        </label>
        <label class="filters__item"><span>Situação</span>
          <select data-situacao>
            ${[['todos', 'Todos'], ['vigente', 'Vigentes'], ['futuro', 'Futuros'], ['encerrado', 'Encerrados']].map(([v, l]) =>
              `<option value="${v}" ${this.situacao === v ? 'selected' : ''}>${l}</option>`).join('')}
          </select>
        </label>
        <button class="btn btn--primary btn--small" data-action="novo">+ Novo contrato</button>
      </div>


      <div data-lista>${this.htmlLista(lista, { qtdSel, todosMarcados, rotulos, classes })}</div>`;

    // A busca redesenha só a lista, para não perder o foco do campo
    const campo = el.querySelector('[data-busca]');
    campo.addEventListener('input', () => {
      this.busca = campo.value;
      this.renderLista(el);
    });
    el.querySelector('[data-situacao]').addEventListener('change', e => {
      this.situacao = e.target.value;
      this.renderLista(el);
    });
    el.querySelector('[data-action="novo"]').addEventListener('click', () => this.abrirFormulario());
    this.bindLista(el);
  },

  /** Redesenha só a lista (usado pela busca e pela seleção). */
  renderLista(el) {
    const lista = this.visiveis();
    const idsVisiveis = new Set(lista.map(({ c }) => c.id));
    [...this.selecionados].forEach(id => { if (!idsVisiveis.has(id)) this.selecionados.delete(id); });
    el.querySelector('[data-lista]').innerHTML = this.htmlLista(lista, {
      qtdSel: this.selecionados.size,
      todosMarcados: lista.length > 0 && this.selecionados.size === lista.length,
      rotulos: { vigente: 'Vigente', futuro: 'Futuro', encerrado: 'Encerrado' },
      classes: { vigente: 'pago', futuro: 'pendente', encerrado: 'inativa' },
    });
    this.bindLista(el);
  },

  htmlLista(lista, { qtdSel, todosMarcados, rotulos, classes }) {
    const { utils, ui, db } = App;
    const { esc, money } = utils;
    if (!lista.length) {
      return ui.empty('📄', db.all('contratos').length
        ? 'Nenhum contrato encontrado com essa busca.'
        : 'Nenhum contrato gerado ainda.<br>O contrato é preenchido automaticamente com os dados da aluna.');
    }
    return `
      <div class="select-bar ${qtdSel ? 'is-active' : ''}">
        <label class="check"><input type="checkbox" data-todos ${todosMarcados ? 'checked' : ''}>
          <span>${qtdSel ? `<strong>${qtdSel}</strong> selecionado(s)` : 'Selecionar todos'}</span></label>
        ${qtdSel ? `
          <div class="select-bar__actions">
            <button class="btn btn--small" data-lote="imprimir">🖨️ Imprimir</button>
            <button class="btn btn--small" data-lote="pdf">💾 Salvar PDF</button>
            <button class="btn btn--small btn--danger" data-lote="excluir">🗑 Excluir</button>
          </div>` : ''}
      </div>

      <ul class="list list--cards list--acoes-abaixo list--linhas">${lista.map(({ c, aluna, turma }) => {
        const sit = this.situacaoDe(c);
        const marcado = this.selecionados.has(c.id);
        return `
        <li class="list__item ${marcado ? 'is-selected' : ''}">
          <input type="checkbox" class="list__check" data-sel="${c.id}" ${marcado ? 'checked' : ''}
                 aria-label="Selecionar contrato de ${esc(aluna?.nome || 'aluna removida')}">
          <dl class="list__main resumo">
            <div><dt>Aluna:</dt><dd title="${esc(aluna?.nome || '')}"><strong>${esc(aluna?.nome || 'Aluna removida')}</strong></dd></div>
            <div><dt>Responsável:</dt><dd title="${esc(aluna?.responsavel?.nome || '')}">${esc(aluna?.responsavel?.nome || '—')}</dd></div>
            ${turma ? `<div><dt>Turma:</dt><dd>${esc(turma.nome)}</dd></div>` : ''}
            <div><dt>Período:</dt><dd>${utils.dateBR(c.inicio)} a ${utils.dateBR(c.fim)}</dd></div>
            <div><dt>Mensalidade:</dt><dd>${money(c.valor)}</dd></div>
            <div><dt>Vencimento:</dt><dd>dia ${esc(c.diaVencimento)}</dd></div>
          </dl>
          <div class="right"><span class="badge badge--${classes[sit]}">${rotulos[sit]}</span></div>
          <div class="row-actions">
            <button class="icon-btn icon-btn--small" data-imprimir="${c.id}" aria-label="Imprimir" title="Imprimir">🖨️</button>
            <button class="icon-btn icon-btn--small" data-pdf="${c.id}" aria-label="Salvar em PDF" title="Salvar em PDF">💾</button>
            <button class="icon-btn icon-btn--small" data-editar="${c.id}" aria-label="Editar" title="Editar">✏️</button>
            <button class="icon-btn icon-btn--small icon-btn--danger" data-excluir="${c.id}" aria-label="Excluir" title="Excluir">🗑️</button>
          </div>
        </li>`;
      }).join('')}</ul>`;
  },

  bindLista(el) {
    const { db, ui } = App;
    const box = el.querySelector('[data-lista]');

    box.querySelectorAll('[data-sel]').forEach(cb => cb.addEventListener('change', () => {
      if (cb.checked) this.selecionados.add(cb.dataset.sel); else this.selecionados.delete(cb.dataset.sel);
      this.renderLista(el);
    }));
    box.querySelector('[data-todos]')?.addEventListener('change', e => {
      if (e.target.checked) this.visiveis().forEach(({ c }) => this.selecionados.add(c.id));
      else this.selecionados.clear();
      this.renderLista(el);
    });

    box.querySelector('[data-lote="imprimir"]')?.addEventListener('click', () => this.imprimir([...this.selecionados]));
    box.querySelector('[data-lote="pdf"]')?.addEventListener('click', () => this.salvarPDF([...this.selecionados]));
    box.querySelector('[data-lote="excluir"]')?.addEventListener('click', () => {
      const ids = [...this.selecionados];
      if (!confirm(`Excluir ${ids.length} contrato(s) selecionado(s)?`)) return;
      db.removeWhere('contratos', c => ids.includes(c.id));
      this.selecionados.clear();
      ui.toast(`${ids.length} contrato(s) excluído(s)`);
      App.refresh();
    });

    box.querySelectorAll('[data-imprimir]').forEach(b => b.addEventListener('click', () => this.imprimir([b.dataset.imprimir])));
    box.querySelectorAll('[data-pdf]').forEach(b => b.addEventListener('click', () => this.salvarPDF([b.dataset.pdf])));
    box.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => this.abrirEdicao(b.dataset.editar)));
    box.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', () => {
      const c = db.get('contratos', b.dataset.excluir);
      const aluna = db.get('alunas', c.alunaId);
      if (!confirm(`Excluir o contrato de ${aluna?.nome || 'aluna removida'}?`)) return;
      db.remove('contratos', c.id);
      this.selecionados.delete(c.id);
      ui.toast('Contrato excluído');
      App.refresh();
    }));
  },

  /** Editar datas e valores de um contrato já gerado. */
  abrirEdicao(id) {
    const { db, utils, ui } = App;
    const c = db.get('contratos', id);
    const aluna = db.get('alunas', c.alunaId);

    ui.openForm({
      title: `Contrato – ${aluna?.nome || 'aluna removida'}`,
      submitLabel: 'Salvar',
      body: `
        <div class="grid-2">
          ${ui.field({ label: 'Início', name: 'inicio', type: 'date', value: c.inicio, required: true })}
          ${ui.field({ label: 'Fim', name: 'fim', type: 'date', value: c.fim, required: true })}
        </div>
        <div class="grid-2">
          ${ui.field({ label: 'Mensalidade (R$)', name: 'valor', type: 'number', value: c.valor, required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
          ${ui.field({ label: 'Dia do vencimento', name: 'diaVencimento', type: 'number', value: c.diaVencimento, required: true, attrs: 'min="1" max="31"' })}
        </div>
        <p class="muted">Nome, CPF e endereço vêm do cadastro da aluna. Para mudar, edite a aluna.</p>`,
      onSubmit: values => {
        if (values.fim < values.inicio) { ui.toast('A data de fim deve ser depois do início'); return false; }
        db.update('contratos', id, {
          inicio: values.inicio,
          fim: values.fim,
          valor: utils.toNumber(values.valor),
          diaVencimento: Number(values.diaVencimento) || 10,
        });
        ui.toast('Contrato atualizado');
        App.refresh();
      },
    });
  },

  /** Abre a impressão já indicando "Salvar como PDF" (o nome do arquivo sai com o nome da aluna). */
  salvarPDF(ids) {
    App.ui.toast('Na janela que abrir, escolha "Salvar como PDF" em Destino');
    setTimeout(() => this.imprimir(ids), 600);
  },
  abrirFormulario(alunaId = '') {
    const { db, utils, ui, finance } = App;
    const alunas = db.all('alunas').filter(a => a.ativa !== false)
      .sort((a, b) => a.nome.localeCompare(b.nome))
      .map(a => ({ value: a.id, label: a.nome }));

    if (!alunas.length) {
      ui.toast('Cadastre uma aluna primeiro');
      return;
    }

    const ano = new Date().getFullYear();
    const sugerir = id => {
      const a = db.get('alunas', id);
      return a ? { valor: finance.valorMensalidade(a), dia: a.diaVencimento || 10 } : { valor: '', dia: 10 };
    };
    const inicial = sugerir(alunaId);

    ui.openForm({
      title: 'Novo contrato',
      submitLabel: 'Gerar e imprimir',
      body: `
        ${ui.select({ label: 'Aluna', name: 'alunaId', options: alunas, value: alunaId, required: true })}
        <div class="grid-2">
          ${ui.field({ label: 'Início', name: 'inicio', type: 'date', value: utils.today(), required: true })}
          ${ui.field({ label: 'Fim', name: 'fim', type: 'date', value: `${ano}-12-31`, required: true })}
        </div>
        <div class="grid-2">
          ${ui.field({ label: 'Mensalidade (R$)', name: 'valor', type: 'number', value: inicial.valor, required: true, attrs: 'min="0" step="0.01" inputmode="decimal"' })}
          ${ui.field({ label: 'Dia do vencimento', name: 'diaVencimento', type: 'number', value: inicial.dia, required: true, attrs: 'min="1" max="31"' })}
        </div>
        <p class="muted">Os dados da aluna e do responsável vêm do cadastro. Confira se CPF e endereço estão preenchidos.</p>`,
      onReady: form => {
        form.elements.alunaId.addEventListener('change', e => {
          const s = sugerir(e.target.value);
          form.elements.valor.value = s.valor;
          form.elements.diaVencimento.value = s.dia;
        });
      },
      onSubmit: values => {
        if (values.fim < values.inicio) {
          ui.toast('A data de fim deve ser depois do início');
          return false;
        }
        const contrato = db.insert('contratos', {
          alunaId: values.alunaId,
          inicio: values.inicio,
          fim: values.fim,
          valor: utils.toNumber(values.valor),
          diaVencimento: Number(values.diaVencimento) || 10,
          criadoEm: new Date().toISOString(),
        });
        if (location.hash !== '#/contratos') location.hash = '#/contratos'; else App.refresh();
        setTimeout(() => this.imprimir([contrato.id]), 300);
      },
    });
  },

  /**
   * Imprime um ou vários contratos (um por página) — na mesma janela dá para "Salvar como PDF".
   * O título da página vira o nome sugerido do arquivo PDF.
   */
  imprimir(ids) {
    const { db } = App;
    const contratos = ids.map(id => db.get('contratos', id)).filter(Boolean);
    const paginas = contratos.map(c => this.htmlContrato(c)).filter(Boolean);
    if (!paginas.length) { App.ui.toast('A aluna destes contratos foi excluída'); return; }
    if (paginas.length < contratos.length) App.ui.toast('Contratos de alunas excluídas foram pulados');

    // A tabela repete o espaço do topo e do rodapé em todas as páginas.
    // Assim a margem fica no documento e a página (@page) pode ter margem 0,
    // o que tira o cabeçalho e o rodapé do navegador (data, título, endereço).
    document.getElementById('print-area').innerHTML = `
      <table class="print-page">
      <thead><tr><td><div class="print-page__space"></div></td></tr></thead>
      <tfoot><tr><td><div class="print-page__space"></div></td></tr></tfoot>
      <tbody><tr><td>${paginas.join('')}</td></tr></tbody>
      </table>`;

    const tituloAntigo = document.title;
    const primeira = db.get('alunas', contratos[0].alunaId);
    document.title = paginas.length === 1 && primeira
      ? `Contrato - ${primeira.nome}`
      : `Contratos - ${App.utils.dateBR(App.utils.today()).replace(/\//g, '-')}`;
    window.print();
    document.title = tituloAntigo;
  },

  /** HTML de um contrato (null se a aluna foi excluída). */
  htmlContrato(c) {
    const { db, utils } = App;
    const { esc, money } = utils;
    const a = db.get('alunas', c.alunaId);
    if (!a) return null;

    const r = a.responsavel || {};
    const turma = db.get('turmas', a.turmaId);
    const escola = db.config();
    const lacuna = (valor, tamanho = 30) => valor ? `<strong>${esc(valor)}</strong>` : '_'.repeat(tamanho);
    const dias = (turma?.dias || []).map(d => utils.DIAS_SEMANA.find(x => x.id === d)?.nome).filter(Boolean).join(', ');

    return `
      <article class="contract">
        <header class="contract__head">
          <div class="script">${esc(escola.nome)}</div>
          <h1>Contrato de Prestação de Serviços de Ensino de Dança</h1>
        </header>

        <p><strong>CONTRATADA:</strong> ${lacuna(escola.nome)}, representada por ${lacuna(escola.responsavel)},
          CPF/CNPJ ${lacuna(escola.documento, 18)}, com sede em ${lacuna(escola.endereco)}, ${lacuna(escola.cidade, 15)}.</p>

        <p><strong>CONTRATANTE:</strong> ${lacuna(r.nome)}, CPF ${lacuna(r.cpf, 14)},
          residente em ${lacuna(a.endereco, 40)}, telefone ${lacuna(r.telefone, 15)}${r.email ? `, e-mail ${esc(r.email)}` : ''},
          responsável pela aluna <strong>${esc(a.nome)}</strong>${a.nascimento ? `, nascida em ${utils.dateBR(a.nascimento)}` : ''}.</p>

        <h2>Cláusula 1ª – Do objeto</h2>
        <p>A CONTRATADA prestará serviços de ensino de ballet clássico à aluna, na turma
          <strong>${esc(turma?.nome || '________________')}</strong>${dias ? `, às ${esc(dias)}` : ''}${turma?.horaInicio ? `, das ${esc(turma.horaInicio)} às ${esc(turma.horaFim || '')}` : ''},
          podendo os horários ser ajustados mediante aviso prévio.</p>

        <h2>Cláusula 2ª – Do prazo</h2>
        <p>Este contrato vigora de <strong>${utils.dateLong(c.inicio)}</strong> a <strong>${utils.dateLong(c.fim)}</strong>.</p>

        <h2>Cláusula 3ª – Do valor e pagamento</h2>
        <p>O CONTRATANTE pagará mensalmente o valor de <strong>${money(c.valor)}</strong>, com vencimento
          todo dia <strong>${c.diaVencimento}</strong>${escola.pix ? `, preferencialmente via Pix (chave: ${esc(escola.pix)})` : ''}.
          Faltas da aluna não geram desconto nem reposição obrigatória das aulas.</p>

        <h2>Cláusula 4ª – Do atraso</h2>
        <p>Em caso de atraso, poderão incidir multa de 2% (dois por cento) e juros de 1% (um por cento) ao mês,
          nos limites do Código de Defesa do Consumidor.</p>

        <h2>Cláusula 5ª – Dos eventos e figurinos</h2>
        <p>Figurinos, taxas de festivais e espetáculos não estão incluídos na mensalidade e serão
          informados e cobrados à parte, com antecedência. A participação nos eventos é opcional.</p>

        <h2>Cláusula 6ª – Da saúde</h2>
        <p>O CONTRATANTE declara que a aluna está apta à prática de atividade física e se compromete a
          informar qualquer condição de saúde relevante.${a.saude ? ` Informações registradas: ${esc(a.saude)}.` : ''}</p>

        <h2>Cláusula 7ª – Do uso de imagem</h2>
        <p>O CONTRATANTE <strong>${a.autorizaImagem ? 'AUTORIZA' : 'NÃO AUTORIZA'}</strong>, de forma gratuita, o uso
          da imagem da aluna em fotos e vídeos de aulas e apresentações para divulgação da escola em suas redes sociais
          e materiais. Esta autorização pode ser revogada a qualquer momento, por escrito.</p>

        <h2>Cláusula 8ª – Da rescisão</h2>
        <p>Qualquer das partes poderá rescindir este contrato mediante aviso prévio por escrito de 30 (trinta) dias,
          ficando o CONTRATANTE responsável pelas mensalidades vencidas até a data da rescisão.</p>

        <h2>Cláusula 9ª – Dos dados pessoais</h2>
        <p>Os dados pessoais informados serão usados exclusivamente para a gestão da matrícula e a comunicação
          com o CONTRATANTE, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).</p>

        <h2>Cláusula 10ª – Do foro</h2>
        <p>Fica eleito o foro da comarca de ${lacuna(escola.cidade, 15)} para dirimir eventuais dúvidas deste contrato.</p>

        <p class="contract__date">${esc(escola.cidade.split('–')[0].trim() || '________')}, ${utils.dateLong(utils.today())}.</p>

        <div class="contract__signs">
          <div><span></span>${esc(escola.responsavel)}<br><small>CONTRATADA</small></div>
          <div><span></span>${esc(r.nome || '')}<br><small>CONTRATANTE</small></div>
        </div>
      </article>`;
  },
};
