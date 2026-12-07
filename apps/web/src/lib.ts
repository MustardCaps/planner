/** "ed, vic ,ed" -> ["ed", "vic"] */
export const parseAliases = (text: string): string[] => [
  ...new Set(
    text
      .split(/[,\s]+/)
      .map((a) => a.trim())
      .filter(Boolean),
  ),
];
export const joinAliases = (aliases: readonly string[]): string => aliases.join(', ');
