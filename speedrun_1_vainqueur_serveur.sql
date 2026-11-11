-- ============================================================================
-- speedrun_1_vainqueur_serveur.sql — À coller dans Supabase → SQL Editor → Run (une fois)
-- ============================================================================
-- Ce script fait DEUX choses. Il peut être relancé sans risque (rien n'est fait deux fois).
--
-- A) RATTRAPAGE de Beub, Finish Speedrun du 10/11/2026 : la journée a été marquée
--    « récompensée », mais ni ses +5 DRIX ni sa carte « Vainqueur du jour » n'ont été
--    créés. Ce script les crée. Sa carte devient une vraie publication : on peut l'aimer
--    et la commenter.
--
-- B) LA CAUSE : jusqu'ici, c'est le téléphone du premier joueur qui ouvre l'appli qui
--    distribuait la récompense, en 5 étapes séparées (marquer la journée, lire le DRIX du
--    vainqueur, ajouter +5, écrire le mouvement, publier la carte). Si une étape ratait
--    (réseau, appli fermée), la suite était perdue pour toujours. Désormais, une fonction
--    Supabase fait TOUT d'un seul bloc : soit tout passe, soit rien n'est fait et
--    l'appli réessaiera à la prochaine ouverture. Le +5 est ajouté directement dans la
--    base (plus de « lire puis réécrire » qui pouvait écraser un autre gain).
--    L'appli continue de déclencher la distribution à l'ouverture ; elle appelle
--    simplement cette fonction au lieu de tout faire elle-même.
--
-- Ce script ne supprime rien.
-- ============================================================================


-- ── A) Rattrapage de Beub (Finish Speedrun du 10/11/2026, 17.4s) ─────────────
do $$
declare
  v_id    uuid   := '427d50e1-43b2-4396-ad9f-2135509fd50c';   -- Beub
  v_now   bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_avant integer;
  v_apres integer;
  v_photo text;
begin
  -- +5 DRIX, seulement s'il ne les a pas déjà reçus depuis le 11/11 à 0 h (UTC)
  if not exists (select 1 from public.drix_mouvements
                  where joueur_id = v_id
                    and adversaire_pseudo = '⏱ Finish Speedrun — 🥇 Vainqueur du jour'
                    and date >= 1794355200000) then
    update public.joueurs set drix = coalesce(drix, 1000) + 5
     where id = v_id
     returning drix - 5, drix into v_avant, v_apres;
    if found then
      insert into public.drix_mouvements
        (joueur_id, joueur_pseudo, adversaire_pseudo, variation, drix_avant, drix_apres, resultat, date)
      values (v_id, 'Beub', '⏱ Finish Speedrun — 🥇 Vainqueur du jour', 5, v_avant, v_apres, 'victoire', v_now);
    end if;
  end if;

  -- Sa carte « Vainqueur du jour », seulement si elle n'existe pas encore
  if not exists (select 1 from public.wall_posts
                  where joueur_id = v_id
                    and contenu like '🏆 Finish Speedrun — Vainqueur du 10/11/2026%') then
    select photo into v_photo from public.joueurs where id = v_id;
    insert into public.wall_posts (joueur_id, joueur_pseudo, joueur_photo, contenu, date)
    values (v_id, 'Beub', v_photo,
            E'🏆 Finish Speedrun — Vainqueur du 10/11/2026\n👑 Beub remporte le défi du jour en 17.4s !\n🥇 +5 DRIX',
            v_now);
  end if;
end $$;


