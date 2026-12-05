<script>
    import { onMount, setContext } from 'svelte';
    import { get, writable } from 'svelte/store';
    import '../app.css';

    const theme = writable('light');

    function applyTheme(nextTheme) {
        theme.set(nextTheme);
        document.documentElement.dataset.theme = nextTheme;
    }

    function getSystemTheme() {
        return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    function toggleTheme() {
        const nextTheme = get(theme) === 'dark' ? 'light' : 'dark';
        localStorage.setItem('melodyMapTheme', nextTheme);
        applyTheme(nextTheme);
    }

    setContext('theme', { theme, toggleTheme });

    onMount(() => {
        const systemPreference = window.matchMedia('(prefers-color-scheme: dark)');
        const savedTheme = localStorage.getItem('melodyMapTheme');
        const selectedTheme = savedTheme === 'dark' || savedTheme === 'light'
            ? savedTheme
            : getSystemTheme();

        applyTheme(selectedTheme);

        function handleSystemPreferenceChange(event) {
            if (localStorage.getItem('melodyMapTheme') !== 'dark'
                && localStorage.getItem('melodyMapTheme') !== 'light') {
                applyTheme(event.matches ? 'dark' : 'light');
            }
        }

        function handleStorageChange(event) {
            if (event.key !== 'melodyMapTheme') return;
            const nextTheme = event.newValue === 'dark' || event.newValue === 'light'
                ? event.newValue
                : getSystemTheme();
            applyTheme(nextTheme);
        }

        systemPreference.addEventListener('change', handleSystemPreferenceChange);
        window.addEventListener('storage', handleStorageChange);
        return () => {
            systemPreference.removeEventListener('change', handleSystemPreferenceChange);
            window.removeEventListener('storage', handleStorageChange);
        };
    });
</script>

<slot />
