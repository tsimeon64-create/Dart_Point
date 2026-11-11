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
-- Un seul repère pour tout : sa carte du 10/11. Tant qu'elle n'existe pas, on crée les
-- +5 DRIX, le mouvement et la carte ENSEMBLE (même bloc) ; ensuite, plus rien.
do $$
declare
  v_id    uuid   := '427d50e1-43b2-4396-ad9f-2135509fd50c';   -- Beub
  v_now   bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_avant integer;
  v_apres integer;
  v_photo text;
  v_pseudo text;
begin
  if not exists (select 1 from public.wall_posts
                  where joueur_id = v_id
                    and contenu like '🏆 Finish Speedrun — Vainqueur du 10/11/2026%') then
    update public.joueurs set drix = coalesce(drix, 1000) + 5
     where id = v_id
     returning drix - 5, drix, photo, pseudo into v_avant, v_apres, v_photo, v_pseudo;
    if not found then
      raise exception 'Beub introuvable dans joueurs : rien n''a été fait';
    end if;
    insert into public.drix_mouvements
      (joueur_id, joueur_pseudo, adversaire_pseudo, variation, drix_avant, drix_apres, resultat, date)
    values (v_id, coalesce(v_pseudo, 'Beub'), '⏱ Finish Speedrun — 🥇 Vainqueur du jour', 5, v_avant, v_apres, 'victoire', v_now);
    insert into public.wall_posts (joueur_id, joueur_pseudo, joueur_photo, contenu, date)
    values (v_id, coalesce(v_pseudo, 'Beub'), v_photo,
            E'🏆 Finish Speedrun — Vainqueur du 10/11/2026\n👑 ' || coalesce(v_pseudo, 'Beub') || E' remporte le défi du jour en 17.4s !\n🥇 +5 DRIX',
            v_now);
  end if;
end $$;


