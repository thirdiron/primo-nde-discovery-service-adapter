/**
 * Prepends a campus label prefix to a button label: "NTK:" + "Download PDF" → "NTK: Download PDF".
 *
 * The prefix is shown as is (never translated), trimmed, and joined with one space. An empty
 * prefix returns the label unchanged, and an empty or missing label is returned as is so a button
 * with no text still renders nothing.
 */
export function applyLabelPrefix(prefix: string | null | undefined, label: string): string;
export function applyLabelPrefix(
  prefix: string | null | undefined,
  label: string | undefined
): string | undefined;
export function applyLabelPrefix(
  prefix: string | null | undefined,
  label: string | undefined
): string | undefined {
  const trimmedPrefix = (prefix ?? '').trim();
  if (!trimmedPrefix || !label) {
    return label;
  }
  return `${trimmedPrefix} ${label}`;
}
