<script>
    import Navbar from '$lib/components/Navbar.svelte';
    import { browser } from "$app/environment";
    import { auth } from '$lib/firebase.client.js';
    import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
    import { goto } from '$app/navigation';

    let email = '';
    let password = '';
    let isSignUp = false; // Toggle between login and sign up mode
    let errorMessage = '';

    // Handle form submission based on the login or signup mode
    async function submitForm() {
        try {
            if (!email || !password) {
                errorMessage = 'Please fill in both fields.';
                return;
            }

            if (isSignUp) {
                // Sign up a new user
                await createUserWithEmailAndPassword(auth, email, password);
                alert('Account created successfully! You can now log in.');
                isSignUp = false; // Switch back to login mode
            } else {
                // Log in an existing user
                await signInWithEmailAndPassword(auth, email, password);
                goto('/account'); // Redirect after successful login
            }
        } catch (error) {
            errorMessage = error.message; // Display error message
        }
    }

    // Handle form submission
    function handleSubmit(event) {
        event.preventDefault(); // Prevent form from refreshing the page
        submitForm();
    }
</script>

<Navbar />

<div class="auth-container">
    <h1>{isSignUp ? 'Sign up' : 'Login'}</h1>

    <form on:submit={handleSubmit}>
        <label>
            Email
            <input type="email" bind:value={email} placeholder="Email" required />
        </label>
        <label>
            Password
            <input type="password" bind:value={password} placeholder="Password" required />
        </label>
        {#if errorMessage}
            <p class="error">{errorMessage}</p>
        {/if}
        <button type="submit">{isSignUp ? 'Sign up' : 'Login'}</button>
    </form>

    <p>
        {isSignUp
            ? 'Already have an account?'
            : 'Don’t have an account?'}
        <button type="button" on:click={() => (isSignUp = !isSignUp)} class="toggle-link">
            {isSignUp ? 'Log in' : 'Sign up'}
        </button>
    </p>
</div>

<style>
    .auth-container {
        width: min(calc(100% - 2rem), 440px);
        margin: clamp(3rem, 9vh, 7rem) auto;
        padding: clamp(1.5rem, 5vw, 2.75rem);
        border: 1px solid var(--color-border);
        border-radius: 1.25rem;
        background: var(--color-surface);
        box-shadow: 0 18px 50px rgb(23 32 51 / 8%);
        text-align: left;
    }

    .auth-container h1 {
        margin-bottom: 0.5rem;
        font-size: 2rem;
        text-align: center;
    }

    .auth-container form > label {
        display: block;
        margin: 1.25rem 0;
        color: var(--color-muted);
        font-size: 0.9rem;
        font-weight: 600;
    }

    .auth-container input {
        width: 100%;
        min-height: 48px;
        padding: 0.75rem 0.85rem;
        margin-top: 0.45rem;
        border: 1px solid var(--color-border);
        border-radius: 0.65rem;
        background: var(--color-surface);
        color: var(--color-ink);
    }

    .auth-container form button[type="submit"] {
        width: 100%;
        min-height: 48px;
        margin-top: 0.5rem;
        border: 0;
        border-radius: 0.65rem;
        background: var(--color-accent);
        color: #fff;
        font-weight: 700;
    }

    .auth-container form button[type="submit"]:hover {
        background: var(--color-accent-hover);
    }

    .error {
        color: var(--color-danger);
        margin-bottom: 1rem;
    }

    .auth-container > p {
        margin-top: 1rem;
        color: var(--color-muted);
        text-align: center;
    }

    .toggle-link {
        background: none;
        border: none;
        color: var(--color-accent);
        cursor: pointer;
        text-decoration: underline;
        font-size: inherit;
        padding: 0;
    }

    .toggle-link:hover {
        color: var(--color-accent-hover);
        text-decoration: none;
        background: transparent;
    }
</style>