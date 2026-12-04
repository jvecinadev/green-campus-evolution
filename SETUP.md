# Green Campus Evolution: Setup Guide

Run the project from scratch on a new Windows laptop, with minimal internet use. All commands are for **PowerShell**.

Two methods are covered:

| | Method A: No Docker (recommended) | Method B: Docker |
|---|---|---|
| Installs | Node.js, Python, PostgreSQL | Node.js, Docker Desktop |
| Internet needed at school | None (after preparation) | None (after preparation) |
| Admin rights / virtualization | Admin to install only | Admin, WSL2 and BIOS virtualization |
| Download size | About 450 MB | About 1.5 GB or more |
| Risk on a school laptop | Low | High (virtualization is often blocked) |

**Use Method A unless you have a specific reason to use Docker.**

---

## 1. Software Needed

### Method A (No Docker)

| Software | Version | Notes |
|---|---|---|
| Windows | 10 or 11, 64-bit | Assumed throughout this guide |
| Node.js | **22 LTS** (`.msi`, Windows x64) | Next.js 16 needs Node 20.9 or newer. Includes `npm`. |
| Python | **3.11.x** (64-bit installer) | Do not use 3.13. The pinned packages (Pillow 10.3, psycopg2-binary 2.9.9, pydantic 2.7) have no wheels for it. |
| PostgreSQL | **16** (EDB Windows x64 installer) | Includes the `pgcrypto` extension that `schema.sql` requires. |
| Web browser | Chrome or Edge | To open the app |

### Method B (Docker) replaces PostgreSQL and Python with:

| Software | Version | Notes |
|---|---|---|
| Docker Desktop | Latest for Windows | Needs WSL2 and CPU virtualization enabled in BIOS |
| Node.js | 22 LTS | Still required. Docker only runs the database and API, not the web app. |

### Optional

| Software | Purpose |
|---|---|
| VS Code | Editing code |
| pgAdmin | Viewing the database visually (not needed to run the project) |

Python and PostgreSQL are not needed on the school laptop in Method B, because they run inside containers.

### Free disk space

Keep about 3 GB free on the laptop.

---

## 2. Preparation at Home (with internet, do once)

### 2.1 Folder layout on the flash drive

```
D:\gce-offline\
  installers\
    node-v22.x.x-x64.msi
    python-3.11.x-amd64.exe
    postgresql-16.x-windows-x64.exe
    (Docker Desktop Installer.exe, only for Method B)
  wheels\                          (Python packages, from step 2.2)
  green-campus-evolution1\         (the project, from step 2.4)
  images.tar                       (Docker images, only for Method B)
```

Replace `D:` with your flash drive letter in every command below.

### 2.2 Download the Python packages as offline wheels

On a Windows PC with Python 3.11:

```powershell
cd green-campus-evolution1\apps\api
pip download -r requirements.txt -d D:\gce-offline\wheels
```

If your home PC is **not** Windows 64-bit with Python 3.11 (for example a Mac), use this instead:

```powershell
pip download -r requirements.txt -d D:\gce-offline\wheels --platform win_amd64 --python-version 3.11 --only-binary=:all:
```

### 2.3 Install the web dependencies

```powershell
cd green-campus-evolution1\apps\web
npm ci
```

Copying the finished `node_modules` folder is the simplest offline method. It only works if the school laptop is also Windows x64 and uses the same Node major version (22).

### 2.4 Create the API settings file

Create `apps\api\.env`.

