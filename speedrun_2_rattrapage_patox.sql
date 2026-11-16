-- ============================================================================
-- speedrun_2_rattrapage_patox.sql — À coller dans Supabase → SQL Editor → Run (une fois)
-- ============================================================================
-- PATOX, Finish Speedrun du 13/11/2026 (20.0s) : la journée a été marquée « récompensée »
-- par l'ancienne version de l'appli, mais ni ses +5 DRIX ni sa carte « Vainqueur du jour »
-- n'ont été créés (même panne que Beub le 10/11). Ce script les crée, ensemble.
-- Il peut être relancé sans risque : le repère est sa carte du 13/11.
-- Ce script ne supprime rien.
-- ============================================================================
do $$
declare
  v_id     uuid   := '76f59be1-8bf8-4503-9980-0a89db439281';   -- PATOX
  v_now    bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  v_avant  integer;
  v_apres  integer;
  v_photo  text;
  v_pseudo text;
begin
  if not exists (select 1 from public.wall_posts
                  where joueur_id = v_id
                    and contenu like '🏆 Finish Speedrun — Vainqueur du 13/11/2026%') then
    update public.joueurs set drix = coalesce(drix, 1000) + 5
     where id = v_id
     returning drix - 5, drix, photo, pseudo into v_avant, v_apres, v_photo, v_pseudo;
    if not found then
      raise exception 'PATOX introuvable dans joueurs : rien n''a été fait';
    end if;
    insert into public.drix_mouvements
      (joueur_id, joueur_pseudo, adversaire_pseudo, variation, drix_avant, drix_apres, resultat, date)
    values (v_id, coalesce(v_pseudo, 'PATOX'), '⏱ Finish Speedrun — 🥇 Vainqueur du jour', 5, v_avant, v_apres, 'victoire', v_now);
    insert into public.wall_posts (joueur_id, joueur_pseudo, joueur_photo, contenu, date)
    values (v_id, coalesce(v_pseudo, 'PATOX'), v_photo,
            E'🏆 Finish Speedrun — Vainqueur du 13/11/2026\n👑 ' || coalesce(v_pseudo, 'PATOX') || E' remporte le défi du jour en 20.0s !\n🥇 +5 DRIX',
            v_now);
  end if;
end $$;

-- Vérification : tu dois voir 2 lignes (ses +5 DRIX, puis le début de sa carte).
select 'DRIX de PATOX' as quoi, m.drix_avant || ' → ' || m.drix_apres as detail
  from public.drix_mouvements m
  join public.wall_posts p
    on p.joueur_id = m.joueur_id and p.date = m.date
   and p.contenu like '🏆 Finish Speedrun — Vainqueur du 13/11/2026%'
 where m.joueur_id = '76f59be1-8bf8-4503-9980-0a89db439281'
   and m.adversaire_pseudo = '⏱ Finish Speedrun — 🥇 Vainqueur du jour'
union all
select 'Carte de PATOX', left(contenu, 44)
  from public.wall_posts
 where joueur_id = '76f59be1-8bf8-4503-9980-0a89db439281'
   and contenu like '🏆 Finish Speedrun — Vainqueur du 13/11/2026%';
