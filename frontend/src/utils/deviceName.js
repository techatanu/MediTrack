// Order matters: Edge and Opera also say "Chrome", and Chrome also says "Safari".
const BROWSERS = [
  [/Edg/, "Edge"],
  [/OPR|Opera/, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];
// iPhones say "like Mac OS X" and Android says "Linux", so they come first.
const SYSTEMS = [
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/Android/, "Android"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "Mac"],
  [/Linux/, "Linux"],
];

const match = (list, userAgent) => list.find(([pattern]) => pattern.test(userAgent))?.[1];

/** A readable name such as "Chrome on Android" for a User-Agent string. */
export const deviceName = (userAgent) => {
  const browser = match(BROWSERS, userAgent || "");
  const system = match(SYSTEMS, userAgent || "");
  if (browser && system) return `${browser} on ${system}`;
  return browser || system || "Unknown device";
};
