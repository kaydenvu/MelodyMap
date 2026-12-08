import { describe, expect, it, vi } from 'vitest';
import { GET } from '../routes/api/spotify/status/+server.js';

describe('Spotify status API', () => {
    it('reports disconnected when no token cookies exist', async () => {
        const cookies = { get: vi.fn(() => undefined) };
        const response = await GET({ cookies });

        expect(response.status).toBe(200);
        await expect(response.json()).resolves.toEqual({ connected: false });
    });

    it('reports connected when an access token exists', async () => {
        const cookies = {
            get: vi.fn((name) => (name === 'spotify_access_token' ? 'access' : undefined))
        };
        const response = await GET({ cookies });

        await expect(response.json()).resolves.toEqual({ connected: true });
    });

    it('reports connected when only a refresh token exists', async () => {
        const cookies = {
            get: vi.fn((name) => (name === 'spotify_refresh_token' ? 'refresh' : undefined))
        };
        const response = await GET({ cookies });

        await expect(response.json()).resolves.toEqual({ connected: true });
    });
});
