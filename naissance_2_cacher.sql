-- ═══════════════════════════════════════════════════════════════════════════
--  Dart Point — date de naissance, étape 2 : plus personne ne peut LIRE la date
--
--  ⚠️ À LANCER APRÈS la mise en ligne de la nouvelle version, jamais avant :
--  l'ancienne version lit encore la date, et perdrait l'âge, le département et la ligue.
--
--  Aucune donnée n'est effacée. Un joueur peut toujours enregistrer ou changer sa date.
--  Pour revenir en arrière :
--    grant select (date_naissance) on public.joueurs to anon, authenticated;
-- ═══════════════════════════════════════════════════════════════════════════
revoke select (date_naissance) on public.joueurs from anon, authenticated;

-- Vérification : lire = false, changer = true.
select has_column_privilege('anon', 'public.joueurs', 'date_naissance', 'SELECT') as lire,
       has_column_privilege('anon', 'public.joueurs', 'date_naissance', 'UPDATE') as changer;