For **Method A**:

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/green_campus
JWT_SECRET_KEY=change-this-to-any-long-random-text
AI_PROVIDER=stub
```

For **Method B** (the Docker file overrides `DATABASE_URL` itself, but the `.env` file must still exist):

```
JWT_SECRET_KEY=change-this-to-any-long-random-text
AI_PROVIDER=stub
```

`AI_PROVIDER=stub` means photo pre-screening works without internet. The `gemini` and `groq` providers need internet.

### 2.5 Copy the project

Copy the whole project folder to `D:\gce-offline\green-campus-evolution1\`, **including** `apps\web\node_modules` and the `.env` file. Delete `apps\api\.venv` if it exists, because virtual environments are not portable.

### 2.6 Check the Inter font (important)

`apps/web` loads the Inter font through `next/font/google`, which downloads from Google. As far as I know, `npm run dev` falls back to a system font with a warning when offline, but `npm run build` fails. Therefore, at school use `npm run dev`, not `build`.

Test this at home before you go: turn Wi-Fi off, run the full setup once, and check the pages look acceptable. If they do not, switch the font to `next/font/local` with a bundled Inter file.

### 2.7 Method B only: prepare the Docker images

Install Docker Desktop at home, then build and export the images while online:

```powershell
cd green-campus-evolution1\infrastructure
docker compose build
docker pull postgres:16-alpine
docker save green-campus-api:latest postgres:16-alpine -o D:\gce-offline\images.tar
```

---

## 3. Method A: Run Without Docker (recommended)

### 3.1 Install the software on the school laptop

Admin rights are needed. Run each installer from `D:\gce-offline\installers\`.

- **Python:** tick **"Add python.exe to PATH"** on the first screen.
- **PostgreSQL:** set the superuser password to `postgres`, keep port **5432**, and untick pgAdmin and Stack Builder to save space.
- **Node.js:** accept the defaults.

Open a **new** PowerShell window and verify:

```powershell
node -v
python --version
$env:Path += ";C:\Program Files\PostgreSQL\16\bin"
psql --version
```

The `$env:Path` line only lasts for that window. Run it again in any new window where you use `psql`.

### 3.2 Copy the project to the laptop's disk

Do not run the project from the flash drive. It is slow.

```powershell
robocopy D:\gce-offline\green-campus-evolution1 C:\gce\green-campus-evolution1 /E
cd C:\gce\green-campus-evolution1
```

### 3.3 Create the database

The load order matches your compose file.

```powershell
$env:PGPASSWORD = "postgres"
psql -U postgres -h localhost -c "CREATE DATABASE green_campus;"
psql -U postgres -h localhost -d green_campus -f database\schema.sql
psql -U postgres -h localhost -d green_campus -f database\triggers.sql
psql -U postgres -h localhost -d green_campus -f database\seed.sql
```

### 3.4 Set up and start the API (Terminal 1)

```powershell
cd C:\gce\green-campus-evolution1\apps\api
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --no-index --find-links=D:\gce-offline\wheels -r requirements.txt
.\.venv\Scripts\python.exe seed_demo.py
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The venv's `python.exe` is called directly so you do not run into PowerShell's script-execution block.

Check that `http://localhost:8000/api/v1/health` returns `healthy`. The API docs are at `http://localhost:8000/docs`.

### 3.5 Start the web app (Terminal 2)

```powershell
cd C:\gce\green-campus-evolution1\apps\web
npm run dev
```

Open **http://localhost:3000**. No web `.env` is needed, because the API URL defaults to `http://localhost:8000/api/v1`.

### 3.6 Next time (daily start)

PostgreSQL starts automatically as a Windows service. You only need the two terminals:

```powershell
# Terminal 1
cd C:\gce\green-campus-evolution1\apps\api
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# Terminal 2
cd C:\gce\green-campus-evolution1\apps\web
npm run dev
```

Stop either one with `Ctrl + C`.

### 3.7 Reset the demo data

The triggers block deleting logs, so a reset means recreating the database:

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

Stop the API first if it holds open connections.

---

## 4. Method B: Run With Docker

Docker runs the database and the API. The web app still runs with Node.

### 4.1 Install on the school laptop

1. Install Docker Desktop (admin rights and a restart are usually needed). Choose the **WSL 2** backend.
2. Install Node.js 22 LTS.
3. If Docker reports that virtualization is disabled, it must be enabled in the BIOS. On a school laptop this may not be possible, so use Method A instead.

Verify:

```powershell
docker --version
docker compose version
node -v
```

### 4.2 Copy the project and load the images

```powershell
robocopy D:\gce-offline\green-campus-evolution1 C:\gce\green-campus-evolution1 /E
cd C:\gce\green-campus-evolution1
docker load -i D:\gce-offline\images.tar
```

### 4.3 Start the database and API

```powershell
cd C:\gce\green-campus-evolution1\infrastructure
docker compose up -d --no-build
```

`--no-build` stops Compose from trying to rebuild the API image, which would need internet (the Dockerfile runs `apt-get` and `pip install`).

