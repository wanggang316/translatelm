// @ts-check
import { defineConfig } from 'astro/config';

const isGitHubActions = process.env.GITHUB_ACTIONS === 'true';
const repository = process.env.GITHUB_REPOSITORY?.split('/')[1];
const site =
  process.env.SITE_URL ||
  (isGitHubActions && repository && process.env.GITHUB_REPOSITORY_OWNER
    ? `https://${process.env.GITHUB_REPOSITORY_OWNER}.github.io/${repository}`
    : undefined);
const base = (() => {
  if (site) {
    const pathname = new URL(site).pathname.replace(/\/$/, '');
    return pathname || '/';
  }

  return isGitHubActions && repository ? `/${repository}` : '/';
})();

// https://astro.build/config
export default defineConfig({
  site,
  base,
  vite: {
    build: {
      rollupOptions: {
        onwarn(warning, warn) {
          if (
            warning.message?.includes('matchHostname') &&
            warning.message?.includes('never used')
          ) {
            return;
          }
          warn(warning);
        },
      },
    },
  },
  markdown: {
    shikiConfig: {
      // light theme matching the cream/teal paper aesthetic (as on bhugo.dev)
      theme: 'vitesse-light',
      wrap: false,
      langAlias: {
        snippet: 'plaintext',
      },
    },
  },
});
