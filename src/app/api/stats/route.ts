import { statsFor } from "@/lib/detections";
import { sharedHeaders } from "@/lib/config";

export const runtime = "nodejs";

export async function GET() {
  return Response.json(await statsFor(), { headers: sharedHeaders });
}
