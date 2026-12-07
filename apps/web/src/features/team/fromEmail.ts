/** Fills in an alias and a display name from an email address, so adding someone takes one field. */
export function fromEmail(email: string): { alias: string; name: string } {
  const local = email.trim().split('@')[0] ?? '';
  const alias = local
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/^[^a-z0-9]+/, '');
  const name = local
    .split(/[._-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
  return { alias, name };
}
