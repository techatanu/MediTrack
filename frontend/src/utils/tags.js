/** "Sugar, yearly" -> ['sugar', 'yearly'] */
export const parseTags = (text) => [
  ...new Set(
    text
      .split(',')
      .map((tag) => tag.trim().toLowerCase())
      .filter(Boolean)
  ),
];
