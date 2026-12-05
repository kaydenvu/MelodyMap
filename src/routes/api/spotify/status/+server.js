import { json } from '@sveltejs/kit';

export function GET({ cookies }) {
    const connected = Boolean(
        cookies.get('spotify_access_token') || cookies.get('spotify_refresh_token')
    );
    return json({ connected });
}
