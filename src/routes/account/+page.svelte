<script>
    import Navbar from '$lib/components/Navbar.svelte';
    import { auth, db } from '$lib/firebase.client.js';
    import { onAuthStateChanged } from 'firebase/auth';
    import { collection, deleteDoc, doc, getDocs, query, where } from 'firebase/firestore';
    import { onMount } from 'svelte';

    let user = null;
    let loading = true;
    let savedEvents = [];
    let savedEventsError = '';
    let deletingEventId = null;

    onMount(() => onAuthStateChanged(auth, (currentUser) => {
        user = currentUser;
        loading = false;
        savedEvents = [];
        savedEventsError = '';
        if (currentUser) {
            loadSavedEvents(currentUser.uid);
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
        } catch (error) {
            console.error('Error loading saved events:', error);
            savedEventsError = 'Could not load your saved events. Please try again.';
        }
    }

    async function removeSavedEvent(eventId) {
        if (!user || auth.currentUser?.uid !== user.uid) return;

        deletingEventId = eventId;
        savedEventsError = '';
        try {
            await deleteDoc(doc(db, 'saved_events', eventId));
            savedEvents = savedEvents.filter((savedEvent) => savedEvent.id !== eventId);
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
        <p>Loading account...</p>
    {:else if user}
        <h1>Welcome, {user.displayName || 'user'}!</h1>
        {#if !user.displayName}
            <p>Your display name is not set. <a href="/settings">Click here</a> to set it.</p>
        {/if}

        <section aria-labelledby="saved-events-heading">
            <h2 id="saved-events-heading">Saved Concerts</h2>
            {#if savedEventsError}
                <p role="alert">{savedEventsError}</p>
            {/if}
            {#if savedEvents.length}
                <ul>
                    {#each savedEvents as event (event.id)}
                        <li>
                            <h3>{event.name || 'Concert'}</h3>
                            <p>Date: {event.date || 'Unavailable'}</p>
                            <p>Time: {event.time || 'Unavailable'}</p>
                            <p>Venue: {event.venue || 'Unavailable'}</p>
                            <p>Address: {event.address || 'Unavailable'}</p>
                            {#if event.url}
                                <p><a href={event.url} target="_blank" rel="noreferrer">Tickets</a></p>
                            {/if}
                            <button
                                type="button"
                                on:click={() => removeSavedEvent(event.id)}
                                disabled={deletingEventId === event.id}
                            >
                                {deletingEventId === event.id ? 'Removing...' : 'Remove'}
                            </button>
                        </li>
                    {/each}
                </ul>
            {:else if !savedEventsError}
                <p>You have no saved concerts yet.</p>
            {/if}
        </section>
    {:else}
        <h1>Welcome to Melody Map!</h1>
        <p>Please <a href="/Login">sign in</a> to view your saved concerts.</p>
    {/if}
</main>

<style>
    main {
        padding: 1.5rem;
    }

    section {
        margin-top: 2rem;
    }

    li {
        margin: 1rem 0;
        padding: 1rem;
        list-style: none;
        border: 1px solid #ccc;
        border-radius: 8px;
    }

    button {
        padding: 0.5rem 1rem;
        border: 0;
        border-radius: 4px;
        background: #d9534f;
        color: white;
        cursor: pointer;
    }

    button:disabled {
        cursor: wait;
        opacity: 0.7;
    }
</style>
