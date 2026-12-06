ALTER POLICY presence_select ON public.mta_presence
TO authenticated
USING (
  (SELECT public.has_perm((SELECT auth.uid()), 'staff.shift'))
  OR (SELECT public.has_perm((SELECT auth.uid()), 'staff.activity'))
);