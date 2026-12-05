import { json } from '@sveltejs/kit';
import { env } from '$env/dynamic/private';
import ngeohash from 'ngeohash';

const { encode } = ngeohash;
const PAGE_SIZE = 50;

export async function GET({ url, fetch }) {
    const latitudeValue = url.searchParams.get('latitude');
    const longitudeValue = url.searchParams.get('longitude');
    const pageValue = url.searchParams.get('page') ?? '0';
    const artist = url.searchParams.get('artist')?.trim();
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    const page = Number(pageValue);

    if (
        latitudeValue === null ||
        longitudeValue === null ||
        !Number.isFinite(latitude) ||
        latitude < -90 ||
        latitude > 90 ||
        !Number.isFinite(longitude) ||
        longitude < -180 ||
        longitude > 180 ||
        !Number.isSafeInteger(page) ||
        page < 0 ||
        page > 100 ||
        (artist !== undefined && artist.length > 100)
    ) {
        return json({ error: 'Invalid event search location or page.' }, { status: 400 });
    }

    const apiKey = env.TICKETMASTER_API_KEY || env.VITE_TICKETMASTER_API_KEY;
    if (!apiKey) {
        return json({ error: 'Ticketmaster API key is not configured on the server.' }, { status: 500 });
    }

    const ticketmasterUrl = new URL('https://app.ticketmaster.com/discovery/v2/events.json');
    ticketmasterUrl.search = new URLSearchParams({
        apikey: apiKey,
        keyword: artist || 'music',
        radius: '50',
        locale: '*',
        geoPoint: encode(latitude, longitude, 5),
        page: String(page),
        size: String(PAGE_SIZE)
    }).toString();

    let response;
    try {
        response = await fetch(ticketmasterUrl);
    } catch (error) {
        console.error('Ticketmaster request failed:', error);
        return json({ error: 'Could not connect to Ticketmaster.' }, { status: 502 });
    }

    let data;
    try {
        data = await response.json();
    } catch (error) {
        console.error('Ticketmaster returned an invalid response:', error);
        return json({ error: 'Ticketmaster returned an invalid response.' }, { status: 502 });
    }

    if (!response.ok) {
        const detail = data.fault?.faultstring || data.errors?.[0]?.detail;
        return json(
            { error: detail || `Ticketmaster request failed (${response.status}).` },
            { status: response.status }
        );
    }

    return json(data);
}
