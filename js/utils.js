/**
 * Funções utilitárias usadas em todo o app (datas, dinheiro, textos).
 * Tudo fica dentro do objeto global "App" para não poluir o escopo global.
 */
window.App = window.App || { views: {} };

App.utils = (() => {
  const pad = n => String(n).padStart(2, '0');

  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  const DIAS_SEMANA = [
    { id: 'seg', nome: 'Seg' }, { id: 'ter', nome: 'Ter' }, { id: 'qua', nome: 'Qua' },
    { id: 'qui', nome: 'Qui' }, { id: 'sex', nome: 'Sex' },
  ];

  return {
    MESES,
    DIAS_SEMANA,

    /** Gera um identificador único simples. */
    uid: () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),

    /** Data de hoje no formato AAAA-MM-DD (fuso local). */
    today() {
      const d = new Date();
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    },

    /** Mês no formato AAAA-MM. */
    monthKey(date = new Date()) {
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
    },

    /** Soma (ou subtrai) meses de uma chave AAAA-MM. */
    addMonths(key, delta) {
      const [y, m] = key.split('-').map(Number);
      return this.monthKey(new Date(y, m - 1 + delta, 1));
    },

    /** "2026-11" → "novembro de 2026" */
    monthLabel(key) {
      const [y, m] = key.split('-').map(Number);
      return `${MESES[m - 1]} de ${y}`;
    },

    /** Último dia do mês de uma chave AAAA-MM. */
    lastDay(key) {
      const [y, m] = key.split('-').map(Number);
      return new Date(y, m, 0).getDate();
    },

    /** Código do dia da semana de hoje ("seg", "ter", ...; domingo = "dom"). */
    weekdayToday() {
      return ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][new Date().getDay()];
    },

    /** "2026-11-29" → "29/11/2026" */
    dateBR(iso) {
      return iso ? iso.split('-').reverse().join('/') : '—';
    },

    /** Data por extenso para contratos: "29 de novembro de 2026" */
    dateLong(iso) {
      if (!iso) return '___ de __________ de ____';
      const [y, m, d] = iso.split('-').map(Number);
      return `${d} de ${MESES[m - 1]} de ${y}`;
    },

    /** Idade em anos a partir da data de nascimento. */
    age(iso) {
      if (!iso) return null;
      const [y, m, d] = iso.split('-').map(Number);
      const now = new Date();
      let age = now.getFullYear() - y;
      if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
      return age;
    },

    /** 150 → "R$ 150,00" */
    money(value) {
      return (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    },

    /** Converte "150,50" ou "150.50" em número. */
    toNumber(value) {
      if (typeof value === 'number') return value;
      return Number(String(value || '').replace(/\./g, '').replace(',', '.')) || 0;
    },

    onlyDigits: value => String(value || '').replace(/\D/g, ''),

    /** Usuário de login válido: letras minúsculas sem acento, números, ponto, hífen e _. */
    USUARIO_VALIDO: /^[a-z0-9._-]+$/,

    /** "maria" → "maria@dominio"; e-mail completo fica como está. */
    loginParaEmail(texto) {
      const v = String(texto || '').trim().toLowerCase();
      return !v || v.includes('@') ? v : `${v}@${App.config.DOMINIO_LOGIN}`;
    },

    /** "maria@dominio" → "maria"; outros e-mails ficam completos. */
    emailParaLogin(email) {
      const sufixo = `@${App.config.DOMINIO_LOGIN}`;
      return email && email.endsWith(sufixo) ? email.slice(0, -sufixo.length) : (email || '');
    },

    /** Escapa texto digitado pelo usuário antes de colocar no HTML. */
    esc(value) {
      return String(value ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
      ));
    },

    /** Link do WhatsApp com mensagem pronta (números do Brasil). */
    whatsappLink(phone, message = '') {
      let digits = this.onlyDigits(phone);
      if (!digits) return null;
      if (!digits.startsWith('55')) digits = '55' + digits;
      return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
    },
  };
})();
