-- ═══════════════════════════════════════════════════════════════════════════
--  Dart Point — un compte supprimé ne garde plus sa date de naissance
--
--  « Supprimer mon compte » efface le pseudo, l'e-mail, la photo et la ville, mais
--  oubliait la date de naissance, l'âge, le département et la ligue.
--
--  1. À partir de maintenant : la base les efface toute seule au moment de la suppression.
--  2. Pour les comptes DÉJÀ supprimés : elle efface ce qui restait.
--  Aucun compte actif n'est touché. L'appli en ligne continue de marcher sans rien changer.
--  ⚠️ L'effacement est définitif.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

create or replace function public.vider_compte_supprime()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.date_naissance := null;
  new.age            := null;
  new.departement    := null;
  new.ligue          := null;
  return new;
end $$;

drop trigger if exists vider_compte_supprime on public.joueurs;
create trigger vider_compte_supprime
  before insert or update on public.joueurs
  for each row when (new.anonymise is true)
  execute function public.vider_compte_supprime();

update public.joueurs
   set date_naissance = null, age = null, departement = null, ligue = null
 where anonymise is true
   and (date_naissance is not null or age is not null or departement is not null or ligue is not null);

commit;

-- Vérification : « restes » doit être à 0.
select count(*) as comptes_supprimes,
       count(*) filter (where date_naissance is not null or age is not null or departement is not null or ligue is not null) as restes
  from public.joueurs
 where anonymise is true;
