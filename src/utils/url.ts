/** Site base path, always ending with `/`. */
export function siteBase(): string {
  return import.meta.env.BASE_URL.endsWith('/')
    ? import.meta.env.BASE_URL
    : `${import.meta.env.BASE_URL}/`;
}

/** Join the site base with a relative path such as `translations/foo/`. */
export function withBase(path = ''): string {
  return `${siteBase()}${path.replace(/^\//, '')}`;
}
