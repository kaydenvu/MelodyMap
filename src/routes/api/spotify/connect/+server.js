import { randomBytes, createHash } from 'node:crypto';
import { redirect, json } from '@sveltejs/kit';
import { dev } from '$app/environment';
import { getSpotifyConfiguration, spotifyAccountsBase } from '$lib/server/spotify.js';

const CALLBACK_COOKIE_PATH = '/api/spotify/callback';

export function GET({ cookies }) {
    const { clientId, redirectUri } = getSpotifyConfiguration();
    if (!clientId || !redirectUri) {
        return json({ error: 'Spotify client ID and redirect URI must be configured.' }, { status: 500 });
    }

    const state = randomBytes(24).toString('base64url');
    const verifier = randomBytes(32).toString('base64url');
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    const cookieOptions = {
        path: CALLBACK_COOKIE_PATH,
        httpOnly: true,
        secure: !dev,
        sameSite: 'lax',
        maxAge: 600
    };

    cookies.set('spotify_oauth_state', state, cookieOptions);
    cookies.set('spotify_code_verifier', verifier, cookieOptions);

    const authorizeUrl = new URL(`${spotifyAccountsBase}/authorize`);
    authorizeUrl.search = new URLSearchParams({
        client_id: clientId,
        response_type: 'code',
        redirect_uri: redirectUri,
        scope: 'user-top-read',
        state,
        code_challenge_method: 'S256',
        code_challenge: challenge
    }).toString();

    return redirect(303, authorizeUrl.toString());
}
