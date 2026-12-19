// Runs on `git commit` through the Husky pre-commit hook (.husky/pre-commit),
// which `npm ci` installs (the root `prepare` script). Only staged files are
// checked. Lint errors block the commit; warnings don't (--quiet hides them),
// so the design-token warnings never get in the way.
//
// Each app uses its own ESLint (mobile is on ESLint 8, web on ESLint 9), so
// ESLint runs inside the app's workspace.
module.exports = {
  // Mobile: ESLint includes Prettier (prettier/prettier), so --fix formats too.
  'apps/mobile/src/**/*.{js,jsx,ts,tsx}':
    'npm --workspace=@vineme/mobile exec -- eslint --quiet --fix',

  // Web: ESLint only. Web code isn't Prettier-formatted yet, and formatting a
  // whole file to fix one line would bury the real change.
  'apps/web/**/*.{js,jsx,ts,tsx,mjs}':
    'npm --workspace=@vineme/web exec -- eslint --quiet --fix',

  'packages/**/*.{ts,tsx}': 'prettier --write',
};
