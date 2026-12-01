/**
 * Regras de negócio das mensalidades.
 * Separadas das telas para poderem ser testadas e reaproveitadas.
 */
App.finance = (() => {
  const { db, utils } = App;

  /** Valor da mensalidade da aluna (o dela, ou o da turma). */
  function valorMensalidade(aluna) {
    if (aluna.mensalidade) return Number(aluna.mensalidade);
    const turma = db.get('turmas', aluna.turmaId);
    return turma ? Number(turma.mensalidade) || 0 : 0;
  }

  /** Situação de uma cobrança: "pago", "atrasado" ou "pendente". */
  function status(pagamento) {
    if (pagamento.pagoEm) return 'pago';
    return pagamento.vencimento < utils.today() ? 'atrasado' : 'pendente';
  }

  /**
   * Cria as mensalidades do mês para todas as alunas ativas que ainda não têm.
   * Pode ser chamada várias vezes sem duplicar. Devolve quantas foram criadas.
   */
  function gerarMes(competencia) {
    const ultimoDia = utils.lastDay(competencia);
    let criadas = 0;

    db.all('alunas')
      .filter(a => a.ativa !== false)
      .filter(a => !a.dataMatricula || a.dataMatricula.slice(0, 7) <= competencia)
      .forEach(aluna => {
        const jaExiste = db.all('pagamentos').some(p =>
          p.alunaId === aluna.id && p.competencia === competencia && !p.descricao);
        const valor = valorMensalidade(aluna);
        if (jaExiste || !valor) return;

        const dia = Math.min(Number(aluna.diaVencimento) || 10, ultimoDia);
        db.insert('pagamentos', {
          // id fixo por aluna + mês: se dois aparelhos gerarem ao mesmo tempo, não duplica
          id: `m-${aluna.id}-${competencia}`,
          alunaId: aluna.id,
          competencia,
          descricao: '',
          valor,
          vencimento: `${competencia}-${String(dia).padStart(2, '0')}`,
          pagoEm: null,
          forma: '',
        });
        criadas++;
      });

    return criadas;
  }

  /**
   * Tipo da cobrança: "mensalidade" (gerada todo mês) ou "evento"
   * (cobrança avulsa: festival, figurino, espetáculo…).
   */
  function tipoCobranca(p) {
    return p.tipo || (p.descricao ? 'evento' : 'mensalidade');
  }

  const TIPOS_COBRANCA = {
    mensalidade: { label: 'Mensalidades', icon: '🩰' },
    evento: { label: 'Eventos e extras', icon: '🎭' },
  };

  /** Resumo financeiro de um mês (opcional: só de um tipo). */
  function resumoMes(competencia, tipo) {
    const lista = db.all('pagamentos')
      .filter(p => p.competencia === competencia)
      .filter(p => !tipo || tipoCobranca(p) === tipo);
    const soma = arr => arr.reduce((t, p) => t + (Number(p.valor) || 0), 0);
    const pagos = lista.filter(p => status(p) === 'pago');
    const atrasados = lista.filter(p => status(p) === 'atrasado');
    return {
      previsto: soma(lista),
      recebido: soma(pagos),
      emAberto: soma(lista) - soma(pagos),
      atrasado: soma(atrasados),
      total: lista.length,
      pagos: pagos.length,
    };
  }

  /** Mensagem educada de lembrete para o WhatsApp. */
  function mensagemCobranca(pagamento) {
    const aluna = db.get('alunas', pagamento.alunaId);
    if (!aluna) return '';
    const responsavel = (aluna.responsavel?.nome || '').split(' ')[0] || 'tudo bem';
    const referente = pagamento.descricao || `mensalidade de ${utils.monthLabel(pagamento.competencia)}`;
    const pix = db.config().pix ? `\nChave Pix: ${db.config().pix}` : '';
    return `Olá, ${responsavel}! Tudo bem? 😊\n\n` +
      `Passando para lembrar do pagamento referente à ${referente} do ballet da ${aluna.nome.split(' ')[0]}, ` +
      `no valor de ${utils.money(pagamento.valor)}, com vencimento em ${utils.dateBR(pagamento.vencimento)}.${pix}\n\n` +
      `Se já tiver pago, por favor desconsidere. Qualquer dúvida, estou à disposição! 🩰\n` +
      `${db.config().nome}`;
  }

  /* ------------------------------------------------------------------
   * Despesas (tudo que sai)
   * ------------------------------------------------------------------ */

  /** Categorias de despesa: [id, rótulo, ícone] */
  const CATEGORIAS = [
    ['aluguel', 'Aluguel', '🏠'],
    ['contas', 'Água, luz e internet', '💡'],
    ['equipe', 'Professoras e equipe', '👩‍🏫'],
    ['figurinos', 'Figurinos', '👗'],
    ['materiais', 'Materiais e equipamentos', '🎀'],
    ['eventos', 'Eventos e festivais', '🎭'],
    ['divulgacao', 'Divulgação', '📣'],
    ['impostos', 'Impostos e taxas', '🧾'],
    ['manutencao', 'Manutenção e limpeza', '🧹'],
    ['outros', 'Outros', '📦'],
  ];

  function categoria(id) {
    const c = CATEGORIAS.find(([cid]) => cid === id) || CATEGORIAS[CATEGORIAS.length - 1];
    return { id: c[0], label: c[1], icon: c[2] };
  }

  /**
   * Lança no mês as despesas fixas (aluguel, internet…) que ainda não foram lançadas.
   * Id fixo por despesa + mês: não duplica, mesmo com dois aparelhos.
   */
  function gerarDespesasFixas(competencia) {
    if (!db.available('despesas')) return 0;
    const ultimoDia = utils.lastDay(competencia);
    let criadas = 0;

    (db.config().despesasFixas || [])
      .filter(f => f.ativa !== false && Number(f.valor) > 0)
      .filter(f => !f.inicio || f.inicio <= competencia)
      .forEach(f => {
        const id = `f-${f.id}-${competencia}`;
        if (db.get('despesas', id)) return;
        const dia = Math.min(Number(f.dia) || 10, ultimoDia);
        db.insert('despesas', {
          id,
          fixaId: f.id,
          descricao: f.descricao,
          categoria: f.categoria,
          valor: Number(f.valor),
          competencia,
          vencimento: `${competencia}-${String(dia).padStart(2, '0')}`,
          pagoEm: null,
          forma: f.forma || '',
          fornecedor: f.fornecedor || '',
          observacoes: '',
        });
        criadas++;
      });

    return criadas;
  }

  /** Resumo das despesas de um mês, com total por categoria. */
  function resumoDespesas(competencia) {
    const lista = db.all('despesas').filter(d => d.competencia === competencia);
    const soma = arr => arr.reduce((t, d) => t + (Number(d.valor) || 0), 0);
    const pagas = lista.filter(d => d.pagoEm);
    const vencidas = lista.filter(d => status(d) === 'atrasado');

    const porCategoria = {};
    lista.forEach(d => {
      const c = categoria(d.categoria).id;
      porCategoria[c] = (porCategoria[c] || 0) + (Number(d.valor) || 0);
    });

    return {
      total: soma(lista),
      pago: soma(pagas),
      aPagar: soma(lista) - soma(pagas),
      vencido: soma(vencidas),
      quantidade: lista.length,
      porCategoria: Object.entries(porCategoria)
        .map(([id, valor]) => ({ ...categoria(id), valor }))
        .sort((a, b) => b.valor - a.valor),
    };
  }

  /** Resultado do mês: o que entrou (mensalidades pagas) menos o que saiu (despesas pagas). */
  function balanco(competencia) {
    const entradas = resumoMes(competencia);
    const saidas = resumoDespesas(competencia);
    return {
      entrou: entradas.recebido,
      saiu: saidas.pago,
      saldo: entradas.recebido - saidas.pago,
      saldoPrevisto: entradas.previsto - saidas.total,
    };
  }

  /** Categorias de despesa que contam como gasto com eventos. */
  const CATEGORIAS_EVENTO = ['eventos', 'figurinos'];

  /**
   * Mensalidades × Eventos no mês: quanto entrou e quanto saiu em cada um.
   * Mensalidades: cobranças mensais × demais despesas (aluguel, contas, equipe…).
   * Eventos: cobranças avulsas × despesas de eventos e figurinos.
   */
  function porTipo(competencia) {
    const despesas = db.available('despesas')
      ? db.all('despesas').filter(d => d.competencia === competencia) : [];
    const soma = arr => arr.reduce((t, d) => t + (Number(d.valor) || 0), 0);
    const ehEvento = d => CATEGORIAS_EVENTO.includes(d.categoria);

    return ['mensalidade', 'evento'].map(tipo => {
      const r = resumoMes(competencia, tipo);
      const gastos = despesas.filter(d => (tipo === 'evento') === ehEvento(d));
      const gastoPago = soma(gastos.filter(d => d.pagoEm));
      return {
        tipo, ...TIPOS_COBRANCA[tipo],
        recebido: r.recebido,
        previsto: r.previsto,
        emAberto: r.emAberto,
        gasto: soma(gastos),
        gastoPago,
        saldo: r.recebido - gastoPago,
      };
    });
  }

  return {
    valorMensalidade, status, gerarMes, resumoMes, mensagemCobranca,
    tipoCobranca, TIPOS_COBRANCA, porTipo,
    CATEGORIAS, CATEGORIAS_EVENTO, categoria, gerarDespesasFixas, resumoDespesas, balanco,
  };
})();
