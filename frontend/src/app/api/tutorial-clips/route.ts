import { readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const dir = join(process.cwd(), "public", "tutorial");
  if (!existsSync(dir)) {
    return NextResponse.json({ clips: [] });
  }
  try {
    const files = readdirSync(dir);
    const clips: Record<string, string> = {};
    for (const f of files) {
      if (f.endsWith(".webm") || f.endsWith(".gif")) {
        const base = f.replace(/\.(webm|gif)$/, "");
        clips[base] = `/tutorial/${f}`;
      }
    }
    return NextResponse.json({ clips });
  } catch {
    return NextResponse.json({ clips: {} });
  }
}
