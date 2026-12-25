# Pursuiter

A job board where applicants find out how well they fit before they apply, and recruiters see scored applications instead of a pile of resumes.

![A recruiter looking at a scored applicant](doc/screenshots/applicants.png)

## What it does

**Applicants** keep a master resume on their account. Opening a job checks that resume against the recruiter's keywords and asks Gemini for feedback on it. If every keyword is there they can apply normally, otherwise they can only join the waitlist, and the page tells them what is missing.

**Recruiters** belong to a company, protected by an access code, and manage its postings together. Each applicant comes with a score out of 10, a short summary and their resume. Recruiters can filter by score or date and move people through review, interview and offer.

![An applicant sees what is missing for a job](doc/screenshots/applicant.png)

![A recruiter's postings](doc/screenshots/recruiter.png)

## Try it

You need Node.js 22. The demo starts its own temporary MongoDB with sample data, so there is nothing else to install.

```bash
npm --prefix backend install
npm --prefix backend run demo      # terminal 1
npm --prefix frontend install
npm --prefix frontend run dev      # terminal 2: http://localhost:3000
```

Log in as `recruiter@example.com` or `amara@example.com` with the password `demo-password`.

AI feedback and sending new applications need a [Gemini API key](https://aistudio.google.com/apikey). Put it in `backend/.env` as `GEMINI_API_KEY` before you start the demo.

## Run it with your own database

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
npm --prefix backend start
npm --prefix frontend run dev
```

Fill in `backend/.env` before you start:

| Setting | Needed? | What it is |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB address |
| `JWT_SECRET` | Yes | Long random string that signs the login cookie, for example from `openssl rand -hex 32` |
| `GEMINI_API_KEY` | For AI feedback and new applications | [Gemini API key](https://aistudio.google.com/apikey) |
| `GEMINI_MODEL` | No | Gemini model, `gemini-flash-latest` by default |
| `GOOGLE_CLIENT_ID` | For Google sign-in | OAuth client ID. Set the same value as `VITE_GOOGLE_CLIENT_ID` in `frontend/.env` |
| `CLIENT_ORIGIN` | No | Address of the frontend, `http://localhost:3000` by default |
| `DB_NAME`, `PORT` | No | `pursuiter` and `4000` by default |

`VITE_API_URL` in `frontend/.env` is the address of the API. Git ignores both `.env` files, so your keys stay on your machine.

There is also a `docker-compose.yml` that runs the app and MongoDB together.

## How it works

```
backend/app.js      builds the Express app
backend/routes/     users, jobs, applications, favorites, AI
backend/lib/        sessions, validation, MongoDB, Gemini, Google sign-in
backend/scripts/    demo data
frontend/src/       React app, built with Vite
doc/                sprint plans, reviews and screenshots
```

- Logging in sets a signed token in an `httpOnly` cookie, so page scripts cannot read it.
- The API takes the user from that cookie, never from the request. Applicants reach only their own data, and recruiters only their company's jobs and applicants.
- Request bodies are checked with zod before they reach MongoDB, and passwords are hashed with bcrypt.
- PDF text is extracted in the browser with pdf.js and sent to Gemini through the API, which keeps the key on the server.

## Tests

```bash
npm --prefix backend test
```

The API tests run against an in-memory MongoDB. They cover sign-in, permissions between users and companies, jobs, favorites, applications and AI errors.

## Limits

The browser runs the keyword check and collects the AI score, so a determined applicant could find the keywords or send a made-up score. Moving both to the server is the next step before real use. Resumes are stored inside MongoDB documents, which works for a demo but not for large files.

## Credits

Built for CSCC01, Introduction to Software Engineering, at the University of Toronto Scarborough in summer 2024 by Elena Manneh, Katherine Pravdin, [Mohammad Al-Qasem](https://github.com/mohammadqassim12) and Davit Iskandaryan. Mohammad later added the session-based permissions, the split backend, the demo and the move to Vite.
