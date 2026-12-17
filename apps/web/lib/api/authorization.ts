// Credentials come from the incoming request, never a shared privileged server token.
export function authorization(header: string | null) {
  if (!header) return;
  if (/^Bearer [!-~]{32,256}$/i.test(header)) return header;
  if (!header.startsWith("Basic ")) return;
  const value = Buffer.from(header.slice(6), "base64").toString();
  const match = /^workflow:([!-~]{32,256})$/.exec(value);
  if (match) return `Bearer ${match[1]}`;
}
