import { json } from '@sveltejs/kit';
import {
    clearSpotifyTokens,
    getSpotifyAccessToken,
    spotifyApiBase
} from '$lib/server/spotify.js';

export async function GET({ cookies, fetch }) {
    let accessToken;
    try {
        accessToken = await getSpotifyAccessToken({ cookies, fetch });
    } catch (error) {
        console.error('Could not refresh Spotify access:', error);
        return json({ error: error.message, connected: false }, { status: 401 });
    }

    if (!accessToken) {
        return json({ connected: false, artists: [] });
    }

    let response;
    try {
        response = await fetch(
            `${spotifyApiBase}/me/top/artists?time_range=medium_term&limit=10`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
        );
    } catch (error) {
        console.error('Spotify top artists request failed:', error);
        return json({ error: 'Could not connect to Spotify.' }, { status: 502 });
    }

    if (response.status === 401) {
        clearSpotifyTokens(cookies);
        return json(
            { error: 'Your Spotify connection expired. Please reconnect.', connected: false },
            { status: 401 }
        );
    }
    if (!response.ok) {
        return json(
            { error: `Spotify top artists request failed (${response.status}).` },
            { status: response.status }
        );
    }

    let data;
    try {
        data = await response.json();
    } catch (error) {
        console.error('Spotify returned an invalid top artists response:', error);
        return json({ error: 'Spotify returned an invalid response.' }, { status: 502 });
    }

    return json({
        connected: true,
        artists: (data.items || []).map((artist) => ({
            id: artist.id,
            name: artist.name
        }))
    });
}
