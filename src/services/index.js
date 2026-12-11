import { hashPassword, signJwt, verifyJwt, verifyPassword } from '../utils/security.js';
import {
  AppError,
  validateProjectInput,
  validateRegisterInput,
  validateTaskInput,
} from '../utils/validation.js';

export class AuthService {
  constructor(userRepo, { jwtSecret, jwtExpiresInSeconds }) {
    this.userRepo = userRepo;
    this.jwtSecret = jwtSecret;
    this.jwtExpiresInSeconds = jwtExpiresInSeconds;
  }

  register(input) {
    const { fullName, email, password } = validateRegisterInput(input);
    const existing = this.userRepo.findByEmail(email);
    if (existing) {
      throw new AppError(409, 'An account with this email already exists');
    }
    const passwordHash = hashPassword(password);
    const user = this.userRepo.create({ fullName, email, passwordHash });
    const token = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      this.jwtSecret,
      this.jwtExpiresInSeconds
    );
    return { user, token };
  }

  login(input) {
    const email = String(input?.email || '').trim().toLowerCase();
    const password = String(input?.password || '');
    const record = this.userRepo.findByEmail(email);
    if (!record || !verifyPassword(password, record.password_hash)) {
      throw new AppError(401, 'Invalid email or password');
    }
    const user = {
      id: record.id,
      full_name: record.full_name,
      email: record.email,
      role: record.role,
      created_at: record.created_at,
    };
    const token = signJwt(
      { sub: user.id, email: user.email, role: user.role },
      this.jwtSecret,
      this.jwtExpiresInSeconds
    );
    return { user, token };
  }

  authenticate(authHeader) {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'Authorization bearer token is required');
    }
    const token = authHeader.slice(7).trim();
    try {
      const payload = verifyJwt(token, this.jwtSecret);
      const user = this.userRepo.findById(payload.sub);
      if (!user) throw new AppError(401, 'User account not found');
      return user;
    } catch (err) {
      if (err instanceof AppError) throw err;
      throw new AppError(401, `Invalid token: ${err.message}`);
    }
  }
}

export class WorkspaceService {
  constructor(projectRepo, taskRepo) {
    this.projectRepo = projectRepo;
    this.taskRepo = taskRepo;
  }

  listProjects(userId) {
    return this.projectRepo.listByOwner(userId);
  }

  createProject(userId, input) {
    const validated = validateProjectInput(input);
    const project = this.projectRepo.create({ ownerId: userId, ...validated });
    this.taskRepo.logActivity(userId, 'project', project.id, 'created', { name: project.name });
    return project;
  }

  deleteProject(userId, projectId) {
    const project = this.projectRepo.findById(projectId);
    if (!project) throw new AppError(404, 'Project not found');
    if (project.owner_id !== userId) throw new AppError(403, 'Access denied to this project');
    this.projectRepo.delete(projectId);
    return { deleted: true, id: projectId };
  }

  listTasks(userId, projectId, filters) {
    const project = this.projectRepo.findById(projectId);
    if (!project) throw new AppError(404, 'Project not found');
    if (project.owner_id !== userId) throw new AppError(403, 'Access denied to this project');
    return this.taskRepo.listByProject(projectId, filters);
  }

  createTask(userId, projectId, input) {
    const project = this.projectRepo.findById(projectId);
    if (!project) throw new AppError(404, 'Project not found');
    if (project.owner_id !== userId) throw new AppError(403, 'Access denied to this project');
    const validated = validateTaskInput(input, false);
    const task = this.taskRepo.create({
      projectId,
      assigneeId: userId,
      ...validated,
    });
    this.taskRepo.logActivity(userId, 'task', task.id, 'created', { status: task.status });
    return task;
  }

  updateTask(userId, taskId, input) {
    const task = this.taskRepo.findById(taskId);
    if (!task) throw new AppError(404, 'Task not found');
    if (task.project_owner_id !== userId) throw new AppError(403, 'Access denied to this task');
    const validated = validateTaskInput(input, true);
    const updated = this.taskRepo.update(taskId, validated);
    this.taskRepo.logActivity(userId, 'task', taskId, 'updated', validated);
    return updated;
  }

  deleteTask(userId, taskId) {
    const task = this.taskRepo.findById(taskId);
    if (!task) throw new AppError(404, 'Task not found');
    if (task.project_owner_id !== userId) throw new AppError(403, 'Access denied to this task');
    this.taskRepo.delete(taskId);
    return { deleted: true, id: taskId };
  }

  addComment(userId, taskId, bodyText) {
    const task = this.taskRepo.findById(taskId);
    if (!task) throw new AppError(404, 'Task not found');
    if (task.project_owner_id !== userId) throw new AppError(403, 'Access denied to this task');
    const clean = String(bodyText || '').trim();
    if (clean.length < 1 || clean.length > 1000) {
      throw new AppError(400, 'Comment body must be 1-1000 characters');
    }
    return this.taskRepo.addComment(taskId, userId, clean);
  }

  listComments(userId, taskId) {
    const task = this.taskRepo.findById(taskId);
    if (!task) throw new AppError(404, 'Task not found');
    if (task.project_owner_id !== userId) throw new AppError(403, 'Access denied to this task');
    return this.taskRepo.listComments(taskId);
  }

  getAnalytics(userId) {
    return this.taskRepo.getAnalyticsSummary(userId);
  }
}
