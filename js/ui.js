/**
 * Componentes de interface reaproveitáveis:
 * janela (formulários e detalhes), campos de formulário, avisos e etiquetas.
 */
App.ui = (() => {
  const { esc } = App.utils;
  const modal = () => document.getElementById('modal');

  function close() {
    if (modal().open) modal().close();
  }

  /** Mostra a janela (fecha antes se já estiver aberta, ex.: ficha → editar). */
  function show() {
    const m = modal();
    if (m.open) m.close();
    m.showModal();
    m.querySelector('.sheet__body')?.scrollTo(0, 0);
  }

  function bindClose(root) {
    root.querySelectorAll('[data-close]').forEach(btn => btn.addEventListener('click', close));
  }

  /**
   * Abre um formulário em janela.
   * onSubmit(values, formData, form) — retorne false para manter a janela aberta.
   */
  function openForm({ title, body, submitLabel = 'Salvar', onSubmit, onReady }) {
    const m = modal();
    m.innerHTML = `
      <form class="sheet" novalidate>
        <header class="sheet__head">
          <h2>${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button>
        </header>
        <div class="sheet__body">${body}</div>
        <footer class="sheet__foot">
          <button type="button" class="btn btn--ghost" data-close>Cancelar</button>
          <button type="submit" class="btn btn--primary">${esc(submitLabel)}</button>
        </footer>
      </form>`;
    const form = m.querySelector('form');
    bindClose(m);

    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const formData = new FormData(form);
      const values = Object.fromEntries(formData);
      if (onSubmit(values, formData, form) !== false) close();
    });

    if (onReady) onReady(form);
    show();
  }

  /** Abre uma janela de detalhes (sem botão salvar). */
  function openSheet({ title, body, onReady }) {
    const m = modal();
    m.innerHTML = `
      <div class="sheet">
        <header class="sheet__head">
          <h2>${esc(title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Fechar">✕</button>
        </header>
        <div class="sheet__body">${body}</div>
      </div>`;
    bindClose(m);
    if (onReady) onReady(m);
    show();
  }

  /** Campo de formulário com rótulo. */
  function field({ label, name, type = 'text', value = '', required = false, placeholder = '', hint = '', attrs = '' }) {
    const req = required ? 'required' : '';
    const ph = placeholder ? `placeholder="${esc(placeholder)}"` : '';
    const input = type === 'textarea'
      ? `<textarea name="${name}" rows="3" ${req} ${ph} ${attrs}>${esc(value)}</textarea>`
      : `<input type="${type}" name="${name}" value="${esc(value)}" ${req} ${ph} ${attrs}>`;
    return `<label class="field"><span>${esc(label)}${required ? ' *' : ''}</span>${input}${hint ? `<small>${esc(hint)}</small>` : ''}</label>`;
  }

  /** Lista de opções (select). options = [{ value, label }] */
  function select({ label, name, options, value = '', required = false, empty = 'Selecione…' }) {
    const opts = options.map(o =>
      `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('');
    return `<label class="field"><span>${esc(label)}${required ? ' *' : ''}</span>
      <select name="${name}" ${required ? 'required' : ''}><option value="">${esc(empty)}</option>${opts}</select></label>`;
  }

  /** Caixa de seleção (sim/não). */
  function checkbox({ label, name, checked = false }) {
    return `<label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  }

  /** Etiqueta colorida de situação. */
  function badge(status, label) {
    const labels = { pago: 'Pago', pendente: 'Em aberto', atrasado: 'Atrasado', inativa: 'Inativa' };
    return `<span class="badge badge--${status}">${esc(label || labels[status] || status)}</span>`;
  }

  /** Aviso rápido no rodapé da tela. */
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('is-visible');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove('is-visible'), 2600);
  }

  /** Estado vazio com convite para a próxima ação. */
  function empty(icon, text, actionHtml = '') {
    return `<div class="empty"><div class="empty__icon">${icon}</div><p>${text}</p>${actionHtml}</div>`;
  }

  return { openForm, openSheet, close, field, select, checkbox, badge, toast, empty };
})();
