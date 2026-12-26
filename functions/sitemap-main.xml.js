export const onRequest = ({ request }) => Response.redirect(new URL("/sitemap.xml", request.url).toString(), 301);
