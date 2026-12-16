import { wordlePlay } from "@/lib/wordle/http";

export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ guesses: string }> }
) {
  const { guesses } = await ctx.params;
  return wordlePlay(req, guesses);
}
