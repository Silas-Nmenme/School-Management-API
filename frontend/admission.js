// Multi-step admission application: details, results and documents, next of kin, preview.
(function () {
  'use strict';

  const h = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[c]));
  const STEPS = ['Your details', 'Results & documents', 'Next of kin', 'Preview'];
  const GRADES = ['A1', 'B2', 'B3', 'C4', 'C5', 'C6', 'D7', 'E8', 'F9'];
  const SUBJECTS = ['English Language', 'Mathematics', 'Biology', 'Chemistry', 'Physics', 'Economics', 'Government', 'Literature in English', 'Civic Education', 'Geography', 'Agricultural Science', 'Commerce', 'Financial Accounting', 'Further Mathematics', 'Christian Religious Studies', 'Islamic Studies'];
  const DOCUMENTS = [
    ['waecResult', 'WAEC result', true, '.pdf,.jpg,.jpeg,.png'],
    ['jambResult', 'JAMB result slip', true, '.pdf,.jpg,.jpeg,.png'],
    ['passportPhoto', 'Passport photograph', true, '.jpg,.jpeg,.png'],
    ['birthCertificate', 'Birth certificate (optional)', false, '.pdf,.jpg,.jpeg,.png']
  ];
  const MAX_BYTES = 5 * 1024 * 1024;

  const input = (label, name, attrs = '', full = false) =>
    `<div class="field${full ? ' full' : ''}"><label for="adm-${name}">${label}</label><input id="adm-${name}" name="${name}" ${attrs}></div>`;
  const select = (label, name, first) =>
    `<div class="field"><label for="adm-${name}">${label}</label><select id="adm-${name}" name="${name}" required><option value="">${first}</option></select></div>`;
  const kinFields = (n) => `<h3 class="field full">${n === 1 ? 'First' : 'Second'} next of kin</h3>`
    + input('Full name', `kin${n}Name`, 'required maxlength="120"', true)
    + input('Address', `kin${n}Address`, 'required maxlength="300"', true)
    + input('Phone number', `kin${n}Phone`, 'type="tel" required maxlength="30"')
    + input('Email address', `kin${n}Email`, 'type="email" required');
  const options = (select, first, items) => {
    select.innerHTML = `<option value="">${first}</option>${items.map(([value, label]) => `<option value="${h(value)}">${h(label)}</option>`).join('')}`;
  };

  function markup() {
    const years = `type="number" min="1980" max="${new Date().getFullYear()}" required`;
    const subjectRows = Array.from({ length: 9 }, (_, i) => {
      const required = i < 5 ? 'required' : '';
      return `<div class="field"><label for="adm-subject${i}">Subject ${i + 1}${required ? '' : ' (optional)'}</label><input id="adm-subject${i}" name="subject${i}" list="adm-subjects" maxlength="80" ${required}></div>
        <div class="field"><label for="adm-grade${i}">Grade</label><select id="adm-grade${i}" name="grade${i}" ${required}><option value="">Select grade</option>${GRADES.map((g) => `<option>${g}</option>`).join('')}</select></div>`;
    }).join('');
    return `<div class="eyebrow">Admissions</div><h1>Admission application</h1>
      <p id="adm-progress" class="muted"></p>
      <form id="admission-wizard" novalidate>
        <div class="form-grid" data-step="0">
          ${input('First name', 'firstName', 'required')}${input('Last name', 'lastName', 'required')}
          ${input('Email', 'email', 'type="email" required')}${input('Phone', 'phone', 'type="tel" required')}
          ${input('Age', 'age', 'type="number" min="1" max="120" step="1" required')}${input('GPA (optional)', 'gpa', 'type="number" min="0" max="4" step="0.01"')}
          ${input('Address', 'address', '', true)}${input('High school', 'highSchool', 'required', true)}
          ${select('Faculty', 'facultyId', 'Select faculty')}${select('Department', 'departmentId', 'Select department')}${select('Course', 'course', 'Select course')}
          <div class="field full"><label for="adm-essay">Personal statement</label><textarea id="adm-essay" name="essay" maxlength="2000"></textarea></div>
        </div>
        <div class="form-grid" data-step="1" hidden>
          <h3 class="field full">WAEC results</h3>
          ${input('Examination number', 'waecNumber', 'required maxlength="30"')}${input('Examination year', 'waecYear', years)}
          <datalist id="adm-subjects">${SUBJECTS.map((s) => `<option value="${s}">`).join('')}</datalist>
          ${subjectRows}
          <h3 class="field full">JAMB results</h3>
          ${input('Registration number', 'jambNumber', 'required maxlength="30"')}${input('Examination year', 'jambYear', years)}
          ${input('Total score (0–400)', 'jambScore', 'type="number" min="0" max="400" step="1" required')}
          <h3 class="field full">Documents (5 MB each)</h3>
          ${DOCUMENTS.map(([name, label, required, accept]) => input(label, name, `type="file" accept="${accept}" ${required ? 'required' : ''}`, true)).join('')}
        </div>
        <div class="form-grid" data-step="2" hidden>${kinFields(1)}${kinFields(2)}</div>
        <div data-step="3" hidden></div>
        <div id="adm-error" class="platform-alert" role="alert" hidden></div>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" data-back>Back</button>
          <button type="submit" class="btn btn-primary" data-next>Next</button>
        </div>
      </form>`;
  }

  function preview(form) {
    const value = (name) => form.elements[name].value.trim();
    const chosen = (name) => form.elements[name].selectedOptions[0]?.textContent || '';
    const section = (title, step, rows) => `<div class="panel"><div class="panel-header"><h3>${title}</h3><button type="button" class="btn btn-sm btn-outline" data-edit="${step}">Edit</button></div>
      <div class="panel-body">${rows.map(([label, text]) => `<p><strong>${h(label)}:</strong> ${h(text || '-')}</p>`).join('')}</div></div>`;
    const kin = (n) => [['Name', value(`kin${n}Name`)], ['Address', value(`kin${n}Address`)], ['Phone', value(`kin${n}Phone`)], ['Email', value(`kin${n}Email`)]];
    const notice = `<div class="panel"><div class="panel-header"><h3>Privacy notice</h3></div><div class="panel-body"><p>The school collects your details, examination results, documents and next of kin contacts to decide on your admission and, if you are admitted, to keep your student record. Admissions staff of this school can see them. The school's software and file storage providers process them on its behalf.</p><p>You may ask the school to show, correct or delete your information, and you may withdraw this consent, by contacting the admissions office.</p><label><input type="checkbox" name="consent" ${form.elements.consent?.checked ? 'checked' : ''}> I have read this and agree. My next of kin know I have given their details. If I am under 18, my parent or guardian agrees too.</label></div></div>`;
    return `<p>Please confirm everything is correct before you submit.</p>`
      + section('Personal details', 0, [['Name', `${value('firstName')} ${value('lastName')}`], ['Email', value('email')], ['Phone', value('phone')], ['Age', value('age')], ['Address', value('address')], ['High school', value('highSchool')], ['GPA', value('gpa')], ['Faculty', chosen('facultyId')], ['Department', chosen('departmentId')], ['Course', value('course')], ['Personal statement', value('essay')]])
      + section('WAEC results', 1, [['Exam number', value('waecNumber')], ['Year', value('waecYear')], ...waecSubjects(form).map((r) => [r.subject, r.grade])])
      + section('JAMB results', 1, [['Registration number', value('jambNumber')], ['Year', value('jambYear')], ['Score', value('jambScore')]])
      + section('Documents', 1, DOCUMENTS.map(([name, label]) => [label, form.elements[name].files[0]?.name]))
      + section('First next of kin', 2, kin(1)) + section('Second next of kin', 2, kin(2)) + notice;
  }

  const waecSubjects = (form) => Array.from({ length: 9 }, (_, i) => ({
    subject: form.elements[`subject${i}`].value.trim(), grade: form.elements[`grade${i}`].value
  })).filter((row) => row.subject || row.grade);

  function stepProblem(form, step) {
    const fields = form.querySelector(`[data-step="${step}"]`).querySelectorAll('input, select, textarea');
    for (const field of fields) {
      const blank = field.required && field.type !== 'file' && !field.value.trim();
      if (blank || !field.checkValidity()) {
        field.focus();
        const label = field.labels[0]?.textContent || 'This field';
        return blank || field.validity.valueMissing ? `${label} is required` : `${label}: ${field.validationMessage}`;
      }
      if (field.type === 'file' && field.files[0]?.size > MAX_BYTES) return `${field.labels[0].textContent} must be 5 MB or smaller`;
    }
    if (step === 1) {
      const rows = waecSubjects(form);
      if (rows.some((r) => !r.subject || !r.grade)) return 'Each WAEC subject needs both a subject and a grade';
      if (new Set(rows.map((r) => r.subject.toLowerCase())).size !== rows.length) return 'Each WAEC subject can only be entered once';
    }
    return '';
  }

  async function uploadDocument(type, file, email) {
    const prepared = await SchoolApi.request('/applications/documents/presign', {
      method: 'POST', auth: false,
      body: JSON.stringify({ type, email, originalName: file.name, mimeType: file.type, sizeBytes: file.size })
    });
    let response;
    if (prepared.provider === 'cloudinary') {
      const body = new FormData();
      Object.entries(prepared.uploadFields).forEach(([name, value]) => body.append(name, String(value)));
      body.append('file', file);
      response = await fetch(prepared.uploadUrl, { method: 'POST', body });
    } else {
      response = await fetch(prepared.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file });
    }
    if (!response.ok) throw new Error(`Could not upload ${file.name}. Please try again.`);
    return prepared.uploadToken;
  }

  async function submit(form) {
    const value = (name) => form.elements[name].value.trim();
    const documents = [];
    for (const [type] of DOCUMENTS) {
      const file = form.elements[type].files[0];
      if (file) documents.push(await uploadDocument(type, file, value('email')));
    }
    return SchoolApi.request('/applications', {
      method: 'POST', auth: false,
      body: JSON.stringify({
        firstName: value('firstName'), lastName: value('lastName'), email: value('email'), phone: value('phone'),
        age: value('age'), address: value('address'), highSchool: value('highSchool'),
        gpa: value('gpa') ? Number(value('gpa')) : null,
        departmentId: value('departmentId'), course: value('course'), essay: value('essay'),
        waec: { examNumber: value('waecNumber'), examYear: value('waecYear'), subjects: waecSubjects(form) },
        jamb: { registrationNumber: value('jambNumber'), examYear: value('jambYear'), score: value('jambScore') },
        nextOfKin: [1, 2].map((n) => ({ name: value(`kin${n}Name`), address: value(`kin${n}Address`), phone: value(`kin${n}Phone`), email: value(`kin${n}Email`) })),
        documents,
        consent: form.elements.consent.checked
      })
    });
  }

  async function render(target, { toast }) {
    const faculties = await SchoolApi.request('/faculties', { auth: false });
    target.innerHTML = markup();
    const form = target.querySelector('#admission-wizard');
    const { facultyId, departmentId, course } = form.elements;
    const next = form.querySelector('[data-next]');
    const back = form.querySelector('[data-back]');
    const error = form.querySelector('#adm-error');
    let step = 0;
    let busy = false;

    const showError = (message) => {
      error.textContent = message;
      error.hidden = !message;
    };
    const show = (target_) => {
      step = target_;
      if (step === 3) form.querySelector('[data-step="3"]').innerHTML = preview(form);
      form.querySelectorAll('[data-step]').forEach((panel) => { panel.hidden = Number(panel.dataset.step) !== step; });
      target.querySelector('#adm-progress').textContent = `Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`;
      back.hidden = step === 0;
      next.textContent = step === 3 ? 'Submit application' : 'Next';
      showError('');
      window.scrollTo(0, 0);
    };

    options(facultyId, 'Select faculty', faculties.map((f) => [f._id, f.name]));
    facultyId.addEventListener('change', async () => {
      options(departmentId, 'Select department', []);
      options(course, 'Select course', []);
      const id = facultyId.value;
      if (!id) return;
      try {
        const data = await SchoolApi.request(`/faculties/${id}/departments`, { auth: false });
        if (facultyId.value === id) options(departmentId, 'Select department', (data.faculty?.departments || []).map((d) => [d._id, d.name]));
      } catch (e) { toast(e.message, 'error'); }
    });
    departmentId.addEventListener('change', async () => {
      options(course, 'Select course', []);
      const id = departmentId.value;
      if (!id) return;
      try {
        const data = await SchoolApi.request(`/departments/${id}`, { auth: false });
        if (departmentId.value === id) options(course, 'Select course', (data.department?.courses || []).filter((c) => c.isActive !== false).map((c) => [c.name, c.name]));
      } catch (e) { toast(e.message, 'error'); }
    });

    back.addEventListener('click', () => show(step - 1));
    form.addEventListener('click', (event) => {
      const edit = event.target.closest('[data-edit]');
      if (edit && !busy) show(Number(edit.dataset.edit));
    });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (busy) return;
      if (step < 3) {
        const problem = stepProblem(form, step);
        if (problem) showError(problem);
        else show(step + 1);
        return;
      }
      if (!form.elements.consent.checked) return showError('Please accept the privacy notice to submit');
      busy = true;
      next.disabled = back.disabled = true;
      next.textContent = 'Submitting…';
      showError('');
      try {
        const result = await submit(form);
        form.reset();
        toast(`Application submitted successfully. Your application ID: ${result.applicationId}`);
        location.hash = '#/home';
      } catch (e) {
        showError(e.message);
        next.textContent = 'Submit application';
      } finally {
        busy = false;
        next.disabled = back.disabled = false;
      }
    });
    show(0);
  }

  window.EdvoraAdmission = { render };
})();
