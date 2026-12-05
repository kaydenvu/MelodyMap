<script>
    import Navbar from '$lib/components/Navbar.svelte';
    import { auth, db } from '$lib/firebase.client.js';
    import { onAuthStateChanged } from 'firebase/auth';
    import {
        addDoc,
        collection,
        deleteDoc,
        doc,
        getDocs,
        query,
        serverTimestamp,
        where
    } from 'firebase/firestore';
    import { onMount } from 'svelte';

    let user = null;
    let loading = true;
    let savedEvents = [];
    let savedEventsError = '';
    let deletingEventId = null;
    let savedEventIds = new Set();
    let savingEventId = null;
    let saveMessage = '';
    let spotifyConnected = false;
    let spotifyLoading = false;
    let spotifySearching = false;
    let spotifyError = '';
    let spotifyArtists = [];
    let spotifyTours = [];
    let spotifySearchProgress = '';
    let spotifySearchComplete = false;
    let activeTab = 'saved';

    onMount(() => onAuthStateChanged(auth, (currentUser) => {
        user = currentUser;
        loading = false;
        savedEvents = [];
        savedEventIds = new Set();
        savedEventsError = '';
        if (currentUser) {
            loadSavedEvents(currentUser.uid);
            loadSpotifyArtists();
        } else {
            spotifyConnected = false;
            spotifyArtists = [];
            spotifyTours = [];
        }
    }));

    async function loadSavedEvents(userId) {
        try {
            const savedEventsQuery = query(
                collection(db, 'saved_events'),
                where('userId', '==', userId)
            );
            const snapshot = await getDocs(savedEventsQuery);
            if (auth.currentUser?.uid !== userId) return;

            savedEvents = snapshot.docs
                .map((savedEvent) => ({ ...savedEvent.data(), id: savedEvent.id }))
                .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
            savedEventIds = new Set(
                savedEvents.map((savedEvent) => savedEvent.eventId).filter(Boolean)
            );
        } catch (error) {
            console.error('Error loading saved events:', error);
            savedEventsError = 'Could not load your saved events. Please try again.';
        }
    }

    async function loadSpotifyArtists() {
        spotifyLoading = true;
        spotifyError = '';
        try {
            const response = await fetch('/api/spotify/top-artists');
            const data = await response.json();
            if (response.status === 401) {
                spotifyConnected = false;
                spotifyArtists = [];
                spotifyError = data.error || 'Reconnect your Spotify account in Settings.';
                return;
            }
            if (!response.ok) {
                throw new Error(data.error || 'Could not load your Spotify artists.');
            }
            spotifyConnected = data.connected;
            spotifyArtists = data.artists || [];
        } catch (error) {
            console.error('Error loading Spotify artists:', error);
            spotifyError = error.message || 'Could not load your Spotify artists.';
        } finally {
            spotifyLoading = false;
        }
    }

    function getCurrentCoordinates() {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Location access is not available in this browser.'));
                return;
            }

            navigator.geolocation.getCurrentPosition(
                (position) => resolve({
                    latitude: position.coords.latitude,
                    longitude: position.coords.longitude
                }),
                () => reject(new Error('Allow location access to search for nearby concerts.')),
                { timeout: 10000 }
            );
        });
    }

    function normalizeArtistName(name) {
        const normalized = name
            .normalize('NFKD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
        return normalized || name.trim().toLowerCase();
    }

    async function findTopArtistTours() {
        if (spotifySearching || !spotifyArtists.length) return;

        spotifySearching = true;
        spotifySearchComplete = false;
        spotifyError = '';
        spotifyTours = [];
        saveMessage = '';

        try {
            const location = await getCurrentCoordinates();
            const matches = [];

            for (const artist of spotifyArtists) {
                spotifySearchProgress = `Searching for ${artist.name}...`;
                const params = new URLSearchParams({
                    latitude: String(location.latitude),
                    longitude: String(location.longitude),
                    page: '0',
                    artist: artist.name
                });
                const response = await fetch(`/api/events?${params}`);
                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.error || `Could not search for ${artist.name}.`);
                }

                const targetName = normalizeArtistName(artist.name);
                const events = (data._embedded?.events || []).filter((event) => {
                    const names = [
                        event.name,
                        ...(event._embedded?.attractions || []).map((attraction) => attraction.name)
                    ];
                    return names.some((name) => {
                        const normalizedName = normalizeArtistName(name || '');
                        return normalizedName === targetName
                            || ` ${normalizedName} `.includes(` ${targetName} `);
                    });
                });
                matches.push(...events.map((event) => ({ artist: artist.name, event })));
            }

            spotifyTours = matches.sort((a, b) => {
                const dateA = new Date(a.event.dates?.start?.localDate || 0);
                const dateB = new Date(b.event.dates?.start?.localDate || 0);
                return dateA - dateB;
            });
            spotifySearchComplete = true;
        } catch (error) {
            console.error('Error searching top artists tours:', error);
            spotifyError = error.message || 'Could not search for your artists. Please try again.';
        } finally {
            spotifySearching = false;
            spotifySearchProgress = '';
        }
    }

    async function saveTourEvent(event) {
        if (!user || auth.currentUser?.uid !== user.uid || !event.id || savingEventId) return;

        if (savedEventIds.has(event.id)) {
            saveMessage = 'This concert is already saved to your account.';
            return;
        }

        savingEventId = event.id;
        saveMessage = '';
        try {
            const userEventsQuery = query(
                collection(db, 'saved_events'),
                where('userId', '==', user.uid)
            );
            const existingEvents = await getDocs(userEventsQuery);
            const existingEvent = existingEvents.docs.find(
                (savedEvent) => savedEvent.data().eventId === event.id
            );
            if (existingEvent) {
                const existingData = { ...existingEvent.data(), id: existingEvent.id };
                savedEvents = [
                    ...savedEvents.filter((savedEvent) => savedEvent.id !== existingEvent.id),
                    existingData
                ].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
                savedEventIds = new Set([...savedEventIds, event.id]);
                saveMessage = 'This concert is already saved to your account.';
                return;
            }

            const venue = event._embedded?.venues?.[0];
            const eventData = {
                userId: user.uid,
                eventId: event.id,
                name: event.name || 'Concert',
                date: event.dates?.start?.localDate || 'Unavailable',
                time: event.dates?.start?.localTime || 'Unavailable',
                venue: venue?.name || 'Unavailable',
                address: venue?.address?.line1 || 'Unavailable',
                url: event.url || null,
                savedAt: serverTimestamp()
            };
            const savedRef = await addDoc(collection(db, 'saved_events'), eventData);
            savedEvents = [...savedEvents, { ...eventData, id: savedRef.id }]
                .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
            savedEventIds = new Set([...savedEventIds, event.id]);
            saveMessage = 'Concert saved to your account.';
        } catch (error) {
            console.error('Error saving tour event:', error);
            saveMessage = 'Could not save this concert. Please try again.';
        } finally {
            savingEventId = null;
        }
    }

    async function removeSavedEvent(eventId) {
        if (!user || auth.currentUser?.uid !== user.uid) return;

        deletingEventId = eventId;
        savedEventsError = '';
        try {
            await deleteDoc(doc(db, 'saved_events', eventId));
            savedEvents = savedEvents.filter((savedEvent) => savedEvent.id !== eventId);
            savedEventIds = new Set(
                savedEvents.map((savedEvent) => savedEvent.eventId).filter(Boolean)
            );
        } catch (error) {
            console.error('Error removing saved event:', error);
            savedEventsError = 'Could not remove this event. Please try again.';
        } finally {
            deletingEventId = null;
        }
    }
