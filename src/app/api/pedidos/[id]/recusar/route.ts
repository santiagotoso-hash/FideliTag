import type { NextRequest } from "next/server";
import { decidir } from "@/lib/decidir";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return decidir(request, (await params).id, false);
}
