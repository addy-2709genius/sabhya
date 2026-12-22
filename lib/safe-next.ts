/** Only a path on this site. Anything else could send a signed-in person to a fake page. */
export function safeNext(next: string | null) {
  return next && /^\/(?![/\\])[\w\-/?=&.]*$/.test(next) ? next : "/home";
}
