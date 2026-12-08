import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$app/environment', () => ({ dev: false }));
vi.mock('$env/dynamic/private', () => ({
    env: {
        SPOTIFY_CLIENT_ID: 'client-id',
        SPOTIFY_REDIRECT_URI: 'http://localhost/api/spotify/callback'
    }
}));

import {
    clearSpotifyTokens,
    getSpotifyAccessToken,
    getSpotifyConfiguration,
    saveSpotifyTokens
} from './spotify.js';

function createCookies(values = {}) {
    return {
        values: { ...values },
        set: vi.fn(function (name, value, options) {
            this.values[name] = value;
        }),
        delete: vi.fn(function (name) {
            delete this.values[name];
        }),
        get: vi.fn(function (name) {
            return this.values[name];
        })
    };
}

describe('Spotify server helpers', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('returns the configured Spotify client and redirect URI', () => {
        expect(getSpotifyConfiguration()).toEqual({
            clientId: 'client-id',
            redirectUri: 'http://localhost/api/spotify/callback'
        });
    });

    it('saves access and refresh tokens with secure cookie options', () => {
        const cookies = createCookies();

        saveSpotifyTokens(cookies, {
            access_token: 'access',
            refresh_token: 'refresh',
            expires_in: 3600
        });

        expect(cookies.set).toHaveBeenCalledTimes(2);
        expect(cookies.set).toHaveBeenCalledWith(
            'spotify_access_token',
            'access',
            expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'lax', maxAge: 3540 })
        );
        expect(cookies.set).toHaveBeenCalledWith(
            'spotify_refresh_token',
            'refresh',
            expect.objectContaining({ maxAge: 60 * 60 * 24 * 365 })
        );
    });

    it('uses an existing access token without refreshing', async () => {
        const cookies = createCookies({ spotify_access_token: 'existing-access' });
        const fetch = vi.fn();

        await expect(getSpotifyAccessToken({ cookies, fetch })).resolves.toBe('existing-access');
        expect(fetch).not.toHaveBeenCalled();
    });

    it('returns null when no access or refresh token exists', async () => {
        const cookies = createCookies();

        await expect(getSpotifyAccessToken({ cookies, fetch: vi.fn() })).resolves.toBeNull();
    });

    it('refreshes an access token and saves the refreshed token', async () => {
        const cookies = createCookies({ spotify_refresh_token: 'old-refresh' });
        const fetch = vi.fn().mockResolvedValue({
            ok: true,
            json: vi.fn().mockResolvedValue({
                access_token: 'new-access',
                expires_in: 3600
            })
        });

        await expect(getSpotifyAccessToken({ cookies, fetch })).resolves.toBe('new-access');
        expect(fetch).toHaveBeenCalledWith(
            'https://accounts.spotify.com/api/token',
            expect.objectContaining({
                method: 'POST',
                body: expect.any(URLSearchParams)
            })
        );
        expect(cookies.values.spotify_access_token).toBe('new-access');
        expect(cookies.values.spotify_refresh_token).toBe('old-refresh');
    });

    it('clears tokens and reports expiration for an unsuccessful refresh', async () => {
        const cookies = createCookies({ spotify_refresh_token: 'expired-refresh' });
        const fetch = vi.fn().mockResolvedValue({ ok: false });

        await expect(getSpotifyAccessToken({ cookies, fetch })).rejects.toThrow(
            'Your Spotify connection expired. Please reconnect.'
        );
        expect(cookies.values.spotify_access_token).toBeUndefined();
        expect(cookies.values.spotify_refresh_token).toBeUndefined();
    });

    it('clears both token cookies', () => {
        const cookies = createCookies({
            spotify_access_token: 'access',
            spotify_refresh_token: 'refresh'
        });

        clearSpotifyTokens(cookies);

        expect(cookies.delete).toHaveBeenCalledTimes(2);
        expect(cookies.values).toEqual({});
    });
});
