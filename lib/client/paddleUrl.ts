/** Only Paddle's own secure pages (checkout, customer portal) are ever opened from an answer. */
export function isPaddleUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "paddle.com" || url.hostname.endsWith(".paddle.com"))
    );
  } catch {
    return false;
  }
}
