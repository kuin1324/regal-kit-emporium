CREATE TABLE public.imported_products (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 source_key text NOT NULL UNIQUE,
 name text NOT NULL,
 team text NOT NULL DEFAULT '',
 price numeric NOT NULL DEFAULT 30 CHECK (price > 0),
 leagues text[] NOT NULL DEFAULT '{}',
 colors text[] NOT NULL DEFAULT '{}',
 image text NOT NULL,
 gallery text[] NOT NULL DEFAULT '{}',
 published boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.imported_products TO anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.imported_products TO authenticated;
GRANT ALL ON public.imported_products TO service_role;
ALTER TABLE public.imported_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public published imports" ON public.imported_products FOR SELECT TO anon USING (published);
CREATE POLICY "Published imports or admin" ON public.imported_products FOR SELECT TO authenticated USING (published OR (select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins insert imports" ON public.imported_products FOR INSERT TO authenticated WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update imports" ON public.imported_products FOR UPDATE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete imports" ON public.imported_products FOR DELETE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin')));
CREATE INDEX imported_products_published_id_idx ON public.imported_products(published,id);
ALTER TABLE public.shirt_requests ADD COLUMN availability text NOT NULL DEFAULT 'pending' CHECK (availability IN ('pending','available','unavailable')), ADD COLUMN admin_reply text NOT NULL DEFAULT '', ADD COLUMN replied_at timestamptz;
GRANT UPDATE(availability,admin_reply,replied_at) ON public.shirt_requests TO authenticated;
CREATE POLICY "Admins update request replies" ON public.shirt_requests FOR UPDATE TO authenticated USING ((select private.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Public product photos" ON storage.objects FOR SELECT TO anon,authenticated USING (bucket_id='product-photos');
CREATE POLICY "Admins upload product photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='product-photos' AND (select private.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete product photos" ON storage.objects FOR DELETE TO authenticated USING (bucket_id='product-photos' AND (select private.has_role((select auth.uid()), 'admin')));