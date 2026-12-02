import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    revalidatePath("/");
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[landing/revalidate] Error:", error);
    return NextResponse.json({ error: "No se pudo revalidar" }, { status: 500 });
  }
}
