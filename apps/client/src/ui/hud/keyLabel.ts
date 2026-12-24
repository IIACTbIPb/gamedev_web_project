/** «KeyF» → «F»: как клавиша подписана на экране. */
export const getKeyLabel = (keys: readonly string[]): string =>
  keys[0]?.replace(/^(Key|Digit)/, '') ?? '?';
