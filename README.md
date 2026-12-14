# Kin V2 — Card Sort MVP v0.1

A clean-sheet card-sorting app for the Activity Picture Cards (S2) and Skill Picture Cards (S1).

## Current workflow

1. Menu → choose Activity or Skill deck.
2. One card shown at a time; the browser reads the card label aloud.
3. Participant selects **Yes**, **No**, or **Don’t know**.
4. After all cards are sorted, only the **Yes** cards are shown.
5. Participant selects **5–10** most important cards.
6. Participant orders those cards from most important to least important.
7. Results are saved locally and can be exported as **CSV** or **JSON**.
8. An in-progress session survives refresh/reopening and can be resumed.

## Source-content note

The supplied PDF contains **58 card faces**:

- **32 S2 activity cards**
- **26 S1 skill cards**

The brief states that the Activity deck contains 31 cards. The PDF has two distinct cards both labelled `S2.W`: **Men’s group** and **Women’s group**. This MVP preserves both and gives them unique internal IDs (`S2-W-MEN` and `S2-W-WOMEN`) until the source set is clarified.

## Run locally

```bash
npm install
npm run dev
```

Then open the Local URL Vite prints (normally `http://localhost:5173`).

## Production build

```bash
npm run build
```

## Suggested GitHub / Render setup

Create this as a completely new repository, for example:

- GitHub: `ThresholdDev/kin-card-sort`
- Render Static Site: `kin-card-sort`
- Build command: `npm install && npm run build`
- Publish directory: `dist`

This keeps the original Kin communication-app prototype untouched.

## Storage

Sessions are currently stored only in the browser's `localStorage` on that device/browser. This is appropriate for an early MVP, but a multi-device research deployment will eventually need a secure shared data store, participant-consent model, and data-governance design.
