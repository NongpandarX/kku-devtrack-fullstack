# System Architecture & Database Design

## 1. Layered Clean Architecture

```mermaid
flowchart LR
  Client[Web Kanban UI / API Client] --> HTTP[HTTP Router & Middleware]
  HTTP --> Services[Domain Services: AuthService / WorkspaceService]
  Services --> Repos[Repositories: User / Project / Task]
  Repos --> SQLite[(SQLite Relational DB)]
```

## 2. Entity-Relationship Diagram (3NF Normalized)

```mermaid
erDiagram
  USERS ||--o{ PROJECTS : owns
  PROJECTS ||--o{ TASKS : contains
  USERS ||--o{ TASKS : assigned_to
  TASKS ||--o{ TASK_COMMENTS : has
  USERS ||--o{ TASK_COMMENTS : writes
  USERS ||--o{ ACTIVITY_LOGS : triggers

  USERS {
    int id PK
    string full_name
    string email UK
    string password_hash
    string role
  }
  PROJECTS {
    int id PK
    int owner_id FK
    string name
    string course_code
    string status
  }
  TASKS {
    int id PK
    int project_id FK
    int assignee_id FK
    string title
    string status
    string priority
    int story_points
  }
```
