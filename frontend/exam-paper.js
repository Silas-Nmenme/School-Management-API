(function () {
  'use strict';
  const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const api = (path, method, body) => SchoolApi.request(path, method ? { method, body: JSON.stringify(body || {}) } : undefined);
  const say = (m, t) => SchoolApp.toast(m, t);
  const fail = (error) => say(error.message, 'error');
  const screen = (html) => { document.querySelector('.content').innerHTML = `<button class="btn btn-outline" data-xp-back>Back to examinations</button><div style="margin-top:12px">${html}</div>`; };
  const card = (title, body) => `<section class="panel" style="margin-bottom:16px"><div class="panel-header"><h3>${h(title)}</h3></div><div class="panel-body">${body}</div></section>`;
  let sitting = null;

  // ---- Staff: write questions ----
  const questionForm = (q = { type: 'choice', marks: 1, options: [] }) => `<fieldset data-xp-q style="margin-bottom:16px;padding:12px"><legend>Question</legend>
    <label class="field">Type<select data-f="type"><option value="choice">Multiple choice (marked automatically)</option><option value="text" ${q.type === 'text' ? 'selected' : ''}>Written answer (marked by you)</option></select></label>
    <label class="field">Question<textarea data-f="prompt" rows="2" maxlength="2000">${h(q.prompt)}</textarea></label>
    <label class="field" data-only="choice" ${q.type === 'text' ? 'hidden' : ''}>Options, one per line. Put * in front of the correct one.<textarea data-f="options" rows="4">${h((q.options || []).map((o, i) => `${i === q.correct ? '*' : ''}${o}`).join('\n'))}</textarea></label>
    <label class="field">Marks<input data-f="marks" type="number" min="0.5" max="100" step="0.5" value="${q.marks}"></label>
    <button type="button" class="btn btn-sm btn-outline" data-xp-remove>Remove question</button></fieldset>`;

  // datetime-local fields need the viewer's own clock, not UTC
  const local = (date) => new Date(new Date(date).getTime() - new Date(date).getTimezoneOffset() * 60000).toISOString().slice(0, 16);

  const settings = (id, d) => card('Schedule and order', `<form id="xp-settings" data-id="${h(id)}"><div class="form-grid"><label class="field">Starts<input type="datetime-local" name="startsAt" value="${local(d.startsAt)}" required></label><label class="field">Ends<input type="datetime-local" name="endsAt" value="${local(d.endsAt)}" required></label><label class="field">Duration (minutes)<input type="number" name="durationMinutes" min="1" max="600" value="${d.durationMinutes}" required></label><label><input type="checkbox" name="shuffle" ${d.shuffle ? 'checked' : ''}> Shuffle questions and options for each student</label></div><button class="btn btn-primary">Save schedule</button></form>`);

  async function edit(id) {
    const d = await api(`/exams/${id}/questions`);
    screen(settings(id, d) + card(`Questions: ${d.title}`, `${d.locked ? '<p><strong>Students have started this exam, so the questions are locked.</strong></p>' : ''}<form id="xp-edit" data-id="${h(id)}"><div id="xp-list">${d.questions.map(questionForm).join('') || questionForm()}</div>${d.locked ? '' : '<p><label>Import from a CSV file (columns: type, question, optionA, optionB, optionC, optionD, correct, marks) <input type="file" id="xp-csv" accept=".csv,text/csv"></label></p><button type="button" class="btn btn-outline" data-xp-add>Add question</button> <button class="btn btn-primary">Save questions</button>'}</form><p class="muted">The exam's maximum score becomes the total of these marks. Publish the exam when you are ready for students to see it.</p>`));
  }

  const readQuestions = (form) => [...form.querySelectorAll('[data-xp-q]')].map((box) => {
    const value = (name) => box.querySelector(`[data-f="${name}"]`).value;
    const lines = value('options').split('\n').map((l) => l.trim()).filter(Boolean);
    const marked = lines.filter((l) => l.startsWith('*')).length;
    return { type: value('type'), prompt: value('prompt'), marks: value('marks'), options: lines.map((l) => l.replace(/^\*\s*/, '')), correct: marked === 1 ? lines.findIndex((l) => l.startsWith('*')) : -1 };
  });

  // ---- Staff: see sittings and mark written answers ----
  async function marking(id) {
    const d = await api(`/exams/${id}/marking`);
      const attempts = d.attempts.map((attempt) => {
        const questions = attempt.questions || [];
        const manual = questions.filter((question) => question.type === 'text');
        const questionMarkup = questions.map((question, index) => question.type === 'choice'
          ? `<article class="panel" style="margin:12px 0"><div class="panel-body"><strong>Question ${index + 1} · ${h(question.marks)} marks</strong><p>${h(question.prompt)}</p><p>Student answer: ${h(question.answer || 'No answer')} · <strong>${question.correct ? 'Correct' : 'Incorrect'}</strong></p><p>Correct answer: ${h(question.correctAnswer)}</p><p>Score: ${h(question.earned)} / ${h(question.marks)}</p></div></article>`
          : `<article class="panel" style="margin:12px 0"><div class="panel-body"><strong>Question ${index + 1} · ${h(question.marks)} marks</strong><p>${h(question.prompt)}</p><p style="white-space:pre-wrap">${h(question.answer || 'No answer')}</p><label class="field">Mark out of ${h(question.marks)} <input data-xp-manual-score type="number" name="${h(question.id)}" min="0" max="${h(question.marks)}" step="0.5" value="${question.given ?? (question.answer ? '' : 0)}" required></label><div class="toolbar-actions"><button type="button" class="btn btn-sm btn-outline" data-xp-score-set="${h(question.id)}" data-score="${h(question.marks)}">Correct (${h(question.marks)})</button><button type="button" class="btn btn-sm btn-outline" data-xp-score-set="${h(question.id)}" data-score="0">Incorrect (0)</button></div></div></article>`
        ).join('');
        const autoScore = questions.filter((question) => question.type === 'choice').reduce((sum, question) => sum + Number(question.earned || 0), 0);
        const manualScore = manual.reduce((sum, question) => sum + Number(question.given || 0), 0);
        const currentTotal = autoScore + manualScore;
        const markingForm = manual.length ? `<form data-xp-mark="${h(attempt._id)}" data-exam="${h(id)}" data-auto-score="${h(autoScore)}"><div>${questionMarkup}</div><p>Total: <strong data-xp-total>${h(currentTotal)}</strong> / ${h(d.maxScore)}</p><button class="btn btn-sm btn-primary">Save question marks</button></form>` : `<div>${questionMarkup}</div><p>Automatic total: <strong>${h(currentTotal)}</strong> / ${h(d.maxScore)}</p>`;
        return `<section class="panel" style="margin-bottom:16px"><div class="panel-header"><h3>${h(attempt.student?.name || 'Student')} · ${h(attempt.student?.studentId || '')}</h3></div><div class="panel-body"><p>Status: ${h(attempt.status.replace('_', ' '))}. ${attempt.leftCount ? `<strong>Left the tab ${h(attempt.leftCount)} time(s).</strong> ` : ''}${attempt.score === null ? (attempt.status === 'in_progress' ? '' : 'Waiting for written answers to be marked') : `Current score ${h(attempt.score)} of ${h(d.maxScore)}`}</p>${attempt.status === 'in_progress' ? '<p class="muted">The student is still taking this exam; submitted answers will appear here.</p>' : markingForm}</div></section>`;
      }).join('');
      screen(card(`Review and mark: ${d.title}`, `${attempts || '<p>No student attempts yet.</p>'}<div class="toolbar-actions"><button type="button" class="btn btn-primary" data-xp-submit-results="${h(id)}">Submit results for admin approval</button></div><p class="muted">All attempts must be submitted and every written answer marked before results can be sent to the administrator.</p>`));
  }

    const updateTotal = (form) => {
      const manual = [...form.querySelectorAll('[data-xp-manual-score]')].reduce((sum, input) => sum + (Number(input.value) || 0), 0);
      const total = form.querySelector('[data-xp-total]');
      if (total) total.textContent = String(Number(form.dataset.autoScore || 0) + manual);
    };

  // ---- Student: sit the exam ----
  const answers = () => Object.fromEntries([...document.querySelectorAll('#xp-paper [data-q]')].filter((el) => el.type !== 'radio' || el.checked).map((el) => [el.dataset.q, el.value]));
  const stop = () => { if (sitting) { clearInterval(sitting.clock); clearTimeout(sitting.saver); sitting = null; } };

  async function take(examId) {
    const { attempt } = await api(`/exams/${examId}/attempts`, 'POST');
    const d = await api(`/exams/attempts/${attempt._id}/paper`);
    if (!d.questions.length) return say('This exam has no online questions. Ask your lecturer.', 'error');
    stop();
    screen(card(d.title, `<p>${h(d.instructions)}</p><p class="muted">Leaving this tab during the exam is recorded.</p><p><strong>Time left: <span id="xp-time" role="timer"></span></strong> <span id="xp-saved" class="muted"></span></p><form id="xp-paper">${d.questions.map((q, n) => `<fieldset style="margin-bottom:16px;padding:12px"><legend>Question ${n + 1} (${q.marks} mark${q.marks === 1 ? '' : 's'})</legend><p style="white-space:pre-wrap">${h(q.prompt)}</p>${q.type === 'text' ? `<textarea data-q="${h(q.id)}" rows="6" maxlength="5000" style="width:100%" aria-label="Answer ${n + 1}">${h(d.answers[q.id])}</textarea>` : (q.choices || []).map((c) => `<label style="display:block;padding:10px 0"><input type="radio" name="${h(q.id)}" data-q="${h(q.id)}" value="${c.value}" ${d.answers[q.id] === c.value ? 'checked' : ''}> ${h(c.label)}</label>`).join('')}</fieldset>`).join('')}<button class="btn btn-primary">Submit exam</button></form>`));
    const ends = Date.now() + d.secondsLeft * 1000;
    sitting = { id: attempt._id };
    const tick = () => {
      const clock = document.getElementById('xp-time');
      if (!clock) return stop(); // the student moved to another page; saved answers remain
      const left = Math.max(0, Math.round((ends - Date.now()) / 1000));
      clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      if (left === 0) submit().catch(fail);
    };
    sitting.clock = setInterval(tick, 1000);
    tick();
  }

  async function save() {
    if (!sitting) return;
    const note = () => document.getElementById('xp-saved');
    try {
      await api(`/exams/attempts/${sitting.id}/answers`, 'PATCH', { answers: answers() });
      if (note()) note().textContent = 'Answers saved';
    } catch (error) { if (note()) note().textContent = `Not saved: ${error.message}`; }
  }

  async function submit() {
    if (!sitting) return;
    const { id } = sitting, data = answers();
    stop();
    try {
      await api(`/exams/attempts/${id}/submit`, 'POST', { answers: data });
      screen(card('Exam submitted', '<p>Your answers have been received. Your score appears under Published results after it is approved.</p>'));
    } catch (error) {
      screen(card('Exam not submitted', `<p>${h(error.message)}</p><p>Answers saved before this are kept. Go back and press Start / continue if time remains.</p>`));
    }
  }

  // Spreadsheet import only fills the form; the lecturer still checks it and saves
  const parseCsv = (source) => {
    const rows = [[]];
    let cell = '', quoted = false;
    for (let i = 0; i < source.length; i += 1) {
      const c = source[i];
      if (quoted) {
        if (c === '"' && source[i + 1] === '"') { cell += '"'; i += 1; } else if (c === '"') quoted = false; else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { rows.at(-1).push(cell); cell = ''; } else if (c === '\n') { rows.at(-1).push(cell); cell = ''; rows.push([]); } else if (c !== '\r') cell += c;
    }
    rows.at(-1).push(cell);
    return rows.filter((row) => row.some((v) => v.trim()));
  };

  async function importCsv(file) {
    const [head, ...rows] = parseCsv((await file.text()).replace(/^\uFEFF/, ''));
    const columns = (head || []).map((c) => c.trim().toLowerCase());
    if (!columns.includes('question') || !columns.includes('marks')) throw new Error('The file needs at least the columns question and marks');
    const questions = rows.map((row) => {
      const get = (name) => (row[columns.indexOf(name)] || '').trim();
      const options = ['a', 'b', 'c', 'd', 'e', 'f'].map((l) => get(`option${l}`)).filter(Boolean);
      const type = get('type').toLowerCase() === 'text' || !options.length ? 'text' : 'choice';
      return { type, prompt: get('question'), marks: get('marks'), options, correct: get('correct').toUpperCase().charCodeAt(0) - 65 };
    });
    const list = document.getElementById('xp-list');
    const blank = [...list.querySelectorAll('[data-xp-q]')].every((q) => !q.querySelector('[data-f="prompt"]').value.trim());
    if (blank) list.innerHTML = '';
    list.insertAdjacentHTML('beforeend', questions.map(questionForm).join(''));
    say(`${questions.length} question(s) imported. Check them, then save.`);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && sitting) api(`/exams/attempts/${sitting.id}/left`, 'POST').catch(() => {});
  });

  const changed = (event) => {
    if (!sitting || !event.target.closest('#xp-paper')) return;
    clearTimeout(sitting.saver);
    sitting.saver = setTimeout(save, 1500);
  };
  document.addEventListener('input', (event) => {
    changed(event);
    const form = event.target.closest('[data-xp-mark]');
    if (form && event.target.matches('[data-xp-manual-score]')) updateTotal(form);
  });
  document.addEventListener('change', (event) => {
    changed(event);
    if (event.target.id === 'xp-csv' && event.target.files[0]) importCsv(event.target.files[0]).catch(fail);
    if (event.target.matches('[data-xp-q] [data-f="type"]')) event.target.closest('[data-xp-q]').querySelector('[data-only="choice"]').hidden = event.target.value === 'text';
  });

  document.addEventListener('click', async (event) => {
    const el = event.target.closest('[data-xp-take],[data-xp-edit],[data-xp-marking],[data-xp-status],[data-xp-add],[data-xp-remove],[data-xp-back],[data-xp-score-set],[data-xp-submit-results]');
    if (!el) return;
    const d = el.dataset;
    try {
      if (d.xpTake) { el.disabled = true; await take(d.xpTake); el.disabled = false; }
      else if (d.xpEdit) await edit(d.xpEdit);
      else if (d.xpMarking) await marking(d.xpMarking);
      else if (d.xpScoreSet) {
        const form = el.closest('[data-xp-mark]');
        if (!form) return;
        form.elements[d.xpScoreSet].value = d.score;
        updateTotal(form);
      }
      else if (d.xpSubmitResults) {
        el.disabled = true;
        const result = await api('/exams/results/submit-for-approval', 'POST', { exam: d.xpSubmitResults });
        say(`${result.submitted} result(s) sent to the administrator for approval`);
        await marking(d.xpSubmitResults);
      }
      else if (d.xpStatus) { await api(`/exams/${d.id}`, 'PATCH', { status: d.xpStatus }); say(d.xpStatus === 'published' ? 'Exam published' : 'Exam closed'); await SchoolWorkspaces.render('exams'); window.EdvoraTools.page('exams'); }
      else if ('xpAdd' in d) document.getElementById('xp-list').insertAdjacentHTML('beforeend', questionForm());
      else if ('xpRemove' in d) el.closest('[data-xp-q]').remove();
      else { await save(); stop(); await SchoolWorkspaces.render('exams'); window.EdvoraTools.page('exams'); }
    } catch (error) { fail(error); el.disabled = false; }
  });

  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!form.matches('#xp-edit, #xp-paper, #xp-settings, [data-xp-mark]')) return;
    event.preventDefault();
    try {
      if (form.id === 'xp-paper') {
        if (window.confirm('Submit now? You cannot change your answers afterwards.')) await submit();
      } else if (form.id === 'xp-settings') {
        const f = form.elements;
        await api(`/exams/${form.dataset.id}`, 'PATCH', { startsAt: new Date(f.startsAt.value).toISOString(), endsAt: new Date(f.endsAt.value).toISOString(), durationMinutes: Number(f.durationMinutes.value), shuffle: f.shuffle.checked });
        say('Schedule saved');
      } else if (form.id === 'xp-edit') {
        const r = await api(`/exams/${form.dataset.id}/questions`, 'PUT', { questions: readQuestions(form) });
        say(`${r.count} question(s) saved. Total ${r.maxScore} marks.`);
      } else {
        await api(`/exams/attempts/${form.dataset.xpMark}/mark`, 'POST', { marks: Object.fromEntries(new FormData(form)) });
        say('Marks saved');
        await marking(form.dataset.exam);
      }
    } catch (error) { fail(error); }
  });
})();
