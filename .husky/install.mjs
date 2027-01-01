// Installs the Git hooks in .husky/ when you run `npm ci` or `npm install`
// (the root `prepare` script). It does nothing in CI, EAS or Vercel builds,
// or where Husky isn't installed, so it can never break an install.

if (process.env.CI || process.env.NODE_ENV === 'production') {
  process.exit(0);
}

try {
  const { default: husky } = await import('husky');
  const message = husky();
  if (message) console.log(message);
} catch {
  // Husky isn't installed (e.g. a production install). Skip the hooks.
}
