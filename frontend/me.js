(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const api = (path, method, body) => SchoolApi.request(path, method ? { method, body: JSON.stringify(body || {}) } : undefined);
  const say = (m, t) => SchoolApp.toast(m, t);
  const fail = (error) => say(error.message, 'error');
  const panel = (id, title, body) => {
    let box = document.getElementById(id);
    if (!box) {
      box = document.createElement('section');
      box.id = id; box.className = 'panel'; box.style.marginBottom = '16px';
      document.querySelector('.content')?.append(box);
    }
    box.innerHTML = `<div class="panel-header"><h3>${h(title)}</h3></div><div class="panel-body">${body}</div>`;
  };

  async function security() {
    try {
      const { twoFactor } = await api('/account/security');
      panel('me-security', 'Sign-in security', `<p>Two-step sign-in is <strong>${twoFactor ? 'on' : 'off'}</strong>. When on, we email you a code each time you sign in. No app is needed.</p><form id="me-2fa" data-on="${twoFactor ? '' : '1'}"><label class="field">Your password<input type="password" name="password" autocomplete="current-password" required></label><button class="btn btn-secondary">Turn ${twoFactor ? 'off' : 'on'}</button></form><p style="margin-top:12px"><button class="btn btn-outline" data-me-signout>Sign out on all devices</button></p>`);
    } catch (_) { /* the page works without this panel */ }
  }

  async function card() {
    if (SchoolApp.getRole() !== 'student') return;
    try {
      const d = await api('/tools/id-card'), s = d.student;
      panel('me-card', 'Digital student ID', `<article id="me-id" style="max-width:340px;border:2px solid var(--brand);border-radius:14px;padding:16px;text-align:center">${d.logoUrl ? `<img src="${h(d.logoUrl)}" alt="" height="48">` : ''}<h3>${h(d.school)}</h3>${s.photo ? `<img src="${h(s.photo)}" alt="Photo of ${h(s.name)}" width="120" height="120" style="object-fit:cover;border-radius:10px">` : '<p class="muted">No photo yet</p>'}<p><strong>${h(s.name)}</strong><br>${h(s.studentId)}<br>${h(s.level || '')}</p></article>
        <p><label>Profile photo <input type="file" id="me-photo" accept="image/png,image/jpeg"></label></p>
        ${d.whatsapp.available ? `<p><label><input type="checkbox" id="me-wa" ${d.whatsapp.on ? 'checked' : ''}> Send my school alerts to WhatsApp on ${h(d.whatsapp.phone || 'my phone number')}. I can untick this at any time.</label></p>` : ''}`);
    } catch (_) { /* dashboard works without the card */ }
  }

  async function retention() {
    try {
      const d = await api('/tools/retention');
      panel('me-keep', 'Old applicant documents', `<p>Uploaded documents of <strong>rejected</strong> applicants are deleted after the period you set. Admitted students are never affected.</p><form id="me-retention"><label class="field">Delete after (months, 0 keeps them)<input type="number" name="months" min="0" max="120" value="${d.months}" required></label><button class="btn btn-secondary">Save</button></form>${d.waiting ? `<p>${d.waiting} application(s) are past the period. <button class="btn btn-sm btn-outline" data-me-purge>Delete their documents now</button></p>` : ''}`);
    } catch (_) { /* settings page works without it */ }
  }

  function page(route, role) {
    if (route === 'profile') security();
    if (route === 'settings' && role === 'admin') { retention(); security(); }
  }

  const shrink = (file) => new Promise((resolve, reject) => {
    const image = new Image(), url = URL.createObjectURL(file);
    image.onload = () => {
      const scale = Math.min(1, 300 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    image.onerror = () => reject(new Error('That file is not a picture'));
    image.src = url;
  });

  document.addEventListener('change', async (event) => {
    try {
      if (event.target.id === 'me-photo' && event.target.files[0]) {
        await api('/tools/photo', 'PUT', { photo: await shrink(event.target.files[0]) });
        say('Photo saved');
        await card();
      }
      if (event.target.id === 'me-wa') { const d = await api('/tools/whatsapp', 'PUT', { on: event.target.checked }); say(d.on ? 'WhatsApp alerts on' : 'WhatsApp alerts off'); }
    } catch (error) { fail(error); }
  });
  document.addEventListener('click', async (event) => {
    try {
      if (event.target.closest('[data-me-signout]') && window.confirm('Sign out everywhere, including here?')) {
        await api('/account/sign-out-everywhere', 'POST');
        localStorage.clear();
        window.location.assign(`${window.location.pathname}${window.location.search}#/login`);
        window.location.reload();
      }
      if (event.target.closest('[data-me-purge]') && window.confirm('Delete these documents permanently?')) {
        const d = await api('/tools/retention/run', 'POST');
        say(`Documents deleted for ${d.applications} application(s)${d.failed ? `, ${d.failed} failed` : ''}`);
        await retention();
      }
    } catch (error) { fail(error); }
  });
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!['me-2fa', 'me-retention'].includes(form.id)) return;
    event.preventDefault();
    try {
      if (form.id === 'me-2fa') { await api('/account/security', 'PUT', { password: form.elements.password.value, twoFactor: form.dataset.on === '1' }); say('Saved'); await security(); }
      else { await api('/tools/retention', 'PUT', { months: form.elements.months.value }); say('Saved'); await retention(); }
    } catch (error) { fail(error); }
  });

  window.EdvoraMe = { page, card, security };
})();
