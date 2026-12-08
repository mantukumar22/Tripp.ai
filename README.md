# TripSplit

**TripSplit** is a mobile-first collaborative group trip planner and expense settlement application. Groups can co-edit multi-stop itineraries with per-leg transport modes, log shared and up-front fixed expenses with strict integer minor-unit math, track live net balances, and close trips into an immutable summary with an optimal minimum-transfer settlement plan.

---

## Features

- **Collaborative Trips & Invites**: Create trips with origin, destination, start/end dates, timezone, and base currency (`INR` default, plus `USD`, `EUR`, `GBP`). Invite travelers via a 6-character join code or direct share link (`/join/[code]`).
- **Role-Based Access & Member Windows**: `Admin` and `Member` roles with per-member `joinedAt` and Admin-managed `leftAt` calendar dates. Members linked to any expense cannot be deleted.
- **Concurrent Route Builder**: Origin, unlimited intermediate stops, and destination stored as separate Firestore documents with fractional `orderKey` strings so simultaneous inserts never overwrite each other. Supports add, insert-between, edit (arrival, departure, stay duration, notes), delete, and reorder. Preserves transport modes (`car/cab`, `bus`, `train`, `flight`, `bike`, `walking`) on unchanged legs and prompts for modes on newly formed legs.
- **Exact Integer Expense Ledger**: Expenses stored as integer minor units (paise/cents) with zero floating-point math. Supports Equal splits (deterministic remainder distribution by sorted member ID), Exact splits (blocked unless shares sum strictly to total), and a **Pre-trip Fixed Cost** toggle.
- **Live Net Balances & Trip Closing**: Real-time `Total Paid − Total Share` per traveler, Recharts category/day-wise/paid-vs-consumed visualizations, and an Admin **Close Trip** lock that makes the trip permanently read-only across both UI and Firestore Security Rules.
- **Rajasthan 6-Day Demo Trip**: One-click **Load demo trip** creates a private copy of *Delhi → Jaipur → Ajmer → Pushkar → Udaipur* with Aman, Riya, Karan, and Neha joining Day 4.
- **Light & Dark Mode**: Full Light/Dark theme switcher with tabular numerals across every financial figure.

---

## Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling & Motion**: Tailwind CSS v4, Lucide icons, Motion (`motion/react`)
- **Backend & Auth**: Firebase Auth (Google Sign-In), Cloud Firestore (real-time `onSnapshot` listeners, optimistic `version` transactions, hardened `firestore.rules`)
- **Charts**: Recharts
- **Testing**: Vitest

---

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (see below) or use `firebase-applet-config.json`.
3. Run unit tests:
   ```bash
   npm test
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
5. Build for production:
   ```bash
   npm run build
   ```

---

## Environment Variables

Declare keys in `.env.local` based on `.env.example`:

- `GEMINI_API_KEY`: Optional server-side key (no LLM calculates money in TripSplit).
- `APP_URL`: Hosted application URL used for invite links.
- `NEXT_PUBLIC_FIREBASE_API_KEY`: Firebase Web API key.
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`: Firebase Auth domain.
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`: Google Cloud / Firebase project ID.
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`: Firebase Storage bucket.
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`: Firebase sender ID.
- `NEXT_PUBLIC_FIREBASE_APP_ID`: Firebase Web App ID.
- `NEXT_PUBLIC_FIREBASE_FIRESTORE_DATABASE_ID`: Firestore database ID.

---

## Late-Joiner & Settlement Logic

All monetary logic lives in pure functions inside `lib/money.ts`:

1. **Integer Minor Units**: Inputs like `"2900.50"` are parsed via string splitting into `290050` minor units (paise/cents) without `parseFloat` multiplication.
2. **Calendar-Date Windows**: Each expense's effective calendar date (or `trip.startDate` for Pre-trip Fixed Costs) is compared in the trip's IANA timezone against each member's `joinedAt` and optional `leftAt`. Only eligible members are selected by default. An Admin may override and include out-of-window members, which attaches an explicit `manually included` label. Saved expenses freeze their `sharesMinor` map so future joins or departures never mutate past splits.
3. **Equal Split Remainder**: Base share is floored (`(total - rem) / count`) and leftover minor units are distributed `+1` each in deterministic sorted `memberId` order.
4. **Settlement Optimization**:
   - Up to **15** non-zero balances: uses $O(3^N)$ bitmask dynamic programming to partition balances into the maximum number of zero-sum subgroups, then settles each minimal subgroup greedily.
   - Above **15** non-zero balances: uses greedy largest-debtor-to-largest-creditor matching.

---

## Extra Features & Data Safety

- **Optimistic Concurrency Control**: Every trip, member, stop, leg, and expense carries a `version` integer checked inside Firestore `runTransaction` writes, surfacing a conflict alert rather than silently overwriting concurrent edits.
- **Firestore Security Rules**: Enforces verified Google Sign-In, member-only reads via `/trips/{tripId}/access/{uid}`, Admin-only member/settings updates, active join-code verification on join, and write rejection once `isClosed == true`.
