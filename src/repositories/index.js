export class UserRepository {
  constructor(db) {
    this.db = db;
  }

  findByEmail(email) {
    return this.db.prepare('SELECT * FROM users WHERE email = ?').get(email) || null;
  }

  findById(id) {
    return (
      this.db
        .prepare('SELECT id, full_name, email, role, created_at FROM users WHERE id = ?')
        .get(id) || null
    );
  }

  create({ fullName, email, passwordHash, role = 'student' }) {
    const stmt = this.db.prepare(
      'INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)'
    );
    const info = stmt.run(fullName, email, passwordHash, role);
    return this.findById(Number(info.lastInsertRowid));
  }
}

export class ProjectRepository {
  constructor(db) {
    this.db = db;
  }

  listByOwner(ownerId) {
    return this.db
      .prepare(`
        SELECT p.*,
          COUNT(t.id) AS total_tasks,
          SUM(CASE WHEN t.status = 'done' THEN 1 ELSE 0 END) AS completed_tasks,
          COALESCE(SUM(t.story_points), 0) AS total_points,
          COALESCE(SUM(CASE WHEN t.status = 'done' THEN t.story_points ELSE 0 END), 0) AS completed_points
        FROM projects p
        LEFT JOIN tasks t ON t.project_id = p.id
        WHERE p.owner_id = ?
        GROUP BY p.id
        ORDER BY p.created_at DESC, p.id DESC
      `)
      .all(ownerId);
  }

  findById(id) {
    return this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) || null;
  }

  create({ ownerId, name, description, courseCode, status }) {
    const info = this.db
      .prepare(
        'INSERT INTO projects (owner_id, name, description, course_code, status) VALUES (?, ?, ?, ?, ?)'
      )
      .run(ownerId, name, description, courseCode, status);
    return this.findById(Number(info.lastInsertRowid));
  }

  delete(id) {
    const info = this.db.prepare('DELETE FROM projects WHERE id = ?').run(id);
    return info.changes > 0;
  }
}

export class TaskRepository {
  constructor(db) {
    this.db = db;
  }

  listByProject(projectId, filters = {}) {
    const clauses = ['t.project_id = ?'];
    const params = [projectId];

    if (filters.status) {
      clauses.push('t.status = ?');
      params.push(filters.status);
    }
    if (filters.priority) {
      clauses.push('t.priority = ?');
      params.push(filters.priority);
    }
    if (filters.search) {
      clauses.push('(LOWER(t.title) LIKE ? OR LOWER(t.description) LIKE ?)');
      const pattern = `%${filters.search.toLowerCase()}%`;
      params.push(pattern, pattern);
    }

    const sql = `
      SELECT t.*, u.full_name AS assignee_name,
        (SELECT COUNT(*) FROM task_comments c WHERE c.task_id = t.id) AS comment_count
      FROM tasks t
      LEFT JOIN users u ON u.id = t.assignee_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY
        CASE t.priority WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 ELSE 4 END,
        t.id DESC
    `;
    return this.db.prepare(sql).all(...params);
  }

  findById(id) {
    return (
      this.db
        .prepare(`
          SELECT t.*, p.owner_id AS project_owner_id
          FROM tasks t
          JOIN projects p ON p.id = t.project_id
          WHERE t.id = ?
        `)
        .get(id) || null
    );
  }

  create({ projectId, assigneeId, title, description, status, priority, storyPoints, dueDate }) {
    const info = this.db
      .prepare(`
        INSERT INTO tasks (project_id, assignee_id, title, description, status, priority, story_points, due_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(projectId, assigneeId, title, description, status, priority, storyPoints, dueDate);
    return this.findById(Number(info.lastInsertRowid));
  }

  update(id, fields) {
    const mapping = {
      title: 'title',
      description: 'description',
      status: 'status',
      priority: 'priority',
      storyPoints: 'story_points',
      dueDate: 'due_date',
    };
    const sets = [];
    const params = [];
    for (const [key, column] of Object.entries(mapping)) {
      if (fields[key] !== undefined) {
        sets.push(`${column} = ?`);
        params.push(fields[key]);
      }
    }
    if (sets.length === 0) return this.findById(id);

    sets.push("updated_at = datetime('now')");
    params.push(id);
    this.db.prepare(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`).run(...params);
    return this.findById(id);
  }

  delete(id) {
    return this.db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes > 0;
  }

  addComment(taskId, authorId, body) {
    const info = this.db
      .prepare('INSERT INTO task_comments (task_id, author_id, body) VALUES (?, ?, ?)')
      .run(taskId, authorId, body);
    return this.db
      .prepare(`
        SELECT c.*, u.full_name AS author_name
        FROM task_comments c
        JOIN users u ON u.id = c.author_id
        WHERE c.id = ?
      `)
      .get(Number(info.lastInsertRowid));
  }

  listComments(taskId) {
    return this.db
      .prepare(`
        SELECT c.*, u.full_name AS author_name
        FROM task_comments c
        JOIN users u ON u.id = c.author_id
        WHERE c.task_id = ?
        ORDER BY c.id ASC
      `)
      .all(taskId);
  }

  logActivity(userId, entityType, entityId, action, metadata = {}) {
    this.db
      .prepare(
        'INSERT INTO activity_logs (user_id, entity_type, entity_id, action, metadata) VALUES (?, ?, ?, ?, ?)'
      )
      .run(userId, entityType, entityId, action, JSON.stringify(metadata));
  }

  getAnalyticsSummary(ownerId) {
    const statusBreakdown = this.db
      .prepare(`
        SELECT t.status, COUNT(*) AS count, COALESCE(SUM(t.story_points), 0) AS points
        FROM tasks t
        JOIN projects p ON p.id = t.project_id
        WHERE p.owner_id = ?
        GROUP BY t.status
      `)
      .all(ownerId);

    const priorityBreakdown = this.db
      .prepare(`
        SELECT t.priority, COUNT(*) AS count
        FROM tasks t
        JOIN projects p ON p.id = t.project_id
        WHERE p.owner_id = ?
        GROUP BY t.priority
      `)
      .all(ownerId);

    const totals = this.db
      .prepare(`
        SELECT
          COUNT(DISTINCT p.id) AS total_projects,
          COUNT(t.id) AS total_tasks,
          COALESCE(SUM(t.story_points), 0) AS total_points,
          COALESCE(SUM(CASE WHEN t.status = 'done' THEN t.story_points ELSE 0 END), 0) AS completed_points
        FROM projects p
        LEFT JOIN tasks t ON t.project_id = p.id
        WHERE p.owner_id = ?
      `)
      .get(ownerId);

    const completionRate =
      totals.total_points > 0
        ? Number(((totals.completed_points / totals.total_points) * 100).toFixed(1))
        : 0;

    return {
      ...totals,
      completion_rate_pct: completionRate,
      by_status: statusBreakdown,
      by_priority: priorityBreakdown,
    };
  }
}
