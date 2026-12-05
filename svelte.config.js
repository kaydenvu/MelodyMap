import adapter from '@sveltejs/adapter-vercel';
import preprocess from 'svelte-preprocess';

const config = {
        // Add any necessary preprocessing options here
        preprocess: preprocess({
                scss: {
                        prependData: `@import 'src/styles/variables.scss';` // Example SCSS variable import
                },
                typescript: true // Enable TypeScript preprocessing
        }),

        kit: {
                adapter: adapter({ runtime: 'nodejs26.x' }),
                // Additional kit options can go here
                alias: {
                        $components: 'src/components',
                        $types: 'src/types',
                        $styles: 'src/styles'
                }
        }
};

export default config;