-- ── B) La distribution, d'un seul bloc, dans Supabase ────────────────────────
-- p_kind = 'finish'  : Finish Speedrun (journées en heure UTC, comme l'appli les écrit)
-- p_kind = 'scoreur' : Scoreur Speedrun (journées en heure de Paris, comme l'appli les écrit)
-- Traite les journées TERMINÉES des 3 derniers jours qui ont encore des temps non
-- récompensés (jamais la journée en cours). Renvoie le vainqueur payé par CET appel
-- (ou {} s'il n'y avait rien à faire), pour que l'appli puisse le féliciter.
create or replace function public.distribuer_vainqueurs_speedrun(p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_res   jsonb := '{}'::jsonb;
  v_today date;
  v_jour  text;
  v_ids   bigint[];
  v_deja  boolean;
  v_now   bigint;
  v_avant integer;
  v_apres integer;
  v_photo text;
  v_lab   text;
  v_txt   text;
  v_t     integer;
  v_m     integer;
  w       record;
begin
  if p_kind = 'finish' then
    v_today := (now() at time zone 'UTC')::date;
    for v_jour in
      select distinct date_jour::text from public.chrono_finish_scores
       where date_jour::text >= to_char(v_today - 3, 'YYYY-MM-DD')
         and date_jour::text <  to_char(v_today, 'YYYY-MM-DD')
         and rewarded = false and statut = 'termine' and temps_ms > 0
       order by 1
    loop
      -- Le vainqueur = le meilleur temps de TOUTE la journée : un temps marqué en retard
      -- ne fait jamais un 2e vainqueur.
      select id, joueur_id, joueur_pseudo, temps_ms into w
        from public.chrono_finish_scores
       where date_jour::text = v_jour and statut = 'termine' and temps_ms > 0
       order by temps_ms asc, id asc
       limit 1;
      -- On réserve d'un coup les temps pas encore récompensés de la journée. Un appel
      -- simultané attend la fin de celui-ci, puis n'en trouve plus aucun.
      -- Journée déjà distribuée (au moins un temps déjà récompensé) ? Alors on range juste
      -- les temps arrivés en retard, sans payer personne une 2e fois.
      select exists (select 1 from public.chrono_finish_scores
                      where date_jour::text = v_jour and rewarded = true) into v_deja;
      with prises as (
        update public.chrono_finish_scores set rewarded = true
         where date_jour::text = v_jour and rewarded = false and statut = 'termine' and temps_ms > 0
         returning id
      ) select array_agg(id) into v_ids from prises;
      -- Payé seulement si le temps du vainqueur vient d'être réservé ICI (sinon un autre
      -- appel, ou l'ancienne appli, l'a déjà fait).
      if not v_deja and w.id is not null and v_ids is not null and w.id = any(v_ids) then
        update public.joueurs set drix = coalesce(drix, 1000) + 5
         where id = w.joueur_id
         returning drix - 5, drix, photo into v_avant, v_apres, v_photo;
        if found then
          v_now := (extract(epoch from clock_timestamp()) * 1000)::bigint;
          insert into public.drix_mouvements
            (joueur_id, joueur_pseudo, adversaire_pseudo, variation, drix_avant, drix_apres, resultat, date)
          values (w.joueur_id, w.joueur_pseudo, '⏱ Finish Speedrun — 🥇 Vainqueur du jour', 5, v_avant, v_apres, 'victoire', v_now);
          -- Même écriture du temps que l'appli : 17.4s ou 1:02.3
          v_t := w.temps_ms / 100;
          v_txt := case when v_t / 600 > 0
                        then (v_t / 600)::text || ':' || lpad(((v_t / 10) % 60)::text, 2, '0') || '.' || (v_t % 10)::text
                        else ((v_t / 10) % 60)::text || '.' || (v_t % 10)::text || 's' end;
          v_lab := to_char(v_jour::date, 'DD/MM/YYYY');
          insert into public.wall_posts (joueur_id, joueur_pseudo, joueur_photo, contenu, date)
          values (w.joueur_id, w.joueur_pseudo, v_photo,
                  '🏆 Finish Speedrun — Vainqueur du ' || v_lab || E'\n👑 ' || coalesce(w.joueur_pseudo, '')
                    || ' remporte le défi du jour en ' || v_txt || E' !\n🥇 +5 DRIX',
                  v_now);
          v_res := jsonb_build_object('finish', jsonb_build_object(
                     'joueur_id', w.joueur_id, 'pseudo', w.joueur_pseudo, 'drix', 5, 'date_jour', v_jour));
        end if;
      end if;
    end loop;

  elsif p_kind = 'scoreur' then
    v_today := (now() at time zone 'Europe/Paris')::date;
    for v_jour in
      select distinct date_jour::text from public.chrono_scoreur_scores
       where date_jour::text >= to_char(v_today - 3, 'YYYY-MM-DD')
         and date_jour::text <  to_char(v_today, 'YYYY-MM-DD')
         and rewarded = false and statut = 'termine' and temps_ms > 0
       order by 1
    loop
      select id, joueur_id, joueur_pseudo, temps_ms into w
        from public.chrono_scoreur_scores
       where date_jour::text = v_jour and statut = 'termine' and temps_ms > 0
       order by temps_ms asc, id asc
       limit 1;
      -- Journée déjà distribuée (au moins un temps déjà récompensé) ? Alors on range juste
      -- les temps arrivés en retard, sans payer personne une 2e fois.
      select exists (select 1 from public.chrono_scoreur_scores
                      where date_jour::text = v_jour and rewarded = true) into v_deja;
      with prises as (
        update public.chrono_scoreur_scores set rewarded = true
         where date_jour::text = v_jour and rewarded = false and statut = 'termine' and temps_ms > 0
         returning id
      ) select array_agg(id) into v_ids from prises;
      if not v_deja and w.id is not null and v_ids is not null and w.id = any(v_ids) then
        update public.joueurs set drix = coalesce(drix, 1000) + 5
         where id = w.joueur_id
         returning drix - 5, drix, photo into v_avant, v_apres, v_photo;
        if found then
          v_now := (extract(epoch from clock_timestamp()) * 1000)::bigint;
          insert into public.drix_mouvements
            (joueur_id, joueur_pseudo, adversaire_pseudo, variation, drix_avant, drix_apres, resultat, date)
          values (w.joueur_id, w.joueur_pseudo, '⏱ Scoreur Speedrun — 🥇 Vainqueur du jour', 5, v_avant, v_apres, 'victoire', v_now);
          -- Même écriture du temps que l'appli : 17.4s ou 1m05.3s
          v_m := w.temps_ms / 60000;
          v_txt := to_char(round((w.temps_ms - v_m * 60000) / 1000.0, 1), 'FM990.0');
          v_txt := case when v_m > 0 then v_m::text || 'm' || lpad(v_txt, 4, '0') || 's' else v_txt || 's' end;
          v_lab := to_char(v_jour::date, 'DD/MM/YYYY');
          insert into public.wall_posts (joueur_id, joueur_pseudo, joueur_photo, contenu, date)
          values (w.joueur_id, w.joueur_pseudo, v_photo,
                  '__CHRONO_SCOREUR__|{"type":"chrono_scoreur_vainqueur","temps_ms":' || w.temps_ms
                    || ',"drix":5,"date_jour":"' || v_jour || '"}'
                    || E'\n\n🏆 Scoreur Speedrun — Vainqueur du ' || v_lab
                    || E'\n👑 ' || coalesce(w.joueur_pseudo, '') || ' remporte le défi en ' || v_txt || E' !\n🥇 +5 DRIX',
                  v_now);
          v_res := jsonb_build_object('scoreur', jsonb_build_object(
                     'joueur_id', w.joueur_id, 'pseudo', w.joueur_pseudo, 'drix', 5, 'date_jour', v_jour));
        end if;
      end if;
    end loop;
  end if;

  return v_res;
end;
$$;

-- L'appli l'appelle avec la clé publique. La fonction ne prend aucun montant ni aucun
-- joueur en paramètre : elle ne peut payer que le vrai vainqueur d'une journée terminée.
revoke all on function public.distribuer_vainqueurs_speedrun(text) from public;
grant execute on function public.distribuer_vainqueurs_speedrun(text) to anon, authenticated;

-- Pour que l'appli voie la nouvelle fonction tout de suite
notify pgrst, 'reload schema';


-- ── Vérification ─────────────────────────────────────────────────────────────
-- 1re ligne : le +5 DRIX de Beub (Finish Speedrun, aujourd'hui).
-- 2e ligne  : sa carte « Vainqueur du 10/11/2026 ».
-- 3e ligne  : la fonction existe (« oui »).
select 'DRIX de Beub' as quoi, drix_avant || ' → ' || drix_apres as detail
  from public.drix_mouvements
 where joueur_id = '427d50e1-43b2-4396-ad9f-2135509fd50c'
   and adversaire_pseudo = '⏱ Finish Speedrun — 🥇 Vainqueur du jour'
   and date >= 1794355200000
union all
select 'Carte de Beub', left(contenu, 44)
  from public.wall_posts
 where joueur_id = '427d50e1-43b2-4396-ad9f-2135509fd50c'
   and contenu like '🏆 Finish Speedrun — Vainqueur du 10/11/2026%'
union all
select 'Fonction installée',
       case when exists (select 1 from pg_proc where proname = 'distribuer_vainqueurs_speedrun') then 'oui' else 'NON' end;