</script>

<Navbar />

<main>
    {#if loading}
        <div class="account-shell"><p>Loading account...</p></div>
    {:else if user}
        <div class="account-shell">
            <header class="account-header">
                <p class="eyebrow">YOUR ACCOUNT</p>
                <h1>Welcome, {user.displayName || 'there'}.</h1>
                <p class="account-intro">Keep your favorite live shows close, and discover who’s touring nearby.</p>
                {#if !user.displayName}
                    <p class="profile-hint">Your display name is not set. <a href="/settings">Set it in Settings</a>.</p>
                {/if}
            </header>

            <div class="account-tabs" role="tablist" aria-label="Account content">
                <button
                    id="saved-tab"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'saved'}
                    aria-controls="saved-panel"
                    class:active={activeTab === 'saved'}
                    on:click={() => (activeTab = 'saved')}
                >
                    Saved concerts <span>{savedEvents.length}</span>
                </button>
                <button
                    id="spotify-tab"
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'spotify'}
                    aria-controls="spotify-panel"
                    class:active={activeTab === 'spotify'}
                    on:click={() => (activeTab = 'spotify')}
                >
                    Spotify tours
                </button>
            </div>

            {#if activeTab === 'saved'}
                <div id="saved-panel" role="tabpanel" tabindex="0" aria-labelledby="saved-tab" class="account-panel">
                    <div class="panel-heading">
                        <div>
                            <h2>Saved concerts</h2>
                            <p>Your personal list of shows you don’t want to miss.</p>
                        </div>
                    </div>
                    {#if savedEventsError}
                        <p class="notice error" role="alert">{savedEventsError}</p>
                    {/if}
                    {#if savedEvents.length}
                        <ul class="saved-events">
                            {#each savedEvents as event (event.id)}
                                <li class="event-card">
                                    <div class="event-date">
                                        <span>{event.date || 'Date TBA'}</span>
                                    </div>
                                    <div class="event-info">
                                        <h3>{event.name || 'Concert'}</h3>
                                        <p>{event.venue || 'Venue unavailable'} · {event.address || 'Address unavailable'}</p>
                                        <p class="event-time">{event.time || 'Time unavailable'}</p>
                                        {#if event.url}
                                            <a href={event.url} target="_blank" rel="noreferrer">View tickets</a>
                                        {/if}
                                    </div>
                                    <button
                                        type="button"
                                        class="button button-quiet"
                                        on:click={() => removeSavedEvent(event.id)}
                                        disabled={deletingEventId === event.id}
                                    >
                                        {deletingEventId === event.id ? 'Removing...' : 'Remove'}
                                    </button>
                                </li>
                            {/each}
                        </ul>
                    {:else if !savedEventsError}
                        <div class="empty-state">
                            <h3>No saved concerts yet</h3>
                            <p>Explore nearby shows and save the ones you want to remember.</p>
                            <a class="button button-primary" href="/">Explore concerts</a>
                        </div>
                    {/if}
                </div>
            {:else}
                <div id="spotify-panel" role="tabpanel" tabindex="0" aria-labelledby="spotify-tab" class="account-panel">
                    <div class="panel-heading">
                        <div>
                            <h2>Tours for your Spotify artists</h2>
                            <p>Discover nearby shows based on the artists you listen to most.</p>
                        </div>
                        {#if spotifyConnected && spotifyArtists.length}
                            <button
                                type="button"
                                class="button button-primary"
                                on:click={findTopArtistTours}
                                disabled={spotifySearching || spotifyLoading}
                            >
                                {spotifySearching ? 'Searching...' : 'Find nearby tours'}
                            </button>
                        {/if}
                    </div>
                    {#if spotifyError}
                        <p class="notice error" role="alert">{spotifyError}</p>
                    {/if}
                    {#if spotifyConnected}
                        <p class="spotify-caption">Searching within 50 miles using your top artists from the last six months.</p>
                        {#if spotifyArtists.length}
                            <div class="artist-chips" aria-label="Your top artists">
                                {#each spotifyArtists as artist (artist.id)}
                                    <span>{artist.name}</span>
                                {/each}
                            </div>
                            {#if spotifySearchProgress}
                                <p class="search-progress" aria-live="polite">{spotifySearchProgress}</p>
                            {/if}
                            {#if spotifySearchComplete && !spotifyTours.length}
                                <div class="empty-state"><h3>No nearby tours found</h3><p>Try again later as new shows are announced.</p></div>
                            {/if}
                            {#if spotifyTours.length}
                                <ul class="tour-results">
                                    {#each spotifyTours as result (`${result.artist}-${result.event.id}`)}
                                        <li class="event-card">
                                            <div class="event-info">
                                                <span class="artist-label">{result.artist}</span>
                                                <h3>{result.event.name}</h3>
                                                <p>{result.event.dates?.start?.localDate || 'Date unavailable'} · {result.event._embedded?.venues?.[0]?.name || 'Venue unavailable'}</p>
                                                {#if result.event.url}
                                                    <a href={result.event.url} target="_blank" rel="noreferrer">View tickets</a>
                                                {/if}
                                            </div>
                                            <button
                                                type="button"
                                                class="button"
                                                class:button-primary={!savedEventIds.has(result.event.id)}
                                                class:button-quiet={savedEventIds.has(result.event.id)}
                                                disabled={savedEventIds.has(result.event.id) || Boolean(savingEventId)}
                                                on:click={() => saveTourEvent(result.event)}
                                            >
                                                {savedEventIds.has(result.event.id)
                                                    ? 'Already saved'
                                                    : savingEventId === result.event.id
                                                        ? 'Saving...'
                                                        : 'Save concert'}
                                            </button>
                                        </li>
                                    {/each}
                                </ul>
                            {/if}
                            {#if saveMessage}
                                <p class="notice" role="status">{saveMessage}</p>
                            {/if}
                        {:else if !spotifyLoading}
                            <div class="empty-state"><h3>No top artists to show yet</h3><p>Listen to more music on Spotify and check back here.</p></div>
                        {/if}
                    {:else if spotifyLoading}
                        <p>Checking Spotify connection...</p>
                    {:else}
                        <div class="empty-state">
                            <h3>Connect your Spotify account</h3>
                            <p>Link Spotify in Settings to find nearby concerts for your favorite artists.</p>
                            <a class="button button-primary" href="/settings">Go to Settings</a>
                        </div>
                    {/if}
                </div>
            {/if}
        </div>
    {:else}
        <div class="account-shell empty-state">
            <p class="eyebrow">MELODY MAP</p>
            <h1>Your concerts, all in one place.</h1>
            <p>Please sign in to view your saved concerts and personalized tour suggestions.</p>
            <a class="button button-primary" href="/Login">Sign in</a>
        </div>
    {/if}
</main>

<style>
    main {
        min-height: calc(100vh - 76px);
        padding: 3.5rem 1.5rem 5rem;
        background: var(--color-canvas);
    }

    .account-shell {
        width: min(100%, 980px);
        margin: 0 auto;
    }

    .account-header {
        margin-bottom: 2.5rem;
    }

    .eyebrow,
    .artist-label {
        color: var(--color-accent);
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
    }

    .account-header h1 {
        margin: 0.5rem 0;
        font-size: clamp(2rem, 5vw, 3.25rem);
        letter-spacing: -0.045em;
    }

    .account-intro,
    .profile-hint,
    .panel-heading p,
    .spotify-caption {
        color: var(--color-muted);
    }

    .account-tabs {
        display: flex;
        gap: 1.75rem;
        border-bottom: 1px solid var(--color-border);
    }

    .account-tabs button {
        display: inline-flex;
        align-items: center;
        gap: 0.55rem;
        padding: 0.9rem 0;
        color: var(--color-muted);
        background: none;
        border: 0;
        border-bottom: 2px solid transparent;
        border-radius: 0;
    }

    .account-tabs button.active {
        color: var(--color-ink);
        border-bottom-color: var(--color-accent);
    }

    .account-tabs span {
        min-width: 1.5rem;
        padding: 0.1rem 0.4rem;
        border-radius: 99px;
        background: var(--color-soft);
        font-size: 0.75rem;
        text-align: center;
    }

    .account-panel {
        padding-top: 1.75rem;
    }

    .panel-heading {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-bottom: 1.25rem;
    }

    .panel-heading h2 {
        margin-bottom: 0.35rem;
    }

    .saved-events,
    .tour-results {
        display: grid;
        gap: 0.75rem;
        margin: 1.25rem 0;
        padding: 0;
        list-style: none;
    }

    .event-card {
        display: flex;
        align-items: center;
        gap: 1rem;
        padding: 1.2rem;
        border: 1px solid var(--color-border);
        border-radius: var(--radius-card);
        background: var(--color-surface);
        box-shadow: var(--shadow-card);
    }

    .event-date {
        display: grid;
        flex: 0 0 5.25rem;
        min-height: 4.5rem;
        place-items: center;
        padding: 0.5rem;
        border-radius: 0.75rem;
        background: var(--color-soft);
        color: var(--color-ink);
        font-size: 0.8rem;
        font-weight: 700;
        text-align: center;
    }

    .event-info {
        flex: 1;
        min-width: 0;
    }

    .event-info h3 {
        margin: 0.25rem 0;
    }

    .event-info p,
    .event-time {
        margin: 0.25rem 0 0.5rem;
        color: var(--color-muted);
    }

    .artist-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin: 1rem 0 1.5rem;
    }

    .artist-chips span {
        padding: 0.45rem 0.75rem;
        border: 1px solid var(--color-border);
        border-radius: 99px;
        background: var(--color-surface);
        color: var(--color-muted);
        font-size: 0.85rem;
    }

    .artist-label {
        letter-spacing: 0.06em;
    }

    .button {
        flex: 0 0 auto;
        padding: 0.65rem 0.9rem;
        border: 1px solid transparent;
        border-radius: 0.6rem;
        font-size: 0.9rem;
    }

    .button-primary {
        color: #fff;
        background: var(--color-accent);
    }

    .button-quiet {
        color: var(--color-muted);
        background: var(--color-soft);
    }

    .button:disabled {
        cursor: not-allowed;
        opacity: 0.7;
    }

    .empty-state {
        display: grid;
        justify-items: center;
        gap: 0.65rem;
        padding: 3rem 1.5rem;
        border: 1px dashed var(--color-border);
        border-radius: var(--radius-card);
        background: var(--color-surface);
        text-align: center;
    }

    .empty-state p {
        max-width: 32rem;
        color: var(--color-muted);
    }

    .notice {
        margin: 1rem 0;
        color: var(--color-muted);
    }

    .notice.error {
        color: var(--color-danger);
    }

    @media (max-width: 640px) {
        main {
            padding: 2rem 1rem 3rem;
        }

        .panel-heading,
        .event-card {
            align-items: flex-start;
        }

        .event-card {
            flex-wrap: wrap;
        }

        .event-info {
            flex-basis: calc(100% - 6.25rem);
        }

        .event-card > .button {
            margin-left: auto;
        }
    }
</style>
