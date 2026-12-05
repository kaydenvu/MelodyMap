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
    let spotifyLoading = false;
    let spotifyError = '';
    let spotifyNotice = '';
  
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
        const response = await fetch('/api/spotify/status');
        const data = await response.json();
        if (response.status === 401) {
          spotifyConnected = false;
          spotifyError = data.error || 'Reconnect your Spotify account.';
          return;
        }
        if (!response.ok) {
          throw new Error(data.error || 'Could not check the Spotify connection.');
        }
        spotifyConnected = data.connected;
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
        spotifyNotice = 'Spotify disconnected.';
      } catch (error) {
        console.error('Error disconnecting Spotify:', error);
        spotifyError = error.message || 'Could not disconnect Spotify.';
      } finally {
        spotifyLoading = false;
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
          <p>Your Spotify account is connected.</p>
          <button on:click={disconnectSpotify} class="disconnect-spotify" disabled={spotifyLoading}>
            {spotifyLoading ? 'Please wait...' : 'Disconnect Spotify'}
          </button>
        {:else}
          <p>Connect Spotify to find concerts for your top artists from the Account page.</p>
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
      width: min(calc(100% - 3rem), 760px);
      min-height: calc(100vh - 76px);
      margin: 0 auto;
      padding: 3rem 0 5rem;
    }
  
    h1 {
      margin-bottom: 2rem;
    }
  
    .alert {
      padding: 0.85rem 1rem;
      margin: 1rem 0;
      border: 1px solid transparent;
      border-radius: 0.75rem;
    }
  
    .alert.success {
      border-color: var(--color-success-border);
      background: var(--color-success-bg);
      color: var(--color-success-ink);
    }
  
    .alert.error {
      border-color: var(--color-error-border);
      background: var(--color-error-bg);
      color: var(--color-danger);
    }
  
    .profile-section,
    .clear-username-section,
    .spotify-section,
    .other-settings {
      margin: 1rem 0;
      padding: 1.4rem;
      border: 1px solid var(--color-border);
      border-radius: var(--radius-card);
      background: var(--color-surface);
      box-shadow: var(--shadow-card);
    }

    .profile-section h2,
    .clear-username-section h2,
    .spotify-section h2,
    .other-settings h2 {
      margin-bottom: 0.5rem;
      font-size: 1.2rem;
    }

    .profile-section p,
    .clear-username-section p,
    .spotify-section p,
    .other-settings p {
      color: var(--color-muted);
    }

    .spotify-section {
      margin-top: 1.25rem;
    }

    .spotify-connect {
      display: inline-block;
      margin-top: 0.35rem;
      padding: 0.7rem 1rem;
      border-radius: 0.65rem;
      background: #168a46;
      color: white;
      text-decoration: none;
      font-weight: 700;
    }

    .disconnect-spotify {
      margin-top: 0.35rem;
      background: #a9353e;
    }
  
    input {
      width: 100%;
      min-height: 46px;
      padding: 0.7rem 0.8rem;
      margin: 0.25rem 0 0.8rem;
      border: 1px solid var(--color-border);
      border-radius: 0.65rem;
      background: var(--color-surface);
      color: var(--color-ink);
    }
  
    button {
      min-height: 42px;
      padding: 0.65rem 0.9rem;
      background: var(--color-accent);
      color: #fff;
      border: none;
      border-radius: 0.65rem;
      cursor: pointer;
      font-weight: 600;
    }
  
    button:disabled {
      background: #a9b5ce;
    }
  
    .clear-username-section {
      margin-top: 1rem;
    }
  
    .clear-button {
      background: #a9353e;
    }
  
    .clear-button:hover {
      background: #842831;
    }

    .go-home {
      margin-top: 1.5rem;
    }

    .back-home-button {
      background: transparent;
      color: var(--color-accent);
      border: 1px solid var(--color-border);
    }

    .back-home-button:hover {
      background: var(--color-soft);
    }

    @media (max-width: 640px) {
      .settings-page {
        width: calc(100% - 2rem);
        padding: 2rem 0 3rem;
      }

      .profile-section,
      .clear-username-section,
      .spotify-section,
      .other-settings {
        padding: 1.1rem;
      }
    }
  </style>
  