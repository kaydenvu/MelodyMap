<script>
    import { writable } from 'svelte/store';
    import { auth } from '$lib/firebase.client.js';
    import { getAuth, updateProfile } from 'firebase/auth';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation'; // For navigation after save
  
    let newDisplayName = writable('');
    let currentDisplayName = writable('');
    let isSaving = writable(false);
    let errorMessage = writable('');
    let successMessage = writable('');
    let user = writable(null); // Store for user info
    let spotifyConnected = false;
    let spotifyArtists = [];
    let spotifyLoading = false;
    let spotifySearching = false;
    let spotifyError = '';
    let spotifyNotice = '';
    let spotifyTours = [];
    let spotifySearchProgress = '';
  
    onMount(() => {
      const unsubscribe = auth.onAuthStateChanged((currentUser) => {
        if (currentUser) {
          user.set(currentUser); // Set the user when authenticated
          currentDisplayName.set(currentUser.displayName || 'No display name set');
          newDisplayName.set(currentUser.displayName || '');
          loadSpotifyConnection();
        } else {
          user.set(null); // Handle the case where no user is logged in
          spotifyConnected = false;
          spotifyArtists = [];
          spotifyTours = [];
        }
      });
  
      const callbackResult = new URLSearchParams(window.location.search).get('spotify');
      if (callbackResult === 'connected') {
        spotifyNotice = 'Spotify connected successfully.';
      } else if (callbackResult === 'denied') {
        spotifyError = 'Spotify access was not approved.';
      } else if (callbackResult === 'error') {
        spotifyError = 'Could not connect Spotify. Please try again.';
      }
      if (callbackResult) {
        goto('/settings', { replaceState: true, keepFocus: true, noScroll: true });
      }

      // Clean up the listener when the component is destroyed
      return () => unsubscribe();
    });

    async function loadSpotifyConnection() {
      spotifyLoading = true;
      spotifyError = '';
      try {
        const response = await fetch('/api/spotify/top-artists');
        const data = await response.json();
        if (response.status === 401) {
          spotifyConnected = false;
          spotifyArtists = [];
          spotifyError = data.error || 'Reconnect your Spotify account.';
          return;
        }
        if (!response.ok) {
          throw new Error(data.error || 'Could not check the Spotify connection.');
        }
        spotifyConnected = data.connected;
        spotifyArtists = data.artists || [];
      } catch (error) {
        console.error('Error loading Spotify account:', error);
        spotifyError = error.message || 'Could not check the Spotify connection.';
      } finally {
        spotifyLoading = false;
      }
    }

    async function disconnectSpotify() {
      spotifyLoading = true;
      spotifyError = '';
      spotifyNotice = '';
      try {
        const response = await fetch('/api/spotify/disconnect', { method: 'POST' });
        if (!response.ok) {
          throw new Error('Could not disconnect Spotify. Please try again.');
        }
        spotifyConnected = false;
        spotifyArtists = [];
        spotifyTours = [];
        spotifyNotice = 'Spotify disconnected.';
      } catch (error) {
        console.error('Error disconnecting Spotify:', error);
        spotifyError = error.message || 'Could not disconnect Spotify.';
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
      spotifyError = '';
      spotifyNotice = '';
      spotifyTours = [];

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
            const eventArtistNames = [
              event.name,
              ...(event._embedded?.attractions || []).map((attraction) => attraction.name)
            ];
            return eventArtistNames.some((name) => {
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
        spotifyNotice = spotifyTours.length
          ? `Found ${spotifyTours.length} nearby event${spotifyTours.length === 1 ? '' : 's'} for your top artists.`
          : 'No nearby events were found for your top artists.';
      } catch (error) {
        console.error('Error searching top artists tours:', error);
        spotifyError = error.message || 'Could not search for your artists. Please try again.';
      } finally {
        spotifySearching = false;
        spotifySearchProgress = '';
      }
    }
  
    const updateUserName = async () => {
      const name = $newDisplayName.trim();
      if (!name) {
        errorMessage.set('Display name cannot be empty.');
        return;
      }
  
      try {
        isSaving.set(true);
        const currentUser = $user;
        if (currentUser) {
          await updateProfile(currentUser, { displayName: name });
          currentDisplayName.set(name);
          successMessage.set('Display name updated successfully!');
          errorMessage.set('');
          newDisplayName.set(name);
        }
      } catch (error) {
        console.error('Error updating display name:', error);
        errorMessage.set('Failed to update display name. Please try again.');
      } finally {
        isSaving.set(false);
      }
    };
  
    const clearUserName = async () => {
      try {
        const currentUser = $user;
        if (currentUser) {
          await updateProfile(currentUser, { displayName: '' }); // Clear the username
          currentDisplayName.set('No display name set');
          newDisplayName.set('');
          successMessage.set('Display name cleared successfully!');
          errorMessage.set('');
        }
      } catch (error) {
        console.error('Error clearing display name:', error);
        errorMessage.set('Failed to clear display name. Please try again.');
      }
    };

     // Navigate back to homepage
    const goToHomepage = () => {
        goto('/'); // Navigate to the homepage
    };
  </script>
  
  <main class="settings-page">
    <h1>Account Settings</h1>
  
    {#if $successMessage}
      <div class="alert success">
        <p>{$successMessage}</p>
      </div>
    {/if}
  
    {#if $errorMessage}
      <div class="alert error">
        <p>{$errorMessage}</p>
      </div>
    {/if}
  
    {#if $user}
      <section class="profile-section">
        <h2>Update Display Name</h2>
        <p>Current display name: <strong>{$currentDisplayName}</strong></p>
  
        <input
          type="text"
          bind:value={$newDisplayName}
          placeholder="Enter new display name"
          disabled={$isSaving}
        />
  
        <button
          on:click={updateUserName}
          disabled={$isSaving || $newDisplayName.trim() === ''}
        >
          {#if $isSaving}
            Saving...
          {:else}
            Save Changes
          {/if}
        </button>
      </section>
  
      <!-- Clear username section -->
      <section class="clear-username-section">
        <h2>Clear Display Name</h2>
        <p>If you'd like to remove your display name, you can clear it here.</p>
  
        <button
          on:click={clearUserName}
          class="clear-button"
          disabled={$isSaving}
        >
          Clear Display Name
        </button>
      </section>

      <section class="spotify-section">
        <h2>Spotify</h2>
        {#if spotifyError}
          <div class="alert error"><p>{spotifyError}</p></div>
        {/if}
        {#if spotifyNotice}
          <div class="alert success"><p>{spotifyNotice}</p></div>
        {/if}
        {#if spotifyConnected}
          <p>Spotify is connected. Your top artists are based on your listening history from the last six months.</p>
          {#if spotifyArtists.length}
            <ol>
              {#each spotifyArtists as artist (artist.id)}
                <li>{artist.name}</li>
              {/each}
            </ol>
            <button on:click={findTopArtistTours} disabled={spotifySearching || spotifyLoading}>
              {spotifySearching ? 'Searching...' : 'Find Nearby Tours'}
            </button>
            {#if spotifySearchProgress}
              <p aria-live="polite">{spotifySearchProgress}</p>
            {/if}
            {#if spotifyTours.length}
              <ul class="tour-results">
                {#each spotifyTours as result (`${result.artist}-${result.event.id}`)}
                  <li>
                    <h3>{result.artist}</h3>
                    <p>{result.event.name}</p>
                    <p>Date: {result.event.dates?.start?.localDate || 'Unavailable'}</p>
                    <p>Venue: {result.event._embedded?.venues?.[0]?.name || 'Unavailable'}</p>
                    {#if result.event.url}
                      <p><a href={result.event.url} target="_blank" rel="noreferrer">Tickets</a></p>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          {:else if !spotifyLoading}
            <p>Spotify did not return any top artists for this account yet.</p>
          {/if}
          <button on:click={disconnectSpotify} class="disconnect-spotify" disabled={spotifyLoading || spotifySearching}>
            {spotifyLoading ? 'Please wait...' : 'Disconnect Spotify'}
          </button>
        {:else}
          <p>Connect Spotify to find nearby concerts for your top artists.</p>
          <a class="spotify-connect" href="/api/spotify/connect">
            {spotifyLoading ? 'Checking Spotify...' : 'Connect Spotify'}
          </a>
        {/if}
      </section>

       <!-- Button to go back to homepage -->
    <section class="go-home">
        <button on:click={goToHomepage} class="back-home-button">
            Back to Homepage
        </button>
    </section>
    {:else}
      <p>Please sign in to update your settings.</p>
    {/if}
  
    <section class="other-settings">
      <h2>Other Settings</h2>
      <p>Coming soon...</p>
    </section>
  </main>
  
  <style>
    .settings-page {
      max-width: 500px;
      margin: 0 auto;
      padding: 2rem;
    }
  
    h1 {
      text-align: center;
      margin-bottom: 1.5rem;
    }
  
    .alert {
      padding: 10px;
      margin-bottom: 1rem;
      border-radius: 5px;
    }
  
    .alert.success {
      background-color: #d4edda;
      color: #155724;
    }
  
    .alert.error {
      background-color: #f8d7da;
      color: #721c24;
    }
  
    .profile-section {
      margin-bottom: 2rem;
    }

    .spotify-section {
      margin: 2rem 0;
    }

    .spotify-section ol,
    .tour-results {
      margin: 1rem 0;
      padding-left: 1.5rem;
    }

    .tour-results li {
      margin-bottom: 1rem;
      padding: 1rem;
      border: 1px solid #ccc;
      border-radius: 6px;
      list-style: none;
    }

    .spotify-connect {
      display: inline-block;
      margin-top: 0.75rem;
      padding: 10px 15px;
      border-radius: 5px;
      background: #1db954;
      color: white;
      text-decoration: none;
    }

    .disconnect-spotify {
      margin-top: 1rem;
      background-color: #dc3545;
    }
  
    input {
      width: 100%;
      padding: 10px;
      margin-bottom: 1rem;
      border: 1px solid #ccc;
      border-radius: 5px;
      font-size: 1rem;
    }
  
    button {
      padding: 10px 15px;
      background-color: #007bff;
      color: white;
      border: none;
      border-radius: 5px;
      cursor: pointer;
    }
  
    button:disabled {
      background-color: #ccc;
    }
  
    .clear-username-section {
      margin-top: 2rem;
    }
  
    .clear-button {
      background-color: #dc3545;
      color: white;
      border: none;
      padding: 10px 15px;
      border-radius: 5px;
      cursor: pointer;
    }
  
    .clear-button:hover {
      background-color: #c82333;
    }

    .go-home {
      margin-top: 2rem;
      text-align: center;
    }

    .back-home-button {
      background-color: #28a745;
      color: white;
      padding: 10px 15px;
      border-radius: 5px;
      cursor: pointer;
    }

    .back-home-button:hover {
      background-color: #218838;
    }
    .other-settings {
      margin-top: 2rem;
    }
  </style>
  