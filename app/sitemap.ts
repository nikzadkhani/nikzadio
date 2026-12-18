import {
  experimentHref,
  liveExperiments,
} from "@/features/playground/registry";

export const baseUrl = "https://nikzad.io";

export default async function sitemap() {
  let routes = [
    "",
    "/resume",
    "/privacy",
    ...liveExperiments().map((e) => experimentHref(e.slug)),
  ].map((route) => ({
    url: `${baseUrl}${route}`,
    lastModified: new Date().toISOString().split("T")[0],
  }));

  return [...routes];
}
