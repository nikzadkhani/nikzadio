import { HeroSection } from "@/features/hero";
import { InteractiveSkills } from "@/features/skills";
import { ExperienceSection } from "@/features/experience";
import { EducationSection } from "@/features/education";
import { PublicationsSection } from "@/features/publications";
import { PlaygroundSection } from "@/features/playground/hub";
import { Footer } from "@/layout";

export default function Page() {
  return (
    <div className="space-y-12 sm:space-y-28">
      <HeroSection />

      <div id="experience" className="scroll-mt-32">
        <ExperienceSection />
      </div>

      <div id="skills" className="scroll-mt-32">
        <InteractiveSkills />
      </div>

      <div id="education" className="scroll-mt-32">
        <EducationSection />
      </div>

      <div id="publications" className="scroll-mt-32">
        <PublicationsSection />
      </div>

      <div id="playground" className="scroll-mt-32">
        <PlaygroundSection />
      </div>

      <div id="contact" className="scroll-mt-32">
        <Footer />
      </div>
    </div>
  );
}
