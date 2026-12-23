import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const schema = z.object({
  id: z.string().uuid(),
  shirt_name: z.string().trim().min(2).max(160),
  customer_name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254),
  custom_name: z.string().trim().max(40),
  custom_number: z.string().trim().regex(/^\d{0,3}$/),
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

// Intentionally public: customers can send requests without an account. No private data is returned.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  if (Number(req.headers.get("content-length")) > 6 * 1024 * 1024) return json({ error: "Photo must be 5 MB or smaller." }, 413);
  try {
    const form = await req.formData();
    const parsed = schema.safeParse(Object.fromEntries([...schema.keyof().options].map(key => [key, form.get(key)])));
    const photo = form.get("photo");
    if (!parsed.success) return json({ error: "Check your request details.", fields: parsed.error.flatten() }, 400);
    if (!(photo instanceof File) || photo.size === 0 || photo.size > 5 * 1024 * 1024) return json({ error: "Add a photo up to 5 MB." }, 400);
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
    const png = [137,80,78,71,13,10,26,10].every((n, i) => bytes[i] === n);
    const webp = new TextDecoder().decode(bytes.slice(0,4)) === "RIFF" && new TextDecoder().decode(bytes.slice(8,12)) === "WEBP";
    const mime = jpeg ? "image/jpeg" : png ? "image/png" : webp ? "image/webp" : null;
    if (!mime || mime !== photo.type) return json({ error: "Use a JPG, PNG or WebP photo." }, 400);
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const fields = parsed.data;
    const { data: existing, error: lookupError } = await client.from("shirt_requests").select("id").eq("id", fields.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (existing) return json({ ok: true });
    const path = `${fields.id}/shirt.${jpeg ? "jpg" : png ? "png" : "webp"}`;
    const { error: uploadError } = await client.storage.from("shirt-requests").upload(path, bytes, { contentType: mime, upsert: false });
    if (uploadError) return json({ error: "Could not save photo. Please try again." }, 409);
    const { error } = await client.from("shirt_requests").insert({ ...fields, photo_path: path });
    if (error) {
      await client.storage.from("shirt-requests").remove([path]);
      throw error;
    }
    let notificationSent = false;
    try {
      const apiKey = Deno.env.get("LOVABLE_API_KEY");
      const outlookKey = Deno.env.get("MICROSOFT_OUTLOOK_API_KEY");
      if (!apiKey || !outlookKey) throw new Error("Outlook connection unavailable");
      const response = await fetch("https://connector-gateway.lovable.dev/microsoft_outlook/me/sendMail", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "X-Connection-Api-Key": outlookKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          message: {
            subject: `New shirt request — ${fields.shirt_name}`,
            body: { contentType: "Text", content: `New missing-shirt request\n\nShirt: ${fields.shirt_name}\nCustomer: ${fields.customer_name}\nEmail: ${fields.email}\nPrinted name: ${fields.custom_name || "None"}\nPrinted number: ${fields.custom_number || "None"}\n\nView the private photo and request in your admin panel:\nhttps://the-home-of-football-style.lovable.app/admin\n\nThis is an availability request, not an order.` },
            toRecipients: [{ emailAddress: { address: "the_home_of_football_style@outlook.com" } }],
          },
          saveToSentItems: true,
        }),
      });
      notificationSent = response.ok;
      if (!response.ok) console.error("Outlook notification failed", response.status, await response.text());
    } catch { console.error("Outlook notification could not be sent; request is saved privately."); }
    if (notificationSent) await client.from("shirt_requests").update({ email_notification_sent: true }).eq("id", fields.id);
    return json({ ok: true, notificationSent });
  } catch {
    return json({ error: "Could not send request. Please try again." }, 500);
  }
});
