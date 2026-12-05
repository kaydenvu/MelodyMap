import { dev } from '$app/environment';
import { env } from '$env/dynamic/private';

const SPOTIFY_API = 'https://api.spotify.com/v1';
const SPOTIFY_ACCOUNTS = 'https://accounts.spotify.com';
const TOKEN_COOKIE_PATH = '/api/spotify';

function tokenCookieOptions(maxAge) {
    return {
        path: TOKEN_COOKIE_PATH,
        httpOnly: true,
        secure: !dev,
        sameSite: 'lax',
        maxAge
    };
}

export function getSpotifyConfiguration() {
    return {
        clientId: env.SPOTIFY_CLIENT_ID,
        redirectUri: env.SPOTIFY_REDIRECT_URI
    };
}

export function saveSpotifyTokens(cookies, tokens) {
    cookies.set(
        'spotify_access_token',
        tokens.access_token,
        tokenCookieOptions(Math.max(1, Number(tokens.expires_in) - 60))
    );
    if (tokens.refresh_token) {
        cookies.set(
            'spotify_refresh_token',
            tokens.refresh_token,
            tokenCookieOptions(60 * 60 * 24 * 365)
        );
    }
}

export function clearSpotifyTokens(cookies) {
    cookies.delete('spotify_access_token', { path: TOKEN_COOKIE_PATH });
    cookies.delete('spotify_refresh_token', { path: TOKEN_COOKIE_PATH });
}

export async function getSpotifyAccessToken({ cookies, fetch }) {
    const accessToken = cookies.get('spotify_access_token');
    if (accessToken) return accessToken;

    const refreshToken = cookies.get('spotify_refresh_token');
    if (!refreshToken) return null;

    const { clientId } = getSpotifyConfiguration();
    if (!clientId) {
        throw new Error('Spotify is not configured on the server.');
    }

    let response;
    try {
        response = await fetch(`${SPOTIFY_ACCOUNTS}/api/token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                client_id: clientId,
                grant_type: 'refresh_token',
                refresh_token: refreshToken
            })
        });
    } catch (error) {
        console.error('Spotify token refresh failed:', error);
        throw new Error('Could not connect to Spotify.');
    }

    if (!response.ok) {
        clearSpotifyTokens(cookies);
        throw new Error('Your Spotify connection expired. Please reconnect.');
    }

    let tokens;
    try {
        tokens = await response.json();
    } catch (error) {
        console.error('Spotify returned an invalid token response:', error);
        throw new Error('Spotify returned an invalid response.');
    }

    if (!tokens.access_token) {
        throw new Error('Spotify did not return an access token.');
    }

    saveSpotifyTokens(cookies, {
        ...tokens,
        refresh_token: tokens.refresh_token || refreshToken
    });
    return tokens.access_token;
}

export const spotifyApiBase = SPOTIFY_API;
export const spotifyAccountsBase = SPOTIFY_ACCOUNTS;
