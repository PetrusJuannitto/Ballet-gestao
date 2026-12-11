# Ballet School Management System

A mobile-first web app that runs the day-to-day of a real ballet school in Brumado, Brazil (**Ballet Gabriella Bomfim**): students, classes, attendance, monthly fees, expenses and contracts. Data lives online and syncs in real time between devices.

> UI language: Brazilian Portuguese (built for a Brazilian client).

## The problem
The school managed everything with paper attendance lists, notebooks and WhatsApp messages. It had no clear view of who had paid, how much came in and went out each month, or which students had missed classes. Writing enrollment contracts by hand took time.

## The solution
A single app, used on the phone, for the owner and her staff:

| Area | What it does |
|---|---|
| **Dashboard** | Month's financial summary, overdue payments, today's classes and birthdays |
| **Students** | Full profile (guardian, health notes, image-use consent), search, filter by class, attendance and payment history |
| **Classes** | Days, times and fee per class; **attendance list** by date |
| **Monthly fees** | Fees generated automatically every month, payment recording (Pix, cash…), one-off charges (costumes, recitals), **ready-made WhatsApp payment reminder** |
| **Expenses** | Every outgoing cost by category, **recurring expenses** posted automatically, and the **month's result** (income − expenses) |
| **Contracts** | Enrollment contract auto-filled from the student's data, ready to print or save as PDF |
| **Staff access** | The admin creates limited staff logins that can register students, take attendance and record payments, **without** seeing totals, expenses, contracts or settings |

## Technical highlights
- **Vanilla JavaScript, no framework.** Small, fast and easy to host anywhere (GitHub Pages).
- **Supabase**: PostgreSQL database, authentication and **Realtime**. A change made on one phone shows up on the other instantly.
- **Role-based security at database level.** Admin vs. staff permissions are enforced with PostgreSQL **Row Level Security (RLS)**, not only hidden in the UI.
- **Server-side function** (Supabase Edge Function) to create and remove staff logins. The secret key never reaches the browser.
- **Data layer isolated from the screens.** Views only call `App.db.all/get/insert/update/remove`, so switching databases means changing one file (`storage.js`).
- **Privacy by design.** The app stores personal data of minors (Brazil's LGPD), so public sign-up is disabled and RLS blocks any request without a login.

## Architecture
```
ballet-gestao/
├── index.html              # App shell (top bar, side menu, content area)
├── css/style.css           # Styles, organised by section
├── js/
│   ├── config.js           # Supabase URL and public (anon) key
│   ├── utils.js            # Dates, money, text helpers
│   ├── storage.js          # Data layer (Supabase + cache + realtime)
│   ├── finance.js          # Business rules for monthly fees
│   ├── ui.js               # Components: modal, form fields, toasts
│   ├── app.js              # Login, initial load and routing (#/screen)
│   └── views/              # One screen per file
│       ├── inicio.js  alunas.js  turmas.js
│       ├── mensalidades.js  despesas.js  contratos.js
│       ├── pagamentos.js   # Staff screen: record payments and event charges
│       ├── acessos.js      # Admin: create/remove staff logins
│       └── config.js  login.js
└── supabase/
    ├── schema.sql            # Tables, RLS and realtime (fresh install)
    ├── 02-despesas.sql       # Migration: expenses table
    ├── 03-acessos.sql        # Migration: admin × staff roles and per-role rules
    ├── 04-config-publica.sql # Migration: school name/phone/Pix visible to staff
    └── functions/acesso/     # Edge Function that creates/removes logins (uses the secret key server-side)
```

## Setup (one time)
1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, run `supabase/schema.sql`.
3. In **Authentication → Sign In / Providers**, turn off **Allow new users to sign up**.
4. In **Authentication → Users → Add user**, create one user per person (tick **Auto Confirm User**).
5. In **Project Settings → API**, copy the **Project URL** and the **anon / publishable** key into `js/config.js`.
   ⚠️ Never put the `service_role` / `secret` key in the front-end code.
6. In **SQL Editor**, run `supabase/03-acessos.sql` and then `supabase/04-config-publica.sql` (existing users become **admin** the first time).
7. Deploy the access function: `npx supabase login`, then
   `npx supabase functions deploy acesso --project-ref <project-id>`.
   After that, staff logins are created from inside the app (Dashboard → 👥 Staff access).

## Running
- **Locally:** open the folder in VS Code and use the **Live Server** extension.
- **Online:** publish with **GitHub Pages** and open it on the phone ("Add to Home Screen" works like an app).

---
Built by [Petrus Juannitto](https://github.com/PetrusJuannitto): ex-fleet & logistics professional turned web developer.
