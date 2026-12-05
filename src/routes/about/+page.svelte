<script>
    import Navbar from '$lib/components/Navbar.svelte';
</script>

<Navbar />

<main class="about-page">
    <section class="about-hero">
        <p class="eyebrow">ABOUT MELODY MAP</p>
        <h1>Live music should be easy to find.</h1>
        <p class="description">
            Discover concerts around you without checking venue calendars one by one.
            Explore a map, find artists you love, and keep the shows you’re excited about in one place.
        </p>
        <a class="explore-link" href="/">Explore concerts</a>
    </section>

    <section class="creator-card" aria-labelledby="creator-heading">
        <div>
            <p class="eyebrow">THE PERSON BEHIND THE MAP</p>
            <h2 id="creator-heading">Made for music fans.</h2>
        </div>
        <a class="author" href="https://github.com/kaydenvu" target="_blank" rel="noreferrer">
            <img src="cat.jpg" alt="Kayden Vu">
            <span>
                <strong>Kayden Vu</strong>
                <small>Creator of Melody Map · GitHub</small>
            </span>
        </a>
    </section>
</main>

<style>
    .about-page {
        width: min(calc(100% - 3rem), 1120px);
        margin: 0 auto;
        padding: 5rem 0;
    }

    .about-hero {
        padding: clamp(2rem, 7vw, 5.5rem);
        border-radius: 1.5rem;
        background:
            radial-gradient(ellipse at 85% 15%, rgb(91 130 255 / 28%), transparent 35%),
            linear-gradient(135deg, #121b31, #263a68);
        color: #fff;
    }

    .eyebrow {
        margin-bottom: 0.75rem;
        color: #a9c1ff;
        font-size: 0.75rem;
        font-weight: 700;
        letter-spacing: 0.13em;
    }

    .about-hero h1 {
        max-width: 720px;
        margin-bottom: 1rem;
        color: #fff;
        font-size: clamp(2.5rem, 7vw, 4.5rem);
    }

    .description {
        max-width: 620px;
        margin-bottom: 1.75rem;
        color: #d3dcef;
        font-size: 1.1rem;
    }

    .explore-link {
        display: flex;
        width: fit-content;
        padding: 0.75rem 1rem;
        border-radius: 0.65rem;
        background: #fff;
        color: #172033;
        font-weight: 700;
    }

    .creator-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1.5rem;
        margin-top: 1.25rem;
        padding: 1.5rem 2rem;
        border: 1px solid var(--color-border);
        border-radius: 1.1rem;
        background: var(--color-surface);
        box-shadow: var(--shadow-card);
    }

    .creator-card h2 {
        margin: 0;
    }

    .author {
        display: flex;
        align-items: center;
        gap: 0.85rem;
        color: var(--color-ink);
    }

    .author img {
        width: 58px;
        height: 58px;
        border: 2px solid var(--color-border);
        border-radius: 50%;
        object-fit: cover;
    }

    .author span {
        display: grid;
    }

    .author small {
        color: var(--color-muted);
    }

    @media (max-width: 640px) {
        .about-page {
            width: calc(100% - 2rem);
            padding: 2rem 0;
        }

        .creator-card {
            align-items: flex-start;
            flex-direction: column;
            padding: 1.25rem;
        }
    }
</style>

