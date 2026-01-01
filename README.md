# Restful Hours — Sleep Tracker

A modern Next.js 14 application for logging nightly sleep, visualizing trends, and staying consistent with a personalized sleep goal. Data persists locally in the browser, so everything stays on your device.

## Features
- ✨ Fast, responsive UI built with the Next.js App Router and Tailwind CSS
- 🛌 Log bedtimes, wake times, sleep quality, energy level, and notes
- 📈 Weekly trend chart with goal line and per-night summaries
- 🎯 Adjustable sleep-duration goal with automatic streak tracking
- 💡 Automatic insights that adapt based on your recent nights

## Getting Started
```bash
npm install
npm run dev
```
Open `http://localhost:3000` to explore the dashboard. Sleep entries are stored in `localStorage` under the key `restful-hours-tracker`.

## Available Scripts
- `npm run dev` – Start the development server
- `npm run lint` – Run ESLint
- `npm run build` – Create an optimized production build
- `npm run start` – Serve the production build locally

## Tech Stack
- Next.js 14 (App Router)
- React 19
- Tailwind CSS v4
- date-fns for date utilities
- lucide-react icons

## Deployment
This project is ready for seamless deployment on Vercel. Once built (`npm run build`), deploy with:
```bash
vercel deploy --prod --yes --token $VERCEL_TOKEN --name agentic-956ebd63
```
