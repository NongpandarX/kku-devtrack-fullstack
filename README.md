# KKU DevTrack — Full-Stack Sprint & Internship Tracker

A full-stack project management, Agile Kanban board, and sprint analytics platform built with **Clean Architecture**, **Node.js (v22/24)**, **SQLite (`node:sqlite`)**, **JWT Authentication**, and **automated SQA unit & integration tests**.

> **Author:** Thananchai Pantharach (นายธนันชัย พันธราช) — Computer Science Year 3, Khon Kaen University  
> **Courses Applied:** Software Engineering (`CP353004`), Principles of Software Design & Development (`CP353002`), Database Management Systems (`CP352003/04`), Web Programming (`CP351203`), Software Quality Assurance (`CP353201`), UX Design (`CP352002`)

## Key Features
- **Clean 3-Layer Backend:** Strict separation between HTTP controllers, domain services, and SQL repositories.
- **Relational Database (3NF):** Normalized SQLite schema with foreign key constraints, `CHECK` constraints, indexes, and audit `activity_logs`.
- **Security Best Practices:** Salted `scrypt` password hashing with timing-safe verification + HMAC-SHA256 JWT tokens + per-owner authorization checks.
- **Interactive Kanban Frontend:** Zero-framework responsive UI with live story-point analytics and workflow transitions (`To Do → In Progress → Review → Done`).
- **Automated SQA & CI:** Unit tests for cryptography/JWT + end-to-end HTTP integration tests run automatically via GitHub Actions.

## Quick Start

```bash
# 1. Seed demo data (creates thananchai.p@kkumail.com / password123)
npm run seed

# 2. Start the full-stack server
npm start
# Open http://localhost:3000

# 3. Run the automated test suite
npm test
```

## Documentation
- [Architecture & ER Diagram](docs/architecture.md)
- [OpenAPI 3.0 Specification](docs/openapi.yaml)
