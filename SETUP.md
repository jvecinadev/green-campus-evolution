# Green Campus Evolution

## Installation and Setup Guide

---

## 1. Introduction

This document describes how to install and run the Green Campus Evolution system on a new Windows computer. It covers two deployment methods and includes a preparation procedure that allows installation without an internet connection.

### 1.1 System Components

| Component | Technology | Default Address |
|---|---|---|
| Web application | Next.js 16 (TypeScript, Tailwind CSS) | `http://localhost:3000` |
| API server | FastAPI (Python) | `http://localhost:8000` |
| Database | PostgreSQL 16 | `localhost:5432` (Method A) or `localhost:5434` (Method B) |

### 1.2 Deployment Methods

| | Method A: Native Installation | Method B: Docker |
|---|---|---|
| Software to install | Node.js, Python, PostgreSQL | Node.js, Docker Desktop |
| Additional requirements | None | WSL 2 and BIOS virtualization |
| Approximate download size | 450 MB | 1.5 GB or more |
| Suitability | **Primary method** | Alternative method |

Method A is the primary method because it has fewer requirements and works on restricted computers. Method B is provided for environments where Docker is already available.

---

## 2. Requirements

### 2.1 Hardware and Operating System

- Windows 10 or Windows 11, 64-bit
- At least 3 GB of free disk space
- Administrator rights for installing software

### 2.2 Software for Method A

| Software | Version | Purpose |
|---|---|---|
| Node.js | 22 LTS (Windows x64 `.msi`) | Runs the web application. Includes `npm`. |
| Python | 3.11.9 (64-bit installer) | Runs the API server |
| PostgreSQL | 16 (EDB Windows x64 installer) | Database. Includes the `pgcrypto` extension required by the schema. |
| Web browser | Chrome or Edge | Accesses the application |

**Note on Python version.** Version 3.11.9 is required. The pinned dependencies (Pillow 10.3, psycopg2-binary 2.9.9, pydantic 2.7) do not provide prebuilt packages for Python 3.13 or newer. Version 3.11.9 is also the last 3.11 release that includes a Windows installer.

### 2.3 Software for Method B

| Software | Version | Purpose |
|---|---|---|
| Docker Desktop | Latest for Windows | Runs the database and API in containers |
| Node.js | 22 LTS | Runs the web application |

---

## 3. Offline Preparation

Complete this section once, on a computer with internet access (the preparation computer). The results are stored on a portable drive and taken to the target computer. The examples use `D:` as the drive letter. Replace it as needed.

### 3.1 Folder Structure

```
D:\gce-offline\
  installers\
    node-v22.x.x-x64.msi
    python-3.11.9-amd64.exe
    postgresql-16.x-windows-x64.exe
  wheels\                          (Python packages, Step 3.2)
  green-campus-evolution1\         (project files, Step 3.5)
  images.tar                       (Method B only, Step 3.6)
```

### 3.2 Download the Python Packages

On a Windows computer with Python 3.11 installed:

```powershell
cd green-campus-evolution1\apps\api
pip download -r requirements.txt -d D:\gce-offline\wheels
```

If the preparation computer is not Windows 64-bit with Python 3.11, use:

```powershell
pip download -r requirements.txt -d D:\gce-offline\wheels --platform win_amd64 --python-version 3.11 --only-binary=:all:
```

### 3.3 Install the Web Dependencies

```powershell
cd green-campus-evolution1\apps\web
npm ci
```

The resulting `node_modules` folder is copied with the project. This is valid only if the target computer is also Windows x64 and uses Node.js 22.

### 3.4 Create the API Configuration File

Create the file `apps\api\.env`.

