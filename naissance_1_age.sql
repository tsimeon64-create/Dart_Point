-- ═══════════════════════════════════════════════════════════════════════════
--  Dart Point — date de naissance, étape 1 : une fonction qui ne donne que l'ÂGE
--
--  À LANCER AVANT de mettre en ligne la nouvelle version.
--  Rien n'est modifié ni effacé : ce fichier ajoute seulement une fonction.
--  L'appli en ligne continue de marcher sans changement.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

create or replace function public.age_joueur(p_id uuid)
returns table (age integer, date_connue boolean)
language sql stable security definer set search_path = '' as $$
  select case when j.date_naissance is null then j.age
              else extract(year from pg_catalog.age(current_date, j.date_naissance))::integer end,
         j.date_naissance is not null
    from public.joueurs j
   where j.id = p_id;
$$;

revoke all on function public.age_joueur(uuid) from public;
grant execute on function public.age_joueur(uuid) to anon, authenticated;
notify pgrst, 'reload schema';

commit;

-- Vérification : « ages_donnes » doit être égal à « dates_remplies ».
select count(*) filter (where j.date_naissance is not null) as dates_remplies,
       count(*) filter (where a.date_connue and a.age between 0 and 119) as ages_donnes
  from public.joueurs j cross join lateral public.age_joueur(j.id) a;
