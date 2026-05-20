# To-Do List API — Documentation

> **Version:** 1.0.0 | **Base URL:** `https://your-domain.com/api/v1`

---

## Table of Contents

1. [Setup & Installation](#1-setup--installation)
2. [Environment Variables](#2-environment-variables)
3. [Authentication](#3-authentication)
4. [Tasks API](#4-tasks-api)
5. [Error Handling](#5-error-handling)
6. [Deployment](#6-deployment)
7. [Prompt Engineering Log](#7-prompt-engineering-log)

---

## 1. Setup & Installation

### Prerequisites

- Node.js ≥ 18
- MongoDB Atlas account (or local MongoDB ≥ 6)
- Git

### Local development

```bash
# 1. Clone the repository
git clone https://github.com/your-username/todo-api.git
cd todo-api

# 2. Install dependencies
npm install

# 3. Configure environment
cp .env.example .env
# Edit .env with your MongoDB URI and JWT secrets

# 4. Start development server (hot reload)
npm run dev

# 5. Run tests
npm test

# 6. Run tests with coverage report
npm run test:coverage
```

The server starts on `http://localhost:3000`.
Health check: `GET http://localhost:3000/health`

---

## 2. Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Server port (default: 3000) |
| `NODE_ENV` | No | `development` / `production` / `test` |
| `MONGODB_URI` | **Yes** | MongoDB connection string |
| `JWT_SECRET` | **Yes** | 64-byte hex secret for access tokens |
| `JWT_REFRESH_SECRET` | **Yes** | 64-byte hex secret for refresh tokens |
| `ALLOWED_ORIGINS` | No | Comma-separated CORS origins |
| `SENTRY_DSN` | No | Sentry DSN for error monitoring |

Generate secrets:

```bash
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

---

## 3. Authentication

The API uses **JWT Bearer tokens** (15-min access token) with **httpOnly cookie refresh tokens** (7 days).

### Register

```
POST /auth/register
```

**Request body:**

```json
{
  "name": "Alice Smith",
  "email": "alice@example.com",
  "password": "MyPassword1"
}
```

Password rules: ≥ 8 characters, at least one uppercase letter and one digit.

**Response `201`:**

```json
{
  "status": "success",
  "accessToken": "eyJhbGci...",
  "data": {
    "_id": "665abc...",
    "name": "Alice Smith",
    "email": "alice@example.com",
    "role": "user",
    "createdAt": "2025-06-01T10:00:00.000Z"
  }
}
```

A `refreshToken` httpOnly cookie is also set automatically.

---

### Login

```
POST /auth/login
```

```json
{ "email": "alice@example.com", "password": "MyPassword1" }
```

Returns the same shape as `/register`.

---

### Refresh Access Token

```
POST /auth/refresh
```

No body needed — the refresh token is read from the cookie.

```json
{ "status": "success", "accessToken": "eyJhbGci..." }
```

---

### Logout

```
POST /auth/logout
Authorization: Bearer <accessToken>
```

Revokes the current refresh token and clears the cookie.

---

### Get Current User

```
GET /auth/me
Authorization: Bearer <accessToken>
```

---

## 4. Tasks API

All task endpoints require `Authorization: Bearer <accessToken>`.

### List Tasks

```
GET /tasks
```

**Query parameters:**

| Param | Type | Description |
|---|---|---|
| `status` | string | Filter: `todo`, `in_progress`, `done` |
| `priority` | string | Filter: `low`, `medium`, `high` |
| `tag` | string | Filter by tag |
| `sortBy` | string | Field: `createdAt`, `updatedAt`, `dueDate`, `priority`, `title` |
| `order` | string | `asc` or `desc` (default: `desc`) |
| `page` | number | Page number (default: 1) |
| `limit` | number | Items per page (default: 20, max: 100) |

**Response `200`:**

```json
{
  "status": "success",
  "data": [ { "...task..." } ],
  "pagination": {
    "total": 42,
    "page": 1,
    "limit": 20,
    "pages": 3
  }
}
```

---

### Create Task

```
POST /tasks
```

```json
{
  "title": "Buy groceries",
  "description": "Milk, eggs, bread",
  "status": "todo",
  "priority": "medium",
  "dueDate": "2025-06-15T00:00:00.000Z",
  "tags": ["personal", "errands"]
}
```

Only `title` is required.

**Response `201`:** full task object.

---

### Get Task

```
GET /tasks/:id
```

**Response `200`:** full task object including `isOverdue` virtual.

---

### Update Task (partial)

```
PATCH /tasks/:id
```

Send only the fields to change:

```json
{ "status": "done" }
```

**Response `200`:** updated task.

---

### Delete Task (soft)

```
DELETE /tasks/:id
```

Sets `deletedAt` timestamp. Task disappears from list queries but is recoverable.

**Response `204`:** no body.

---

### Restore Task

```
PATCH /tasks/:id/restore
```

Clears `deletedAt`. **Response `200`:** restored task.

---

### Task Object Schema

```json
{
  "_id": "665abc123def456789012345",
  "title": "Buy groceries",
  "description": "Milk, eggs, bread",
  "status": "todo",
  "priority": "medium",
  "dueDate": "2025-06-15T00:00:00.000Z",
  "tags": ["personal"],
  "owner": "665abc...",
  "isOverdue": false,
  "deletedAt": null,
  "createdAt": "2025-06-01T10:00:00.000Z",
  "updatedAt": "2025-06-01T10:00:00.000Z"
}
```

---

## 5. Error Handling

All errors follow a consistent envelope:

```json
{
  "status": "error",
  "message": "Human-readable description"
}
```

Validation errors include a field-level breakdown:

```json
{
  "status": "error",
  "message": "Validation failed",
  "errors": [
    { "field": "title", "message": "Title is required" },
    { "field": "dueDate", "message": "Invalid date format" }
  ]
}
```

### HTTP Status Codes

| Code | Meaning |
|---|---|
| 200 | Success |
| 201 | Created |
| 204 | No Content (delete) |
| 400 | Bad Request |
| 401 | Unauthorized |
| 403 | Forbidden |
| 404 | Not Found |
| 409 | Conflict (duplicate email) |
| 422 | Validation Error |
| 429 | Rate Limited |
| 500 | Internal Server Error |

---

## 6. Deployment

### Railway (recommended)

```bash
npm install -g @railway/cli
railway login
railway init
railway add        # add MongoDB plugin
railway up
```

Set environment variables in the Railway dashboard under **Variables**.

### Environment secrets checklist

- [ ] `MONGODB_URI` — use Atlas connection string with IP whitelist `0.0.0.0/0` (or Railway's egress IPs)
- [ ] `JWT_SECRET` — unique, at least 64 random bytes
- [ ] `JWT_REFRESH_SECRET` — different from JWT_SECRET
- [ ] `SENTRY_DSN` — optional but recommended for production
- [ ] `ALLOWED_ORIGINS` — set to your frontend domain(s)
- [ ] `NODE_ENV=production`

### Monitoring with Sentry

1. Create a project at [sentry.io](https://sentry.io)
2. Copy the DSN to `SENTRY_DSN`
3. Errors are automatically captured and reported with request context

---

## 7. Prompt Engineering Log

This project was built with AI assistance. Below are the key prompts and techniques used.

### Role-based prompting

> *"You are a senior Node.js security architect. Generate a JWT authentication controller..."*

Assigning a role anchors the model's output to professional conventions and security best practices.

### Chain-of-thought (explain before code)

> *"...Explain each security decision before writing code."*

Forcing an explanation first surfaces assumptions and catches design flaws before they become code.

### Iterative refinement

Initial: `"Generate a task controller"`
Refined: `"Generate a task controller with pagination, IDOR prevention via ownership checks, soft-delete, and sortField allowlisting to prevent NoSQL injection"`

Specificity in prompts directly correlates with security and quality of output.

### Negative constraints

> *"Never store plaintext passwords. Never return stack traces in production."*

Explicitly stating what NOT to do prevents the model from choosing convenient-but-insecure shortcuts.

### Security review checklist (post-generation)

After AI generation, each file was manually reviewed for:
- [ ] SQL/NoSQL injection vectors (allowlisted sort fields, `$set` not spread)
- [ ] Missing ownership checks on every write operation
- [ ] Sensitive data leaking into logs or responses
- [ ] Missing input validation / rate limiting
- [ ] Hardcoded secrets
