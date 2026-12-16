const state = {
  token: localStorage.getItem('devtrack_token') || '',
  user: null,
  projects: [],
  activeProjectId: null,
  isRegisterMode: false,
};

const STATUS_FLOW = ['todo', 'in_progress', 'review', 'done'];

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  const res = await fetch(path, { ...options, headers });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

const el = (id) => document.getElementById(id);

function renderAuthMode() {
  el('authTitle').textContent = state.isRegisterMode ? 'Create DevTrack Account' : 'Sign in to DevTrack';
  el('authSubmitBtn').textContent = state.isRegisterMode ? 'Register' : 'Sign In';
  el('toggleAuthBtn').textContent = state.isRegisterMode
    ? 'Already have an account? Sign in'
    : 'Need an account? Register';
  el('nameGroup').classList.toggle('hidden', !state.isRegisterMode);
}

async function loadDashboard() {
  const [{ user }, { projects }, analytics] = await Promise.all([
    api('/api/auth/me'),
    api('/api/projects'),
    api('/api/analytics/summary'),
  ]);
  state.user = user;
  state.projects = projects;

  el('authSection').classList.add('hidden');
  el('dashboardSection').classList.remove('hidden');
  el('userControls').classList.remove('hidden');
  el('userBadge').textContent = `${user.full_name} (${user.email})`;

  el('statProjects').textContent = analytics.total_projects;
  el('statTasks').textContent = analytics.total_tasks;
  el('statPoints').textContent = `${analytics.completed_points} / ${analytics.total_points}`;
  el('statCompletion').textContent = `${analytics.completion_rate_pct}%`;

  const select = el('projectSelect');
  select.innerHTML = '';
  for (const p of projects) {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `[${p.course_code}] ${p.name}`;
    select.appendChild(opt);
  }
  if (projects.length > 0) {
    state.activeProjectId = state.activeProjectId || projects[0].id;
    select.value = state.activeProjectId;
    await loadTasks();
  } else {
    STATUS_FLOW.forEach((s) => (el(`col-${s}`).innerHTML = ''));
  }
}

async function loadTasks() {
  if (!state.activeProjectId) return;
  const params = new URLSearchParams();
  const q = el('filterQuery')?.value?.trim();
  const priority = el('filterPriority')?.value;
  if (q) params.set('q', q);
  if (priority) params.set('priority', priority);
  const qs = params.toString() ? `?${params.toString()}` : '';
  const { tasks } = await api(`/api/projects/${state.activeProjectId}/tasks${qs}`);
  STATUS_FLOW.forEach((s) => (el(`col-${s}`).innerHTML = ''));

  for (const task of tasks) {
    const card = document.createElement('div');
    card.className = 'task-card';
    const nextIdx = STATUS_FLOW.indexOf(task.status) + 1;
    const nextStatus = STATUS_FLOW[nextIdx];

    card.innerHTML = `
      <strong>${escapeHtml(task.title)}</strong>
      <div class="task-meta">
        <span class="pill pill-${task.priority}">${task.priority}</span>
        <span>${task.story_points} pts</span>
      </div>
      <div class="task-actions">
        ${nextStatus ? `<button class="btn btn-primary" data-move="${task.id}" data-next="${nextStatus}">Move → ${nextStatus.replace('_', ' ')}</button>` : ''}
        <button class="btn btn-outline" data-delete="${task.id}">Delete</button>
      </div>
    `;
    el(`col-${task.status}`)?.appendChild(card);
  }
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

el('toggleAuthBtn').addEventListener('click', () => {
  state.isRegisterMode = !state.isRegisterMode;
  renderAuthMode();
});

el('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  el('authError').classList.add('hidden');
  try {
    const endpoint = state.isRegisterMode ? '/api/auth/register' : '/api/auth/login';
    const payload = { email: el('email').value, password: el('password').value };
    if (state.isRegisterMode) payload.fullName = el('fullName').value;
    const { token } = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
    state.token = token;
    localStorage.setItem('devtrack_token', token);
    await loadDashboard();
  } catch (err) {
    el('authError').textContent = err.message;
    el('authError').classList.remove('hidden');
  }
});

el('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('devtrack_token');
  state.token = '';
  state.activeProjectId = null;
  el('dashboardSection').classList.add('hidden');
  el('userControls').classList.add('hidden');
  el('authSection').classList.remove('hidden');
});

el('projectSelect').addEventListener('change', async (e) => {
  state.activeProjectId = Number(e.target.value);
  await loadTasks();
});

el('filterQuery')?.addEventListener('input', () => loadTasks());
el('filterPriority')?.addEventListener('change', () => loadTasks());
el('clearFiltersBtn')?.addEventListener('click', () => {
  el('filterQuery').value = '';
  el('filterPriority').value = '';
  loadTasks();
});

el('newProjectForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const { project } = await api('/api/projects', {
    method: 'POST',
    body: JSON.stringify({ name: el('newProjectName').value, courseCode: el('newProjectCourse').value }),
  });
  el('newProjectName').value = '';
  state.activeProjectId = project.id;
  await loadDashboard();
});

el('newTaskForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!state.activeProjectId) return;
  await api(`/api/projects/${state.activeProjectId}/tasks`, {
    method: 'POST',
    body: JSON.stringify({
      title: el('taskTitle').value,
      priority: el('taskPriority').value,
      storyPoints: Number(el('taskPoints').value),
    }),
  });
  el('taskTitle').value = '';
  await loadDashboard();
});

document.addEventListener('click', async (e) => {
  const moveId = e.target.dataset?.move;
  if (moveId) {
    await api(`/api/tasks/${moveId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: e.target.dataset.next }),
    });
    await loadDashboard();
  }
  const delId = e.target.dataset?.delete;
  if (delId) {
    await api(`/api/tasks/${delId}`, { method: 'DELETE' });
    await loadDashboard();
  }
});

if (state.token) {
  loadDashboard().catch(() => {
    localStorage.removeItem('devtrack_token');
    state.token = '';
  });
}
