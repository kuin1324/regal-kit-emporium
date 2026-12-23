import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, ImagePlus, Loader2, Send, Shirt, X } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import Breadcrumbs from "@/components/Breadcrumbs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { validateRequestPhoto } from "@/lib/shirtRequest";

export default function ShirtRequest() {
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  const requestId = useRef(crypto.randomUUID());
  const sending = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!photo) { setPreview(""); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  const mutation = useMutation({
    mutationFn: async (body: FormData) => {
      const { data, error } = await supabase.functions.invoke("submit-shirt-request", { body });
      if (error || !data?.ok) throw new Error(data?.error || "Could not send your request. Please try again.");
    },
    onError: (e: Error) => setError(e.message),
    onSettled: () => { sending.current = false; },
  });
  const choosePhoto = (file?: File) => {
    if (!file) return;
    const message = validateRequestPhoto(file);
    setError(message ?? "");
    setPhoto(message ? null : file);
    if (message && fileInput.current) fileInput.current.value = "";
  };
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="container mx-auto max-w-5xl px-5 pb-24 pt-28 sm:pt-36">
        <Breadcrumbs />
        <section>
          <p className="mb-3 text-xs uppercase tracking-[0.3em] text-primary">Find your football style</p>
          <h1 className="font-display text-4xl font-bold tracking-tight sm:text-5xl">Request a <span className="text-gradient-gold">shirt</span></h1>
          <p className="mt-5 max-w-xl leading-relaxed text-muted-foreground">Can't find your shirt in our collection? Send us a photo and the shirt's name. Tell us if you would like a name or number printed on it.</p>
          {mutation.isSuccess ? (
            <div className="mt-10 rounded-2xl border border-primary/30 bg-card p-8" role="status">
              <CheckCircle2 className="mb-4 h-10 w-10 text-primary" />
              <h2 className="font-display text-2xl font-bold">Request received</h2>
              <p className="mt-3 text-muted-foreground">Your photo and details have been sent to our team. This is an availability request, not an order. We will contact you by email.</p>
              <Button asChild className="mt-6"><Link to="/collectie">Explore the collection</Link></Button>
              <Button variant="outline" className="ml-3 mt-6" onClick={() => { mutation.reset(); requestId.current = crypto.randomUUID(); setPhoto(null); setPrinting(false); }}>Request another shirt</Button>
            </div>
          ) : (
            <form className="mt-10 grid gap-8 rounded-2xl border border-border bg-card p-5 sm:p-8 md:grid-cols-[0.85fr_1.15fr]" onSubmit={(e) => {
              e.preventDefault();
              if (sending.current) return;
              const message = validateRequestPhoto(photo);
              if (message) { setError(message); return; }
              setError("");
              const body = new FormData(e.currentTarget);
              body.set("id", requestId.current);
              body.set("photo", photo!);
              if (!printing) { body.set("custom_name", ""); body.set("custom_number", ""); }
              sending.current = true;
              mutation.mutate(body);
            }}>
              <div>
                <Label htmlFor="request-photo" className="text-base font-semibold">Shirt photo</Label>
                <div className="relative mt-3 flex min-h-80 flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-primary/40 bg-muted/30 p-4">
                  {preview ? <><img src={preview} alt="Your requested shirt" className="max-h-96 w-full object-contain" /><Button type="button" variant="secondary" size="icon" aria-label="Remove photo" className="absolute right-3 top-3" onClick={() => { setPhoto(null); if (fileInput.current) fileInput.current.value = ""; }}><X className="h-4 w-4" /></Button></> : <><ImagePlus className="mb-4 h-12 w-12 text-primary" /><p className="text-sm text-muted-foreground">Add a clear photo of the shirt</p></>}
                  <Input ref={fileInput} id="request-photo" type="file" accept="image/jpeg,image/png,image/webp" className="mt-5 cursor-pointer" onChange={(e) => choosePhoto(e.target.files?.[0])} />
                </div>
                <p className="mt-3 text-xs text-muted-foreground">JPG, PNG or WebP · max. 5 MB. Your photo is only visible to our team.</p>
              </div>
              <div className="space-y-5">
                <div className="space-y-2"><Label htmlFor="shirt-name">Shirt name</Label><Input id="shirt-name" name="shirt_name" required minLength={2} maxLength={160} placeholder="Team, season, home / away…" /></div>
                <div className="space-y-2"><Label htmlFor="customer-name">Your name</Label><Input id="customer-name" name="customer_name" autoComplete="name" required minLength={2} maxLength={100} /></div>
                <div className="space-y-2"><Label htmlFor="request-email">Email address</Label><Input id="request-email" name="email" type="email" autoComplete="email" required maxLength={254} /><p className="text-xs text-muted-foreground">So we can get back to you about availability.</p></div>
                <div className="rounded-xl border border-border p-4">
                  <label className="flex cursor-pointer items-center gap-3 text-sm font-medium"><input type="checkbox" checked={printing} onChange={(e) => setPrinting(e.target.checked)} className="h-4 w-4 accent-[hsl(var(--primary))]" />Add a printed name or number (optional)</label>
                  {printing && <div className="mt-4 grid gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="printed-name">Printed name</Label><Input id="printed-name" name="custom_name" maxLength={40} placeholder="e.g. QUINN" /></div><div className="space-y-2"><Label htmlFor="printed-number">Printed number</Label><Input id="printed-number" name="custom_number" inputMode="numeric" pattern="[0-9]{0,3}" maxLength={3} placeholder="e.g. 10" /></div></div>}
                </div>
                <p className="flex gap-2 text-xs leading-5 text-muted-foreground"><Shirt className="mt-0.5 h-4 w-4 shrink-0 text-primary" />No payment is required. Availability and any printing costs will be confirmed before you order.</p>
                {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                <Button type="submit" variant="gold" disabled={mutation.isPending} className="w-full">{mutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}{mutation.isPending ? "Sending…" : "Send request"}</Button>
              </div>
            </form>
          )}
        </section>
      </main>
      <Footer />
    </div>
  );
}
