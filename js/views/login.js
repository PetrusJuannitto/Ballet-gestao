/**
 * Tela de login. Aceita só o usuário ("maria") ou o e-mail completo:
 * sem "@", completa com App.config.DOMINIO_LOGIN (ver utils.loginParaEmail).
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
          ${App.ui.field({ label: 'Usuário', name: 'email', required: true, placeholder: 'Ex.: maria',
            attrs: 'autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false"',
            hint: 'Só o seu usuário. Quem tem e-mail próprio pode digitar o e-mail completo.' })}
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
        await App.db.signIn(App.utils.loginParaEmail(form.elements.email.value), form.elements.senha.value);
        App.start();
      } catch (err) {
        console.error(err);
        erro.textContent = 'Usuário ou senha incorretos.';
        erro.hidden = false;
        button.disabled = false;
        button.textContent = 'Entrar';
      }
    });
  },
};
