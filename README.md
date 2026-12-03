# Incredible India

A static India travel guide with destination browsing, saved places, visitor information, route links, a local trip planner, and an optional AI itinerary planner.

## Features

- Browse destinations by region, state, category, or search term.
- Open destination details, visitor information, and travel links.
- View nearby guide recommendations. Same-locality entries are shown first; when none are listed, the page clearly shows other destinations from the same state.
- Use the local trip planner without an API key.
- Optionally request an AI-generated itinerary from the Vercel Function. The AI can only select from destinations submitted by the site.

AI suggestions are starting ideas, not live travel information. Confirm opening hours, prices, transport, weather, and access with official sources. Avoid entering sensitive information into trip preferences.

## Requirements

- Node.js 20 or newer.
- A Vercel account to deploy the site.
- An OpenAI API key to use the AI itinerary planner. The rest of the site and the local planner work without it.

There is no `package.json`; the static build and function tests use Node.js built-ins.

## Run locally

Build the static site:

```sh
node build.js
```

The generated site is `dist/index.html`. Opening the HTML directly supports browsing and the local planner, but it does not run serverless functions. To test the AI planner locally, provide the key in your shell and use Vercel Dev:

PowerShell:

```powershell
$env:OPENAI_API_KEY = "your-key"
npx vercel dev
```

macOS/Linux:

```sh
export OPENAI_API_KEY="your-key"
npx vercel dev
```

Never put an API key in `Main.html`, `README.md`, or any committed file.

## Deploy to Vercel

1. Import the repository into Vercel. The [`vercel.json`](./vercel.json) configuration builds the static site into `dist` and deploys `api/itinerary.js` as a serverless function.
2. In the Vercel project settings, add `OPENAI_API_KEY` as an environment variable available to Functions. Do not prefix it with `NEXT_PUBLIC_` or expose it in browser code.
3. Optionally add `OPENAI_MODEL` with a model available to your API account. If omitted, the function uses `gpt-4o-mini`.
4. Redeploy after adding or changing environment variables.

The AI endpoint is `/api/itinerary`. If the key is missing, the endpoint responds with a clear configuration message and the local planner remains available.

## Validate

Run the function tests and syntax checks:

```sh
node --test
node --check api/itinerary.js
node --check build.js
node build.js
```

After deploying, check the AI planner once from the site. If it reports that AI planning is not configured, confirm `OPENAI_API_KEY` is available to Functions and redeploy. For provider or function failures, inspect the Vercel Function logs and confirm that the key and optional model are valid for your OpenAI API account.
