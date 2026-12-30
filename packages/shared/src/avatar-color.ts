/**
 * Which of the six avatar colour pairs (`--vm-color-avatar-1` to `-6` in
 * DESIGN.md) a person gets, so they keep one colour in every app.
 *
 * Always pass the person's `users.id`, never their name or other personal
 * data. The hash is 32-bit FNV-1a over the id's UTF-16 code units, so the
 * web and the mobile app give the same answer for the same id.
 */
export const AVATAR_COLOR_COUNT = 6;

export type AvatarColor = 1 | 2 | 3 | 4 | 5 | 6;

export function avatarColor(personId: string): AvatarColor {
  let hash = 0x811c9dc5;
  for (let i = 0; i < personId.length; i++) {
    hash ^= personId.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return ((hash % AVATAR_COLOR_COUNT) + 1) as AvatarColor;
}
