create policy "Read shared memory palace templates"
on storage.objects
for select
to anon
using (
  bucket_id = 'memory_palaces'
  and name ~* '^templates/[^/]+\.(png|webp|jpe?g)$'
);
