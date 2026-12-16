import {
  PLAYGROUND_PATH,
  experimentHref,
  liveExperiments,
} from "@/features/playground/registry";

export const baseUrl = "https://nikzad.io";

export default async function sitemap() {
  let routes = [
    "",
    "/resume",
    PLAYGROUND_PATH,
    ...liveExperiments().map((e) => experimentHref(e.slug)),
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date().toISOString().split("T")[0],
  }));

  return [...routes];
}
