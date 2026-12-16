// Plain-text version of the site for `curl nikzad.io`.
// Built from the same resume data as the HTML page. Contact details stay out.

import resume from "../generated/resume.json";

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const CYAN = "\x1b[36m";
const GREEN = "\x1b[32m";
const MAGENTA = "\x1b[35m";

const WIDTH = 74;

type Job = {
  company: string;
  title: string;
  start: string;
  end?: string;
  description?: string[];
};
type School = { school: string; degree: string; start: string; end?: string };
type Publication = { title: string; conference: string; date: string };
type SkillGroup = { category: string; names: string[] };

function wrap(text: string, indent: string): string {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    if (line && indent.length + line.length + 1 + w.length > WIDTH) {
      lines.push(indent + line);
      line = w;
    } else {
      line = line ? `${line} ${w}` : w;
    }
  }
  if (line) lines.push(indent + line);
  return lines.join("\n");
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function month(iso: string): string {
  const [y, m] = iso.split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

function span(start: string, end?: string): string {
  return `${month(start)} – ${end ? month(end) : "now"}`;
}

const CATEGORY: Record<string, string> = {
  LANGUAGES: "Languages",
  FRONTEND_FRAMEWORKS: "Frameworks",
  CLOUD_INFRASTRUCTURE: "Cloud",
  DATA_AI: "Data & ML",
  TOOLS_OS: "Tools",
};

function heading(title: string): string {
  return `  ${BOLD}${MAGENTA}${title}${RESET}`;
}

export function renderTerminal(): string {
  const jobs = resume.jobs as Job[];
  const schools = (resume.education ?? []) as School[];
  const pubs = (resume.publications ?? []) as Publication[];
  const skills = (resume.skills ?? []) as SkillGroup[];

  const out: string[] = [""];
  out.push(`  ${BOLD}${resume.name}${RESET}`);
  out.push(`  ${GREEN}${resume.title}${RESET}`);
  out.push("");
  out.push(wrap(resume.bio, "  "));
  out.push("");

  out.push(heading("Experience"));
  for (const j of jobs) {
    out.push(
      `  ${BOLD}${j.title}${RESET} · ${CYAN}${j.company}${RESET}  ${DIM}${span(j.start, j.end)}${RESET}`
    );
    const first = j.description?.[0];
    if (first) out.push(`${DIM}${wrap(first, "    ")}${RESET}`);
    out.push("");
  }

  if (skills.length) {
    out.push(heading("Skills"));
    for (const s of skills) {
      const label = (CATEGORY[s.category] ?? s.category).padEnd(12);
      const names = wrap(s.names.join(", "), " ".repeat(14)).trimStart();
      out.push(`  ${DIM}${label}${RESET}${names}`);
    }
    out.push("");
  }

  if (schools.length) {
    out.push(heading("Education"));
    for (const s of schools) {
      out.push(
        `  ${s.degree} · ${CYAN}${s.school}${RESET}  ${DIM}${span(s.start, s.end)}${RESET}`
      );
    }
    out.push("");
  }

  if (pubs.length) {
    out.push(heading("Publications"));
    for (const p of pubs) {
      out.push(
        wrap(`${p.title} (${p.conference} ${p.date.slice(0, 4)})`, "  ")
      );
    }
    out.push("");
  }

  out.push(`  ${DIM}Full site: https://nikzad.io in a browser${RESET}`);
  out.push(
    `  ${DIM}Play Wordle against my solver:${RESET} ${BOLD}curl -L nikzad.io/wordle${RESET}`
  );
  out.push("");
  return out.join("\n");
}
