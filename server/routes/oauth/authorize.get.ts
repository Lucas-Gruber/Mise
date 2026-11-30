/**
 * Authorization endpoint: hands the request to the consent screen in the web app, which signs
 * the user in first if necessary and validates everything server-side again.
 */
export default defineEventHandler((event) => {
  const query = new URLSearchParams(getQuery(event) as Record<string, string>)
  return sendRedirect(event, `/connect?${query.toString()}`, 302)
})
