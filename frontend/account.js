(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const send = (path, method, body, auth = true) => SchoolApi.request(path, { method, auth, body: JSON.stringify(body) });
  const say = (m, t) => SchoolApp.toast(m, t);

  function reset(app, schoolName) {
    app.innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="#/home"><span class="brand-mark light">E</span><span>${h(schoolName || 'Edvora')}</span></a><div><h1>Recover access.</h1><p>We email you a 6-digit code.</p></div></section><section class="auth-main"><form id="ac-reset" style="width:100%;max-width:420px"><h2>Reset your password</h2><label class="field">I am a<select name="accountType"><option value="student">Student</option><option value="staff">Staff</option><option value="admin">School administrator</option><option value="owner">Platform owner</option></select></label><label class="field">Email<input name="email" type="email" required></label><button type="button" class="btn btn-secondary" data-ac-code>Email me a code</button><label class="field">Code<input name="code" inputmode="numeric" maxlength="6" required></label><label class="field">New password<input name="newPassword" type="password" minlength="8" autocomplete="new-password" required></label><label class="field">Repeat new password<input name="confirm" type="password" minlength="8" autocomplete="new-password" required></label><div class="toolbar-actions"><button class="btn btn-primary">Change password</button><a href="#/login">Back to sign in</a></div></form></section></main>`;
  }

  async function logoPanel() {
    let box = document.getElementById('ac-logo');
    if (!box) {
      box = document.createElement('section');
      box.id = 'ac-logo'; box.className = 'panel'; box.style.marginBottom = '16px';
      document.querySelector('.content')?.prepend(box);
    }
    box.innerHTML = '<div class="panel-header"><h3>School logo</h3></div><div class="panel-body"><p class="muted">Shown in the menu, on invoices, receipts and course slips.</p><input type="file" id="ac-logo-file" accept="image/png,image/jpeg,image/webp"> <button class="btn btn-sm btn-outline" data-ac-remove>Remove logo</button></div>';
  }

  // Shrink to at most 240 pixels so the logo stays small
  const shrink = (file) => new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 240 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('That file is not a picture'));
    image.src = url;
  });

  async function saveLogo(logo) {
    await send('/tools/logo', 'PUT', { logo });
    say('Logo saved');
    setTimeout(() => window.location.reload(), 800);
  }

  document.addEventListener('change', (event) => {
    if (event.target.id !== 'ac-logo-file' || !event.target.files[0]) return;
    shrink(event.target.files[0]).then(saveLogo).catch((error) => say(error.message, 'error'));
  });
  document.addEventListener('click', async (event) => {
    if (event.target.closest('[data-ac-remove]')) return saveLogo('').catch((error) => say(error.message, 'error'));
    const button = event.target.closest('[data-ac-code]');
    if (!button) return;
    const form = button.form;
    if (!form.elements.email.reportValidity()) return;
    button.disabled = true;
    try { say((await send('/account/forgot-password', 'POST', { accountType: form.elements.accountType.value, email: form.elements.email.value }, false)).message); } catch (error) { say(error.message, 'error'); }
    setTimeout(() => { button.disabled = false; }, 30000);
  });
  document.addEventListener('submit', async (event) => {
    if (event.target.id !== 'ac-reset') return;
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target));
    if (data.newPassword !== data.confirm) return say('The passwords do not match', 'error');
    try {
      say((await send('/account/reset-password', 'POST', data, false)).message);
      SchoolApp.navigate('login');
    } catch (error) { say(error.message, 'error'); }
  });

  window.EdvoraAccount = { reset, logoPanel };
})();
