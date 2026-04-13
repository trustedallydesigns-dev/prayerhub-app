# PrayerHub

A community prayer platform where every user sees the same shared feed of prayer requests. Post a need, and the entire community can stand with you.

**Live app:** https://prayerhub.life  
**Domain extensions:** .life · .network · .us · .co · .live · .world · .io

---

## Structure

```
prayerhub/
├── app/          # Full-stack web app (React + Express + SQLite)
└── landing/      # Static marketing landing page
```

---

## App (`/app`)

**Stack:** React + TypeScript + Vite · Tailwind CSS v3 · shadcn/ui · Express.js · SQLite (better-sqlite3 + Drizzle ORM) · Hash routing (wouter)

**Features:**
- Shared real-time prayer feed — all users see the same posts
- Anonymous or registered posting (first name required, city/state optional)
- "I'm Praying" toggle with live pray counts
- Comments on each prayer
- Daily pinned prayer — most prayed-for request surfaced at top, resets midnight EST
- Live HH:MM:SS countdown to midnight reset
- Email notification when your prayer becomes the day's most prayed-for
- 3-step signup flow: anonymous vs. account choice

**Run locally:**
```bash
cd app
npm install
npm run dev
```

**Environment variables (optional — for email notifications):**
```
SMTP_HOST=smtp.resend.com
SMTP_PORT=587
SMTP_USER=resend
SMTP_PASS=<your_resend_api_key>
EMAIL_FROM=PrayerHub <no-reply@prayerhub.life>
APP_URL=https://prayerhub.life
```

---

## Landing Page (`/landing`)

Static HTML/CSS landing page. No build step — open `index.html` directly or serve with any static host.

**Design:** Clash Display + Satoshi fonts · Slate blue (`#0d1421`) · Steel blue accent (`#4a90d9`)

---

## Design System

| Token | Value |
|---|---|
| Background | `#0d1421` → `#1a2540` |
| Blue accent | `hsl(210 65% 58%)` |
| Text primary | `hsl(210 20% 92%)` |
| Text secondary | `hsl(210 15% 55%)` |
| Fonts | Clash Display (headings) · Satoshi (body) |

---

## Founding Story

PrayerHub was born on April 10, 2026, when the founder's mother drove 20 miles while in the middle of a major stroke — BP 241/110 — to visit her son who had just returned from surgery in Turkey. She walked through the door with half her face drooping. The doctor said 99% of people at that BP couldn't stand or walk, let alone drive. She survived. This platform exists because prayer moves things.

---

*Built with faith. Version-controlled with intention.*
