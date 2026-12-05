import { json } from '@sveltejs/kit';
import { clearSpotifyTokens } from '$lib/server/spotify.js';

export function POST({ cookies }) {
    clearSpotifyTokens(cookies);
    return json({ connected: false });
}
