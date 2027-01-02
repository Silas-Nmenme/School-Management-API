(function () {
  'use strict';

  const state = {
    faculties: [],
    departments: [],
    courses: [],
    schoolSubjects: [],
    curriculumCourses: [],
    assignments: [],
    curriculumMessage: '',
    sessions: [],
    semesters: [],
    programmes: [],
    offerings: [],
    courseRegistrations: [],
    studentAdmission: null,
    staff: [],
    students: [],
    exams: [],
    visits: [],
    assets: []
  };

  const adminRoles = ['admin', 'superadmin'];
  const staffRoles = ['staff', 'teacher', 'lecturer', 'administrator', 'finance', 'librarian', 'registrar', 'exam_officer'];
  const academicStaffRoles = [...adminRoles, 'staff', 'teacher', 'lecturer', 'exam_officer'];
  const h = value => SchoolApp.escapeHtml(value);
  const role = () => SchoolApp.getRole();
  const isAdmin = () => adminRoles.includes(role());
  const schoolTypeGroup = () => {
    const type = String(SchoolApp.getSchoolType?.() || '').trim().toLowerCase();
    if (['primary school', 'nursery/primary', 'nursery and primary', 'primary'].includes(type)) return 'primary';
    if (['secondary school', 'secondary'].includes(type)) return 'secondary';
    if (['primary and secondary', 'primary & secondary'].includes(type)) return 'combined';
    if (['university', 'polytechnic', 'college', 'training centre', 'training center'].includes(type)) return 'higher_education';
    return null;
  };
  const isStaff = () => staffRoles.includes(role());
  const isAcademicStaff = () => academicStaffRoles.includes(role());
  const canManageRegistrations = () => ['admin', 'superadmin', 'staff', 'teacher', 'registrar'].includes(role());

  function nav() {
    if (role() === 'superadmin') {
      return [
        { route: 'platform', icon: '◎', label: 'Schools' },
        { route: 'applications', icon: '▧', label: 'Applications' }
      ];
    }
    if (role() === 'moderator') {
      return [
        { route: 'applications', icon: '▧', label: 'Applications' },
        { route: 'requests', icon: '✉', label: 'Requests' }
      ];
    }
    if (isAdmin()) {
      const items = [
        { route: 'admin', icon: '◫', label: 'Overview' },
        { route: 'setup', icon: '✓', label: 'School setup' },
        { route: 'people', icon: '◎', label: 'People' },
        { route: 'applications', icon: '▧', label: 'Applications' },
        { route: 'academics', icon: '◷', label: 'Academics' },
        { route: 'lms', icon: '▤', label: 'Learning' },
        { route: 'announcements', icon: '▣', label: 'Announcements' },
        { route: 'exams', icon: '◈', label: 'Examinations' },
        { route: 'files', icon: '↥', label: 'Files' },
        { route: 'payments', icon: '₦', label: 'Finance' },
        { route: 'finance-overview', icon: '◫', label: 'Finance overview' },
        { route: 'requests', icon: '✉', label: 'Requests' },
        { route: 'support', icon: '✉', label: 'Support inbox' },
        { route: 'approvals', icon: '✓', label: 'Result approval' },
        { route: 'results', icon: '▤', label: 'Transcripts' },
        { route: 'reports', icon: '▤', label: 'Reports' },
        { route: 'settings', icon: '⚙', label: 'Settings' }
      ];
      if (schoolTypeGroup() === 'higher_education') items.splice(3, 0, { route: 'catalogue', icon: '▦', label: 'Catalogues' });
      return items;
    }
    if (isStaff()) {
      const items = [];
      if (['staff', 'teacher', 'administrator'].includes(role())) {
        items.push({ route: 'staff', icon: '◫', label: 'Overview' });
        items.push({ route: 'people', icon: '◎', label: 'Students & team' });
      }
      if (academicStaffRoles.includes(role())) {
        items.push({ route: 'academics', icon: '◷', label: 'Academics' });
        items.push({ route: 'lms', icon: '▤', label: 'Learning' });
        items.push({ route: 'exams', icon: '◈', label: 'Examinations' });
      }
      if (['staff', 'teacher', 'lecturer'].includes(role())) {
        items.push({ route: 'files', icon: '↥', label: 'Files' });
      }
      if (['staff', 'teacher', 'administrator'].includes(role())) items.push({ route: 'support', icon: '✉', label: 'Support inbox' });
      if (['lecturer', 'teacher', 'staff'].includes(role())) items.push({ route: 'teaching', icon: '◫', label: 'My courses' });
      if (role() === 'registrar') items.push({ route: 'applications', icon: '▧', label: 'Admissions' }, { route: 'academics', icon: '◷', label: 'Registrations' }, { route: 'results', icon: '▤', label: 'Transcripts' });
      if (role() === 'exam_officer') items.push({ route: 'results', icon: '▤', label: 'Transcripts' });
      if (role() === 'finance') items.push({ route: 'finance-overview', icon: '◫', label: 'Overview' });
      if (role() === 'finance') items.push({ route: 'payments', icon: '₦', label: 'Finance' });
      items.push({ route: 'profile', icon: '⚙', label: 'Account' });
      return items;
    }
    return [
      { route: 'student', icon: '◫', label: 'Overview' },
      { route: 'academics', icon: '◷', label: 'Courses' },
      { route: 'lms', icon: '▤', label: 'Learning' },
      { route: 'announcements', icon: '▣', label: 'Announcements' },
      { route: 'library', icon: '▣', label: 'Library' },
      { route: 'results', icon: '✓', label: 'Results' },
      { route: 'exams', icon: '◈', label: 'Examinations' },
      { route: 'files', icon: '↥', label: 'Files' },
      { route: 'payments', icon: '₦', label: 'Finance' },
      { route: 'profile', icon: '◎', label: 'Profile' },
      { route: 'support', icon: '✉', label: 'Support' }
    ];
  }

  function page(title, kicker, content) {
    document.getElementById('app').innerHTML = SchoolApp.shell(
      title,
      kicker,
      nav(),
      role() || 'Visitor',
      content
    );
    if (role() === 'student') window.EdvoraTools.notifications();
  }

  function alertBox(message, error) {
    return `<div class="empty"><div><div class="empty-icon">${error ? '!' : 'i'}</div>${h(message)}</div></div>`;
  }

  async function renderAnnouncements() {
    const student = role() === 'student';
    const allowedRoles = student ? ['student'] : ['admin'];
    if (!isSignedIn(allowedRoles) || !hasTenant()) return;
    page('Announcements', 'School updates and notifications', '<div id="announcement-list"><div class="skeleton"></div></div>');
    const target = document.getElementById('announcement-list');
    try {
      if (student) {
        const { items, unread } = await SchoolApi.request('/tools/notifications');
        target.innerHTML = `<section class="panel"><div class="panel-header"><h3>Announcements and notifications</h3>${unread ? '<button class="btn btn-sm btn-outline" data-announcements-read>Mark all as read</button>' : ''}</div><div class="panel-body">${items.length ? items.map(item => `<article class="announcement-item"><div><strong>${h(item.title)}</strong><span class="muted">${h(new Date(item.createdAt).toLocaleString('en-GB'))}</span></div><p>${h(item.body)}</p></article>`).join('') : '<p class="muted">No announcements or notifications yet.</p>'}</div></section>`;
      } else {
        const { items } = await SchoolApi.request('/helpdesk/announcements');
        target.innerHTML = `<section class="panel"><div class="panel-header"><h3>School announcements</h3></div><div class="panel-body">${items.length ? items.map(item => `<article class="announcement-item"><div><strong>${h(item.title)}</strong><span class="muted">${h(new Date(item.createdAt).toLocaleString('en-GB'))}</span></div><p>${h(item.body)}</p></article>`).join('') : '<p class="muted">No announcements yet.</p>'}</div></section>`;
      }
    } catch (error) {
      target.innerHTML = alertBox(error.message, true);
    }
  }

  function isSignedIn(roles) {
    if (!SchoolApp.isAuthenticated(roles)) {
      SchoolApp.navigate('login');
      return false;
    }
    return true;
  }

  function hasTenant() {
    if (SchoolApi.getTenantSlug()) return true;
    page('Select your school', 'Tenant portal', alertBox('Open your school portal URL with ?school=<portal-identifier>, then sign in again. School administration is tenant-scoped.', true));
    return false;
  }

  function status(value) {
    const label = value || 'Unknown';
    return `<span class="status ${h(String(label).toLowerCase().replace(/\s+/g, '-'))}">${h(label)}</span>`;
  }

  function field(label, name, options = {}) {
    const attrs = [
      options.type ? `type="${h(options.type)}"` : '',
      options.required ? 'required' : '',
      options.min !== undefined ? `min="${h(options.min)}"` : '',
      options.max !== undefined ? `max="${h(options.max)}"` : '',
      options.step ? `step="${h(options.step)}"` : '',
      options.minlength ? `minlength="${h(options.minlength)}"` : '',
      options.placeholder ? `placeholder="${h(options.placeholder)}"` : '',
      options.value !== undefined ? `value="${h(options.value)}"` : '',
      options.readonly ? 'readonly' : ''
    ].filter(Boolean).join(' ');
    if (options.textarea) {
      return `<div class="field ${options.full ? 'full' : ''}"><label for="${h(name)}">${h(label)}</label><textarea id="${h(name)}" name="${h(name)}" ${attrs}>${h(options.value || '')}</textarea></div>`;
    }
    return `<div class="field ${options.full ? 'full' : ''}"><label for="${h(name)}">${h(label)}</label><input id="${h(name)}" name="${h(name)}" ${attrs}></div>`;
  }

  function selectField(label, name, options, required = false) {
    return `<div class="field"><label for="${h(name)}">${h(label)}</label><select id="${h(name)}" name="${h(name)}" ${required ? 'required' : ''}><option value="">Choose ${h(label.toLowerCase())}</option>${options.map(option => `<option value="${h(option.value)}">${h(option.label)}</option>`).join('')}</select></div>`;
  }

  function optionRows(items, value, label) {
    return items.map(item => ({
      value: typeof value === 'function' ? value(item) : item[value],
      label: typeof label === 'function' ? label(item) : item[label]
    }));
  }

  function emptyTable(columns, message) {
    return `<div class="empty"><div><div class="empty-icon">◎</div>${h(message || 'No records found.')}</div></div>`;
  }

  function confirmAction(message) {
    return window.confirm(message);
  }

  function requireAdmin() {
    return isSignedIn(adminRoles) && hasTenant();
  }

  function requireAcademicStaff() {
    return isSignedIn(academicStaffRoles) && hasTenant();
  }

  function requireAnyUser() {
    return isSignedIn([...adminRoles, ...staffRoles, 'student']) && hasTenant();
  }

  async function renderSetup() {
    if (!requireAdmin()) return;
    const higherEducation = schoolTypeGroup() === 'higher_education';
    const group = schoolTypeGroup();
    const schoolTrack = ['primary', 'secondary', 'combined'].includes(group);
    const content = `<div class="welcome-row"><div><div class="eyebrow">After approval</div><h2>Set up your school workspace</h2><p>Complete these steps in order; each action uses your school’s tenant-scoped backend records.</p></div></div>
      <div class="solution-grid setup-steps">
        <article><span>01</span><h3>School identity</h3><p>Set the institution name, contact details, address, and operational preferences.</p><button class="btn btn-sm btn-secondary" data-route="settings">Configure settings</button></article>
        ${higherEducation ? '<article><span>02</span><h3>Academic catalogue</h3><p>Create faculties and departments, then add programmes and courses.</p><button class="btn btn-sm btn-secondary" data-route="catalogue">Manage catalogues</button></article>' : ''}
        <article><span>${higherEducation ? '03' : '02'}</span><h3>${schoolTrack ? 'Subjects and classes' : 'Academic calendar'}</h3><p>${schoolTrack ? 'Configure the subjects for your school level and organize teaching.' : 'Create a session, its semesters, and offerings before students register.'}</p><button class="btn btn-sm btn-secondary" data-route="academics">${schoolTrack ? 'Set up subjects' : 'Set up academics'}</button></article>
        <article><span>04</span><h3>People and admissions</h3><p>Add staff and student accounts, then review applications from prospective students.</p><button class="btn btn-sm btn-secondary" data-route="people">Manage people</button></article>
        <article><span>05</span><h3>Teaching and assessment</h3><p>Publish learning materials, assignments, attendance, and examinations.</p><button class="btn btn-sm btn-secondary" data-route="lms">Open learning</button></article>
        <article><span>06</span><h3>Finance and requests</h3><p>Create invoices, review campus visit requests, and respond to contact messages.</p><button class="btn btn-sm btn-secondary" data-route="payments">Open finance</button></article>
      </div>
      ${higherEducation ? '<div class="panel" style="margin-top:18px"><div class="panel-header"><h3>Optional university catalogue starter data</h3></div><div class="panel-body"><p>Review the predefined faculty and department records before relying on them for admissions.</p><div class="toolbar-actions"><button class="btn btn-secondary" data-seed="all">Seed faculties and departments</button><button class="btn btn-outline" data-seed="faculties">Seed faculties only</button><button class="btn btn-outline" data-seed="departments">Seed departments only</button><button class="btn btn-outline" data-seed="faculty-route">Use faculty seed route</button><button class="btn btn-outline" data-seed="department-route">Use department seed route</button></div><div id="seed-result" aria-live="polite"></div></div></div>' : schoolTrack ? '<section class="panel" style="margin-top:18px"><div class="panel-header"><h3>School-level subject setup</h3></div><div class="panel-body"><p>Seed only the subjects that match the registered school type.</p><button class="btn btn-primary" data-route="academics">Configure subjects</button></div></section>' : ''}`;
    page('School setup', 'Institution onboarding', content);
  }

  function settingsForm(settings) {
    return `<div class="panel-header"><h3>School identity and preferences</h3></div><div class="panel-body"><form id="school-settings-form"><div class="form-grid">
      ${field('School name', 'schoolName', { value: settings.schoolName || '', required: true })}
      ${field('School email', 'schoolEmail', { type: 'email', value: settings.schoolEmail || '', required: true })}
      ${field('Phone', 'schoolPhone', { value: settings.schoolPhone || '' })}
      ${field('Street', 'street', { value: settings.address?.street || '' })}
      ${field('City', 'city', { value: settings.address?.city || '' })}
      ${field('State / province', 'state', { value: settings.address?.state || '' })}
      ${field('Postal code', 'zipCode', { value: settings.address?.zipCode || '' })}
      ${field('Country', 'country', { value: settings.address?.country || '' })}
      ${field('Maximum students per course', 'maxStudentsPerCourse', { type: 'number', min: 1, value: settings.systemPreferences?.maxStudentsPerCourse ?? 50, required: true })}
      ${field('Session timeout (minutes)', 'sessionTimeout', { type: 'number', min: 1, value: settings.systemPreferences?.sessionTimeout ?? 30, required: true })}
      <div class="field full"><label><input type="checkbox" name="allowStudentRegistration" ${settings.systemPreferences?.allowStudentRegistration !== false ? 'checked' : ''}> Allow student registration</label></div>
      <div class="field full"><label><input type="checkbox" name="requireEmailVerification" ${settings.systemPreferences?.requireEmailVerification !== false ? 'checked' : ''}> Require email verification</label></div>
      <div class="field full"><label><input type="checkbox" name="emailNotifications" ${settings.notificationSettings?.emailNotifications !== false ? 'checked' : ''}> Email notifications</label></div>
      <div class="field full"><label><input type="checkbox" name="smsNotifications" ${settings.notificationSettings?.smsNotifications ? 'checked' : ''}> SMS notifications</label></div>
      </div><div class="form-actions"><button class="btn btn-primary" type="submit">Save settings</button></div></form></div>`;
  }

  async function renderSettings() {
    if (!requireAdmin()) return;
    page('Institution settings', 'School administration', `<div id="settings-panel" class="panel"><div class="panel-body"><div class="skeleton"></div></div></div>`);
    const target = document.getElementById('settings-panel');
    try {
      const data = await SchoolApi.request('/admin/settings');
      const settings = data.settings || {};
      target.innerHTML = settingsForm(settings);
      target.dataset.settings = JSON.stringify(settings);
    } catch (error) {
      try {
        const slug = SchoolApi.getTenantSlug();
        const data = await SchoolApi.request(`/tenants/${encodeURIComponent(slug)}`, { auth: false });
        const tenant = data.tenant;
        const settings = {
          schoolName: tenant.name,
          schoolEmail: tenant.contactEmail,
          schoolPhone: tenant.contactPhone,
          address: tenant.address || {}
        };
        target.innerHTML = `${alertBox(`Could not load saved settings (${error.message}). Showing registered school details so you can initialize settings.`, true)}${settingsForm(settings)}`;
        target.dataset.settings = JSON.stringify(settings);
      } catch (tenantError) {
        target.innerHTML = `<div class="panel-body">${alertBox(`${error.message}; tenant profile fallback failed: ${tenantError.message}`, true)}</div>`;
      }
    }
    await appendDeletionSettings(target);
  }

  async function appendDeletionSettings(target) {
    const slug = SchoolApi.getTenantSlug();
    const info = await SchoolApi.request(`/tenants/${encodeURIComponent(slug)}`, { auth: false }).catch(() => null);
    const schoolName = info?.tenant?.name || '';
    target.insertAdjacentHTML('beforeend', `<section class="panel" style="margin-top:18px"><div class="panel-header"><h3>Delete this school</h3></div><div class="panel-body"><p>This permanently deletes school accounts, academic records and uploaded files after platform review. You must verify the registered school email and confirm registration details.</p><div id="deletion-request-status" class="muted">Checking existing requests…</div><form id="school-deletion-otp-form"><div class="form-grid">${field('Current administrator password', 'password', { type: 'password', required: true })}</div><div class="form-actions"><button class="btn btn-danger" type="submit">Start deletion request</button></div></form><div id="deletion-request-form-slot"></div></div></section>`);
    const statusTarget = document.getElementById('deletion-request-status');
    try {
      const response = await SchoolApi.request('/school-deletion/request');
      const request = response.request;
      if (request) {
        statusTarget.innerHTML = `Request status: <strong>${h(request.status.replace(/_/g, ' '))}</strong>${request.reviewReason ? `<p>Platform response: ${h(request.reviewReason)}</p>` : ''}`;
        document.getElementById('school-deletion-otp-form').hidden = ['pending', 'purging', 'purge_failed'].includes(request.status);
      } else {
        statusTarget.textContent = 'No deletion request is pending.';
      }
    } catch (error) {
      statusTarget.innerHTML = alertBox(error.message, true);
    }
    const form = document.getElementById('school-deletion-otp-form');
    if (form) form.dataset.schoolName = schoolName;
  }

  async function renderPeople() {
    if (!requireAnyUser()) return;
    if (isStaff() && !isAdmin()) {
      if (['staff', 'teacher', 'administrator'].includes(role())) return renderStaffPeople();
      return page('People access unavailable', 'Account permissions', alertBox('This account role is not permitted to access the staff directory.', true));
    }
    if (!requireAdmin()) return;
    page('People directory', 'Students and staff', `<div class="welcome-row"><div><div class="eyebrow">Institution directory</div><h2>Manage students and staff</h2><p>Only school administrators can add, edit, or remove accounts.</p></div><button class="btn btn-primary" data-action="open-user-modal">Add student or staff</button></div><div class="dashboard-grid"><section class="panel"><div class="panel-header"><h3>Students</h3><button class="btn btn-sm btn-secondary" data-refresh-people="students">Refresh</button></div><div id="people-students" class="table-wrap"><div class="skeleton"></div></div></section><section class="panel"><div class="panel-header"><h3>Staff</h3><button class="btn btn-sm btn-secondary" data-refresh-people="staff">Refresh</button></div><div id="people-staff" class="table-wrap"><div class="skeleton"></div></div></section></div>`);
    loadPeople();
  }

  async function loadPeople(kind) {
    const targets = kind ? [kind] : ['students', 'staff'];
    for (const current of targets) {
      const target = document.getElementById(`people-${current}`);
      if (!target) continue;
      try {
        const data = await SchoolApi.request(current === 'students' ? '/admin/get-all-students' : '/admin/get-all-staff');
        const records = current === 'students' ? data.students || [] : data.staff || [];
        state[current] = records;
        target.innerHTML = records.length ? current === 'students'
          ? `<table><thead><tr><th>Student</th><th>ID</th><th>Email</th><th>Phone</th><th>Age</th><th>Actions</th></tr></thead><tbody>${records.map(item => `<tr><td>${h(`${item.Firstname || ''} ${item.Lastname || ''}`.trim())}</td><td>${h(item.studentId)}</td><td>${h(item.email)}</td><td>${h(item.phone)}</td><td>${h(item.age)}</td><td><button class="btn btn-sm btn-outline" data-edit-person="student" data-id="${h(item._id)}">Edit</button><button class="btn btn-sm btn-danger" data-delete-person="student" data-id="${h(item._id)}">Delete</button></td></tr>`).join('')}</tbody></table>`
          : `<table><thead><tr><th>Staff member</th><th>Email</th><th>Role</th><th>Department</th><th>Actions</th></tr></thead><tbody>${records.map(item => `<tr><td>${h(`${item.firstName || ''} ${item.lastName || ''}`.trim())}</td><td>${h(item.email)}</td><td>${h(item.role)}</td><td>${h(item.department)}</td><td><button class="btn btn-sm btn-outline" data-edit-person="staff" data-id="${h(item._id)}">Edit</button><button class="btn btn-sm btn-danger" data-delete-person="staff" data-id="${h(item._id)}">Delete</button></td></tr>`).join('')}</tbody></table>`
          : emptyTable([], `No ${current} accounts found.`);
      } catch (error) {
        target.innerHTML = alertBox(error.message, true);
      }
    }
  }

  async function renderStaffPeople() {
    page('Students and team', 'Staff workspace', `<div class="panel"><div class="panel-header"><h3>Students</h3><button class="btn btn-sm btn-secondary" data-refresh-staff-people>Refresh</button></div><div id="staff-students-list" class="table-wrap"><div class="skeleton"></div></div></div><div class="panel" style="margin-top:16px"><div class="panel-header"><h3>Team</h3></div><div id="staff-team-list" class="table-wrap"><div class="skeleton"></div></div></div>`);
    loadStaffPeople();
  }

  async function loadStaffPeople() {
    for (const [path, targetId, key] of [
      ['/staff/students', 'staff-students-list', 'students'],
      ['/staff/team', 'staff-team-list', 'staff']
    ]) {
      const target = document.getElementById(targetId);
      if (!target) continue;
      try {
        const data = await SchoolApi.request(path);
        const records = data[key] || [];
        state[key] = records;
        target.innerHTML = records.length ? `<table><thead><tr>${key === 'students' ? '<th>Student</th><th>ID</th><th>Email</th><th>Update</th>' : '<th>Team member</th><th>Email</th><th>Role</th><th>Department</th>'}</tr></thead><tbody>${records.map(item => key === 'students'
          ? `<tr><td>${h(`${item.Firstname || ''} ${item.Lastname || ''}`.trim())}</td><td>${h(item.studentId)}</td><td>${h(item.email)}</td><td><button class="btn btn-sm btn-outline" data-edit-person="staff-student" data-id="${h(item._id)}">Update phone/age</button></td></tr>`
          : `<tr><td>${h(`${item.firstName || ''} ${item.lastName || ''}`.trim())}</td><td>${h(item.email)}</td><td>${h(item.role)}</td><td>${h(item.department)}</td></tr>`).join('')}</tbody></table>` : emptyTable([], `No ${key} records found.`);
      } catch (error) {
        target.innerHTML = alertBox(error.message, true);
      }
    }
  }

  function openFormModal(title, formId, body, context = {}, submitLabel = 'Save') {
    const formContext = context && typeof context === 'object' ? context : context ? { id: context } : {};
    const submitButton = submitLabel ? `<button class="btn btn-primary" type="submit">${h(submitLabel)}</button>` : '';
    const closeLabel = submitLabel ? 'Cancel' : 'Close';
    document.body.insertAdjacentHTML('beforeend', `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><div class="modal-header"><h3>${h(title)}</h3><button class="icon-button" data-close-workspace-modal aria-label="Close">×</button></div><div class="modal-body"><form id="${h(formId)}">${body}<div class="modal-footer"><button type="button" class="btn btn-secondary" data-close-workspace-modal>${closeLabel}</button>${submitButton}</div></form></div></section></div>`);
    document.querySelector('.modal-backdrop:last-of-type').dataset.context = JSON.stringify(formContext);
  }

  function admissionExtras(item) {
    const waec = item.waec?.examNumber ? `<h4>WAEC</h4><p>${h(item.waec.examNumber)} (${h(item.waec.examYear)})</p><p>${item.waec.subjects.map(r => `${h(r.subject)}: ${h(r.grade)}`).join('<br>')}</p>` : '';
    const jamb = item.jamb?.registrationNumber ? `<h4>JAMB</h4><p>${h(item.jamb.registrationNumber)} (${h(item.jamb.examYear)}) · Score ${h(item.jamb.score)}</p>` : '';
    const kin = (item.nextOfKin || []).map((k, i) => `<h4>Next of kin ${i + 1}</h4><p>${h(k.name)}<br>${h(k.address)}<br>${h(k.phone)} · ${h(k.email)}</p>`).join('');
    const names = { waecResult: 'WAEC result', jambResult: 'JAMB slip', passportPhoto: 'Passport photo', birthCertificate: 'Birth certificate' };
    const files = (item.documents || []).map(d => `<button type="button" class="btn btn-sm btn-outline" data-application-document="${h(item._id)}/documents/${h(d.type)}">${h(names[d.type] || d.type)}</button>`).join(' ');
    return `${waec}${jamb}${kin}${files ? `<h4>Documents</h4><p>${files}</p>` : ''}`;
  }

  async function renderPublicStudentRegistration() {
    if (!hasTenant()) return;
    const content = `<div class="auth-card"><div class="eyebrow">Student admissions</div><h1>Apply to your school</h1><p>Student portal accounts are issued by the school after an admission decision. Submit an application first; if accepted, your login details will be sent to your email.</p><div class="form-actions"><button class="btn btn-primary" data-route="applications">Start admission application</button><button class="btn btn-secondary" data-route="login">Sign in</button></div></div>`;
    document.getElementById('app').innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="#/home"><span class="brand-mark light">E</span><span>Edvora</span></a><div><h1>Join your school workspace.</h1><p>Accounts are created only after the school accepts an application.</p></div></section><section class="auth-panel">${content}</section></main>`;
  }

  async function renderContact() {
    if (!hasTenant()) return;
    const content = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="#/home"><span class="brand-mark light">E</span><span>Edvora</span></a><div><h1>Contact the school.</h1><p>Your message is sent to the institution associated with this portal.</p></div></section><section class="auth-panel"><div class="auth-card"><h1>Send a message</h1><form id="contact-form"><div class="form-grid">${field('Name', 'name', { required: true })}${field('Email', 'email', { type: 'email', required: true })}${field('Subject', 'subject', { required: true, full: true })}${field('Message', 'message', { textarea: true, required: true, full: true })}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Send message</button></div></form></div></section></main>`;
    document.getElementById('app').innerHTML = content;
  }

  async function renderVisit() {
    if (!hasTenant()) return;
    const content = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="#/home"><span class="brand-mark light">E</span><span>Edvora</span></a><div><h1>Plan a campus visit.</h1><p>Request an individual, group, or virtual visit with your school.</p></div></section><section class="auth-panel"><div class="auth-card"><h1>Request a visit</h1><form id="visit-form"><div class="form-grid">${field('First name', 'firstName', { required: true })}${field('Last name', 'lastName', { required: true })}${field('Email', 'email', { type: 'email', required: true })}${field('Phone', 'phone', { required: true })}${field('Visit date', 'visitDate', { type: 'date', required: true })}${selectField('Visit time', 'visitTime', ['morning', 'afternoon', 'evening'].map(value => ({ value, label: value })), true)}${selectField('Visit type', 'visitType', ['individual', 'group', 'virtual'].map(value => ({ value, label: value })), true)}${field('Group size', 'groupSize', { type: 'number', min: 1, max: 50, value: 1 })}<div class="field full"><label for="interests">Areas of interest</label><select id="interests" name="interests" multiple><option value="undergraduate">Undergraduate</option><option value="graduate">Graduate</option><option value="transfer">Transfer</option><option value="international">International</option><option value="campus_tour">Campus tour</option><option value="admissions_info">Admissions information</option><option value="financial_aid">Financial aid</option><option value="housing">Housing</option><option value="academic_programs">Academic programs</option></select></div>${field('Message', 'message', { textarea: true, full: true })}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Request visit</button></div></form></div></section></main>`;
    document.getElementById('app').innerHTML = content;
    const date = document.querySelector('#visit-form [name="visitDate"]');
    date.min = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  }

  async function renderSupport() {
    if (!isSignedIn(['student'])) return;
    if (!hasTenant()) return;
    document.getElementById('app').innerHTML = `<main class="auth-layout"><section class="auth-aside"><a class="brand" href="#/student"><span class="brand-mark light">E</span><span>Edvora</span></a><div><h1>How can we help?</h1><p>Send a support request to your institution.</p></div></section><section class="auth-panel"><div class="auth-card"><h1>Student support</h1><form id="support-form"><div class="form-grid">${selectField('Category', 'category', ['General', 'Technical', 'Billing', 'Academic'].map(value => ({ value, label: value })), true)}${field('Subject', 'subject', { required: true, full: true })}${field('Message', 'message', { textarea: true, required: true, full: true })}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Submit request</button></div></form></div></section></main>`;
  }

  async function renderProfile() {
    if (!requireAnyUser()) return;
    if (role() === 'student') {
      page('My profile', 'Student account', `<div id="profile-panel" class="panel"><div class="panel-body"><div class="skeleton"></div></div></div>`);
      try {
        const data = await SchoolApi.request('/students/profile');
        const profile = data.profile || {};
        document.getElementById('profile-panel').innerHTML = `<div class="panel-header"><h3>Personal details</h3></div><div class="panel-body"><form id="student-profile-form"><div class="form-grid">${field('First name', 'Firstname', { value: profile.Firstname || '', required: true })}${field('Last name', 'Lastname', { value: profile.Lastname || '', required: true })}${field('Email', 'email', { type: 'email', value: profile.email || '', readonly: true })}${field('Student ID', 'studentId', { value: profile.studentId || '', readonly: true })}${field('Age', 'age', { type: 'number', min: 1, value: profile.age || '', required: true })}${field('Phone', 'phone', { value: profile.phone || '', required: true })}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Update profile</button></div></form></div>`;
      } catch (error) {
        document.getElementById('profile-panel').innerHTML = `<div class="panel-body">${alertBox(error.message, true)}</div>`;
      }
      return;
    }
    if (!isStaff()) return SchoolApp.navigate('login');
    page('Account security', 'Staff account', `<div class="panel"><div class="panel-header"><h3>Set a new password</h3></div><div class="panel-body"><form id="staff-password-form"><div class="form-grid">${field('Current password', 'currentPassword', { type: 'password', required: true })}${field('New password', 'newPassword', { type: 'password', minlength: 8, required: true })}${field('Confirm new password', 'confirmPassword', { type: 'password', minlength: 8, required: true })}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Change password</button></div></form></div></div>`);
  }

  async function renderCatalogue() {
    if (!requireAdmin()) return;
    if (schoolTypeGroup() !== 'higher_education') {
      page('University catalogue unavailable', 'School-type workspace', alertBox('Faculty, department, and university course catalogues are available only to higher-education institutions.', true));
      return;
    }
    const content = `<div class="welcome-row"><div><div class="eyebrow">School structure</div><h2>Faculties, departments and courses</h2><p>Configure the catalogue used by admissions and academic offerings.</p></div><button class="btn btn-outline" data-refresh-catalogue>Refresh</button></div>
      <div class="dashboard-grid">
        <section class="panel"><div class="panel-header"><h3>Create faculty</h3></div><div class="panel-body"><form id="faculty-create-form"><div class="form-grid">${field('Faculty name', 'name', { required: true })}${field('Display order', 'order', { type: 'number', min: 0, value: 0 })}${field('Description', 'description', { textarea: true, full: true })}${field('Icon name', 'icon')}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Add faculty</button></div></form></div></section>
        <section class="panel"><div class="panel-header"><h3>Create department</h3></div><div class="panel-body"><form id="department-create-form"><div class="form-grid">${field('Department name', 'name', { required: true })}${selectField('Faculty', 'faculty', optionRows(state.faculties, '_id', 'name'), true)}${field('Description', 'description', { textarea: true, full: true })}${field('First course name (optional)', 'courseName')}${field('Course code', 'courseCode')}${selectField('Course type', 'courseType', ['BSc','MSc','PhD','BEng','MEng','BBA','MBA','BA','MA','LLB','LLM','MBBS','B.Ed','M.Ed'].map(value => ({ value, label: value })))}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Add department</button></div></form></div></section>
      </div>
      <section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Curriculum courses</h3></div><div class="panel-body"><p>Manage department course requirements separately from scheduled class offerings. Entries default to <strong>Sample</strong>; mark a course verified only when you record its authoritative curriculum source.</p><div id="curriculum-reference-errors"></div><form id="curriculum-course-form"><div class="form-grid">${curriculumCourseFields()}<div class="form-actions full"><button class="btn btn-primary" type="submit">Add curriculum course</button></div></div></form></div><div id="curriculum-course-list" class="table-wrap"><div class="skeleton"></div></div></section>
      <section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Idempotent curriculum import</h3></div><div class="panel-body"><p>Import an array of course objects with the same fields as the form. Include the department and programme IDs from this school's catalogue. Existing course codes are skipped, not overwritten.</p><form id="curriculum-seed-form"><div class="form-grid">${field('Curriculum JSON', 'coursesJson', { textarea: true, full: true, required: true, placeholder: '[{\"courseId\":\"CSC101\",\"name\":\"Introduction to Computing\",\"department\":\"DEPARTMENT_ID\",\"programme\":\"PROGRAMME_ID\",\"creditUnits\":3,\"level\":\"100L\",\"semester\":1,\"classification\":\"core\",\"prerequisites\":[],\"curriculumStatus\":\"sample\"}]' })}</div><div class="form-actions"><button class="btn btn-secondary" type="submit">Import curriculum</button></div></form></div></section>
      <section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Legacy course catalogue</h3></div><div class="panel-body"><p>These courses power the legacy admin course APIs. A course must have an instructor, meeting time, duration, capacity, and weekdays.</p><form id="course-create-form"><div class="form-grid">${field('Course ID', 'courseId', { required: true })}${field('Course name', 'name', { required: true })}${selectField('Instructor (staff)', 'instructor', optionRows(state.staff, '_id', item => `${item.firstName} ${item.lastName} — ${item.email}`), true)}${field('Description', 'description', { textarea: true, full: true })}${field('Maximum students', 'maxStudents', { type: 'number', min: 1, required: true })}${field('Duration', 'duration', { placeholder: 'e.g. 12 weeks', required: true })}${field('Start time', 'startTime', { type: 'time', required: true })}${field('End time', 'endTime', { type: 'time', required: true })}<div class="field full"><span class="field-label">Days</span><div class="toolbar-actions">${['MONDAY','TUESDAY','WEDNESDAY','THURSDAY','FRIDAY','SATURDAY','SUNDAY'].map(day => `<label><input type="checkbox" name="days" value="${day}"> ${day.slice(0,3)}</label>`).join('')}</div></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Create course</button></div></form></div><div id="catalogue-course-list" class="table-wrap"></div></section>
      <div class="dashboard-grid" style="margin-top:16px"><section class="panel"><div class="panel-header"><h3>Faculties</h3></div><div id="faculty-list" class="table-wrap"></div></section><section class="panel"><div class="panel-header"><h3>Departments</h3></div><div id="department-list" class="table-wrap"></div></section></div>`;
    page('Academic catalogues', 'School administration', content);
    await loadCatalogue();
  }

  function curriculumCourseFields(course = {}) {
    const departments = `<div class="field"><label for="department">Department</label><select id="department" name="department" required><option value="">Choose department</option>${state.departments.map(item => `<option value="${h(item._id)}" ${String(course.department?._id || course.department || '') === String(item._id) ? 'selected' : ''}>${h(item.name)}</option>`).join('')}</select></div>`;
    const programmes = `<div class="field"><label for="programme">Programme</label><select id="programme" name="programme" required><option value="">Choose programme</option>${state.programmes.map(item => `<option value="${h(item._id)}" ${String(course.programme?._id || course.programme || '') === String(item._id) ? 'selected' : ''}>${h(`${item.code} — ${item.name} (${item.durationSemesters} semesters)`)}</option>`).join('')}</select></div>`;
    return `${field('Course code', 'courseId', { value: course.courseId || '', required: true })}${field('Course title', 'name', { value: course.name || '', required: true })}${departments}${programmes}${field('Credit units', 'creditUnits', { type: 'number', min: 1, value: course.creditUnits || '', required: true })}${selectField('Level', 'level', ['100L','200L','300L','400L','500L','600L'].map(value => ({ value, label: value })), true)}${selectField('Semester', 'semester', [{ value: 1, label: 'First semester' }, { value: 2, label: 'Second semester' }], true)}${selectField('Requirement', 'classification', ['core','elective'].map(value => ({ value, label: value })), true)}${selectField('Curriculum status', 'curriculumStatus', ['sample','verified'].map(value => ({ value, label: value })), true)}${field('Source reference (required when verified)', 'sourceReference', { value: course.sourceReference || '' })}${field('Prerequisite course codes (comma-separated)', 'prerequisites', { value: (course.prerequisites || []).join(', '), full: true })}${field('Description', 'description', { value: course.description || '', textarea: true, full: true })}`;
  }

  async function loadCatalogue() {
    const results = await Promise.allSettled([
      SchoolApi.request('/faculties'),
      SchoolApi.request('/departments?includeInactive=true'),
      SchoolApi.request('/admin/get-all-courses'),
      SchoolApi.request('/admin/get-all-staff'),
      SchoolApi.request('/academics/programmes'),
      SchoolApi.request('/academics/courses?includeInactive=true')
    ]);
    const [facultiesResult, departmentsResult, coursesResult, staffResult, programmesResult, curriculumResult] = results;
    state.faculties = facultiesResult.status === 'fulfilled' ? facultiesResult.value || [] : [];
    state.departments = departmentsResult.status === 'fulfilled' ? departmentsResult.value.departments || [] : [];
    state.courses = coursesResult.status === 'fulfilled'
      ? (coursesResult.value.courses || []).filter(item => !item.department)
      : [];
    state.staff = staffResult.status === 'fulfilled' ? staffResult.value.staff || [] : [];
    state.programmes = programmesResult.status === 'fulfilled' ? programmesResult.value.programmes || [] : [];
    state.curriculumCourses = curriculumResult.status === 'fulfilled' ? curriculumResult.value.courses || [] : [];

    const facultyTarget = document.getElementById('faculty-list');
    const departmentTarget = document.getElementById('department-list');
    const courseTarget = document.getElementById('catalogue-course-list');
    const curriculumTarget = document.getElementById('curriculum-course-list');
    const curriculumReferenceErrors = document.getElementById('curriculum-reference-errors');
    if (!facultyTarget) return;
    const facultySelect = document.querySelector('#department-create-form [name="faculty"]');
    if (facultySelect) facultySelect.innerHTML = `<option value="">Choose faculty</option>${optionRows(state.faculties, '_id', 'name').map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
    const instructorSelect = document.querySelector('#course-create-form [name="instructor"]');
    if (instructorSelect) instructorSelect.innerHTML = `<option value="">Choose instructor (staff)</option>${optionRows(state.staff, '_id', item => `${item.firstName} ${item.lastName} — ${item.email}`).map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
    facultyTarget.innerHTML = facultiesResult.status === 'rejected' ? alertBox(facultiesResult.reason.message, true)
      : state.faculties.length ? `<table><thead><tr><th>Name</th><th>Code</th><th>Actions</th></tr></thead><tbody>${state.faculties.map(item => `<tr><td>${h(item.name)}</td><td>${h(item.facultyId)}</td><td><button class="btn btn-sm btn-outline" data-edit-catalogue="faculty" data-id="${h(item._id)}">Edit</button><button class="btn btn-sm btn-danger" data-delete-catalogue="faculty" data-id="${h(item._id)}">Delete</button></td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No active faculties.');
    departmentTarget.innerHTML = departmentsResult.status === 'rejected' ? alertBox(departmentsResult.reason.message, true)
      : state.departments.length ? `<table><thead><tr><th>Department</th><th>Faculty</th><th>Courses</th><th>Actions</th></tr></thead><tbody>${state.departments.map(item => `<tr><td>${h(item.name)}</td><td>${h(item.faculty?.name || '-')}</td><td>${h(item.courses?.length || 0)}</td><td><button class="btn btn-sm btn-outline" data-edit-catalogue="department" data-id="${h(item._id)}">Edit</button><button class="btn btn-sm btn-secondary" data-add-department-course="${h(item._id)}">Add course</button><button class="btn btn-sm btn-danger" data-delete-catalogue="department" data-id="${h(item._id)}">Delete</button></td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No active departments.');
    courseTarget.innerHTML = coursesResult.status === 'rejected' ? alertBox(coursesResult.reason.message, true)
      : state.courses.length ? `<table><thead><tr><th>Course</th><th>Instructor</th><th>Capacity</th><th>Days</th><th>Actions</th></tr></thead><tbody>${state.courses.map(item => `<tr><td><strong>${h(item.name)}</strong><br>${h(item.courseId)}</td><td>${h(item.instructor?.firstName ? `${item.instructor.firstName} ${item.instructor.lastName}` : 'Instructor')}</td><td>${h(item.maxStudents)}</td><td>${h((item.days || []).join(', '))}</td><td><button class="btn btn-sm btn-outline" data-edit-catalogue="course" data-id="${h(item._id)}">Edit</button><button class="btn btn-sm btn-danger" data-delete-catalogue="course" data-id="${h(item._id)}">Delete</button></td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No courses configured.');
    const curriculumForm = document.getElementById('curriculum-course-form');
    if (curriculumForm) {
      for (const [name, entries] of [
        ['department', optionRows(state.departments, '_id', 'name')],
        ['programme', optionRows(state.programmes, '_id', item => `${item.code} — ${item.name}`)]
      ]) {
        const select = curriculumForm.elements[name];
        if (!select) continue;
        const selected = select.value;
        select.innerHTML = `<option value="">${name === 'programme' ? 'Any programme in department' : 'Choose department'}</option>${entries.map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
        select.value = selected;
      }
    }
    curriculumTarget.innerHTML = curriculumResult.status === 'rejected' ? alertBox(curriculumResult.reason.message, true)
      : state.curriculumCourses.length ? `<table><thead><tr><th>Course</th><th>Department / programme</th><th>Level / semester</th><th>Units</th><th>Type</th><th>Source</th><th>State</th><th>Actions</th></tr></thead><tbody>${state.curriculumCourses.map(item => `<tr><td><strong>${h(item.courseId)}</strong><br>${h(item.name)}</td><td>${h(item.department?.name || '-')}<br>${h(item.programme?.name || 'All programmes')}</td><td>${h(item.level)} / ${item.semester === 1 ? 'First' : 'Second'}</td><td>${h(item.creditUnits)}</td><td>${h(item.classification)}</td><td>${h(item.curriculumStatus === 'sample' ? 'Sample · review' : item.sourceReference)}</td><td>${status(item.isActive ? 'Active' : 'Inactive')}</td><td><button class="btn btn-sm btn-outline" data-edit-curriculum-course="${h(item._id)}">Edit</button>${item.isActive ? `<button class="btn btn-sm btn-danger" data-deactivate-curriculum-course="${h(item._id)}">Deactivate</button>` : ''}</td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No curriculum courses. Add one or import a school-reviewed JSON curriculum.');
    curriculumReferenceErrors.innerHTML = [
      departmentsResult.status === 'rejected' ? alertBox(departmentsResult.reason.message, true) : '',
      programmesResult.status === 'rejected' ? alertBox(programmesResult.reason.message, true) : ''
    ].join('');
    if (staffResult.status === 'rejected') {
      document.getElementById('course-create-form').insertAdjacentHTML('beforebegin', alertBox(staffResult.reason.message, true));
    }
  }

  async function renderAcademics() {
    if (!requireAnyUser()) return;
    if (!isAdmin() && !academicStaffRoles.includes(role()) && !['student', 'registrar'].includes(role())) {
      return page('Academic access unavailable', 'Account permissions', alertBox('This account role is not permitted to access academic operations.', true));
    }
    const manager = canManageRegistrations();
    const group = schoolTypeGroup();
    if (['primary', 'secondary', 'combined'].includes(group)) {
      const levels = group === 'primary' ? ['Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','Primary 6']
        : group === 'secondary' ? ['JSS 1','JSS 2','JSS 3','SS 1','SS 2','SS 3']
          : ['Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','Primary 6','JSS 1','JSS 2','JSS 3','SS 1','SS 2','SS 3'];
      const title = group === 'primary' ? 'Primary subjects and classes' : group === 'secondary' ? 'Secondary subjects and classes' : 'Primary and secondary subjects';
      const content = `<div class="welcome-row"><div><div class="eyebrow">School-level academics</div><h2>${title}</h2><p>Subject seeding is restricted to the levels supported by your registered school type.</p></div><button class="btn btn-outline" data-refresh-school-subjects>Refresh</button></div>
        ${isAdmin() ? `<section class="panel"><div class="panel-header"><h3>Seed subjects for a level</h3></div><div class="panel-body"><form id="subject-seed-form"><div class="form-grid"><div class="field"><label for="subject-seed-level">Level</label><select id="subject-seed-level" name="level" required><option value="">Choose level</option>${levels.map(level => `<option value="${h(level)}">${h(level)}</option>`).join('')}</select></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Seed level subjects</button></div></form></div></section>` : ''}
        <section class="panel" style="margin-top:16px"><div class="panel-header"><h3>${role() === 'student' ? 'Subjects for your level' : 'School subjects'}</h3></div><div id="school-subject-list" class="table-wrap"><div class="skeleton"></div></div></section>`;
      page(title, 'Subjects, classes and school-level teaching', content);
      await loadSchoolSubjects();
      return;
    }
    const content = `<div class="welcome-row"><div><div class="eyebrow">Academic operations</div><h2>${role() === 'student' ? 'Course offerings' : 'Calendar, programmes and registrations'}</h2><p>Offerings depend on an existing course, programme, session, and semester.</p></div><button class="btn btn-outline" data-refresh-academics>Refresh</button></div>
      ${isAdmin() ? `<div class="dashboard-grid">
        <section class="panel"><div class="panel-header"><h3>Academic session</h3></div><div class="panel-body"><form id="academic-session-form"><div class="form-grid">${field('Name', 'name', { required: true })}${field('Code', 'code', { required: true })}${field('Start date', 'startDate', { type: 'date', required: true })}${field('End date', 'endDate', { type: 'date', required: true })}${selectField('Status', 'status', ['draft','upcoming','active','closed'].map(value => ({ value, label: value })), true)}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Create session</button></div></form></div></section>
        <section class="panel"><div class="panel-header"><h3>Semester</h3></div><div class="panel-body"><form id="semester-form"><div class="form-grid">${selectField('Academic session', 'academicSession', optionRows(state.sessions, '_id', item => `${item.name} (${item.code})`), true)}${field('Name', 'name', { required: true })}${field('Code', 'code', { required: true })}${field('Start date', 'startDate', { type: 'date', required: true })}${field('End date', 'endDate', { type: 'date', required: true })}${selectField('Status', 'status', ['draft','upcoming','active','closed'].map(value => ({ value, label: value })), true)}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Create semester</button></div></form></div></section>
        <section class="panel"><div class="panel-header"><h3>Programme</h3></div><div class="panel-body"><form id="programme-form"><div class="form-grid">${selectField('Faculty', 'faculty', optionRows(state.faculties, '_id', 'name'), true)}${selectField('Department', 'department', optionRows(state.departments, '_id', 'name'), true)}${field('Programme name', 'name', { required: true })}${field('Code', 'code', { required: true })}${selectField('Level', 'level', ['diploma','undergraduate','postgraduate','masters','doctoral'].map(value => ({ value, label: value })), true)}${field('Duration (semesters)', 'durationSemesters', { type: 'number', min: 1, required: true })}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Create programme</button></div></form></div></section>
      </div>` : ''}
      ${isAdmin() && group === 'higher_education' ? `<section class="panel" style="margin-top:16px"><div class="panel-header"><h3>University course templates</h3><button class="btn btn-sm btn-secondary" data-seed-curriculum>Generate university template courses</button></div><div class="panel-body"><p>Templates are generic examples, not accredited curriculum. Review and replace them with your approved programme curriculum.</p></div></section>` : ''}
      ${role() === 'student' ? `<section class="panel" style="margin-top:16px"><div class="panel-header"><div><h3>Curriculum for your level</h3><span class="muted">Core and elective course requirements</span></div></div><div id="student-curriculum-list" class="table-wrap"><div class="skeleton"></div></div></section>` : ''}
      ${!isAdmin() ? '<section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Subjects for your level</h3></div><div id="school-subject-list" class="table-wrap"><div class="skeleton"></div></div></section>' : ''}
      ${group === 'higher_education' ? `<section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Course offerings</h3></div>${isAdmin() ? `<div class="panel-body"><form id="academic-offering-form"><div class="form-grid">${selectField('Course', 'course', optionRows(state.courses, '_id', item => `${item.courseId} — ${item.name}`), true)}${selectField('Programme', 'programme', optionRows(state.programmes, '_id', item => `${item.code} — ${item.name}`), true)}${selectField('Session', 'academicSession', optionRows(state.sessions, '_id', item => `${item.code} — ${item.name}`), true)}${selectField('Semester', 'semester', optionRows(state.semesters, '_id', item => `${item.name} (${item.code})`), true)}${selectField('Lecturer', 'lecturer', optionRows(state.staff, '_id', item => `${item.firstName} ${item.lastName}`))}${field('Capacity', 'capacity', { type: 'number', min: 1, required: true })}${selectField('Status', 'status', ['draft','open','closed','cancelled'].map(value => ({ value, label: value })), true)}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Create offering</button></div></form></div>` : ''}<div id="offering-list" class="table-wrap"><div class="skeleton"></div></div></section>` : ''}
      ${role() === 'student' ? `<section class="panel" style="margin-top:16px"><div class="panel-header"><h3>My course registrations</h3><span class="muted">Requests require school approval</span></div><div id="student-course-registration-list" class="table-wrap"><div class="skeleton"></div></div></section>` : ''}
      <div class="dashboard-grid" style="margin-top:16px"><section class="panel"><div class="panel-header"><h3>Sessions and semesters</h3></div><div id="academic-calendar-list" class="table-wrap"></div></section><section class="panel"><div class="panel-header"><h3>Programmes</h3></div><div id="programme-list" class="table-wrap"></div></section></div>
      ${manager ? `<section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Course registrations</h3></div><div id="registration-list" class="table-wrap"></div></section>` : ''}`;
    page('Academic workspace', 'Sessions, programmes and courses', content);
      window.EdvoraAttendance.panel();
    await loadAcademics();
  }

  async function loadSchoolSubjects() {
    const target = document.getElementById('school-subject-list');
    if (!target) return;
    try {
      const data = await SchoolApi.request('/academics/subjects');
      const subjects = data.subjects || [];
      target.innerHTML = subjects.length
        ? `<table><thead><tr><th>Subject</th><th>Level</th><th>Code</th><th>Curriculum reference</th></tr></thead><tbody>${subjects.map(subject => `<tr><td>${h(subject.name)}</td><td>${h(subject.level)}</td><td>${h(subject.code)}</td><td>${h(subject.framework || 'School-defined')}</td></tr>`).join('')}</tbody></table>`
        : emptyTable([], 'No subjects have been configured for this school yet.');
    } catch (error) {
      target.innerHTML = alertBox(error.message, true);
    }
  }

  async function loadAcademics() {
    const calls = await Promise.allSettled([
      SchoolApi.request('/academics/sessions'),
      SchoolApi.request('/academics/semesters'),
      SchoolApi.request('/academics/programmes'),
      SchoolApi.request('/academics/offerings'),
      SchoolApi.request('/academics/subjects'),
      SchoolApi.request('/faculties'),
      SchoolApi.request('/departments'),
      isAdmin() ? SchoolApi.request('/admin/get-all-courses') : Promise.resolve({ courses: [] }),
      isAdmin() ? SchoolApi.request('/admin/get-all-staff') : Promise.resolve({ staff: [] }),
      role() === 'student' ? SchoolApi.request('/academics/courses') : Promise.resolve({ courses: [], message: '' }),
      canManageRegistrations() || role() === 'student' ? SchoolApi.request('/academics/registrations') : Promise.resolve({ registrations: [] })
    ]);
    const [sessions, semesters, programmes, offerings, subjects, faculties, departments, courses, staff, curriculum, registrations] = calls;
    state.sessions = sessions.status === 'fulfilled' ? sessions.value.sessions || [] : [];
    state.semesters = semesters.status === 'fulfilled' ? semesters.value.semesters || [] : [];
    state.programmes = programmes.status === 'fulfilled' ? programmes.value.programmes || [] : [];
    state.offerings = offerings.status === 'fulfilled' ? offerings.value.offerings || [] : [];
    state.schoolSubjects = subjects.status === 'fulfilled' ? subjects.value.subjects || [] : [];
    state.faculties = faculties.status === 'fulfilled' ? faculties.value || [] : [];
    state.departments = departments.status === 'fulfilled' ? departments.value.departments || [] : [];
    state.courses = courses.status === 'fulfilled' ? courses.value.courses || [] : [];
    state.staff = staff.status === 'fulfilled' ? staff.value.staff || [] : [];
    state.curriculumCourses = curriculum.status === 'fulfilled' ? curriculum.value.courses || [] : [];
    state.curriculumMessage = curriculum.status === 'fulfilled' ? curriculum.value.message || '' : curriculum.reason.message;
    state.courseRegistrations = registrations.status === 'fulfilled' ? registrations.value.registrations || [] : [];
    state.studentAdmission = offerings.status === 'fulfilled' ? offerings.value.admission || null : null;
    const err = result => result.status === 'rejected' ? alertBox(result.reason.message, true) : '';
    const calendar = document.getElementById('academic-calendar-list');
    const programmeTarget = document.getElementById('programme-list');
    const offeringTarget = document.getElementById('offering-list');
    if (!calendar) return;
    const subjectsTarget = document.getElementById('school-subject-list');
    if (subjectsTarget) {
      const sourceLinks = subject => (subject.sourceReference || '').split(';').map((source, index) => {
        const url = source.trim();
        return /^https:\/\//i.test(url) ? `<a href="${h(url)}" target="_blank" rel="noopener noreferrer">Source ${index + 1}</a>` : '';
      }).filter(Boolean).join(', ') || 'Not specified';
      subjectsTarget.innerHTML = err(subjects) || (state.schoolSubjects.length
        ? `<table><thead><tr><th>Subject</th><th>Level</th><th>Framework</th><th>Source</th><th>Review</th></tr></thead><tbody>${state.schoolSubjects.map(subject => `<tr><td>${h(subject.name)}</td><td>${h(subject.level)}</td><td>${h(subject.framework)}</td><td>${sourceLinks(subject)}</td><td>${status(subject.reviewStatus === 'needs_review' ? 'Needs school review' : 'Reviewed')}</td></tr>`).join('')}</tbody></table>`
        : emptyTable([], 'No subjects have been seeded for this level.'));
    }
    const curriculumTarget = document.getElementById('student-curriculum-list');
    if (curriculumTarget) {
      if (curriculum.status === 'rejected') {
        curriculumTarget.innerHTML = alertBox(curriculum.reason.message, true);
      } else if (state.curriculumCourses.length) {
        const needsReview = state.curriculumCourses.some(course => course.curriculumStatus === 'sample');
        curriculumTarget.innerHTML = `${needsReview ? `<div class="panel-body">${alertBox('Courses marked Sample have not been verified against the school-approved curriculum. Confirm them with the registrar before registration.', false)}</div>` : ''}<table><thead><tr><th>Code</th><th>Course</th><th>Semester</th><th>Units</th><th>Requirement</th><th>Prerequisites</th><th>Source</th></tr></thead><tbody>${state.curriculumCourses.map(course => `<tr><td><strong>${h(course.courseId)}</strong></td><td>${h(course.name)}</td><td>${course.semester === 1 ? 'First' : 'Second'}</td><td>${h(course.creditUnits)}</td><td>${h(course.classification)}</td><td>${h((course.prerequisites || []).join(', ') || 'None')}</td><td>${h(course.curriculumStatus === 'sample' ? 'Sample · review' : course.sourceReference)}</td></tr>`).join('')}</tbody></table>`;
      } else {
        curriculumTarget.innerHTML = emptyTable([], state.curriculumMessage || 'No curriculum courses are configured for your level yet.');
      }
    }
    const semesterSession = document.querySelector('#semester-form [name="academicSession"]');
    if (semesterSession) semesterSession.innerHTML = `<option value="">Choose academic session</option>${optionRows(state.sessions, '_id', item => `${item.name} (${item.code})`).map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
    const programmeFaculty = document.querySelector('#programme-form [name="faculty"]');
    if (programmeFaculty) programmeFaculty.innerHTML = `<option value="">Choose faculty</option>${optionRows(state.faculties, '_id', 'name').map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
    const programmeDepartment = document.querySelector('#programme-form [name="department"]');
    if (programmeDepartment) programmeDepartment.innerHTML = `<option value="">Choose department</option>${optionRows(state.departments, '_id', item => item.name).map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
    for (const [name, entries] of [
      ['course', optionRows(state.courses, '_id', item => `${item.courseId} — ${item.name}`)],
      ['programme', optionRows(state.programmes, '_id', item => `${item.code} — ${item.name}`)],
      ['academicSession', optionRows(state.sessions, '_id', item => `${item.code} — ${item.name}`)],
      ['semester', optionRows(state.semesters, '_id', item => `${item.code} — ${item.name}`)],
      ['lecturer', optionRows(state.staff, '_id', item => `${item.firstName} ${item.lastName}`)]
    ]) {
      const select = document.querySelector(`#academic-offering-form [name="${name}"]`);
      if (select) select.innerHTML = `<option value="">Choose ${h(name === 'academicSession' ? 'session' : name)}</option>${entries.map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
    }
    calendar.innerHTML = err(sessions) || err(semesters) || `<table><thead><tr><th>Session</th><th>Semester</th><th>Dates</th><th>Status</th></tr></thead><tbody>${state.sessions.flatMap(session => {
      const related = state.semesters.filter(semester => String(semester.academicSession?._id || semester.academicSession) === String(session._id));
      return related.length ? related.map(semester => `<tr><td>${h(session.name)} (${h(session.code)})</td><td>${h(semester.name)} (${h(semester.code)})</td><td>${h(new Date(semester.startDate).toLocaleDateString())} - ${h(new Date(semester.endDate).toLocaleDateString())}</td><td>${status(semester.status)}</td></tr>`) : [`<tr><td>${h(session.name)} (${h(session.code)})</td><td colspan="3">No semesters yet</td></tr>`];
    }).join('') || ''}</tbody></table>`;
    programmeTarget.innerHTML = err(programmes) || (state.programmes.length ? `<table><thead><tr><th>Programme</th><th>Code</th><th>Department</th><th>Level</th></tr></thead><tbody>${state.programmes.map(item => `<tr><td>${h(item.name)}</td><td>${h(item.code)}</td><td>${h(item.department?.name || '-')}</td><td>${h(item.level)}</td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No programmes configured.'));
    const registrationFor = offeringId => state.courseRegistrations.find(registration =>
      String(registration.offering?._id || registration.offering) === String(offeringId)
    );
    const offeringRows = state.offerings.map(item => {
      const registration = registrationFor(item._id);
      let action = '-';
      if (role() === 'student' && registration) {
        action = status(registration.status);
      } else if (role() === 'student' && item.status === 'open') {
        action = `<button class="btn btn-sm btn-primary" data-register-academic-offering="${h(item._id)}">Request registration</button>`;
      }
      return `<tr><td><strong>${h(item.course?.courseId || '')}</strong><br>${h(item.course?.name || 'Course')}</td><td>${h(item.programme?.name || '-')}<br><span class="muted">${h(item.programme?.department?.name || '')}</span></td><td>${h(item.academicSession?.code || '-')} / ${h(item.semester?.name || '-')}</td><td>${h(item.capacity)}</td><td>${status(item.status)}</td><td>${action}</td></tr>`;
    }).join('');
    const admissionMessage = role() === 'student'
      ? `<div class="panel-body"><p>${state.studentAdmission ? `Available for your admitted department: <strong>${h(state.studentAdmission.department?.name || 'Department')}</strong>${state.studentAdmission.faculty?.name ? ` · ${h(state.studentAdmission.faculty.name)}` : ''}.` : 'No accepted admission is linked to this student account. Contact the registrar to confirm your admission record.'}</p></div>`
      : '';
    offeringTarget.innerHTML = `${admissionMessage}${err(offerings) || (state.offerings.length ? `<table><thead><tr><th>Course</th><th>Programme / department</th><th>Session / semester</th><th>Capacity</th><th>Availability</th><th>Action</th></tr></thead><tbody>${offeringRows}</tbody></table>` : emptyTable([], role() === 'student' ? 'No open course offerings are available for your admitted department.' : 'No course offerings.'))}`;
    if (canManageRegistrations()) {
      const target = document.getElementById('registration-list');
      target.innerHTML = err(registrations) || (registrations.value.registrations?.length ? `<table><thead><tr><th>Student</th><th>Offering</th><th>Session</th><th>Units</th><th>Status</th><th>Action</th></tr></thead><tbody>${registrations.value.registrations.map(item => `<tr><td>${h(`${item.student?.Firstname || ''} ${item.student?.Lastname || ''}`.trim())}<br>${h(item.student?.studentId || '')}</td><td>${h(item.offering?.course?.name || item.offering?.course || item.offering?._id || '-')}</td><td>${h(item.academicSession?.name || '-')} / ${h(item.semester?.name || '-')}</td><td>${h(item.units)}</td><td>${status(item.status)}</td><td>${item.status === 'pending' ? `<button class="btn btn-sm btn-primary" data-approve-registration="${h(item._id)}">Approve</button>` : '-'}</td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No course registrations.'));
    }
    if (role() === 'student') {
      const target = document.getElementById('student-course-registration-list');
      if (target) target.innerHTML = registrations.status === 'rejected' ? alertBox(registrations.reason.message, true) : state.courseRegistrations.length
        ? `<table><thead><tr><th>Course</th><th>Programme</th><th>Session / semester</th><th>Status</th></tr></thead><tbody>${state.courseRegistrations.map(item => `<tr><td>${h(item.offering?.course?.name || '-')}</td><td>${h(item.offering?.programme?.name || '-')}</td><td>${h(item.academicSession?.code || item.academicSession?.name || '-')} / ${h(item.semester?.name || '-')}</td><td>${status(item.status)}</td></tr>`).join('')}</tbody></table>`
        : emptyTable([], 'You have not requested any course registrations.');
    }
    if (isAdmin() && (courses.status === 'rejected' || staff.status === 'rejected')) {
      const form = document.getElementById('academic-offering-form');
      const failure = courses.status === 'rejected' ? courses.reason : staff.reason;
      if (form) form.insertAdjacentHTML('beforebegin', alertBox(failure.message, true));
    }
  }

    async function renderLms() {
      if (!requireAnyUser()) return;
      const staff = isAcademicStaff();
      const content = `<div class="welcome-row"><div><div class="eyebrow">Learning operations</div><h2>Assignments, attendance and materials</h2><p>Teaching actions require an active subscription and the corresponding school feature.</p></div><button class="btn btn-outline" data-refresh-lms>Refresh</button></div>
        ${staff ? `<div class="dashboard-grid">
          <section class="panel"><div class="panel-header"><h3>Create assignment</h3></div><div class="panel-body"><form id="assignment-create-form"><div class="form-grid">${selectField('Course offering', 'offering', optionRows(state.offerings, '_id', item => `${item.course?.name || 'Course'} — ${item.academicSession?.name || ''} ${item.semester?.name || ''}`), true)}${field('Title', 'title', { required: true })}${field('Due date and time', 'dueAt', { type: 'datetime-local', required: true })}${field('Maximum score', 'maxScore', { type: 'number', min: 1, value: 100, required: true })}${selectField('Status', 'status', ['draft','published','closed'].map(value => ({ value, label: value })), true)}<div class="field full"><label for="instructions">Detailed instructions</label><textarea id="instructions" name="instructions" placeholder="Explain the task, required content, submission format, and assessment expectations." required></textarea><span class="muted">Include enough detail for students to understand and complete the work.</span></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Create assignment</button></div></form></div></section>
        </div><section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Upload course material</h3></div><div class="panel-body"><form id="material-form">        <div class="form-grid">${selectField('Course offering', 'offering', optionRows(state.offerings, '_id', item => `${item.course?.name || 'Course'} — ${item.academicSession?.name || ''}`), true)}${field('Title', 'title', { required: true })}${field('Description', 'description', { textarea: true, full: true })}${selectField('Visibility', 'visibility', [{ value: 'enrolled', label: 'Enrolled students' }, { value: 'public', label: 'All students' }], true)}<div class="field full"><label for="material-file">File (PDF, image, text, Word, Excel or PowerPoint; max 25 MB)</label><input id="material-file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx,.xlsx" required></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Upload and publish material</button></div></form></div></section>` : ''}
        <div class="dashboard-grid" style="margin-top:16px"><section class="panel"><div class="panel-header"><h3>Assignments</h3></div><div id="lms-assignments" class="table-wrap"><div class="skeleton"></div></div></section><section class="panel"><div class="panel-header"><h3>Course materials</h3></div><div id="lms-materials" class="table-wrap"><div class="skeleton"></div></div></section></div>
        <section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Attendance</h3></div><div id="lms-attendance" class="table-wrap"></div></section>
        ${staff ? `<section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Assignment submissions</h3></div><div id="lms-submissions" class="table-wrap"></div></section>` : ''}`;
      page('Learning management', 'Teaching and coursework', content);
      window.EdvoraAttendance.panel();
      await loadLms();
    }

    async function loadLms() {
      const [assignments, materials, attendance, submissions, offerings] = await Promise.allSettled([
        SchoolApi.request('/lms/assignments'),
        SchoolApi.request('/lms/materials'),
        SchoolApi.request('/lms/attendance'),
        isAcademicStaff() ? SchoolApi.request('/lms/submissions') : Promise.resolve({ submissions: [] }),
        isAcademicStaff() ? SchoolApi.request('/academics/offerings') : Promise.resolve({ offerings: [] })
      ]);
      state.assignments = assignments.status === 'fulfilled' ? assignments.value.assignments || [] : [];
      state.offerings = offerings.status === 'fulfilled' ? offerings.value.offerings || [] : [];
      const output = (id, result, key, renderItems) => {
        const target = document.getElementById(id);
        if (!target) return;
        if (result.status === 'rejected') {
          target.innerHTML = alertBox(result.reason.message, true);
          return;
        }
        const items = result.value[key] || [];
        target.innerHTML = items.length ? renderItems(items) : emptyTable([], `No ${key} found.`);
      };
      output('lms-assignments', assignments, 'assignments', items => `<table><thead><tr><th>Assignment</th><th>Offering</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>${items.map(item => `<tr><td><strong>${h(item.title)}</strong></td><td>${h(item.offering?.course?.name || '-')}</td><td>${h(item.dueAt ? new Date(item.dueAt).toLocaleString() : '-')}</td><td>${status(item.status)}</td><td><button class="btn btn-sm btn-primary" data-view-assignment="${h(item._id)}">${role() === 'student' ? 'View and submit' : 'View details'}</button></td></tr>`).join('')}</tbody></table>`);
      output('lms-materials', materials, 'materials', items => `<table><thead><tr><th>Material</th><th>Offering</th><th>Type</th><th>Visibility</th><th>File</th></tr></thead><tbody>${items.map(item => `<tr><td><strong>${h(item.title)}</strong><br>${h(item.description || '')}</td><td>${h(item.offering?.course?.name || '-')}</td><td>${h(item.mimeType)}</td><td>${status(item.visibility)}</td><td><button class="btn btn-sm btn-outline" data-download="materials/${h(item._id)}">Download</button></td></tr>`).join('')}</tbody></table>`);
      output('lms-attendance', attendance, 'attendance', items => `<table><thead><tr><th>Date</th><th>Student</th><th>Offering</th><th>Status</th><th>Remarks</th></tr></thead><tbody>${items.map(item => `<tr><td>${h(item.date ? new Date(item.date).toLocaleDateString() : '-')}</td><td>${h(`${item.student?.Firstname || ''} ${item.student?.Lastname || ''}`.trim() || item.student?.studentId || '-')}</td><td>${h(item.offering?.course?.name || '-')}</td><td>${status(item.status)}</td><td>${h(item.remarks || '-')}</td></tr>`).join('')}</tbody></table>`);
      output('lms-submissions', submissions, 'submissions', items => `<table><thead><tr><th>Student</th><th>Assignment</th><th>Submitted</th><th>Score</th><th>Action</th></tr></thead><tbody>${items.map(item => `<tr><td>${h(item.student?.Firstname || '')} ${h(item.student?.Lastname || '')}<br>${h(item.student?.studentId || '')}</td><td>${h(item.assignment?.title || '-')}</td><td>${h(item.submittedAt ? new Date(item.submittedAt).toLocaleString() : '-')}</td><td>${h(item.score ?? 'Not graded')}</td><td><button class="btn btn-sm btn-primary" data-grade-submission="${h(item._id)}" data-max-score="${h(item.assignment?.maxScore || 100)}">Grade</button>${item.fileKey ? ` <button class="btn btn-sm btn-outline" data-download="submissions/${h(item._id)}">Download</button>` : ''}</td></tr>`).join('')}</tbody></table>`);
      const offeringSelect = document.querySelectorAll('#assignment-create-form [name="offering"], #attendance-form [name="offering"], #material-form [name="offering"]');
      offeringSelect.forEach(select => {
        select.innerHTML = `<option value="">Choose course offering</option>${optionRows(state.offerings, '_id', item => `${item.course?.name || 'Course'} — ${item.academicSession?.name || ''} ${item.semester?.name || ''}`).map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
      });
    }

    async function renderExams() {
      if (!requireAnyUser()) return;
      const staff = isAcademicStaff();
      const examiner = role() === 'exam_officer';
      const content = `<div class="welcome-row"><div><div class="eyebrow">Assessment</div><h2>Examinations and results</h2><p>Exam access follows approved course registration. Attempts are limited to the published schedule.</p></div><button class="btn btn-outline" data-refresh-exams>Refresh</button></div>
        ${staff ? `<section class="panel"><div class="panel-header"><h3>Create examination</h3></div><div class="panel-body"><form id="exam-create-form"><div class="form-grid">${selectField('Course offering', 'offering', optionRows(state.offerings, '_id', item => `${item.course?.name || 'Course'} — ${item.academicSession?.name || ''}`), true)}${field('Title', 'title', { required: true })}${field('Start', 'startsAt', { type: 'datetime-local', required: true })}${field('End', 'endsAt', { type: 'datetime-local', required: true })}${field('Duration (minutes)', 'durationMinutes', { type: 'number', min: 1, required: true })}${field('Maximum score', 'maxScore', { type: 'number', min: 1, required: true })}${selectField('Status', 'status', ['draft','published','closed'].map(value => ({ value, label: value })), true)}${field('Instructions', 'instructions', { textarea: true, full: true })}</div><div class="form-actions"><button class="btn btn-primary" type="submit">Create exam</button></div></form></div></section>
        ${examiner ? '<p class="muted">Select an exam to review each student attempt, inspect the question paper, and submit completed marks for administrator approval.</p>' : ''}` : ''}
        <div class="dashboard-grid" style="margin-top:16px"><section class="panel"><div class="panel-header"><h3>Examinations</h3></div><div id="exam-list" class="table-wrap"><div class="skeleton"></div></div></section><section class="panel"><div class="panel-header"><h3>Published results</h3></div><div id="result-list" class="table-wrap"><div class="skeleton"></div></div></section></div>`;
      page('Examinations', 'Schedules and results', content);
      await loadExams();
    }

    async function loadExams() {
      const examiner = role() === 'exam_officer';
      const staff = isAcademicStaff();
      const [exams, results, offerings] = await Promise.allSettled([
        SchoolApi.request('/exams'),
        SchoolApi.request('/exams/results/published'),
        isAcademicStaff() ? SchoolApi.request('/academics/offerings') : Promise.resolve({ offerings: [] })
      ]);
      state.offerings = offerings.status === 'fulfilled' ? offerings.value.offerings || [] : [];
      const examTarget = document.getElementById('exam-list');
      const resultTarget = document.getElementById('result-list');
      if (examTarget) examTarget.innerHTML = exams.status === 'rejected' ? alertBox(exams.reason.message, true) : exams.value.exams?.length ? `<table><thead><tr><th>Exam</th><th>Course</th><th>Schedule</th><th>Score</th><th>Status</th><th>Action</th></tr></thead><tbody>${exams.value.exams.map(item => {
        const start = new Date(item.startsAt).getTime();
        const end = new Date(item.endsAt).getTime();
        const now = Date.now();
        const action = examiner
          ? `<button class="btn btn-sm btn-primary" data-xp-edit="${h(item._id)}">Questions</button> <button class="btn btn-sm btn-outline" data-xp-marking="${h(item._id)}">Review &amp; mark</button>`
            + (item.status === 'published' ? ` <button class="btn btn-sm btn-outline" data-xp-status="closed" data-id="${h(item._id)}">Close</button>` : ` <button class="btn btn-sm btn-secondary" data-xp-status="published" data-id="${h(item._id)}">Publish exam</button>`)
          : staff
            ? (item.status === 'published' ? `<button class="btn btn-sm btn-outline" data-xp-status="closed" data-id="${h(item._id)}">Close</button>` : `<button class="btn btn-sm btn-secondary" data-xp-status="published" data-id="${h(item._id)}">Publish exam</button>`)
            : now < start
          ? `<span class="muted">Opens ${h(new Date(item.startsAt).toLocaleString())}</span>`
          : now > end
            ? `<span class="muted">Window closed</span>`
            : `<button class="btn btn-sm btn-primary" data-xp-take="${h(item._id)}">Start / continue</button>`;
        const code = item.offering?.course?.courseId || item.offering?.course?.code;
        const examName = examiner ? `<button class="link-button" data-xp-marking="${h(item._id)}">${h(item.title)}</button>` : h(item.title);
        const examLabel = code
          ? `<strong>${h(code)}</strong><div class="muted">${examName}</div>`
          : examName;
        return `<tr><td>${examLabel}</td><td>${h(item.offering?.course?.name || '-')}</td><td>${h(item.startsAt ? new Date(item.startsAt).toLocaleString() : '-')} - ${h(item.endsAt ? new Date(item.endsAt).toLocaleString() : '-')}</td><td>${h(item.maxScore)}</td><td>${status(item.status)}</td><td>${action}</td></tr>`;
      }).join('')}</tbody></table>` : emptyTable([], role() === 'student' ? 'No published exams for your approved course registrations.' : 'No exams available.');
      if (resultTarget) resultTarget.innerHTML = results.status === 'rejected' ? alertBox(results.reason.message, true) : results.value.results?.length ? `<table><thead><tr><th>Exam</th><th>Student</th><th>Score</th><th>Published</th></tr></thead><tbody>${results.value.results.map(item => {
        const code = item.exam?.offering?.course?.courseId || item.exam?.offering?.course?.code;
        const title = h(item.exam?.title || '-');
        const examLabel = code ? `<strong>${h(code)}</strong><div class="muted">${title}</div>` : title;
        return `<tr><td>${examLabel}</td><td>${h(`${item.student?.Firstname || ''} ${item.student?.Lastname || ''}`.trim())}</td><td>${h(item.score)}</td><td>${h(item.publishedAt ? new Date(item.publishedAt).toLocaleDateString() : '-')}</td></tr>`;
      }).join('')}</tbody></table>` : emptyTable([], 'No published results.');
      const select = document.querySelector('#exam-create-form [name="offering"]');
      if (select) select.innerHTML = `<option value="">Choose course offering</option>${optionRows(state.offerings, '_id', item => `${item.course?.name || 'Course'} — ${item.academicSession?.name || ''}`).map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
    }

    async function renderPayments() {
      if (!isSignedIn([...adminRoles, 'finance', 'student']) || !hasTenant()) return;
      const canCreate = ['admin', 'superadmin', 'finance'].includes(role());
      let students = [];
      let studentLoadError = null;
      if (canCreate) {
        try {
          const studentListPath = role() === 'finance' ? '/payments/students' : '/admin/get-all-students';
          const data = await SchoolApi.request(studentListPath);
          students = data.students || [];
        } catch (error) {
          studentLoadError = error.message;
        }
      }
      const studentOptions = students.map(student => ({
        value: student._id,
        label: `${student.Firstname || ''} ${student.Lastname || ''} · ${student.studentId || student.email}`.trim()
      }));
      const content = `<div class="welcome-row"><div><div class="eyebrow">Finance</div><h2>Invoices and payments</h2><p>Students can pay online or by bank transfer. Online payments confirm automatically; transfers are confirmed by the school.</p></div><button class="btn btn-outline" data-refresh-invoices>Refresh</button></div>
        ${canCreate ? `<section class="panel"><div class="panel-header"><h3>Issue a student fee invoice</h3></div><div class="panel-body">${studentLoadError ? alertBox(studentLoadError, true) : ''}<form id="invoice-create-form"><div class="form-grid">${selectField('Student', 'student', studentOptions, true)}${field('Fee description', 'description', { required: true })}${field('Amount', 'amount', { type: 'number', min: 1, step: '0.01', required: true })}<div class="field"><label for="invoice-currency">Currency</label><select id="invoice-currency" name="currency" required><option value="NGN" selected>NGN</option><option value="USD">USD</option><option value="GBP">GBP</option><option value="EUR">EUR</option></select></div>${field('Due date (optional)', 'dueAt', { type: 'date' })}</div><div class="form-actions"><button class="btn btn-primary" type="submit" ${studentLoadError || !students.length ? 'disabled' : ''}>Issue invoice</button></div></form></div></section>` : ''}
        <section class="panel" style="margin-top:16px"><div class="panel-header"><h3>Invoice history</h3></div><div id="invoice-list" class="table-wrap"><div class="skeleton"></div></div></section>`;
      page('Finance', 'Invoices and payments', content);
      window.EdvoraBilling.payments();
      await loadInvoices();
    }

    async function loadInvoices() {
      const target = document.getElementById('invoice-list');
      try {
        const data = await SchoolApi.request('/payments/invoices');
        const invoices = data.invoices || [];
        target.innerHTML = invoices.length ? `<table><thead><tr><th>Invoice</th><th>Description</th><th>Total</th><th>Paid</th><th>Balance</th><th>Due</th><th>Status</th><th>Action</th></tr></thead><tbody>${invoices.map(item => {
          const amount = (value) => `${h(item.currency)} ${(Number(value || 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          const balance = Number(item.balanceMinor ?? item.amountMinor);
          return `<tr><td>${h(item.invoiceNumber)}</td><td>${h(item.description)}</td><td>${amount(item.amountMinor)}</td><td>${amount(item.paidMinor)}</td><td><strong>${amount(balance)}</strong></td><td>${h(item.dueAt ? new Date(item.dueAt).toLocaleDateString() : '-')}</td><td>${status(item.status)}</td><td>${balance > 0 && ['issued','partially_paid','overdue'].includes(item.status) ? `<button class="btn btn-sm btn-primary" data-initialize-invoice="${h(item._id)}">Pay balance</button>${role() === 'student' ? ` <button class="btn btn-sm btn-secondary" data-bl-pay="${h(item._id)}" data-balance="${balance}">Pay by transfer</button>` : ''}` : ''} <button class="btn btn-sm btn-outline" data-receipt="${h(item._id)}">Receipt</button></td></tr>`;
        }).join('')}</tbody></table>` : emptyTable([], 'No invoices found. Your school administrator or finance office must issue a student-specific invoice before payment is available.');
      } catch (error) {
        target.innerHTML = alertBox(error.message, true);
      }
    }

    async function renderRequests() {
      if (!isSignedIn(['admin', 'superadmin', 'moderator']) || !hasTenant()) return;
      page('School requests', 'Messages and campus visits', `<div class="welcome-row"><div><div class="eyebrow">Front-office queue</div><h2>Contact messages and visit requests</h2><p>Public submissions are stored under the selected school portal.</p></div><button class="btn btn-outline" data-refresh-requests>Refresh</button></div><div class="metric-grid"><article class="metric-card card"><strong id="visit-total">—</strong><span>Total visit requests</span></article><article class="metric-card card"><strong id="visit-upcoming">—</strong><span>Upcoming visits</span></article></div><div class="dashboard-grid" style="margin-top:16px"><section class="panel"><div class="panel-header"><h3>Contact messages</h3></div><div id="contact-list" class="table-wrap"><div class="skeleton"></div></div></section><section class="panel"><div class="panel-header"><h3>Campus visits</h3></div><div id="visit-list" class="table-wrap"><div class="skeleton"></div></div></section></div>`);
      await loadRequests();
    }

    async function loadRequests() {
      const [contacts, visits, stats] = await Promise.allSettled([
        SchoolApi.request('/contact'),
        SchoolApi.request('/visits?limit=50&sortBy=visitDate&sortOrder=asc'),
        SchoolApi.request('/visits/stats')
      ]);
      const contactTarget = document.getElementById('contact-list');
      const visitTarget = document.getElementById('visit-list');
      if (contactTarget) {
        if (contacts.status === 'rejected') contactTarget.innerHTML = alertBox(contacts.reason.message, true);
        else {
          const rows = contacts.value.data || [];
          contactTarget.innerHTML = rows.length ? `<table><thead><tr><th>Sender</th><th>Subject</th><th>Message</th><th>Date</th></tr></thead><tbody>${rows.map(item => `<tr><td>${h(item.name)}<br>${h(item.email)}</td><td>${h(item.subject)}</td><td>${h(item.message)}</td><td>${h(item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '-')}</td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No contact messages.');
        }
      }
      if (visitTarget) {
        if (visits.status === 'rejected') visitTarget.innerHTML = alertBox(visits.reason.message, true);
        else {
          state.visits = visits.value.data || [];
          visitTarget.innerHTML = state.visits.length ? `<table><thead><tr><th>Visitor</th><th>Visit</th><th>Status</th><th>Actions</th></tr></thead><tbody>${state.visits.map(item => `<tr><td>${h(item.firstName)} ${h(item.lastName)}<br>${h(item.email)}<br>${h(item.phone)}</td><td>${h(item.visitDate ? new Date(item.visitDate).toLocaleDateString() : '-')} · ${h(item.visitTime)}<br>${h(item.visitType)} (${h(item.groupSize)})</td><td>${status(item.status)}</td><td><button class="btn btn-sm btn-outline" data-view-visit="${h(item._id)}">Details</button><select class="field" data-visit-status="${h(item._id)}"><option value="pending" ${item.status === 'pending' ? 'selected' : ''}>Pending</option><option value="confirmed" ${item.status === 'confirmed' ? 'selected' : ''}>Confirmed</option><option value="cancelled" ${item.status === 'cancelled' ? 'selected' : ''}>Cancelled</option><option value="completed" ${item.status === 'completed' ? 'selected' : ''}>Completed</option></select><button class="btn btn-sm btn-danger" data-delete-visit="${h(item._id)}">Delete</button></td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No campus visit requests.');
        }
      }
      if (stats.status === 'fulfilled') {
        document.getElementById('visit-total').textContent = stats.value.data?.totalVisits ?? '0';
        document.getElementById('visit-upcoming').textContent = stats.value.data?.upcomingVisits ?? '0';
      } else {
        document.getElementById('visit-total').textContent = '—';
        document.getElementById('visit-upcoming').textContent = '—';
        document.getElementById('visit-total').title = stats.reason.message;
      }
    }

    const MIME_BY_EXTENSION = {
      pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', txt: 'text/plain',
      doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
    };
    const mimeTypeOf = (file) => MIME_BY_EXTENSION[file.name.split('.').pop().toLowerCase()] || file.type;

    async function uploadFile(file, purpose) {
      const prepared = await SchoolApi.request('/files/presign', {
        method: 'POST',
        body: JSON.stringify({
          purpose,
          originalName: file.name,
          mimeType: mimeTypeOf(file),
          sizeBytes: file.size
        })
      });
      let uploadResult;
      if (prepared.provider === 'cloudinary') {
        const body = new FormData();
        Object.entries(prepared.uploadFields).forEach(([name, value]) => body.append(name, String(value)));
        body.append('file', file);
        const uploaded = await fetch(prepared.uploadUrl, { method: 'POST', body });
        uploadResult = await uploaded.json().catch(() => ({}));
        if (!uploaded.ok) throw new Error(`File upload failed: ${uploadResult.error?.message || uploaded.status}`);
      } else {
        const uploaded = await fetch(prepared.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeTypeOf(file) },
          body: file
        });
        if (!uploaded.ok) throw new Error(`File upload failed (${uploaded.status})`);
      }
      await SchoolApi.request(`/files/${encodeURIComponent(prepared.assetId)}/confirm`, {
        method: 'PATCH',
        ...(uploadResult ? { body: JSON.stringify({ resourceType: uploadResult.resource_type }) } : {})
      });
      return { key: prepared.key, assetId: prepared.assetId };
    }

    async function renderFiles() {
      if (!requireAnyUser()) return;
      const allowed = ['admin', 'superadmin', 'staff', 'teacher', 'lecturer', 'student'].includes(role());
      if (!allowed) {
        page('File access unavailable', 'Account permissions', alertBox('This account role is not permitted to upload files by the backend.', true));
        return;
      }
      page('File workspace', 'Secure uploads', `<div class="welcome-row"><div><div class="eyebrow">Private object storage</div><h2>Upload and manage your files</h2><p>Uploads use short-lived signed URLs. The backend does not expose a list-all-assets endpoint, so this view shows files uploaded during this browser session.</p></div></div><section class="panel"><div class="panel-header"><h3>Upload file</h3></div><div class="panel-body"><form id="generic-file-form"><div class="form-grid">${selectField('Purpose', 'purpose', ['course-material','assignment-submission','profile','invoice','other'].map(value => ({ value, label: value })), true)}<div class="field full"><label for="generic-file">Allowed file types (max 25 MB)</label><input id="generic-file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx,.xlsx" required></div></div><div class="form-actions"><button class="btn btn-primary" type="submit">Upload file</button>${role() === 'admin' ? ' <button class="btn btn-outline" type="button" data-storage-check>Check storage setup</button>' : ''}</div></form></div></section><section class="panel" style="margin-top:16px"><div class="panel-header"><h3>This session</h3></div><div id="asset-list" class="table-wrap"></div></section>`);
      renderAssetList();
    }

    async function renderLibrary() {
      if (!isSignedIn(['student']) || !hasTenant()) return;
      page('Course library', 'Enrolled course materials', `<div class="welcome-row"><div><div class="eyebrow">Learning resources</div><h2>Materials shared with you</h2><p>Resources come from your school’s uploaded course materials and are limited to public or registered offerings.</p></div></div><section class="panel"><div class="panel-header"><h3>Available resources</h3><button class="btn btn-outline" data-refresh-library>Refresh</button></div><div id="library-list" class="table-wrap"><div class="skeleton"></div></div></section>`);
      const target = document.getElementById('library-list');
      try {
        const data = await SchoolApi.request('/students/library');
        const resources = data.resources || [];
        target.innerHTML = resources.length ? `<table><thead><tr><th>Resource</th><th>Course</th><th>File</th><th>Visibility</th><th>Action</th></tr></thead><tbody>${resources.map(resource => `<tr><td><strong>${h(resource.title)}</strong><br>${h(resource.description || '')}</td><td>${h(resource.courseName || '-')}</td><td>${h(resource.fileName || resource.type)}</td><td>${status(resource.visibility)}</td><td>${resource.available && resource.assetId ? `<button class="btn btn-sm btn-primary" data-download-library-resource="${h(resource.assetId)}">Download</button>` : 'File unavailable'}</td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No course materials are available yet.');
      } catch (error) {
        target.innerHTML = alertBox(error.message, true);
      }
    }

    function renderAssetList() {
      const target = document.getElementById('asset-list');
      if (!target) return;
      target.innerHTML = state.assets.length ? `<table><thead><tr><th>File</th><th>Purpose</th><th>Status</th><th>Actions</th></tr></thead><tbody>${state.assets.map(asset => `<tr><td>${h(asset.originalName)}</td><td>${h(asset.purpose)}</td><td>${status('uploaded')}</td><td><button class="btn btn-sm btn-secondary" data-download-asset="${h(asset.assetId)}">Download</button><button class="btn btn-sm btn-danger" data-delete-asset="${h(asset.assetId)}">Delete</button></td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No files uploaded in this browser session.');
    }

    function currentFormData(form) {
      const data = new FormData(form);
      const result = Object.fromEntries(data.entries());
      for (const name of new Set(Array.from(form.querySelectorAll('input[type="checkbox"][name]')).map(input => input.name))) {
        result[name] = data.getAll(name);
      }
      return result;
    }

    function openPlatformSubscription(tenantId) {
      SchoolApi.request(`/tenants/platform/${encodeURIComponent(tenantId)}/subscription`).then(data => {
        const subscription = data.subscription || {};
        openFormModal('Manage subscription', 'tenant-subscription-form', `<div class="form-grid">
          ${selectField('Plan', 'plan', ['trial','basic','standard','premium','enterprise'].map(value => ({ value, label: value })), true)}
          ${selectField('Status', 'status', ['trial','active','past_due','cancelled','expired'].map(value => ({ value, label: value })), true)}
          ${field('Trial ends at', 'trialEndsAt', { type: 'datetime-local' })}
          ${field('Current period ends at', 'currentPeriodEndsAt', { type: 'datetime-local' })}
          <p class="muted full">Privileges and usage limits are fixed by the billing plan and applied to all schools on that tier.</p>
        </div>`, { tenantId, subscriptionId: subscription._id });
        const form = document.getElementById('tenant-subscription-form');
        form.elements.plan.value = subscription.plan || 'trial';
        form.elements.status.value = subscription.status || 'trial';
        if (subscription.trialEndsAt) form.elements.trialEndsAt.value = new Date(subscription.trialEndsAt).toISOString().slice(0, 16);
        if (subscription.currentPeriodEndsAt) form.elements.currentPeriodEndsAt.value = new Date(subscription.currentPeriodEndsAt).toISOString().slice(0, 16);
      }).catch(error => SchoolApp.toast(error.message, 'error'));
    }

    async function openPlatformMemberships(tenantId) {
      try {
        const data = await SchoolApi.request(`/tenants/platform/${encodeURIComponent(tenantId)}/memberships`);
        const rows = data.memberships || [];
        openFormModal('School memberships', 'membership-view', `<div class="table-wrap">${rows.length ? `<table><thead><tr><th>User</th><th>Email</th><th>Role</th><th>Model</th><th>Status</th></tr></thead><tbody>${rows.map(item => `<tr><td>${h(item.user?.name || [item.user?.Firstname || item.user?.firstName, item.user?.Lastname || item.user?.lastName].filter(Boolean).join(' ') || '-')}</td><td>${h(item.user?.email || '-')}</td><td>${h(item.role)}</td><td>${h(item.userModel)}</td><td>${status(item.isActive === false ? 'inactive' : 'active')}</td></tr>`).join('')}</tbody></table>` : emptyTable([], 'No memberships found.')}</div>`, {}, null);
        document.querySelector('#membership-view .modal-footer')?.remove();
      } catch (error) {
        SchoolApp.toast(error.message, 'error');
      }
    }

    async function renderReports() {
      if (!requireAdmin()) return;
      page('Institution reports', 'Administrative analytics', `<div class="welcome-row"><div><div class="eyebrow">Database-backed reports</div><h2>Students and courses</h2><p>Reports are generated from the active institution’s records.</p></div><button class="btn btn-outline" data-refresh-reports>Refresh</button></div><div class="dashboard-grid"><section class="panel"><div class="panel-header"><h3>Student report</h3></div><div id="student-report" class="panel-body"><div class="skeleton"></div></div></section><section class="panel"><div class="panel-header"><h3>Course analytics</h3></div><div id="course-report" class="panel-body"><div class="skeleton"></div></div></section></div>`);
      await loadReports();
    }

    async function loadReports() {
      const [students, courses] = await Promise.allSettled([
        SchoolApi.request('/admin/reports/students'),
        SchoolApi.request('/admin/reports/courses')
      ]);
      const studentTarget = document.getElementById('student-report');
      const courseTarget = document.getElementById('course-report');
      if (studentTarget) {
        studentTarget.innerHTML = students.status === 'rejected' ? alertBox(students.reason.message, true) : `<p><strong>${h(students.value.totalStudents)}</strong> total students</p><h4>Recent registrations</h4>${students.value.recentRegistrations?.length ? `<ul>${students.value.recentRegistrations.map(item => `<li>${h(`${item.Firstname || ''} ${item.Lastname || ''}`.trim())} · ${h(item.studentId)}</li>`).join('')}</ul>` : '<p>No recent registrations.</p>'}<h4>Students by age</h4>${students.value.studentsByAge?.length ? `<ul>${students.value.studentsByAge.map(item => `<li>${h(item._id)} years · ${h(item.count)}</li>`).join('')}</ul>` : '<p>No age totals available.</p>'}`;
      }
      if (courseTarget) {
        courseTarget.innerHTML = courses.status === 'rejected' ? alertBox(courses.reason.message, true) : `<p><strong>${h(courses.value.totalCourses)}</strong> total courses</p><p><strong>${h(courses.value.activeCourses)}</strong> active courses</p>${courses.value.coursesWithEnrollment?.length ? `<div class="table-wrap"><table><thead><tr><th>Course</th><th>Enrolled</th></tr></thead><tbody>${courses.value.coursesWithEnrollment.map(item => `<tr><td>${h(item.name)}</td><td>${h(item.studentCount)}</td></tr>`).join('')}</tbody></table></div>` : '<p>No course enrollment data.</p>'}`;
      }
    }

    function editCatalogue(entity, id) {
      const item = (entity === 'faculty' ? state.faculties : entity === 'department' ? state.departments : state.courses).find(record => String(record._id) === String(id));
      if (!item) return SchoolApp.toast('Record is no longer loaded. Refresh and try again.', 'error');
      let formId;
      let body;
      if (entity === 'faculty') {
        formId = 'faculty-edit-form';
        body = `<div class="form-grid">${field('Name', 'name', { value: item.name, required: true })}${field('Display order', 'order', { type: 'number', value: item.order ?? 0 })}${field('Icon', 'icon', { value: item.icon || '' })}${field('Description', 'description', { textarea: true, full: true, value: item.description || '' })}</div>`;
      } else if (entity === 'department') {
        formId = 'department-edit-form';
        body = `<div class="form-grid">${field('Name', 'name', { value: item.name, required: true })}${selectField('Faculty', 'faculty', optionRows(state.faculties, '_id', 'name'), true)}${field('Description', 'description', { textarea: true, full: true, value: item.description || '' })}<div class="field full"><label><input type="checkbox" name="isActive" ${item.isActive !== false ? 'checked' : ''}> Active</label></div></div>`;
      } else {
        formId = 'course-edit-form';
        body = `<div class="form-grid">${field('Course ID', 'courseId', { value: item.courseId, required: true })}${field('Name', 'name', { value: item.name, required: true })}${field('Description', 'description', { textarea: true, full: true, value: item.description || '' })}${field('Maximum students', 'maxStudents', { type: 'number', min: 1, value: item.maxStudents, required: true })}${field('Duration', 'duration', { value: item.duration, required: true })}${field('Start time', 'startTime', { type: 'time', value: item.startTime, required: true })}${field('End time', 'endTime', { type: 'time', value: item.endTime, required: true })}${selectField('Instructor', 'instructor', optionRows(state.staff, '_id', person => `${person.firstName} ${person.lastName}`), true)}<div class="field full"><label>Days (comma-separated: MONDAY,TUESDAY)</label><input name="days" value="${h((item.days || []).join(','))}" required></div></div>`;
      }
      openFormModal(`Edit ${entity}`, formId, body, { entity, id });
      const form = document.getElementById(formId);
      if (entity === 'department') form.elements.faculty.value = item.faculty?._id || item.faculty || '';
      if (entity === 'course') form.elements.instructor.value = item.instructor?._id || item.instructor || '';
    }

    function addDepartmentCourse(departmentId) {
      const department = state.departments.find(item => String(item._id) === String(departmentId));
      if (!department) return SchoolApp.toast('Department is no longer loaded. Refresh and try again.', 'error');
      const courseTypes = ['BSc','MSc','PhD','BEng','MEng','BBA','MBA','BA','MA','LLB','LLM','MBBS','B.Ed','M.Ed'];
      openFormModal('Add department course', 'department-course-form', `<div class="form-grid">${field('Course name', 'name', { required: true })}${field('Course code', 'code')}${selectField('Course type', 'type', courseTypes.map(value => ({ value, label: value })), true)}</div>`, { id: departmentId });
    }

    async function createFaculty(form) {
      const data = currentFormData(form);
      await SchoolApi.request('/faculties', {
        method: 'POST',
        body: JSON.stringify({ name: data.name, description: data.description, icon: data.icon, order: Number(data.order || 0) })
      });
      SchoolApp.toast('Faculty created');
      form.reset();
      await loadCatalogue();
    }

    async function createDepartment(form) {
      const data = currentFormData(form);
      const courses = data.courseName ? [{ name: data.courseName, code: data.courseCode, type: data.courseType }] : [];
      await SchoolApi.request('/departments', {
        method: 'POST',
        body: JSON.stringify({ name: data.name, faculty: data.faculty, description: data.description, courses })
      });
      SchoolApp.toast('Department created');
      form.reset();
      await loadCatalogue();
    }

    async function createLegacyCourse(form) {
      const data = currentFormData(form);
      const days = new FormData(form).getAll('days');
      await SchoolApi.request('/admin/add-course', {
        method: 'POST',
        body: JSON.stringify({
          courseId: data.courseId,
          name: data.name,
          description: data.description,
          instructor: data.instructor,
          instructorModel: 'Staff',
          maxStudents: Number(data.maxStudents),
          duration: data.duration,
          startTime: data.startTime,
          endTime: data.endTime,
          days
        })
      });
      SchoolApp.toast('Course created');
      form.reset();
      await loadCatalogue();
    }

    async function handleCatalogueEdit(form, entity) {
      const data = currentFormData(form);
      const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
      const id = encodeURIComponent(context.id);
      if (entity === 'faculty') {
        data.order = Number(data.order || 0);
        await SchoolApi.request(`/faculties/${id}`, { method: 'PUT', body: JSON.stringify(data) });
      } else if (entity === 'department') {
        data.isActive = form.elements.isActive.checked;
        await SchoolApi.request(`/departments/${id}`, { method: 'PUT', body: JSON.stringify(data) });
      } else {
        data.maxStudents = Number(data.maxStudents);
        data.days = String(data.days).split(',').map(day => day.trim().toUpperCase()).filter(Boolean);
        data.instructorModel = 'Staff';
        await SchoolApi.request(`/admin/edit-course/${id}`, { method: 'PUT', body: JSON.stringify(data) });
      }
      SchoolApp.toast(`${entity[0].toUpperCase()}${entity.slice(1)} updated`);
      document.querySelector('.modal-backdrop')?.remove();
      await loadCatalogue();
    }

    async function updatePerson(form, kind, id) {
      const data = currentFormData(form);
      if (kind === 'student') {
        data.age = Number(data.age);
        await SchoolApi.request(`/admin/edit-student/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) });
      } else if (kind === 'staff') {
        await SchoolApi.request(`/admin/edit-staff/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) });
      } else {
        data.age = Number(data.age);
        await SchoolApi.request(`/staff/students/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) });
      }
      SchoolApp.toast('Record updated');
      document.querySelector('.modal-backdrop')?.remove();
      await loadPeople(kind === 'student' ? 'students' : kind === 'staff' ? 'staff' : undefined);
      if (kind === 'staff-student') await loadStaffPeople();
    }

    async function render(route) {
      switch (route) {
        case 'setup': await renderSetup(); return window.EdvoraExtras.setup();
        case 'people': return renderPeople();
        case 'catalogue': await renderCatalogue(); return window.EdvoraExtras.catalogue();
        case 'academics': return renderAcademics();
        case 'lms': return renderLms();
        case 'announcements': return renderAnnouncements();
        case 'exams': return renderExams();
        case 'payments': return renderPayments();
        case 'requests': return renderRequests();
        case 'settings': return renderSettings();
        case 'reports': return renderReports();
        case 'profile': return renderProfile();
        case 'contact': return renderContact();
        case 'visit': return renderVisit();
        case 'support': return isSignedIn(['student', 'admin', 'staff', 'teacher', 'administrator']) && window.EdvoraDesk.support(page);
        case 'results': return isSignedIn(['student', 'admin', 'registrar', 'exam_officer']) && window.EdvoraDesk.results(page);
        case 'approvals': return isSignedIn(['admin']) && window.EdvoraDesk.approvals(page);
        case 'teaching': return isSignedIn(['lecturer', 'teacher', 'staff']) && window.EdvoraDesk.teaching(page);
        case 'finance-overview': return isSignedIn(['finance', 'admin']) && window.EdvoraDesk.finance(page);
        case 'register': return renderPublicStudentRegistration();
        case 'files': return renderFiles();
        case 'library': return renderLibrary();
        default: return SchoolApp.navigate('home');
      }
    }

    document.addEventListener('click', async event => {
      if (event.target.closest('[data-close-workspace-modal]')) {
        event.target.closest('.modal-backdrop')?.remove();
        return;
      }
      if (event.target.closest('[data-refresh-school-subjects]')) {
        await loadSchoolSubjects();
        return;
      }
      const action = event.target.closest('[data-seed]');
      if (action) {
        const endpoints = {
          all: '/seed/all',
          faculties: '/seed/faculties',
          departments: '/seed/departments',
          'faculty-route': '/faculties/seed',
          'department-route': '/departments/seed'
        };
        const labels = {
          all: 'default faculties and departments',
          faculties: 'default faculties',
          departments: 'default departments',
          'faculty-route': 'faculty seed data',
          'department-route': 'department seed data'
        };
        if (!confirmAction(`Add ${labels[action.dataset.seed]} to this school? Existing records are not removed.`)) return;
        const result = document.getElementById('seed-result');
        try {
          const data = await SchoolApi.request(endpoints[action.dataset.seed], { method: 'POST', body: '{}' });
          result.innerHTML = `<div class="status active">${h(data.message || 'Seed data added')}</div>`;
          await loadCatalogue();
        } catch (error) {
          result.innerHTML = alertBox(error.message, true);
        }
        return;
      }
      if (event.target.closest('[data-refresh-catalogue]')) return loadCatalogue();
      if (event.target.closest('[data-refresh-academics]')) return loadAcademics();
      if (event.target.closest('[data-refresh-lms]')) return loadLms();
      const viewAssignment = event.target.closest('[data-view-assignment]');
      if (viewAssignment) {
        const assignment = state.assignments.find(item => String(item._id) === String(viewAssignment.dataset.viewAssignment));
        if (!assignment) return SchoolApp.toast('Assignment is no longer loaded. Refresh and try again.', 'error');
        const canSubmit = role() === 'student' && assignment.status === 'published';
        const details = `<input type="hidden" name="assignment" value="${h(assignment._id)}"><div class="assignment-detail"><p><strong>Course:</strong> ${h(assignment.offering?.course?.name || 'Course not specified')}</p><p><strong>Due:</strong> ${h(new Date(assignment.dueAt).toLocaleString('en-GB'))}</p><p><strong>Maximum score:</strong> ${h(assignment.maxScore)}</p><h4>Instructions</h4><div class="assignment-instructions">${h(assignment.instructions)}</div></div>${canSubmit ? `<div class="field full"><label for="assignment-text">Your response (optional if attaching a file)</label><textarea id="assignment-text" name="text"></textarea></div><div class="field full"><label for="assignment-file">Attachment (optional)</label><input id="assignment-file" name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.docx,.pptx,.xlsx"></div>` : ''}`;
        openFormModal('Assignment details', 'assignment-submit-form', details, {}, canSubmit ? 'Submit assignment' : null);
        return;
      }
      if (event.target.closest('[data-refresh-exams]')) return loadExams();
      if (event.target.closest('[data-refresh-invoices]')) return loadInvoices();
      if (event.target.closest('[data-refresh-requests]')) return loadRequests();
      if (event.target.closest('[data-refresh-reports]')) return loadReports();
      if (event.target.closest('[data-refresh-library]')) return renderLibrary();
      const peopleRefresh = event.target.closest('[data-refresh-people]');
      if (peopleRefresh) return loadPeople(peopleRefresh.dataset.refreshPeople);
      if (event.target.closest('[data-refresh-staff-people]')) return loadStaffPeople();

      const editEntity = event.target.closest('[data-edit-catalogue]');
      if (editEntity) return editCatalogue(editEntity.dataset.editCatalogue, editEntity.dataset.id);
      const editCurriculumCourse = event.target.closest('[data-edit-curriculum-course]');
      if (editCurriculumCourse) {
        const course = state.curriculumCourses.find(item => String(item._id) === String(editCurriculumCourse.dataset.editCurriculumCourse));
        if (!course) return SchoolApp.toast('Course is no longer loaded. Refresh and try again.', 'error');
        openFormModal('Edit curriculum course', 'curriculum-course-edit-form', `<div class="form-grid">${curriculumCourseFields(course)}</div>`, { id: course._id });
        const form = document.getElementById('curriculum-course-edit-form');
        form.elements.level.value = course.level;
        form.elements.semester.value = course.semester;
        form.elements.classification.value = course.classification;
        form.elements.curriculumStatus.value = course.curriculumStatus;
        return;
      }
      const deactivateCurriculumCourse = event.target.closest('[data-deactivate-curriculum-course]');
      if (deactivateCurriculumCourse) {
        if (!confirmAction('Deactivate this curriculum course? It will no longer appear to students.')) return;
        try {
          await SchoolApi.request(`/academics/courses/${encodeURIComponent(deactivateCurriculumCourse.dataset.deactivateCurriculumCourse)}/deactivate`, { method: 'PATCH' });
          SchoolApp.toast('Curriculum course deactivated');
          await loadCatalogue();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const addCourse = event.target.closest('[data-add-department-course]');
      if (addCourse) return addDepartmentCourse(addCourse.dataset.addDepartmentCourse);
      const deleteEntity = event.target.closest('[data-delete-catalogue]');
      if (deleteEntity) {
        const entity = deleteEntity.dataset.deleteCatalogue;
        if (!confirmAction(`Delete this ${entity}? This action cannot be undone.`)) return;
        const id = encodeURIComponent(deleteEntity.dataset.id);
        const endpoint = entity === 'faculty' ? `/faculties/${id}` : entity === 'department' ? `/departments/${id}` : `/admin/delete-course/${id}`;
        try {
          await SchoolApi.request(endpoint, { method: 'DELETE' });
          SchoolApp.toast(`${entity[0].toUpperCase()}${entity.slice(1)} deleted`);
          await loadCatalogue();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const editPerson = event.target.closest('[data-edit-person]');
      if (editPerson) {
        const kind = editPerson.dataset.editPerson;
        const person = (kind === 'student' ? state.students : kind === 'staff' ? state.staff : state.students)
          .find(item => String(item._id) === String(editPerson.dataset.id));
        if (!person) return SchoolApp.toast('Record is no longer loaded. Refresh and try again.', 'error');
        const id = editPerson.dataset.id;
        let formId;
        let body;
        if (kind === 'student') {
          formId = 'student-edit-form';
          body = `<div class="form-grid">${field('First name', 'Firstname', { value: person.Firstname, required: true })}${field('Last name', 'Lastname', { value: person.Lastname, required: true })}${field('Email', 'email', { type: 'email', value: person.email, required: true })}${field('Age', 'age', { type: 'number', min: 1, value: person.age, required: true })}${field('Phone', 'phone', { value: person.phone, required: true })}</div>`;
        } else if (kind === 'staff') {
          formId = 'staff-edit-form';
          body = `<div class="form-grid">${field('First name', 'firstName', { value: person.firstName, required: true })}${field('Last name', 'lastName', { value: person.lastName, required: true })}${field('Email', 'email', { type: 'email', value: person.email, required: true })}${field('Phone', 'phone', { value: person.phone, required: true })}${selectField('Role', 'role', ['teacher','administrator','staff','lecturer','finance','librarian','registrar','exam_officer'].map(value => ({ value, label: value })), true)}${field('Department', 'department', { value: person.department, required: true })}</div>`;
        } else {
          formId = 'staff-student-edit-form';
          body = `<div class="form-grid">${field('Student phone', 'phone', { value: person.phone, required: true })}${field('Student age', 'age', { type: 'number', min: 1, value: person.age, required: true })}</div>`;
        }
        openFormModal('Edit account', formId, body, { kind, id });
        const form = document.getElementById(formId);
        if (kind === 'staff') form.elements.role.value = person.role;
        return;
      }
      const deletePerson = event.target.closest('[data-delete-person]');
      if (deletePerson) {
        const kind = deletePerson.dataset.deletePerson;
        if (!confirmAction(`Delete this ${kind} account? This action cannot be undone.`)) return;
        const id = encodeURIComponent(deletePerson.dataset.id);
        try {
          await SchoolApi.request(kind === 'student' ? `/admin/delete-student/${id}` : `/admin/delete-staff/${id}`, { method: 'DELETE' });
          SchoolApp.toast(`${kind[0].toUpperCase()}${kind.slice(1)} deleted`);
          await loadPeople(kind === 'student' ? 'students' : 'staff');
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const approve = event.target.closest('[data-approve-registration]');
      if (approve) {
        try {
          await SchoolApi.request(`/academics/registrations/${encodeURIComponent(approve.dataset.approveRegistration)}/approve`, { method: 'PATCH' });
          SchoolApp.toast('Course registration approved');
          await loadAcademics();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const registerOffering = event.target.closest('[data-register-academic-offering]');
      if (registerOffering) {
        try {
          await SchoolApi.request('/academics/registrations', {
            method: 'POST',
            body: JSON.stringify({ offering: registerOffering.dataset.registerAcademicOffering })
          });
          SchoolApp.toast('Course registration requested');
          await loadAcademics();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const grade = event.target.closest('[data-grade-submission]');
      if (grade) {
        openFormModal('Grade assignment submission', 'grade-submission-form', `<div class="form-grid">${field('Score (max. ' + grade.dataset.maxScore + ')', 'score', { type: 'number', min: 0, max: Number(grade.dataset.maxScore), required: true })}${field('Feedback', 'feedback', { textarea: true, full: true })}</div>`, { id: grade.dataset.gradeSubmission });
        return;
      }
      const downloadAsset = event.target.closest('[data-download-asset]');
      if (downloadAsset) {
        try {
          const data = await SchoolApi.request(`/files/${encodeURIComponent(downloadAsset.dataset.downloadAsset)}/download`);
          window.open(data.downloadUrl, '_blank', 'noopener');
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const downloadLibraryResource = event.target.closest('[data-download-library-resource]');
      if (downloadLibraryResource) {
        try {
          const data = await SchoolApi.request(`/files/${encodeURIComponent(downloadLibraryResource.dataset.downloadLibraryResource)}/download`);
          location.assign(data.downloadUrl);
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const deleteAsset = event.target.closest('[data-delete-asset]');
      if (deleteAsset) {
        if (!confirmAction('Delete this uploaded file from object storage?')) return;
        try {
          await SchoolApi.request(`/files/${encodeURIComponent(deleteAsset.dataset.deleteAsset)}`, { method: 'DELETE' });
          state.assets = state.assets.filter(asset => String(asset.assetId) !== String(deleteAsset.dataset.deleteAsset));
          SchoolApp.toast('File deleted');
          renderAssetList();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const viewVisit = event.target.closest('[data-view-visit]');
      if (viewVisit) {
        try {
          const data = await SchoolApi.request(`/visits/${encodeURIComponent(viewVisit.dataset.viewVisit)}`);
          const item = data.data;
          openFormModal('Visit request details', 'visit-details', `<div class="panel-body"><p><strong>${h(item.firstName)} ${h(item.lastName)}</strong> · ${h(item.email)} · ${h(item.phone)}</p><p>${h(item.visitDate ? new Date(item.visitDate).toLocaleDateString() : '-')} · ${h(item.visitTime)} · ${h(item.visitType)}</p><p>Group size: ${h(item.groupSize)} · Status: ${h(item.status)}</p><p>Interests: ${h((item.interests || []).join(', ') || 'None selected')}</p><p>${h(item.message || 'No message')}</p><p>Administrative notes: ${h(item.adminNotes || 'None')}</p></div>`, {}, null);
          document.querySelector('#visit-details .modal-footer')?.remove();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const pay = event.target.closest('[data-initialize-invoice]');
      if (pay) {
        const payerEmail = role() === 'student'
          ? '<p class="muted">Checkout will use the email address on your student account.</p>'
          : field('Payer email', 'email', { type: 'email', value: localStorage.getItem('userEmail') || '', required: true });
        openFormModal('Choose payment provider', 'invoice-payment-form', `<div class="form-grid">${selectField('Provider', 'provider', [{ value: 'paystack', label: 'Paystack' }, { value: 'flutterwave', label: 'Flutterwave' }], true)}${payerEmail}</div>`, { invoiceId: pay.dataset.initializeInvoice }, 'Continue to payment');
        return;
      }
      const seed = event.target.closest('[data-seed-curriculum]');
      if (seed) {
        if (!window.confirm('Add generic sample course templates for all departments and levels, and open them for registration? These are not accredited courses; existing courses are not changed.')) return;
        seed.disabled = true;
        try {
          const d = await SchoolApi.request('/academics/seed-curriculum', { method: 'POST', body: '{}' });
          SchoolApp.toast(`${d.coursesCreated} sample courses and ${d.offeringsCreated} offerings added for ${d.session}`);
          await renderAcademics();
        } catch (error) { SchoolApp.toast(error.message, 'error'); seed.disabled = false; }
        return;
      }
      const tenantSubscription = event.target.closest('[data-tenant-subscription]');
      if (tenantSubscription) return openPlatformSubscription(tenantSubscription.dataset.tenantSubscription);
      const tenantMembers = event.target.closest('[data-tenant-memberships]');
      if (tenantMembers) return openPlatformMemberships(tenantMembers.dataset.tenantMemberships);
      const appDetails = event.target.closest('[data-application-details]');
      if (appDetails) {
        try {
          const data = await SchoolApi.request(`/admin/applications/${encodeURIComponent(appDetails.dataset.applicationDetails)}`);
          const item = data.application;
          openFormModal('Application details', 'application-details', `<div class="panel-body"><p><strong>${h(item.firstName)} ${h(item.lastName)}</strong> · ${h(item.email)}</p><p>${h(item.phone)} · ${h(item.highSchool || '')}</p><p>Faculty: ${h(item.facultyName || item.facultyId?.name || '-')}</p><p>Department: ${h(item.departmentName || item.departmentId?.name || '-')}</p><p>Course: ${h(item.course)}</p><p>Status: ${h(item.status)} ${item.remarks ? `· ${h(item.remarks)}` : ''}</p><p>Essay: ${h(item.essay || 'No statement provided')}</p>${admissionExtras(item)}</div>`, {}, null);
          document.querySelector('#application-details .modal-footer')?.remove();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const applicationDocument = event.target.closest('[data-application-document]');
      if (applicationDocument) {
        try {
          const data = await SchoolApi.request(`/admin/applications/${applicationDocument.dataset.applicationDocument}`);
          window.location.assign(data.downloadUrl);
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      const deleteVisit = event.target.closest('[data-delete-visit]');
      if (deleteVisit) {
        if (!confirmAction('Delete this campus visit request?')) return;
        try {
          await SchoolApi.request(`/visits/${encodeURIComponent(deleteVisit.dataset.deleteVisit)}`, { method: 'DELETE' });
          SchoolApp.toast('Visit request deleted');
          await loadRequests();
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
        }
        return;
      }
      if (event.target.closest('[data-refresh-platform-tenant]')) {
        await SchoolApp.refreshPlatform();
      }
    });

    document.addEventListener('change', async event => {
      if (event.target.matches('#programme-form [name="faculty"]')) {
        const facultyId = event.target.value;
        const departmentSelect = document.querySelector('#programme-form [name="department"]');
        const departments = state.departments.filter(item => String(item.faculty?._id || item.faculty) === String(facultyId));
        if (departmentSelect) {
          departmentSelect.innerHTML = `<option value="">Choose department</option>${optionRows(departments, '_id', 'name').map(item => `<option value="${h(item.value)}">${h(item.label)}</option>`).join('')}`;
        }
      }
      const visitStatus = event.target.closest('[data-visit-status]');
      if (visitStatus) {
        try {
          await SchoolApi.request(`/visits/${encodeURIComponent(visitStatus.dataset.visitStatus)}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status: visitStatus.value })
          });
          SchoolApp.toast('Visit status updated');
        } catch (error) {
          SchoolApp.toast(error.message, 'error');
          await loadRequests();
        }
      }
    });

    document.addEventListener('submit', async event => {
      const form = event.target;
      const id = form.id;
      const known = [
        'contact-form','visit-form','support-form','student-profile-form','staff-password-form','generic-file-form',
        'application-email-lookup',
        'school-settings-form','faculty-create-form','department-create-form','course-create-form','curriculum-course-form','curriculum-course-edit-form','curriculum-seed-form','subject-seed-form',
        'academic-session-form','semester-form','programme-form','academic-offering-form',
        'assignment-create-form','attendance-form','material-form','exam-create-form',
        'invoice-create-form','faculty-edit-form','department-edit-form','course-edit-form','department-course-form',
        'student-edit-form','staff-edit-form','staff-student-edit-form','grade-submission-form',
        'invoice-payment-form','tenant-subscription-form','school-deletion-otp-form',
        'school-deletion-verify-form','school-deletion-submit-form'
      ];
      if (!known.includes(id) && id !== 'assignment-submit-form') return;
      event.preventDefault();
      if (id === 'assignment-submit-form') event.stopImmediatePropagation();
      try {
        const data = currentFormData(form);
        if (id === 'application-email-lookup') {
          const result = await SchoolApi.request(`/applications/email/${encodeURIComponent(data.email)}`);
          const application = result.application;
          document.getElementById('application-lookup-result').innerHTML = `<div class="panel-body"><strong>${h(`${application.firstName || ''} ${application.lastName || ''}`.trim())}</strong> · ${h(application.email)} · ${status(application.status)}<p>Application ID: ${h(application._id)}</p></div>`;
        } else if (id === 'contact-form') {
          await SchoolApi.request('/contact', { method: 'POST', auth: false, body: JSON.stringify(data) });
          SchoolApp.toast('Message sent to the school');
          form.reset();
        } else if (id === 'visit-form') {
          data.groupSize = Number(data.groupSize || 1);
          data.interests = new FormData(form).getAll('interests');
          await SchoolApi.request('/visits', { method: 'POST', auth: false, body: JSON.stringify(data) });
          SchoolApp.toast('Visit request submitted');
          form.reset();
        } else if (id === 'support-form') {
          await SchoolApi.request('/support/request', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Support request submitted');
          await window.EdvoraDesk.support(page);
        } else if (id === 'student-profile-form') {
          data.age = Number(data.age);
          await SchoolApi.request('/students/profile', { method: 'PUT', body: JSON.stringify(data) });
          SchoolApp.toast('Profile updated');
        } else if (id === 'staff-password-form') {
          if (data.newPassword !== data.confirmPassword) throw new Error('Passwords do not match');
          await SchoolApi.request('/staff/change-password', { method: 'POST', body: JSON.stringify({ currentPassword: data.currentPassword, newPassword: data.newPassword }) });
          SchoolApp.toast('Password changed');
          form.reset();
          SchoolApp.navigate('staff');
        } else if (id === 'generic-file-form') {
          const file = form.elements.file.files[0];
          if (!file) throw new Error('Choose a file to upload');
          if (file.size > 25 * 1024 * 1024) throw new Error('File size must not exceed 25 MB');
          const asset = await uploadFile(file, data.purpose);
          state.assets.unshift({ ...asset, originalName: file.name, purpose: data.purpose });
          SchoolApp.toast('File uploaded');
          form.reset();
          renderAssetList();
        } else if (id === 'school-settings-form') {
          const original = JSON.parse(document.getElementById('settings-panel').dataset.settings || '{}');
          const checkbox = name => form.elements[name].checked;
          await SchoolApi.request('/admin/settings', {
            method: 'PUT',
            body: JSON.stringify({
              schoolName: data.schoolName,
              schoolEmail: data.schoolEmail,
              schoolPhone: data.schoolPhone,
              address: {
                ...(original.address || {}),
                street: data.street,
                city: data.city,
                state: data.state,
                zipCode: data.zipCode,
                country: data.country
              },
              systemPreferences: {
                ...(original.systemPreferences || {}),
                allowStudentRegistration: checkbox('allowStudentRegistration'),
                requireEmailVerification: checkbox('requireEmailVerification'),
                maxStudentsPerCourse: Number(data.maxStudentsPerCourse),
                sessionTimeout: Number(data.sessionTimeout)
              },
              notificationSettings: {
                ...(original.notificationSettings || {}),
                emailNotifications: checkbox('emailNotifications'),
                smsNotifications: checkbox('smsNotifications')
              }
            })
          });
          SchoolApp.toast('School settings saved');
          await renderSettings();
        } else if (id === 'faculty-create-form') {
          await createFaculty(form);
        } else if (id === 'department-create-form') {
          if (data.courseName && !data.courseType) throw new Error('Choose a course type for the department course');
          await createDepartment(form);
        } else if (id === 'course-create-form') {
          await createLegacyCourse(form);
        } else if (id === 'curriculum-course-form' || id === 'curriculum-course-edit-form') {
          data.creditUnits = Number(data.creditUnits);
          data.semester = Number(data.semester);
          data.prerequisites = String(data.prerequisites || '').split(/[,\n;]/).map(code => code.trim()).filter(Boolean);
          const context = JSON.parse(form.closest('.modal-backdrop')?.dataset.context || '{}');
          const endpoint = id === 'curriculum-course-form'
            ? '/academics/courses'
            : `/academics/courses/${encodeURIComponent(context.id)}`;
          await SchoolApi.request(endpoint, {
            method: id === 'curriculum-course-form' ? 'POST' : 'PUT',
            body: JSON.stringify(data)
          });
          SchoolApp.toast(id === 'curriculum-course-form' ? 'Curriculum course added' : 'Curriculum course updated');
          form.closest('.modal-backdrop')?.remove();
          if (id === 'curriculum-course-form') form.reset();
          await loadCatalogue();
        } else if (id === 'curriculum-seed-form') {
          let curriculum;
          try {
            curriculum = JSON.parse(data.coursesJson);
          } catch (_) {
            throw new Error('Curriculum JSON must be valid JSON');
          }
          const courses = Array.isArray(curriculum) ? curriculum : curriculum?.courses;
          if (!Array.isArray(courses) || !courses.length) throw new Error('Provide a non-empty array of course objects');
          const result = await SchoolApi.request('/seed/courses', {
            method: 'POST',
            body: JSON.stringify({ courses })
          });
          SchoolApp.toast(`${result.message} Created: ${result.created}; skipped: ${result.skipped}.`);
          form.reset();
          await loadCatalogue();
        } else if (id === 'academic-session-form') {
          await SchoolApi.request('/academics/sessions', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Academic session created');
          form.reset();
          await loadAcademics();
        } else if (id === 'semester-form') {
          await SchoolApi.request('/academics/semesters', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Semester created');
          form.reset();
          await loadAcademics();
        } else if (id === 'programme-form') {
          data.durationSemesters = Number(data.durationSemesters);
          await SchoolApi.request('/academics/programmes', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Programme created');
          form.reset();
          await loadAcademics();
        } else if (id === 'academic-offering-form') {
          data.capacity = Number(data.capacity);
          await SchoolApi.request('/academics/offerings', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Course offering created');
          form.reset();
          await loadAcademics();
        } else if (id === 'subject-seed-form') {
          const seeded = await SchoolApi.request('/academics/seed-subjects', {
            method: 'POST',
            body: JSON.stringify({ level: data.level })
          });
          SchoolApp.toast(`${seeded.created} subjects added for ${seeded.level}; ${seeded.framework}`);
          await loadSchoolSubjects();
        } else if (id === 'assignment-create-form') {
          data.maxScore = Number(data.maxScore);
          if (data.dueAt) data.dueAt = new Date(data.dueAt).toISOString();
          await SchoolApi.request('/lms/assignments', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Assignment created');
          form.reset();
          await loadLms();
        } else if (id === 'attendance-form') {
          await SchoolApi.request('/lms/attendance', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Attendance recorded');
          form.reset();
          await loadLms();
        } else if (id === 'material-form') {
          const file = form.elements.file.files[0];
          if (!file) throw new Error('Choose a file to upload');
          if (file.size > 25 * 1024 * 1024) throw new Error('File size must not exceed 25 MB');
          const asset = await uploadFile(file, 'course-material');
          state.assets.unshift({ ...asset, originalName: file.name, purpose: 'course-material' });
          await SchoolApi.request('/lms/materials', {
            method: 'POST',
            body: JSON.stringify({
              offering: data.offering,
              title: data.title,
              description: data.description,
              fileKey: asset.key,
              mimeType: mimeTypeOf(file),
              sizeBytes: file.size,
              visibility: data.visibility
            })
          });
          SchoolApp.toast('Course material uploaded');
          form.reset();
          await loadLms();
        } else if (id === 'exam-create-form') {
          data.durationMinutes = Number(data.durationMinutes);
          data.maxScore = Number(data.maxScore);
          // The browser knows the local time zone; the server does not
          data.startsAt = new Date(data.startsAt).toISOString();
          data.endsAt = new Date(data.endsAt).toISOString();
          await SchoolApi.request('/exams', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Examination created');
          form.reset();
          await loadExams();
        } else if (id === 'invoice-create-form') {
          data.amountMinor = Number(data.amountMinor);
          if (!data.dueAt) delete data.dueAt;
          if (!data.student) delete data.student;
          data.amountMinor = Math.round(Number(data.amount) * 100);
          delete data.amount;
          await SchoolApi.request('/payments/invoices', { method: 'POST', body: JSON.stringify(data) });
          SchoolApp.toast('Invoice issued');
          form.reset();
          await loadInvoices();
        } else if (id === 'faculty-edit-form') {
          await handleCatalogueEdit(form, 'faculty');
        } else if (id === 'department-edit-form') {
          await handleCatalogueEdit(form, 'department');
        } else if (id === 'course-edit-form') {
          await handleCatalogueEdit(form, 'course');
        } else if (id === 'department-course-form') {
          const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
          const department = state.departments.find(item => String(item._id) === String(context.id));
          const courses = (department?.courses || []).concat([{ name: data.name, code: data.code, type: data.type }]);
          await SchoolApi.request(`/departments/${encodeURIComponent(context.id)}`, { method: 'PUT', body: JSON.stringify({ courses }) });
          SchoolApp.toast('Department course added');
          form.closest('.modal-backdrop')?.remove();
          await loadCatalogue();
        } else if (id === 'student-edit-form') {
          const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
          await updatePerson(form, 'student', context.id);
        } else if (id === 'staff-edit-form') {
          const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
          await updatePerson(form, 'staff', context.id);
        } else if (id === 'staff-student-edit-form') {
          const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
          await updatePerson(form, 'staff-student', context.id);
        } else if (id === 'grade-submission-form') {
          const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
          data.score = Number(data.score);
          await SchoolApi.request(`/lms/submissions/${encodeURIComponent(context.id)}/grade`, { method: 'PATCH', body: JSON.stringify(data) });
          SchoolApp.toast('Submission graded');
          form.closest('.modal-backdrop')?.remove();
          await loadLms();
        } else if (id === 'invoice-payment-form') {
          const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
          const paymentRequest = {
            invoiceId: context.invoiceId,
            provider: data.provider,
            callbackUrl: `${location.origin}${location.pathname}?school=${encodeURIComponent(SchoolApi.getTenantSlug() || '')}#/${role() === 'student' ? 'student' : 'payments'}`
          };
          if (data.email) paymentRequest.email = data.email;
          const payment = await SchoolApi.request('/payments/initialize', {
            method: 'POST',
            body: JSON.stringify(paymentRequest)
          });
          if (!payment.checkoutUrl) throw new Error('Payment provider did not return a checkout URL');
          location.assign(payment.checkoutUrl);
        } else if (id === 'tenant-subscription-form') {
          const context = JSON.parse(form.closest('.modal-backdrop').dataset.context || '{}');
          const payload = { plan: data.plan, status: data.status };
          if (data.trialEndsAt) payload.trialEndsAt = new Date(data.trialEndsAt).toISOString();
          if (data.currentPeriodEndsAt) payload.currentPeriodEndsAt = new Date(data.currentPeriodEndsAt).toISOString();
          await SchoolApi.request(`/tenants/platform/${encodeURIComponent(context.tenantId)}/subscription`, { method: 'PATCH', body: JSON.stringify(payload) });
          SchoolApp.toast('Subscription updated');
          form.closest('.modal-backdrop')?.remove();
          await SchoolApp.refreshPlatform();
        } else if (id === 'school-deletion-otp-form') {
          await SchoolApi.request('/school-deletion/request/otp', {
            method: 'POST',
            body: JSON.stringify({ password: data.password })
          });
          openFormModal('Verify school email', 'school-deletion-verify-form', `<div class="form-grid">${field('Six-digit code sent to the registered school email', 'code', { inputmode: 'numeric', pattern: '[0-9]{6}', minlength: 6, maxlength: 6, required: true })}</div>`, {}, 'Verify code');
          form.reset();
          SchoolApp.toast('Verification code sent');
        } else if (id === 'school-deletion-verify-form') {
          const verified = await SchoolApi.request('/school-deletion/request/verify', {
            method: 'POST',
            body: JSON.stringify({ code: data.code })
          });
          const registeredName = document.querySelector('#school-deletion-otp-form')?.dataset.schoolName || '';
          openFormModal('Submit school deletion request', 'school-deletion-submit-form',
            `<input type="hidden" name="challengeToken" value="${h(verified.challengeToken)}"><div class="form-grid">${field('Exact registered school name', 'schoolName', { value: registeredName, required: true })}${field('School registration number', 'registrationNumber', { required: true })}${field('Reason for deletion (30–2000 characters)', 'reason', { textarea: true, minlength: 30, maxlength: 2000, full: true, required: true })}</div><p class="muted">This request will be sent to the platform administrator for review. The school is not deleted until it is approved.</p>`, {}, 'Send for approval');
        } else if (id === 'school-deletion-submit-form') {
          const result = await SchoolApi.request('/school-deletion/request', {
            method: 'POST',
            body: JSON.stringify(data)
          });
          form.closest('.modal-backdrop')?.remove();
          SchoolApp.toast(result.emailSent === false ? 'Request submitted, but the platform notification email could not be sent.' : 'Deletion request submitted for platform approval.', result.emailSent === false ? 'error' : 'success');
          await renderSettings();
        } else if (id === 'assignment-submit-form') {
          const file = form.elements.file?.files?.[0];
          const text = data.text;
          if (!text && !file) throw new Error('Enter submission text or choose a file');
          const asset = file ? await uploadFile(file, 'assignment-submission') : null;
          if (asset) state.assets.unshift({ ...asset, originalName: file.name, purpose: 'assignment-submission' });
          await SchoolApi.request('/lms/submissions', {
            method: 'POST',
            body: JSON.stringify({ assignment: data.assignment, text, fileKey: asset?.key })
          });
          SchoolApp.toast('Assignment submitted');
          form.closest('.modal-backdrop')?.remove();
          await loadLms();
        }
      } catch (error) {
        SchoolApp.toast(error.message, 'error');
      }
    });

    window.SchoolWorkspaces = { render };
})();
