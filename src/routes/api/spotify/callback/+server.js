import { redirect } from '@sveltejs/kit';
import {
    getSpotifyConfiguration,
    saveSpotifyTokens,
    spotifyAccountsBase
} from '$lib/server/spotify.js';

const CALLBACK_COOKIE_PATH = '/api/spotify/callback';

function clearOAuthCookies(cookies) {
    cookies.delete('spotify_oauth_state', { path: CALLBACK_COOKIE_PATH });
    cookies.delete('spotify_code_verifier', { path: CALLBACK_COOKIE_PATH });
}

export async function GET({ url, cookies, fetch }) {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const expectedState = cookies.get('spotify_oauth_state');
    const verifier = cookies.get('spotify_code_verifier');
    const spotifyError = url.searchParams.get('error');

    clearOAuthCookies(cookies);
    if (spotifyError) {
        return redirect(303, '/settings?spotify=denied');
    }
    if (!state || !expectedState || state !== expectedState || !code || !verifier) {
        return redirect(303, '/settings?spotify=error');
    }

    const { clientId, redirectUri } = getSpotifyConfiguration();
    if (!clientId || !redirectUri) {
        return redirect(303, '/settings?spotify=error');
    }

    let response;
    try {
        response = await fetch(`${spotifyAccountsBase}/api/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: clientId,
                grant_type: 'authorization_code',
                code,
                redirect_uri: redirectUri,
                code_verifier: verifier
            })
        });
    } catch (error) {
        console.error('Spotify authorization exchange failed:', error);
        return redirect(303, '/settings?spotify=error');
    }

    if (!response.ok) {
        console.error('Spotify authorization exchange failed:', response.status);
        return redirect(303, '/settings?spotify=error');
    }

    let tokens;
    try {
        tokens = await response.json();
    } catch (error) {
        console.error('Spotify returned an invalid token response:', error);
        return redirect(303, '/settings?spotify=error');
    }

    if (!tokens.access_token || !tokens.refresh_token) {
        return redirect(303, '/settings?spotify=error');
    }

    saveSpotifyTokens(cookies, tokens);
    return redirect(303, '/settings?spotify=connected');
}