For Method A:

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/green_campus
JWT_SECRET_KEY=replace-with-a-long-random-string
AI_PROVIDER=stub
```

For Method B:

```
JWT_SECRET_KEY=replace-with-a-long-random-string
AI_PROVIDER=stub
```

The setting `AI_PROVIDER=stub` disables external AI services, so photo pre-screening runs without internet access. The `gemini` and `groq` providers require internet access.

### 3.5 Copy the Project

Copy the complete project folder to `D:\gce-offline\green-campus-evolution1\`. Include `apps\web\node_modules` and the `.env` file. Do not include `apps\api\.venv`, because virtual environments are not portable.

### 3.6 Docker Images (Method B Only)

With Docker Desktop installed on the preparation computer:

```powershell
cd green-campus-evolution1\infrastructure
docker compose build
docker pull postgres:16-alpine
docker save green-campus-api:latest postgres:16-alpine -o D:\gce-offline\images.tar
```

### 3.7 Font Loading

The web application loads the Inter font through `next/font/google`, which downloads the font from Google. Without internet access, `npm run dev` is expected to fall back to a system font, while `npm run build` fails. The development server (`npm run dev`) should therefore be used offline.

Before deployment, verify the complete installation once with the network disabled. If the pages do not display acceptably, replace the font with a locally bundled one using `next/font/local`.

---

## 4. Method A: Native Installation

### 4.1 Install the Software

Run the installers from `D:\gce-offline\installers\`.

| Software | Installation Notes |
|---|---|
| Python | Select **Add python.exe to PATH**. |
| PostgreSQL | Set the superuser password to `postgres`. Keep port `5432`. pgAdmin and Stack Builder are not required. |
| Node.js | Use the default options. |

Open a new PowerShell window and verify the installations:

```powershell
node -v
python --version
$env:Path += ";C:\Program Files\PostgreSQL\16\bin"
psql --version
```

The `$env:Path` setting applies only to the current window. Repeat it in each new window that uses `psql`.

### 4.2 Copy the Project

```powershell
robocopy D:\gce-offline\green-campus-evolution1 C:\gce\green-campus-evolution1 /E
cd C:\gce\green-campus-evolution1
```

The project should run from the local disk and not from the portable drive.

### 4.3 Create the Database

```powershell
$env:PGPASSWORD = "postgres"
psql -U postgres -h localhost -c "CREATE DATABASE green_campus;"
psql -U postgres -h localhost -d green_campus -f database\schema.sql
psql -U postgres -h localhost -d green_campus -f database\triggers.sql
psql -U postgres -h localhost -d green_campus -f database\seed.sql
```

The three SQL files must be run in this order.

### 4.4 Install and Start the API Server

Open **Terminal 1**:

```powershell
cd C:\gce\green-campus-evolution1\apps\api
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --no-index --find-links=D:\gce-offline\wheels -r requirements.txt
.\.venv\Scripts\python.exe seed_demo.py
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The script `seed_demo.py` creates the demonstration accounts and sample data. It is safe to run more than once.

### 4.5 Start the Web Application

Open **Terminal 2**:

```powershell
cd C:\gce\green-campus-evolution1\apps\web
npm run dev
```

Open `http://localhost:3000` in a web browser. No web configuration file is required, because the API address defaults to `http://localhost:8000/api/v1`.

### 4.6 Subsequent Starts

PostgreSQL starts automatically as a Windows service. Only the two servers need to be started:

```powershell
# Terminal 1
cd C:\gce\green-campus-evolution1\apps\api
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2
cd C:\gce\green-campus-evolution1\apps\web
npm run dev
```

Press `Ctrl + C` in a terminal to stop that server.

### 4.7 Resetting the Data

The database triggers prevent deletion of log records. To restore the demonstration data, recreate the database. Stop the API server first.

```powershell
$env:PGPASSWORD = "postgres"
psql -U postgres -h localhost -c "DROP DATABASE green_campus;"
psql -U postgres -h localhost -c "CREATE DATABASE green_campus;"
psql -U postgres -h localhost -d green_campus -f C:\gce\green-campus-evolution1\database\schema.sql
psql -U postgres -h localhost -d green_campus -f C:\gce\green-campus-evolution1\database\triggers.sql
psql -U postgres -h localhost -d green_campus -f C:\gce\green-campus-evolution1\database\seed.sql
cd C:\gce\green-campus-evolution1\apps\api
.\.venv\Scripts\python.exe seed_demo.py
```

---

## 5. Method B: Docker

In this method, Docker runs the database and the API server. The web application is still run with Node.js.

### 5.1 Install the Software

1. Install Docker Desktop using the **WSL 2** backend. A restart is usually required.
2. Install Node.js 22 LTS.
3. Ensure that CPU virtualization is enabled in the BIOS.

Verify the installations:

```powershell
docker --version
docker compose version
node -v
```

### 5.2 Copy the Project and Load the Images

```powershell
robocopy D:\gce-offline\green-campus-evolution1 C:\gce\green-campus-evolution1 /E
cd C:\gce\green-campus-evolution1
docker load -i D:\gce-offline\images.tar
```

### 5.3 Start the Database and API Server

```powershell
cd C:\gce\green-campus-evolution1\infrastructure
docker compose up -d --no-build
```

The `--no-build` option prevents Docker from rebuilding the API image, which requires internet access.