On the first start with an empty volume, Postgres runs `schema.sql`, `triggers.sql` and `seed.sql` automatically. Then create the demo accounts and data:

```powershell
docker exec -it green_campus_api python seed_demo.py
```

Check `http://localhost:8000/api/v1/health`.

### 4.4 Start the web app

```powershell
cd C:\gce\green-campus-evolution1\apps\web
npm run dev
```

Open **http://localhost:3000**.

### 4.5 Useful Docker commands

```powershell
docker compose ps                      # status of containers
docker compose logs -f api             # follow API logs
docker compose stop                    # stop, keep data
docker compose start                   # start again
docker compose down                    # remove containers, keep database data
docker compose down -v                 # remove containers AND database data (full reset)
```

Run these from the `infrastructure` folder. After `down -v`, the next `up -d --no-build` re-runs the three SQL files, and you run `seed_demo.py` again.

### 4.6 Docker notes specific to this project

- **Database port:** the container's Postgres is exposed on host port **5434** (for tools like pgAdmin). Inside Docker the API uses `db:5432`.
- **Health status:** the Dockerfile health check calls `/health`, but the real route is `/api/v1/health`. Docker may therefore show the API as "unhealthy" even though it works. It does not affect running.
- **Uploaded photos:** only `apps/api/uploads` is mounted to your disk. The `storage/photos` and `storage/certificates` folders live inside the container and are lost if the container is removed and recreated. Add a volume for `../apps/api/storage:/app/storage` in `docker-compose.yml` if you need them to persist.
- **Database data** persists in the `postgres_data` volume until you run `down -v`.

---

## 5. Demo Logins

These are created by `seed_demo.py`.

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `AdminPass#123` |
| Officer (Narra) | `officer_narra` | `OfficerPass#123` |
| Officer (Acacia) | `officer_acacia` | `OfficerPass#123` |
| Learner | `learner_juan` | `LearnerPass#123` |
| Learner (forced password change) | `learner_maria` | `TempPass#123` |

Other learners (`learner_andres`, `learner_gabriela`, `learner_jose`, `learner_apolinario`, `learner_melchora`, `learner_lapu`, `learner_isabel`) use `LearnerPass#123`.

---

## 6. Verification Checklist

- [ ] `http://localhost:8000/api/v1/health` shows `healthy`
- [ ] `http://localhost:8000/api/v1/ready` shows `database: connected`
- [ ] `http://localhost:3000` loads the login page
- [ ] Login works as `admin`
- [ ] Login works as `learner_juan`, and eco logs are visible

---

## 7. Troubleshooting

| Problem | Fix |
|---|---|
| Login fails or the page shows network/CORS errors | Open the app at exactly `http://localhost:3000`. The API only allows localhost and 127.0.0.1 on ports 3000 and 5173. If port 3000 is busy, Next.js moves to 3001 and logins fail, so close whatever uses 3000. |
| `psql` is not recognized | Run `$env:Path += ";C:\Program Files\PostgreSQL\16\bin"` again in that window. |
| `No matching distribution found` during pip install | The wheels do not match the laptop's Python. Confirm it is 3.11 and 64-bit, or redo step 2.2 with the `--platform` command. |
| `password authentication failed for user "postgres"` | The password set during the PostgreSQL install is not `postgres`. Change `PGPASSWORD` and `DATABASE_URL` to match. |
| Port 5432 already in use | Install PostgreSQL on another port and update `DATABASE_URL`. |
| `npm run dev` fails with native module or `@next/swc` errors | `node_modules` was built on a different OS, CPU or Node version. Run `npm ci` once on a laptop with internet, or match the Node version. |
| `cannot be loaded because running scripts is disabled` | Use the `.\.venv\Scripts\python.exe` form shown in this guide instead of activating the venv. |
| Docker: `docker compose up` tries to download or build | Add `--no-build` and make sure `docker load -i images.tar` completed. |
| Docker: "virtualization is disabled" or WSL error | Use Method A. |
| API crashes on start with a settings or database error | Check `apps\api\.env` exists and the database is running. |
| Inter font warning or build failure offline | Use `npm run dev`, or switch to `next/font/local` (see 2.6). |

If you do not have admin rights on the school laptop, the installers will not run. Ask IT, or use portable versions (Node zip, Python embeddable, PostgreSQL binaries zip).