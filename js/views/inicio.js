/**
 * Tela inicial.
 * Admin: resumo do mês, aulas de hoje, atrasos, aniversariantes e "Acessos da equipe".
 * Equipe: só atalhos, aulas de hoje e aniversariantes (sem quantidades nem valores).
 */
App.views.inicio = {
  title: 'Início',

  render(el) {
    if (!App.db.isAdmin()) { this.renderEquipe(el); return; }

    const { db, utils, finance, ui } = App;
    const { esc, money } = utils;
    const mes = utils.monthKey();

    const turmas = db.all('turmas');
    const ativas = db.all('alunas').filter(a => a.ativa !== false);
    const botaoAcessos = `
      <div class="inicio-topo">
        <a class="btn btn--ghost btn--small" href="#/acessos">👥 Acessos da equipe</a>
      </div>`;

    if (!turmas.length && !ativas.length) {
      el.innerHTML = `${botaoAcessos}
        <section class="card card--welcome">
          <h2>Bem-vinda, ${esc(db.config().responsavel.split(' ')[0])}! 🩰</h2>
          <p>Para começar, siga estes passos:</p>
          <ol>
            <li>Cadastre as <strong>turmas</strong>, com dias, horários e valor da mensalidade.</li>
            <li>Cadastre as <strong>alunas</strong>, escolhendo a turma de cada uma.</li>
            <li>As <strong>mensalidades</strong> do mês são criadas sozinhas.</li>
          </ol>
          <a class="btn btn--primary" href="#/turmas">Cadastrar primeira turma</a>
        </section>`;
      return;
    }

    const resumo = finance.resumoMes(mes);
    const atrasados = db.all('pagamentos')
      .filter(p => finance.status(p) === 'atrasado')
      .sort((a, b) => a.vencimento.localeCompare(b.vencimento));

    const hoje = utils.weekdayToday();
    const aulasHoje = turmas
      .filter(t => (t.dias || []).includes(hoje))
      .sort((a, b) => (a.horaInicio || '').localeCompare(b.horaInicio || ''));

    const mesAtual = mes.slice(5, 7);
    const aniversariantes = ativas
      .filter(a => a.nascimento && a.nascimento.slice(5, 7) === mesAtual)
      .sort((a, b) => a.nascimento.slice(8).localeCompare(b.nascimento.slice(8)));

    const percentual = resumo.previsto ? Math.round((resumo.recebido / resumo.previsto) * 100) : 0;

    const temDespesas = db.available('despesas');
    const b = temDespesas ? finance.balanco(mes) : null;
    const d = temDespesas ? finance.resumoDespesas(mes) : null;

    el.innerHTML = `${botaoAcessos}
      <section class="stats stats--4">
        <div class="stat"><strong>${ativas.length}</strong><span>alunas ativas</span></div>
        <div class="stat"><strong>${turmas.length}</strong><span>turmas</span></div>
        <div class="stat"><strong>${aulasHoje.length}</strong><span>aulas hoje</span></div>
        <div class="stat"><strong class="${atrasados.length ? 'text-danger' : ''}">${atrasados.length}</strong><span>atrasados</span></div>
      </section>

      <div class="dash dash--inicio">
        <section class="split__item">
          <div class="card__head"><h3>${esc(utils.monthLabel(mes))}</h3><a href="#/mensalidades" class="link">Ver</a></div>
          <div class="kpis">
            <div class="kpi"><span>Recebido</span><strong class="text-ok">${money(resumo.recebido)}</strong></div>
            <div class="kpi"><span>Em aberto</span><strong>${money(resumo.emAberto)}</strong></div>
            <div class="kpi"><span>Previsto</span><strong>${money(resumo.previsto)}</strong></div>
            <div class="kpi"><span>Já recebido</span><strong>${percentual}%</strong></div>
          </div>
          <div class="progress" aria-label="${percentual}% recebido"><div style="width:${percentual}%"></div></div>
        </section>

        ${temDespesas ? `
        <section class="split__item">
          <div class="card__head"><h3>Entradas e saídas</h3><a href="#/despesas" class="link">Ver</a></div>
          <div class="kpis">
            <div class="kpi"><span>Entrou</span><strong class="text-ok">${money(b.entrou)}</strong></div>
            <div class="kpi"><span>Saiu</span><strong class="text-danger">− ${money(b.saiu)}</strong></div>
            <div class="kpi"><span>Saldo</span><strong class="${b.saldo < 0 ? 'text-danger' : 'text-ok'}">${money(b.saldo)}</strong></div>
            <div class="kpi"><span>A pagar</span><strong class="${d.vencido ? 'text-danger' : ''}">${money(d.aPagar)}</strong></div>
          </div>
        </section>` : ''}

        ${App.views.mensalidades.htmlTipos(finance.porTipo(mes))}
      </div>

      <div class="panels">
        <section class="card card--panel">
          <div class="card__head"><h2>⚠️ Atrasados</h2><span class="count">${atrasados.length}</span></div>
          ${atrasados.length ? `<ul class="list list--compact">${atrasados.slice(0, 5).map(p => {
            const aluna = db.get('alunas', p.alunaId);
            return `<li class="list__item">
              <div class="list__main"><strong>${esc(aluna?.nome || 'Aluna removida')}</strong>
                <small>${esc(p.descricao || 'Mensalidade')} · ${utils.dateBR(p.vencimento)}</small></div>
              <strong>${money(p.valor)}</strong></li>`;
          }).join('')}</ul>
          ${atrasados.length > 5 ? `<a href="#/mensalidades" class="link">+ ${atrasados.length - 5} atrasados</a>` : ''}`
            : '<p class="muted">Nenhum pagamento atrasado. 🎉</p>'}
        </section>

        <section class="card card--panel">
          <div class="card__head"><h2>📅 Aulas de hoje</h2></div>
          ${this.htmlAulasHoje(aulasHoje)}
        </section>

        <section class="card card--panel">
          <div class="card__head"><h2>🎂 Aniversariantes</h2><span class="count">${aniversariantes.length}</span></div>
          ${aniversariantes.length ? `<ul class="list list--compact">${aniversariantes.map(a => `
            <li class="list__item"><div class="list__main"><strong>${esc(a.nome)}</strong>
              <small>dia ${a.nascimento.slice(8)} · faz ${utils.age(a.nascimento) + (utils.today() < `${mes}-${a.nascimento.slice(8)}` ? 1 : 0)} anos</small></div></li>`).join('')}
          </ul>` : '<p class="muted">Nenhum aniversário este mês.</p>'}
        </section>
      </div>`;

    this.bindChamada(el);
  },

  /** Atalho: abrir a chamada direto da tela inicial. */
  bindChamada(el) {
    el.querySelectorAll('[data-chamada]').forEach(btn => btn.addEventListener('click', event => {
      event.preventDefault();
      App.views.turmas.abrirChamada(btn.dataset.chamada);
    }));
  },

  /** Lista das aulas de hoje (com botão de chamada). */
  htmlAulasHoje(aulasHoje) {
    const { esc } = App.utils;
    return aulasHoje.length ? `<ul class="list list--compact">${aulasHoje.map(t => `
      <li class="list__item">
        <div class="list__main"><strong>${esc(t.nome)}</strong><small>${esc(t.horaInicio || '')}${t.horaFim ? ' às ' + esc(t.horaFim) : ''}</small></div>
        <a class="btn btn--small" href="#/turmas" data-chamada="${t.id}">Chamada</a>
      </li>`).join('')}</ul>`
      : '<p class="muted">Nenhuma turma tem aula hoje.</p>';
  },

  /**
   * Início da EQUIPE: nada de quantidades, valores ou totais.
   * Só o que ela pode fazer: cadastrar aluna, registrar pagamento, cobrança de evento e chamada.
   */
  renderEquipe(el) {
    const { db, utils } = App;
    const { esc } = utils;
    const mesAtual = utils.monthKey().slice(5, 7);
    const hoje = utils.weekdayToday();

    const aulasHoje = db.all('turmas')
      .filter(t => (t.dias || []).includes(hoje))
      .sort((a, b) => (a.horaInicio || '').localeCompare(b.horaInicio || ''));
    const aniversariantes = db.all('alunas')
      .filter(a => a.ativa !== false && a.nascimento && a.nascimento.slice(5, 7) === mesAtual)
      .sort((a, b) => a.nascimento.slice(8).localeCompare(b.nascimento.slice(8)));
    const nome = (db.nomeUsuario() || '').split(' ')[0];

    el.innerHTML = `
      <section class="card card--welcome">
        <h2>Olá${nome ? `, ${esc(nome)}` : ''}! 🩰</h2>
        <p>O que você quer fazer agora?</p>
        <div class="atalhos">
          <button class="btn btn--primary" data-atalho="aluna">🩰 Cadastrar aluna</button>
          <a class="btn btn--primary" href="#/pagamentos" data-atalho="pagar">💳 Registrar pagamento</a>
          <a class="btn btn--primary" href="#/pagamentos" data-atalho="cobrar">📣 Cobrar mensalidades</a>
          <button class="btn btn--primary" data-atalho="evento">🎭 Cobrança de evento</button>
          <a class="btn btn--primary" href="#/turmas">✔ Fazer chamada</a>
        </div>
      </section>

      <div class="panels">
        <section class="card card--panel">
          <div class="card__head"><h2>📅 Aulas de hoje</h2></div>
          ${this.htmlAulasHoje(aulasHoje)}
        </section>

        <section class="card card--panel">
          <div class="card__head"><h2>🎂 Aniversariantes do mês</h2></div>
          ${aniversariantes.length ? `<ul class="list list--compact">${aniversariantes.map(a => `
            <li class="list__item"><div class="list__main"><strong>${esc(a.nome)}</strong>
              <small>dia ${a.nascimento.slice(8)}</small></div></li>`).join('')}
          </ul>` : '<p class="muted">Nenhum aniversário este mês.</p>'}
        </section>
      </div>`;

    el.querySelector('[data-atalho="aluna"]').addEventListener('click', () => App.views.alunas.abrirFormulario());
    el.querySelector('[data-atalho="evento"]').addEventListener('click', () => App.views.mensalidades.abrirAvulsa());
    // Os dois atalhos de Pagamentos abrem já na aba certa
    el.querySelector('[data-atalho="pagar"]').addEventListener('click', () => {
      Object.assign(App.views.pagamentos, { aba: 'buscar', alunaId: '' });
    });
    el.querySelector('[data-atalho="cobrar"]').addEventListener('click', () => {
      Object.assign(App.views.pagamentos, { aba: 'cobrar', alunaId: '' });
    });
    this.bindChamada(el);
  },
};
