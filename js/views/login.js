/**
 * Tela de login (e-mail e senha criados no painel do Supabase).
 */
App.views.login = {
  title: 'Entrar',

  render(el) {
    document.body.classList.add('is-logged-out');
    document.getElementById('page-title').textContent = 'Gestão';

    el.innerHTML = `
      <section class="card login">
        <div class="script login__logo">Ballet Gabriella Bomfim</div>
        <p class="muted center">Área restrita da escola</p>
        <form class="stack" data-login>
          ${App.ui.field({ label: 'E-mail', name: 'email', type: 'email', required: true, attrs: 'autocomplete="username"' })}
          ${App.ui.field({ label: 'Senha', name: 'senha', type: 'password', required: true, attrs: 'autocomplete="current-password"' })}
          <p class="login__error" data-erro hidden></p>
          <button class="btn btn--primary btn--block" type="submit">Entrar</button>
        </form>
      </section>`;

    const form = el.querySelector('[data-login]');
    const erro = el.querySelector('[data-erro]');

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      button.textContent = 'Entrando…';
      erro.hidden = true;
      try {
        await App.db.signIn(form.elements.email.value.trim(), form.elements.senha.value);
        App.start();
      } catch (err) {
        console.error(err);
        erro.textContent = 'E-mail ou senha incorretos.';
        erro.hidden = false;
        button.disabled = false;
        button.textContent = 'Entrar';
      }
    });
  },
};
