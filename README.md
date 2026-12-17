# Secret Santa 2026

A complete, production-ready Secret Santa full-stack web application built with **React + Vite + TypeScript + Tailwind CSS** on the frontend and **Node.js + Express + TypeScript + JSON File Storage** on the backend.

## Quick Start

### 1. Environment Setup
Copy `.env.example` to `.env` in the project root and set strong secrets:
```bash
cp .env.example .env
```
Update `JWT_SECRET`, `PIN_ENCRYPTION_KEY`, and `ADMIN_PASSWORD`.

### 2. Run Backend
```bash
cd backend
npm install
npm run dev
```
Backend runs on `http://localhost:4000`.

### 3. Run Frontend
```bash
cd frontend
npm install
npm run dev
```
Frontend runs on `http://localhost:5173`.

- **Admin Panel:** `http://localhost:5173/admin/login`
- **Public Event Page:** `http://localhost:5173/secret-santa/christmas2026`

## Run Tests
```bash
cd backend
npm test
```
