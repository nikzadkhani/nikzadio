import { baseUrl } from "app/sitemap";

export function JsonLd() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Nikzad Khani",
    url: baseUrl,
    jobTitle: "Senior Software Engineer",
    worksFor: { "@type": "Organization", name: "Klaviyo" },
    alumniOf: "Boston University",
    sameAs: [
      "https://github.com/nikzadkhani",
      "https://linkedin.com/in/nikzadkhani",
      // Add other social profiles here if available
    ],
    description:
      "Senior Software Engineer building recommendation systems at Klaviyo: personalized product serving, vector search and data pipelines in Go and Python.",
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}
