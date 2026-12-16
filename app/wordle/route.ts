import { wordleIntro } from "@/lib/wordle/http";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return wordleIntro(req);
}