On the first start with an empty volume, PostgreSQL runs `schema.sql`, `triggers.sql` and `seed.sql` automatically. Then create the demonstration data:

```powershell
docker exec -it green_campus_api python seed_demo.py
```

### 5.4 Start the Web Application

```powershell
cd C:\gce\green-campus-evolution1\apps\web
npm run dev
```

Open `http://localhost:3000` in a web browser.

### 5.5 Docker Commands

Run these from the `infrastructure` folder.

| Command | Effect |
|---|---|
| `docker compose ps` | Shows container status |
| `docker compose logs -f api` | Shows API logs |
| `docker compose stop` | Stops the containers and keeps data |
| `docker compose start` | Starts the containers again |
| `docker compose down` | Removes the containers and keeps database data |
| `docker compose down -v` | Removes the containers and all database data (full reset) |

After `docker compose down -v`, repeat Section 5.3.

### 5.6 Notes on the Docker Configuration

- **Database port.** The containerized database is available on host port `5434`. Within Docker, the API connects to `db:5432`.
- **Health status.** The image health check calls `/health`, but the API route is `/api/v1/health`. Docker may report the API as unhealthy even though it operates correctly.
- **File persistence.** Only `apps/api/uploads` is mounted to the host. The folders `storage/photos` and `storage/certificates` exist inside the container and are lost if the container is removed. To keep them, add the volume `../apps/api/storage:/app/storage` to the `api` service in `docker-compose.yml`.

---

## 6. Default Accounts

The following accounts are created by `seed_demo.py`.

| Role | Username | Password |
|---|---|---|
| Administrator | `admin` | `AdminPass#123` |
| Officer (Narra) | `officer_narra` | `OfficerPass#123` |
| Officer (Acacia) | `officer_acacia` | `OfficerPass#123` |
| Learner | `learner_juan` | `LearnerPass#123` |
| Learner (password change required at first login) | `learner_maria` | `TempPass#123` |

The remaining learner accounts use the password `LearnerPass#123`: `learner_andres`, `learner_gabriela`, `learner_jose`, `learner_apolinario`, `learner_melchora`, `learner_lapu`, `learner_isabel`.

These credentials are for demonstration only and must be changed before any real deployment.

---

## 7. Verification

After starting all components, confirm the following:

1. `http://localhost:8000/api/v1/health` returns a status of `healthy`.
2. `http://localhost:8000/api/v1/ready` reports the database as connected.
3. `http://localhost:3000` displays the login page.
4. Login succeeds as `admin`.
5. Login succeeds as `learner_juan`, and eco log records are displayed.

The interactive API documentation is available at `http://localhost:8000/docs`.

---

## 8. Troubleshooting

| Problem | Resolution |
|---|---|
| Login fails or the browser reports a CORS or network error | Access the application at exactly `http://localhost:3000`. The API permits only localhost and 127.0.0.1 on ports 3000 and 5173. If port 3000 is in use, Next.js starts on port 3001 and login fails. Close the program using port 3000 and restart. |
| `psql` is not recognized | Run `$env:Path += ";C:\Program Files\PostgreSQL\16\bin"` in the current window. |
| `No matching distribution found` during `pip install` | The downloaded packages do not match the installed Python. Confirm Python is version 3.11 (64-bit) or repeat Section 3.2 with the `--platform` option. |
| `password authentication failed for user "postgres"` | The PostgreSQL password differs from `postgres`. Update `PGPASSWORD` and `DATABASE_URL` accordingly. |
| Port 5432 is already in use | Install PostgreSQL on a different port and update `DATABASE_URL`. |
| `npm run dev` reports native module or `@next/swc` errors | `node_modules` was created on a different operating system, processor or Node.js version. Run `npm ci` on a connected computer using the same Node.js version. |
| PowerShell reports that running scripts is disabled | Use the `.\.venv\Scripts\python.exe` form shown in this guide instead of activating the virtual environment. |
| The API fails to start with a settings or database error | Confirm that `apps\api\.env` exists and that the database service is running. |
| Docker attempts to download or build during `docker compose up` | Use the `--no-build` option and confirm that `docker load -i images.tar` completed. |
| Docker reports that virtualization is disabled | Enable virtualization in the BIOS, or use Method A. |
| Font warning or build failure without internet | Use `npm run dev`, or replace the font as described in Section 3.7. |

If administrator rights are not available, the installers cannot run. Request installation from the system administrator, or use portable distributions of Node.js, Python and PostgreSQL.