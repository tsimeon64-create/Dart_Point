// Moyenne d'une équipe sur un tournoi : node tests/stats-tournoi.test.mjs
import assert from "node:assert/strict";
import { aggStatsSessions } from "../src/statsTournoi.js";

const st = (total_pts, flech, o = {}) => ({ moy: flech ? Math.round((total_pts / flech) * 30) / 10 : 0, volees: Math.ceil(flech / 3), flech, total_pts, nb180: 0, reste: 1, max_finish: 0, busts: 0, ...o });
const s = (j1, j2, stats_j1, stats_j2) => ({ joueur1_id: j1, joueur2_id: j2, stats_j1, stats_j2 }), R = { reprise: true };

// Un match ordinaire, puis la revanche : tout compte.
let a = aggStatsSessions([s("a", "l", st(501, 15, { nb180: 1, max_finish: 40 }), st(300, 15)), s("l", "a", st(501, 18), st(400, 18))], ["a", "l"]);
assert.deepEqual([a.a.pts, a.a.flech, a.a.nb180, a.a.finish], [901, 33, 1, 40]); assert.equal(a.l.pts, 801);

// 180 et 60, match rouvert trois fois sans lancer, puis 26 et 60 : 103 et 60 de moyenne, un seul 180.
const ouverte = s("a", "l", st(180, 3, { nb180: 1, max_finish: 0, ...R }), st(60, 3, R));
a = aggStatsSessions([s("a", "l", st(180, 3, { nb180: 1 }), st(60, 3)), ouverte, { ...ouverte }, s("a", "l", st(206, 6, { nb180: 1, ...R }), st(120, 6, R))], ["a", "l"]);
assert.deepEqual([a.a.moy, a.a.nb180, a.l.moy], [103, 1, 60]);

// Le plus gros finish d'avant la coupure reste ; un autre match entre les deux n'est pas touché.
a = aggStatsSessions([s("a", "l", st(501, 15, { max_finish: 121 }), st(0, 0)), s("a", "z", st(100, 3), st(60, 3)), s("a", "l", st(561, 18, R), st(60, 3, R))], ["a", "l", "z"]);
assert.deepEqual([a.a.finish, a.a.pts, a.a.flech, a.z.pts], [121, 661, 21, 60]);
// Anciennes sessions sans marque, vides ou illisibles : comptées comme avant.
assert.equal(aggStatsSessions([s("a", "l", st(180, 3), null), s("a", "l", st(206, 6), null)], ["a"]).a.pts, 386);
assert.deepEqual(aggStatsSessions(null, null), {});
console.log("stats du tournoi : ok");
