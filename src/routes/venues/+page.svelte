<script>
    import Navbar from '$lib/components/Navbar.svelte';
</script>
<Navbar />
<main class="venues-page">
    <p class="eyebrow">VENUE DISCOVERY</p>
    <h1>Find a stage worth visiting.</h1>
    <p class="intro">Venue discovery is coming soon. In the meantime, explore the map to find concert venues and upcoming shows near you.</p>
    <a href="/" class="explore-link">Explore concerts</a>
</main>

<style>
    .venues-page {
        display: flex;
        min-height: 60vh;
        flex-direction: column;
        align-items: flex-start;
        justify-content: center;
        width: min(calc(100% - 3rem), 1000px);
        margin: 0 auto;
        padding: 4rem 0;
    }

    .eyebrow {
        margin-bottom: 0.6rem;
        color: var(--color-accent);
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.12em;
    }

    h1 {
        max-width: 720px;
        margin-bottom: 0.9rem;
        font-size: clamp(2.5rem, 7vw, 4.5rem);
    }

    .intro {
        max-width: 600px;
        margin-bottom: 1.5rem;
        color: var(--color-muted);
        font-size: 1.1rem;
    }

    .explore-link {
        padding: 0.75rem 1rem;
        border-radius: 0.65rem;
        background: var(--color-accent);
        color: #fff;
        font-weight: 700;
    }

    @media (max-width: 640px) {
        .venues-page {
            width: calc(100% - 2rem);
            min-height: 55vh;
        }
    }
</style>