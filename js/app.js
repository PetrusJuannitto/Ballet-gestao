/**
 * Ponto de entrada do app: login, carga dos dados e navegação entre telas (#/tela).
 */
(() => {
  const view = document.getElementById('view');
  const title = document.getElementById('page-title');
  const modal = document.getElementById('modal');
  let pendingRefresh = false;

  // Telas por perfil. Admin: todas, menos "pagamentos" (ele usa Mensalidades).
  const ROTAS_EQUIPE = ['inicio', 'alunas', 'turmas', 'pagamentos'];
  const SO_EQUIPE = ['pagamentos'];

  function permitida(route) {
    return App.db.isAdmin() ? !SO_EQUIPE.includes(route) : ROTAS_EQUIPE.includes(route);
  }

  function render() {
    if (document.body.classList.contains('is-logged-out')) return;

    // "#/alunas" → "alunas"
    let route = location.hash.replace(/^#\/?/, '').split('/')[0] || 'inicio';
    if (!App.views[route] || !permitida(route)) route = 'inicio';
    const current = App.views[route];

    title.textContent = current.title;
    document.title = `${current.title} | Gestão Ballet`;
    document.querySelectorAll('.sidebar a[data-route]').forEach(link =>
      link.classList.toggle('is-active', link.dataset.route === route));

    closeMenu();
    view.dataset.route = route; // permite layout próprio por tela no CSS
    current.render(view);
  }

  /* ---------- Menu lateral (gaveta no celular) ---------- */
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.querySelector('.sidebar-backdrop');
  const menuBtn = document.querySelector('.topbar__menu');

  function openMenu() {
    sidebar.classList.add('is-open');
    backdrop.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeMenu() {
    sidebar.classList.remove('is-open');
    backdrop.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  menuBtn.addEventListener('click', () =>
    sidebar.classList.contains('is-open') ? closeMenu() : openMenu());
  backdrop.addEventListener('click', closeMenu);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });

  /** Sair: encerra a sessão e volta para a tela de login. */
  async function logout() {
    if (!confirm('Deseja sair da sua conta?')) return;
    await App.db.signOut();
    location.hash = '#/inicio';
    location.reload(); // recomeça limpo (sem dados em memória nem tempo real ativo)
  }

  App.logout = logout;
  document.querySelector('[data-action="logout"]').addEventListener('click', logout);

  /** Redesenha a tela atual (usado depois de salvar algo). */
  App.refresh = render;

  /** Mudança vinda de outro aparelho: atualiza a tela, sem atrapalhar um formulário aberto. */
  function onRemoteChange() {
    if (modal.open) { pendingRefresh = true; return; }
    clearTimeout(onRemoteChange.timer);
    onRemoteChange.timer = setTimeout(render, 150);
  }

  modal.addEventListener('close', () => {
    if (pendingRefresh) { pendingRefresh = false; render(); }
  });

  /** Depois do login: carrega tudo e mostra o app. */
  async function start() {
    document.body.classList.remove('is-logged-out');
    view.innerHTML = '<div class="loading">Carregando dados… 🩰</div>';
    try {
      await App.db.loadAll();
    } catch (err) {
      console.error(err);
      view.innerHTML = App.ui.empty('⚠️', 'Não foi possível carregar os dados.<br>Verifique a internet e tente de novo.',
        '<button class="btn btn--primary" onclick="location.reload()">Tentar de novo</button>');
      return;
    }
    // Menu: esconde o que o perfil não usa (o banco também bloqueia)
    document.body.classList.toggle('is-equipe', !App.db.isAdmin());
    App.db.subscribe(onRemoteChange);
    App.finance.gerarMes(App.utils.monthKey());            // garante as mensalidades do mês
    App.finance.gerarDespesasFixas(App.utils.monthKey());  // e as despesas fixas do mês
    render();
  }

  App.start = start;

  window.addEventListener('hashchange', render);

  document.addEventListener('DOMContentLoaded', async () => {
    if (App.config.SUPABASE_URL.startsWith('COLE_AQUI')) {
      document.body.classList.add('is-logged-out');
      view.innerHTML = App.ui.empty('🔧', 'Falta configurar a conexão com o banco de dados.<br>Preencha o arquivo <code>js/config.js</code>.');
      return;
    }
    const session = await App.db.session();
    if (session) start(); else App.views.login.render(view);
  });
})();
