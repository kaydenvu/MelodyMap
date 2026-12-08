import { beforeEach, describe, expect, it, vi } from 'vitest';

const spotifyMocks = vi.hoisted(() => ({
    getSpotifyAccessToken: vi.fn(),
    clearSpotifyTokens: vi.fn(),
    spotifyApiBase: 'https://api.spotify.test/v1'
}));

vi.mock('$lib/server/spotify.js', () => spotifyMocks);

import { GET } from '../routes/api/spotify/top-artists/+server.js';

describe('Spotify top artists API', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it('returns an empty disconnected result when no token exists', async () => {
        spotifyMocks.getSpotifyAccessToken.mockResolvedValue(null);
        const response = await GET({ cookies: {}, fetch: vi.fn() });

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ connected: false, artists: [] });
    });

    it('maps Spotify artist items to id and name', async () => {
        spotifyMocks.getSpotifyAccessToken.mockResolvedValue('access');
        const fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: vi.fn().mockResolvedValue({
                items: [
                    { id: 'artist-1', name: 'One' },
                    { id: 'artist-2', name: 'Two' }
                ]
            })
        });

        const response = await GET({ cookies: {}, fetch });

        expect(fetch).toHaveBeenCalledWith(
            'https://api.spotify.test/v1/me/top/artists?time_range=medium_term&limit=10',
            { headers: { Authorization: 'Bearer access' } }
        );
        await expect(response.json()).resolves.toEqual({
            connected: true,
            artists: [
                { id: 'artist-1', name: 'One' },
                { id: 'artist-2', name: 'Two' }
            ]
        });
    });

    it('clears tokens and returns 401 for an expired Spotify token', async () => {
        spotifyMocks.getSpotifyAccessToken.mockResolvedValue('expired');
        const cookies = {};
        const fetch = vi.fn().mockResolvedValue({ ok: false, status: 401 });

        const response = await GET({ cookies, fetch });

        expect(spotifyMocks.clearSpotifyTokens).toHaveBeenCalledWith(cookies);
        expect(response.status).toBe(401);
        await expect(response.json()).resolves.toEqual({
            error: 'Your Spotify connection expired. Please reconnect.',
            connected: false
        });
    });

    it('returns 502 for invalid Spotify JSON', async () => {
        spotifyMocks.getSpotifyAccessToken.mockResolvedValue('access');
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: vi.fn().mockRejectedValue(new Error('invalid json'))
        });

        const response = await GET({ cookies: {}, fetch });

        expect(response.status).toBe(502);
        await expect(response.json()).resolves.toEqual({
            error: 'Spotify returned an invalid response.'
        });
    });
});
