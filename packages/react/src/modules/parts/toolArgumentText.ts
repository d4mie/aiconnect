// The text of a tool call's arguments on its step line. A model sometimes writes a `<value#…>` token in
// front of the real query or path, as the chat on tensorpass.app showed (#1723). The line shows the real
// text. A value that is only that token reads as a hidden value, so the visitor is not left with the raw
// token.

const VALUE_PLACEHOLDER = /<value#[0-9a-fA-F]+>/g;
const VALUE_PLACEHOLDER_ONCE = /<value#[0-9a-fA-F]+>/;

// One argument as the step line shows it, or null when the call sent nothing to show.
export function shownArgument(value: unknown, hidden: string): string | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  const stripped = raw.replace(VALUE_PLACEHOLDER, ' ').replace(/\s+/g, ' ').trim();
  if (stripped) {
    return stripped;
  }
  return VALUE_PLACEHOLDER_ONCE.test(raw) ? hidden : null;
}

// The arguments of a call as one line, whole.
export function argumentText(args: Record<string, unknown>, hidden: string): string {
  return Object.entries(args)
    .map(([name, value]) => {
      const shown = shownArgument(value, hidden);
      return shown === null ? null : `${name} ${shown}`;
    })
    .filter((part) => part !== null)
    .join(', ');
}

// A plain object of arguments, as opposed to an array, null or a value that is not an object.
function isArgumentObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// A value with the keys of every object inside it in one order, so the same arguments written in another key order
// read the same.
function orderedKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(orderedKeys);
  }
  if (isArgumentObject(value)) {
    return Object.fromEntries(Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, nested]) => [name, orderedKeys(nested)]));
  }
  return value;
}

// The cleaned arguments of a call as a key that tells two calls apart, however long they are and whatever the order
// of their keys. The line joins the arguments with commas, so two different calls can read the same there:
// `{ query: 'returns, path refunds' }` and `{ query: 'returns', path: 'refunds' }`. The key keeps each name with its
// own value, so those two calls get different keys.
export function argumentRetryKey(args: Record<string, unknown>, hidden: string): string {
  return JSON.stringify(Object.entries(args)
    .map(([name, value]) => {
      const shown = shownArgument(orderedKeys(value), hidden);
      return shown === null ? null : [name, shown];
    })
    .filter((part) => part !== null)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

const SUMMARY_LENGTH = 60;

// The arguments of a call as the step line shows them, cut by characters so an emoji at the cut stays whole.
export function argumentSummary(args: Record<string, unknown>, hidden: string): string {
  const summary = argumentText(args, hidden);
  // Cut by characters, as the address labels of the answer are, so an emoji or a rare CJK character at the cut is
  // not split into half of a surrogate pair, which the row would draw as a replacement character. A character takes
  // one or two UTF-16 units, so this start of a long argument always holds enough of them to find the cut.
  const characters = [...summary.slice(0, 2 * SUMMARY_LENGTH + 1)];
  return characters.length > SUMMARY_LENGTH ? `${characters.slice(0, SUMMARY_LENGTH - 1).join('')}…` : summary;
}
