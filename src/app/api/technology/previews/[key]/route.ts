import { api } from "@/lib/server/api";
import { previewImage } from "@/lib/server/technology-preview";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  return api(request, "read", async () => {
    const image = await previewImage((await params).key);
    if (!image) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/webp",
        // The address carries the capture time, so a new picture is a new address.
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  });
}
