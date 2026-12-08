import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$env/dynamic/private', () => ({
    env: { TICKETMASTER_API_KEY: 'ticketmaster-test-key' }
}));

import { GET } from '../routes/api/events/+server.js';

function eventRequest(searchParams, fetch = vi.fn()) {
    return {
        url: new URL(`http://localhost/api/events?${searchParams}`),
        fetch
    };
}

describe('events API', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('rejects missing coordinates', async () => {
        const response = await GET(eventRequest(''));

        expect(response.status).toBe(400);
        await expect(response.json()).resolves.toEqual({
            error: 'Invalid event search location or page.'
        });
    });

    it.each([
        ['latitude=91&longitude=0', 'out-of-range latitude'],
        ['latitude=0&longitude=-181', 'out-of-range longitude'],
        ['latitude=0&longitude=0&page=-1', 'negative page'],
        ['latitude=0&longitude=0&page=101', 'page above limit']
    ])('rejects invalid input: %s (%s)', async (searchParams) => {
        const response = await GET(eventRequest(searchParams));
        expect(response.status).toBe(400);
    });

    it('builds a Ticketmaster request and returns event data', async () => {
        const fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: vi.fn().mockResolvedValue({ _embedded: { events: [{ id: 'event-1' }] } })
        });

        const response = await GET(
            eventRequest('latitude=40.7128&longitude=-74.006&artist=The%20Band&page=2', fetch)
        );
        const body = await response.json();
        const requestedUrl = fetch.mock.calls[0][0];

        expect(response.status).toBe(200);
        expect(body._embedded.events).toHaveLength(1);
        expect(requestedUrl.searchParams.get('apikey')).toBe('ticketmaster-test-key');
        expect(requestedUrl.searchParams.get('keyword')).toBe('The Band');
        expect(requestedUrl.searchParams.get('page')).toBe('2');
        expect(requestedUrl.searchParams.get('size')).toBe('50');
    });

    it('returns a 502 response for invalid Ticketmaster JSON', async () => {
        const fetch = vi.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: vi.fn().mockRejectedValue(new Error('invalid json'))
        });
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const response = await GET(
            eventRequest('latitude=40.7128&longitude=-74.006', fetch)
        );

        expect(response.status).toBe(502);
        await expect(response.json()).resolves.toEqual({
            error: 'Ticketmaster returned an invalid response.'
        });
    });
});
