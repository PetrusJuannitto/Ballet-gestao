/**
 * Configurações: dados da escola (usados no contrato e nas cobranças) e backup.
 */
App.views.config = {
  title: 'Configurações',

  render(el) {
    const { db, utils, ui } = App;
    const c = db.config();
    const total = ['alunas', 'turmas', 'pagamentos', 'contratos'].map(k => `${db.all(k).length} ${k}`).join(' · ');

    el.innerHTML = `
      <section class="card">
        <h2>🏫 Dados da escola</h2>
        <p class="muted">Aparecem no contrato e na mensagem de cobrança.</p>
        <form data-form="escola" class="stack">
          ${ui.field({ label: 'Nome da escola', name: 'nome', value: c.nome, required: true })}
          ${ui.field({ label: 'Responsável', name: 'responsavel', value: c.responsavel, required: true })}
          ${ui.field({ label: 'CPF ou CNPJ', name: 'documento', value: c.documento })}
          ${ui.field({ label: 'Endereço', name: 'endereco', value: c.endereco })}
          ${ui.field({ label: 'Cidade', name: 'cidade', value: c.cidade })}
          ${ui.field({ label: 'Telefone', name: 'telefone', value: c.telefone })}
          ${ui.field({ label: 'Chave Pix', name: 'pix', value: c.pix, hint: 'Vai junto no lembrete de pagamento.' })}
          <button class="btn btn--primary btn--block" type="submit">Salvar dados</button>
        </form>
      </section>

      <section class="card">
        <h2>💾 Backup</h2>
        <p class="muted">Os dados ficam salvos online. Mesmo assim, baixe uma cópia de vez em quando (por exemplo, uma vez por mês) e guarde no Google Drive.</p>
        <p class="muted">${total}</p>
        <button class="btn btn--primary btn--block" data-action="exportar">⬇️ Baixar backup</button>
        <label class="btn btn--ghost btn--block file-btn">⬆️ Restaurar backup
          <input type="file" accept="application/json,.json" data-action="importar" hidden>
        </label>
      </section>

      <section class="card">
        <h2>👤 Conta</h2>
        <p class="muted">Conectado como <strong data-email>…</strong></p>
        <button class="btn btn--ghost btn--block" data-action="sair">Sair</button>
      </section>

      <p class="muted center">Gestão Ballet · versão 1.1</p>`;

    db.userEmail().then(email => {
      const span = el.querySelector('[data-email]');
      if (span) span.textContent = email;
    });

    el.querySelector('[data-action="sair"]').addEventListener('click', () => App.logout());

    el.querySelector('[data-form="escola"]').addEventListener('submit', e => {
      e.preventDefault();
      const values = Object.fromEntries(new FormData(e.target));
      Object.keys(values).forEach(k => { values[k] = values[k].trim(); });
      db.saveConfig(values);
      ui.toast('Dados da escola salvos');
    });

    el.querySelector('[data-action="exportar"]').addEventListener('click', () => {
      const blob = new Blob([db.exportJSON()], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `backup-ballet-${utils.today()}.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      ui.toast('Backup baixado');
    });

    el.querySelector('[data-action="importar"]').addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (!confirm('Restaurar este backup?\n\nOs registros do arquivo serão enviados ao banco e vão SOBRESCREVER os registros com o mesmo código.')) {
        e.target.value = '';
        return;
      }
      try {
        db.importJSON(await file.text());
        ui.toast('Backup restaurado ✅');
        this.render(el);
      } catch (err) {
        ui.toast('Não foi possível ler o arquivo de backup');
        console.error(err);
      }
    });
  },
};
