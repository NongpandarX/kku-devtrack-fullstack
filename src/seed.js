import { createApp } from './app.js';
import { config } from './config.js';

const { db, authService, workspaceService } = createApp(config);

try {
  let user;
  try {
    ({ user } = authService.register({
      fullName: 'Thananchai Pantharach',
      email: 'thananchai.p@kkumail.com',
      password: 'password123',
    }));
  } catch {
    ({ user } = authService.login({
      email: 'thananchai.p@kkumail.com',
      password: 'password123',
    }));
  }

  const existing = workspaceService.listProjects(user.id);
  if (existing.length === 0) {
    const seProject = workspaceService.createProject(user.id, {
      name: 'Software Engineering Sprint Board',
      description: 'Co-op preparation & CP353004 deliverable tracking',
      courseCode: 'CP353004',
    });

    const sampleTasks = [
      { title: 'Design normalized SQLite ER schema', status: 'done', priority: 'high', storyPoints: 5 },
      { title: 'Implement JWT Auth & scrypt password hashing', status: 'done', priority: 'critical', storyPoints: 5 },
      { title: 'Build Kanban Board & Analytics Dashboard', status: 'review', priority: 'high', storyPoints: 8 },
      { title: 'Write OpenAPI 3.0 spec & CI test workflow', status: 'in_progress', priority: 'medium', storyPoints: 3 },
      { title: 'Prepare Co-op Internship Technical Resume', status: 'todo', priority: 'high', storyPoints: 3 },
    ];

    for (const task of sampleTasks) {
      workspaceService.createTask(user.id, seProject.id, task);
    }
    console.log('Seeded demo workspace for thananchai.p@kkumail.com (password: password123)');
  } else {
    console.log('Database already contains seeded projects.');
  }
} finally {
  db.close();
}
