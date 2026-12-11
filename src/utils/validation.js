export class AppError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

const VALID_STATUSES = new Set(['todo', 'in_progress', 'review', 'done']);
const VALID_PRIORITIES = new Set(['low', 'medium', 'high', 'critical']);
const VALID_PROJECT_STATUSES = new Set(['active', 'completed', 'archived']);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegisterInput(body) {
  const errors = [];
  const fullName = String(body?.fullName || '').trim();
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');

  if (fullName.length < 2) errors.push('fullName must be at least 2 characters');
  if (!EMAIL_REGEX.test(email)) errors.push('email must be a valid email address');
  if (password.length < 6) errors.push('password must be at least 6 characters');

  if (errors.length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
  return { fullName, email, password };
}

export function validateProjectInput(body) {
  const errors = [];
  const name = String(body?.name || '').trim();
  const description = String(body?.description || '').trim();
  const courseCode = String(body?.courseCode || 'CP353004').trim().toUpperCase();
  const status = String(body?.status || 'active').trim();

  if (name.length < 2 || name.length > 100) errors.push('name must be 2-100 characters');
  if (!VALID_PROJECT_STATUSES.has(status)) errors.push('invalid project status');

  if (errors.length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
  return { name, description, courseCode, status };
}

export function validateTaskInput(body, partial = false) {
  const errors = [];
  const result = {};

  if (!partial || body?.title !== undefined) {
    const title = String(body?.title || '').trim();
    if (title.length < 2 || title.length > 140) errors.push('title must be 2-140 characters');
    result.title = title;
  }

  if (body?.description !== undefined) {
    result.description = String(body.description).trim();
  } else if (!partial) {
    result.description = '';
  }

  if (body?.status !== undefined) {
    const status = String(body.status).trim();
    if (!VALID_STATUSES.has(status)) errors.push('status must be todo, in_progress, review, or done');
    result.status = status;
  } else if (!partial) {
    result.status = 'todo';
  }

  if (body?.priority !== undefined) {
    const priority = String(body.priority).trim();
    if (!VALID_PRIORITIES.has(priority)) errors.push('priority must be low, medium, high, or critical');
    result.priority = priority;
  } else if (!partial) {
    result.priority = 'medium';
  }

  if (body?.storyPoints !== undefined) {
    const sp = Number(body.storyPoints);
    if (!Number.isInteger(sp) || sp < 1 || sp > 21) {
      errors.push('storyPoints must be an integer between 1 and 21');
    }
    result.storyPoints = sp;
  } else if (!partial) {
    result.storyPoints = 3;
  }

  if (body?.dueDate !== undefined) {
    result.dueDate = body.dueDate ? String(body.dueDate).trim() : null;
  } else if (!partial) {
    result.dueDate = null;
  }

  if (errors.length > 0) {
    throw new AppError(400, 'Validation failed', errors);
  }
  return result;
}