-- ── B) La distribution, d'un seul bloc, dans Supabase ────────────────────────
-- p_kind = 'finish'  : Finish Speedrun (journées en heure UTC, comme l'appli les écrit)
-- p_kind = 'scoreur' : Scoreur Speedrun (journées en heure de Paris, comme l'appli les écrit)
-- Traite les 3 dernières journées TERMINÉES qui ont encore des temps non récompensés
-- (jamais la journée en cours). Chaque journée est traitée à part : si l'une échoue, elle
-- reste intacte (retentée au prochain appel) et n'empêche pas les autres.
-- Renvoie les vainqueurs payés par CET appel (ou {} s'il n'y avait rien à faire), pour que
-- l'appli puisse les féliciter.
create or replace function public.distribuer_vainqueurs_speedrun(p_kind text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_res     jsonb := '{}'::jsonb;
  v_today   date;
  v_jours   text[];
  v_jour    text;
  v_ids     bigint[];
  v_deja    boolean;
  v_now     bigint;
  v_avant   integer;
  v_apres   integer;
  v_photo   text;
  v_pseudo  text;
  v_txt     text;
  v_t       integer;
  v_m       integer;
  v_gagnant jsonb;
  w         record;
begin
  if p_kind not in ('finish', 'scoreur') then
    return v_res;
  end if;
  -- Un seul appel à la fois par type : le 2e attend la fin du 1er, puis voit son travail
  -- (sinon un temps marqué en retard pouvait, à la milliseconde près, faire un 2e vainqueur).
  perform pg_advisory_xact_lock(hashtext('dp_speedrun_' || p_kind));

  v_today := case when p_kind = 'finish' then (now() at time zone 'UTC')::date
                  else (now() at time zone 'Europe/Paris')::date end;
  -- Les 3 dernières journées, écrites EXACTEMENT comme l'appli (AAAA-MM-JJ) : une ligne à la
  -- date abîmée ne peut pas entrer dans la boucle.
  v_jours := array[to_char(v_today - 3, 'YYYY-MM-DD'), to_char(v_today - 2, 'YYYY-MM-DD'),
                   to_char(v_today - 1, 'YYYY-MM-DD')];

  foreach v_jour in array v_jours loop
    begin
      w := null; v_ids := null; v_gagnant := null;

      if p_kind = 'finish' then
        -- (date_jour est du TEXTE dans cette table)
        continue when not exists (select 1 from public.chrono_finish_scores
                                   where date_jour = v_jour and rewarded = false
                                     and statut = 'termine' and temps_ms > 0);
        -- Journée déjà distribuée (au moins un temps déjà récompensé) ? Alors on range juste
        -- les temps arrivés en retard, sans payer personne une 2e fois.
        select exists (select 1 from public.chrono_finish_scores
                        where date_jour = v_jour and rewarded = true) into v_deja;
        -- Le vainqueur = le meilleur temps de TOUTE la journée.
        select id, joueur_id, joueur_pseudo, temps_ms into w
          from public.chrono_finish_scores
         where date_jour = v_jour and statut = 'termine' and temps_ms > 0
         order by temps_ms asc, id asc
         limit 1;
        -- On réserve d'un coup les temps pas encore récompensés de la journée.
        with prises as (
          update public.chrono_finish_scores set rewarded = true
           where date_jour = v_jour and rewarded = false and statut = 'termine' and temps_ms > 0
           returning id
        ) select array_agg(id) into v_ids from prises;
      else
        -- (date_jour est une DATE dans cette table)
        continue when not exists (select 1 from public.chrono_scoreur_scores
                                   where date_jour = v_jour::date and rewarded = false
                                     and statut = 'termine' and temps_ms > 0);
        select exists (select 1 from public.chrono_scoreur_scores
                        where date_jour = v_jour::date and rewarded = true) into v_deja;
        select id, joueur_id, joueur_pseudo, temps_ms into w
          from public.chrono_scoreur_scores
         where date_jour = v_jour::date and statut = 'termine' and temps_ms > 0
         order by temps_ms asc, id asc
         limit 1;
        with prises as (
          update public.chrono_scoreur_scores set rewarded = true
           where date_jour = v_jour::date and rewarded = false and statut = 'termine' and temps_ms > 0
           returning id
        ) select array_agg(id) into v_ids from prises;
      end if;

      -- Payé seulement si la journée n'avait jamais été distribuée et que le temps du
      -- vainqueur vient d'être réservé ICI.
      if not v_deja and w.id is not null and v_ids is not null and w.id = any(v_ids) then
        update public.joueurs set drix = coalesce(drix, 1000) + 5
         where id = w.joueur_id
         returning drix - 5, drix, photo, pseudo into v_avant, v_apres, v_photo, v_pseudo;
        if not found then
          -- Joueur introuvable : on annule cette journée (rien n'est marqué) plutôt que de
          -- la « consommer » sans payer personne.
          raise exception 'vainqueur introuvable';
        end if;
        v_pseudo := coalesce(v_pseudo, w.joueur_pseudo, '');
        v_now := (extract(epoch from clock_timestamp()) * 1000)::bigint;

        if p_kind = 'finish' then
          insert into public.drix_mouvements
            (joueur_id, joueur_pseudo, adversaire_pseudo, variation, drix_avant, drix_apres, resultat, date)
          values (w.joueur_id, v_pseudo, '⏱ Finish Speedrun — 🥇 Vainqueur du jour', 5, v_avant, v_apres, 'victoire', v_now);
          -- Même écriture du temps que l'appli : 17.4s ou 1:02.3
          v_t := w.temps_ms / 100;
          v_txt := case when v_t / 600 > 0
                        then (v_t / 600)::text || ':' || lpad(((v_t / 10) % 60)::text, 2, '0') || '.' || (v_t % 10)::text
                        else ((v_t / 10) % 60)::text || '.' || (v_t % 10)::text || 's' end;
          insert into public.wall_posts (joueur_id, joueur_pseudo, joueur_photo, contenu, date)
          values (w.joueur_id, v_pseudo, v_photo,
                  '🏆 Finish Speedrun — Vainqueur du ' || to_char(v_jour::date, 'DD/MM/YYYY')
                    || E'\n👑 ' || v_pseudo || ' remporte le défi du jour en ' || v_txt || E' !\n🥇 +5 DRIX',
                  v_now);
        else
          insert into public.drix_mouvements
            (joueur_id, joueur_pseudo, adversaire_pseudo, variation, drix_avant, drix_apres, resultat, date)
          values (w.joueur_id, v_pseudo, '⏱ Scoreur Speedrun — 🥇 Vainqueur du jour', 5, v_avant, v_apres, 'victoire', v_now);
          -- Même écriture du temps que l'appli : 17.4s ou 1m05.3s
          v_m := w.temps_ms / 60000;
          v_txt := to_char(round((w.temps_ms - v_m * 60000) / 1000.0, 1), 'FM990.0');
          v_txt := case when v_m > 0 then v_m::text || 'm' || lpad(v_txt, 4, '0') || 's' else v_txt || 's' end;
          insert into public.wall_posts (joueur_id, joueur_pseudo, joueur_photo, contenu, date)
          values (w.joueur_id, v_pseudo, v_photo,
                  '__CHRONO_SCOREUR__|{"type":"chrono_scoreur_vainqueur","temps_ms":' || w.temps_ms
                    || ',"drix":5,"date_jour":"' || v_jour || '"}'
                    || E'\n\n🏆 Scoreur Speedrun — Vainqueur du ' || to_char(v_jour::date, 'DD/MM/YYYY')
                    || E'\n👑 ' || v_pseudo || ' remporte le défi en ' || v_txt || E' !\n🥇 +5 DRIX',
                  v_now);
        end if;

        v_gagnant := jsonb_build_object('joueur_id', w.joueur_id, 'pseudo', v_pseudo, 'drix', 5, 'date_jour', v_jour);
        v_res := jsonb_build_object(p_kind, v_gagnant,
                   'gagnants', coalesce(v_res -> 'gagnants', '[]'::jsonb) || jsonb_build_array(v_gagnant));
      end if;
    exception when others then
      -- Cette journée est annulée en entier (rien de marqué, rien de payé) et sera retentée.
      raise warning 'distribuer_vainqueurs_speedrun(%, %) : %', p_kind, v_jour, sqlerrm;
    end;
  end loop;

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
-- Tu dois voir 3 lignes :
--   « DRIX de Beub »       → 1419 → 1424 (ses +5 du Finish du 10/11)
--   « Carte de Beub »      → le début de sa carte « Vainqueur du 10/11/2026 »
--   « Fonction installée » → oui
select 'DRIX de Beub' as quoi, m.drix_avant || ' → ' || m.drix_apres as detail
  from public.drix_mouvements m
  join public.wall_posts p
    on p.joueur_id = m.joueur_id and p.date = m.date
   and p.contenu like '🏆 Finish Speedrun — Vainqueur du 10/11/2026%'
 where m.joueur_id = '427d50e1-43b2-4396-ad9f-2135509fd50c'
   and m.adversaire_pseudo = '⏱ Finish Speedrun — 🥇 Vainqueur du jour'
union all
select 'Carte de Beub', left(contenu, 44)
  from public.wall_posts
 where joueur_id = '427d50e1-43b2-4396-ad9f-2135509fd50c'
   and contenu like '🏆 Finish Speedrun — Vainqueur du 10/11/2026%'
union all
select 'Fonction installée',
       case when exists (select 1 from pg_proc where proname = 'distribuer_vainqueurs_speedrun') then 'oui' else 'NON' end;
