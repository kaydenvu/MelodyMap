<!-- Navbar.svelte -->

<script>
  import { signOut } from "firebase/auth";
  import { auth } from "$lib/firebase.client.js";
  import { getContext, onMount } from "svelte";
  import { page } from "$app/stores";

  const { theme, toggleTheme } = getContext('theme');
  let user = null;
  let menuOpen = false;
  
  onMount(() => {
    const unsubscribe = auth.onAuthStateChanged((u) => {
      user = u;
    });
    return unsubscribe;
  });

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      menuOpen = false;
    } catch (error) {
      console.error("Sign out error: ", error);
    }
  };
</script>

<nav>
  <div class="nav-inner">
    <a class="brand" href="/" aria-label="Melody Map home" on:click={() => (menuOpen = false)}>
      <span class="brand-mark" aria-hidden="true">M</span>
      <span class="brand-name">Melody Map</span>
    </a>
    <button
      type="button"
      class="mobile-toggle"
      aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
      aria-expanded={menuOpen}
      on:click={() => (menuOpen = !menuOpen)}
    >
      <span></span><span></span><span></span>
    </button>
    <ul class:open={menuOpen} class="nav-links">
      <li><a href="/" class:active={$page.url.pathname === '/'} on:click={() => (menuOpen = false)}>Explore</a></li>
      <li><a href="/about" class:active={$page.url.pathname === '/about'} on:click={() => (menuOpen = false)}>About</a></li>
      <li><a href="/account" class:active={$page.url.pathname === '/account'} on:click={() => (menuOpen = false)}>Account</a></li>
      <li>
        <button
          type="button"
          class="theme-toggle"
          aria-label={`Switch to ${$theme === 'dark' ? 'light' : 'dark'} mode`}
          on:click={toggleTheme}
        >
          {$theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
      </li>
      {#if user}
        <li><a href="/settings" class:active={$page.url.pathname === '/settings'} on:click={() => (menuOpen = false)}>Settings</a></li>
        <li><button on:click={handleSignOut} class="signout-button">Sign out</button></li>
      {:else}
        <li><a href="/Login" class="sign-in-link" on:click={() => (menuOpen = false)}>Sign in</a></li>
      {/if}
    </ul>
  </div>
</nav>

<style>
  nav {
    position: sticky;
    top: 0;
    z-index: 99;
    width: 100%;
    border-bottom: 1px solid var(--color-nav-border);
    background: var(--color-nav-bg);
    backdrop-filter: blur(16px);
  }

  .nav-inner {
    width: min(100% - 3rem, 1440px);
    min-height: 76px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--color-nav-ink);
    text-decoration: none;
  }

  .brand:hover {
    color: var(--color-nav-ink);
    text-decoration: none;
  }

  .brand-mark {
    display: grid;
    width: 36px;
    height: 36px;
    place-items: center;
    border-radius: 0.7rem;
    background: var(--color-accent);
    color: #fff;
    font-family: 'Manrope', sans-serif;
    font-size: 1.1rem;
    font-weight: 800;
  }

  .brand-name {
    font-family: 'Manrope', sans-serif;
    font-size: 1.05rem;
    font-weight: 800;
    letter-spacing: -0.035em;
  }

  .nav-links {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .nav-links li {
    list-style: none;
  }

  .nav-links a,
  .signout-button,
  .theme-toggle {
    display: inline-flex;
    align-items: center;
    min-height: 42px;
    padding: 0.55rem 0.85rem;
    border: 0;
    border-radius: 0.65rem;
    background: transparent;
    color: var(--color-nav-muted);
    text-decoration: none;
    font-size: 0.94rem;
    font-weight: 600;
    transition: background 150ms ease, color 150ms ease;
  }

  .nav-links a:hover,
  .nav-links a.active,
  .signout-button:hover,
  .theme-toggle:hover {
    background: var(--color-nav-hover);
    color: var(--color-nav-ink);
    text-decoration: none;
  }

  .nav-links a.sign-in-link {
    padding-inline: 1.1rem;
    background: var(--color-nav-cta-bg);
    color: var(--color-nav-cta-ink);
  }

  .signout-button,
  .theme-toggle {
    cursor: pointer;
  }

  .theme-toggle {
    border: 0;
  }

  .mobile-toggle {
    display: none;
    width: 42px;
    height: 42px;
    padding: 0.65rem;
    border: 1px solid var(--color-border);
    border-radius: 0.7rem;
    background: var(--color-surface);
  }

  .mobile-toggle span {
    display: block;
    height: 2px;
    margin: 4px 0;
    border-radius: 2px;
    background: var(--color-nav-ink);
  }

  @media (max-width: 720px) {
    .nav-inner {
      width: min(100% - 2rem, 1440px);
      min-height: 68px;
    }

    .mobile-toggle {
      display: block;
    }

    .nav-links {
      position: absolute;
      top: calc(100% + 1px);
      right: 0;
      left: 0;
      display: none;
      align-items: stretch;
      gap: 0.25rem;
      padding: 0.75rem 1rem 1rem;
      border-bottom: 1px solid var(--color-nav-border);
      background: var(--color-surface);
      box-shadow: 0 16px 24px rgb(23 32 51 / 8%);
    }

    .nav-links.open {
      display: flex;
      flex-direction: column;
    }

    .nav-links a,
    .signout-button,
    .theme-toggle {
      width: 100%;
      justify-content: flex-start;
    }
  }
</style>
