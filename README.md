# Melody Map

Melody Map is a music discovery web app for finding concerts near a location and saving events to a personal account. It combines Google Maps for location discovery, Ticketmaster for event listings, Firebase for authentication and saved events, and Spotify for artist-based recommendations.

## Features

- Search for concerts by address or map location
- Search events by artist name
- Browse nearby event details, including venue, date, and ticket links
- Save concerts to a Firebase account
- View and remove saved concerts
- Discover upcoming shows from the user's Spotify top artists
- Toggle between light and dark themes
- Responsive navigation for desktop and mobile

## Tech Stack

- [SvelteKit](https://kit.svelte.dev/) and Svelte
- [Vite](https://vite.dev/)
- [Firebase Authentication](https://firebase.google.com/docs/auth) and [Cloud Firestore](https://firebase.google.com/docs/firestore)
- [Google Maps JavaScript API](https://developers.google.com/maps/documentation/javascript) and Places/Geocoding
- [Ticketmaster Discovery API](https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/)
- [Spotify Web API](https://developer.spotify.com/documentation/web-api)
- [Vercel adapter](https://kit.svelte.dev/docs/adapter-vercel) for deployment

## Project Routes

| Route | Purpose |
| --- | --- |
| `/` | Interactive concert and map discovery |
| `/Login` | Email/password sign-up and sign-in |
| `/account` | Saved concerts and Spotify top-artist tour matches |
| `/settings` | Display name and Spotify account settings |
| `/about` | Project and creator information |
| `/venues` | Venue discovery page |

Server API routes are available under `/api/events` and `/api/spotify`.

## Prerequisites

- Node.js 18 or newer
- npm
- A Firebase project
- A Google Maps API key
- A Ticketmaster API key
- An optional Spotify application for Spotify account features

## Environment Variables

Copy the example environment file:

```powershell
Copy-Item .env.example .env
```

Set the following values:

```dotenv
# Firebase web app configuration
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=

# Google Maps
VITE_PUBLIC_GOOGLE_MAPS_API_KEY=

# Ticketmaster server API
TICKETMASTER_API_KEY=

# Spotify OAuth
SPOTIFY_CLIENT_ID=
SPOTIFY_REDIRECT_URI=
```

For local Spotify OAuth, a typical redirect URI is:

```text
http://localhost:5173/api/spotify/callback
```

Register that exact callback URI in the Spotify application settings. The Spotify integration uses PKCE and does not require a client secret.

## Firebase Setup

1. Create a Firebase project and enable Email/Password authentication.
2. Register a Firebase web app and copy its configuration into the `VITE_FIREBASE_*` variables.
3. Create a Cloud Firestore database.
4. Deploy or apply [`firestore.rules`](firestore.rules) so users can only read and delete their own saved events.

The app stores saved events in the `saved_events` collection. Each document includes the authenticated user's `userId`, a Ticketmaster `eventId`, and event display data.

## Google Maps Setup

Create a Google Maps API key and enable:

- Maps JavaScript API
- Places API
- Geocoding API

Set the key as `VITE_PUBLIC_GOOGLE_MAPS_API_KEY`. Restrict browser keys by allowed HTTP referrer and API as appropriate for the target environment.

## Ticketmaster Setup

Create a Ticketmaster Developer account, obtain an API key, and set it as `TICKETMASTER_API_KEY`. This value is read on the server and is not exposed through the browser bundle.

## Spotify Setup

1. Create an application in the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
2. Add the local or production callback URI to the application's redirect allowlist.
3. Set `SPOTIFY_CLIENT_ID` and `SPOTIFY_REDIRECT_URI`.
4. Run the app and connect Spotify from `/settings`.

## Installation

```powershell
npm install
npm run dev
```

Open `http://localhost:5173`.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server |
| `npm run build` | Create a production build |
| `npm run preview` | Preview the production build locally |
| `npm run test` | Run unit tests once |
| `npm run test:watch` | Run unit tests in watch mode |
| `npm run lint` | Check formatting and lint the project |
| `npm run format` | Format the project with Prettier |

## Production Deployment

The project includes `@sveltejs/adapter-vercel` and can be deployed directly to Vercel:

```powershell
npm run build
```

Configure all required environment variables in the deployment platform. Use the deployed callback URL for `SPOTIFY_REDIRECT_URI`, for example:

```text
https://your-domain.example/api/spotify/callback
```

Firebase Hosting configuration is also present in `firebase.json` and `.firebaserc`, with GitHub Actions workflows for pull-request previews and merge deployments.
