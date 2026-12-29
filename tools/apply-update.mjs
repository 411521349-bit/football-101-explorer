#!/usr/bin/env node
/* Applies a weekly data update to the site.

   node tools/apply-update.mjs update.json          check and write
   node tools/apply-update.mjs update.json --check  check only, write nothing

   update.json (every league is optional, and so is every part of a league):
   {
     "date": "2026-12-29",
     "leagues": {
       "Premier League": {
         "asOf": "27 Dec 2026", "source": "ESPN",
         "rows":   [["Arsenal", 17, 11, 5, 1, 29, 15, 38], ...]      played, won, drawn, lost, for, against, points
         "groups": {"Eastern Conference": [ ...rows... ], ...}       instead of rows, for MLS and Argentina
         "adjust": {"Some Club": -3}                                 official points deductions, if any
         "newSeason": true                                           only when a new season has started
         "note": "Final table"                                       optional
         "scorers": {"asOf": "26 Dec 2026", "source": "Wikipedia", "rows": [["Erling Haaland", "Manchester City", 16], ...]},
         "assists": { same shape }, "cleanSheets": { same shape },
         "teams": [{"kind": "week" | "month" | "season", "from": "2026-12-26", "to": "2026-12-27", "source": "WhoScored",
                    "players": [["D. Henderson", "Crystal Palace", 7.7], ... 11 in the order of the source page]}]
       }
     }
   }
   A part that fails a check is left out and the site keeps its old data for it. */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import {fileURLToPath} from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = process.argv[2], checkOnly = process.argv.includes("--check");
if (!file) { console.error("Usage: node tools/apply-update.mjs update.json [--check]"); process.exit(2); }
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

/* current data */
const ctx = vm.createContext({window: {}});
for (const f of ["data.js", "club-badges.js", "standings.js", "extra.js", "league-stats.js"])
  if (fs.existsSync(path.join(ROOT, f))) vm.runInContext(read(f).replace(/^const /gm, "var "), ctx);
const plain = x => JSON.parse(JSON.stringify(x));
const standings = plain(ctx.window.STANDINGS), stats = plain(ctx.window.LEAGUE_STATS || {updated: "", leagues: {}}), squads = plain(ctx.SQUADS);

/* source spellings -> names used on this site */
const ALIAS = {
  "AFC Bournemouth": "Bournemouth", "Brighton & Hove Albion": "Brighton", "Brighton and Hove Albion": "Brighton", "Man City": "Manchester City", "Man United": "Manchester United", "Man Utd": "Manchester United", "Newcastle": "Newcastle United", "Tottenham": "Tottenham Hotspur", "Spurs": "Tottenham Hotspur", "Leeds": "Leeds United", "Ipswich": "Ipswich Town", "Hull": "Hull City", "Coventry": "Coventry City", "Nottm Forest": "Nottingham Forest",
  "FC Barcelona": "Barcelona", "Atletico Madrid": "Atlético Madrid", "Athletic Bilbao": "Athletic Club", "Real Betis Balompié": "Real Betis", "Deportivo A Coruña": "Deportivo La Coruña", "Deportivo de A Coruna": "Deportivo La Coruña", "Deportivo Alaves": "Alavés", "Deportivo Alavés": "Alavés", "Alaves": "Alavés", "Malaga": "Málaga", "Celta de Vigo": "Celta Vigo", "Real Racing Club": "Racing Santander",
  "Inter": "Inter Milan", "Internazionale": "Inter Milan", "Milan": "AC Milan", "AS Roma": "Roma", "Parma Calcio 1913": "Parma",
  "Freiburg": "SC Freiburg", "Augsburg": "FC Augsburg", "Elversberg": "SV Elversberg", "Hoffenheim": "TSG Hoffenheim", "FC Koln": "1. FC Köln", "FC Köln": "1. FC Köln", "FC Cologne": "1. FC Köln", "Koln": "1. FC Köln", "Paderborn": "SC Paderborn", "Mainz": "Mainz 05", "Mainz 05": "Mainz 05", "1. FSV Mainz 05": "Mainz 05", "Hamburg": "Hamburger SV", "Hamburg SV": "Hamburger SV", "Stuttgart": "VfB Stuttgart", "Borussia M.Gladbach": "Borussia Mönchengladbach", "Borussia Monchengladbach": "Borussia Mönchengladbach", "1. FC Union Berlin": "Union Berlin", "FC Union Berlin": "Union Berlin", "Leverkusen": "Bayer Leverkusen", "Dortmund": "Borussia Dortmund",
  "Stade Rennais": "Rennes", "AS Monaco": "Monaco", "AJ Auxerre": "Auxerre", "Le Havre AC": "Le Havre", "PSG": "Paris Saint-Germain", "Olympique Lyonnais": "Lyon", "Olympique de Marseille": "Marseille",
  "Porto": "FC Porto", "Sporting": "Sporting CP", "Sporting Lisbon": "Sporting CP", "Vitoria de Guimaraes": "Vitória de Guimarães", "Vitória SC": "Vitória de Guimarães", "Estoril": "Estoril Praia", "SC Braga": "Braga", "Estrela": "Estrela da Amadora", "Academico Viseu": "Académico de Viseu",
  "PSV": "PSV Eindhoven", "Twente": "FC Twente", "AZ": "AZ Alkmaar", "Feyenoord Rotterdam": "Feyenoord", "NEC": "NEC Nijmegen", "Groningen": "FC Groningen", "Utrecht": "FC Utrecht", "Zwolle": "PEC Zwolle", "SC Heerenveen": "Heerenveen", "SC Cambuur": "Cambuur", "Ajax Amsterdam": "Ajax", "Telstar 1963": "Telstar",
  "Athletico-PR": "Athletico Paranaense", "Athletico Paranaense": "Athletico Paranaense", "Atlético-MG": "Atlético Mineiro", "Bragantino": "Red Bull Bragantino", "Vasco": "Vasco da Gama", "RB Bragantino": "Red Bull Bragantino",
  "Al Qadsiah": "Al-Qadsiah", "Neom SC": "NEOM SC", "Neom": "NEOM SC", "Al-Hilal": "Al Hilal", "Al-Nassr": "Al Nassr", "Al-Ittihad": "Al Ittihad", "Al-Ahli": "Al Ahli", "Al-Ettifaq": "Al Ettifaq", "Al-Khaleej": "Al Khaleej", "Al-Shabab": "Al Shabab", "Al-Kholood": "Al Kholood", "Al-Riyadh": "Al Riyadh", "Al Fayha": "Al-Fayha", "Al-Hazem": "Al Hazm", "Al-Hazm": "Al Hazm", "Al-Faisaly": "Al Faisaly", "Al-Fateh": "Al Fateh", "Al-Taawoun": "Al Taawoun"
};
const fold = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ø/gi, "o").replace(/ł/gi, "l").replace(/ı/g, "i").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const errors = [], done = [], warns = [];
const allRows = l => l.groups && Object.keys(l.groups).length ? Object.values(l.groups).flat() : l.rows || [];

function clubName(raw, roster) {
  if (roster.includes(raw)) return raw;
  const a = ALIAS[raw]; if (a && (roster.includes(a) || !roster.length)) return a;
  const f = fold(raw), hit = roster.filter(r => fold(r) === f);
  if (hit.length === 1) return hit[0];
  return roster.length ? null : raw;
}
/* "T. Courtois" -> "Thibaut Courtois" when exactly one player of that club, in the squads or the scorer lists, fits */
const listed = {};
function fullName(n, club) {
  const m = n.match(/^(\p{L})\.\s*(.+)$/u); if (!m) return n;
  const q = squads[club] || squads["FC " + club];
  const hit = [...new Set([...(q ? q.p.map(p => p[1]) : []), ...(listed[club] || [])])].filter(x => { const f = fold(x), i = f.indexOf(" "); return i > 0 && f[0] === fold(m[1]) && f.slice(i + 1) === fold(m[2]); });
  return hit.length === 1 ? hit[0] : n;
}
function need(ok, msg) { if (!ok) throw new Error(msg); }
const int = n => Number.isInteger(n) && n >= 0;

function checkTable(name, old, up) {
  const prev = allRows(old), roster = up.newSeason ? [] : prev.map(r => r[0]);
  const sets = up.groups ? Object.entries(up.groups) : [["", up.rows]];
  const out = {}, seen = new Set(), sum = {w: 0, d: 0, l: 0, gf: 0, ga: 0};
  for (const [g, rows] of sets) {
    out[g] = rows.map(r => {
      need(r.length === 8, "row needs 8 values: " + JSON.stringify(r));
      const c = clubName(r[0], roster); need(c, 'unknown club "' + r[0] + '"');
      need(!seen.has(c), "club listed twice: " + c); seen.add(c);
      const [, p, w, d, l, gf, ga, pts] = r; need([p, w, d, l, gf, ga].every(int), c + ": not whole numbers");
      need(p === w + d + l, c + ": played " + p + " is not won+drawn+lost " + (w + d + l));
      const adj = (up.adjust || {})[r[0]] || (up.adjust || {})[c] || 0;
      need(pts === 3 * w + d + adj, c + ": points " + pts + " should be " + (3 * w + d + adj));
      const o = prev.find(x => x[0] === c); if (o && !up.newSeason) need(p >= o[1], c + ": played went down from " + o[1] + " to " + p);
      sum.w += w; sum.d += d; sum.l += l; sum.gf += gf; sum.ga += ga;
      return [c, p, w, d, l, gf, ga, pts];
    });
    for (let i = 1; i < out[g].length; i++) need(out[g][i][7] <= out[g][i - 1][7], (g ? g + ": " : "") + "not in order of points at " + out[g][i][0]);
  }
  if (roster.length) need(seen.size === roster.length, "expected " + roster.length + " clubs, got " + seen.size);
  need(seen.size >= 10, "too few clubs");
  need(sum.w === sum.l, "wins " + sum.w + " and losses " + sum.l + " differ");
  need(sum.d % 2 === 0, "odd number of draws");
  need(sum.gf === sum.ga, "goals for " + sum.gf + " and against " + sum.ga + " differ");
  return out;
}
function checkList(kind, up, roster, old, table, newSeason) {
  need(Array.isArray(up.rows) && up.rows.length >= 3, "needs at least 3 rows");
  const rows = up.rows.map(r => {
    const c = clubName(r[1], roster); need(c, 'unknown club "' + r[1] + '" for ' + r[0]);
    need(int(r[2]) && r[2] > 0, r[0] + ": bad number"); return [fullName(r[0], c), c, r[2]];
  });
  for (let i = 1; i < rows.length; i++) need(rows[i][2] <= rows[i - 1][2], "not in order at " + rows[i][0]);
  if (old && !newSeason) need(rows[0][2] >= old.rows[0][2], "leader went down from " + old.rows[0][2] + " to " + rows[0][2]);
  if (kind === "scorers") for (const r of rows) { const t = table.find(x => x[0] === r[1]); if (t) need(r[2] <= t[5] + 5, r[0] + " has more goals than " + r[1]); }
  return {asOf: up.asOf, source: up.source, rows};
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
function label(t) {
  const a = new Date(t.from + "T00:00Z"), b = new Date(t.to + "T00:00Z");
  if (t.kind === "season") return "Season so far"; if (t.kind === "month") return MONTH[a.getUTCMonth()] + " " + a.getUTCFullYear();
  const d = x => x.getUTCDate(), m = x => MON[x.getUTCMonth()];
  return m(a) === m(b) ? (d(a) === d(b) ? d(a) : d(a) + "–" + d(b)) + " " + m(b) + " " + b.getUTCFullYear() : d(a) + " " + m(a) + " – " + d(b) + " " + m(b) + " " + b.getUTCFullYear();
}
function checkTeam(t, roster) {
  need(["week", "month", "season"].includes(t.kind), "bad kind"); need(/^\d{4}-\d\d-\d\d$/.test(t.from) && /^\d{4}-\d\d-\d\d$/.test(t.to) && t.from <= t.to, "bad dates");
  if (t.kind === "week") need((new Date(t.to) - new Date(t.from)) / 864e5 <= 8, "a week cannot be longer than 8 days");
  need(t.players.length === 11, "needs 11 players, got " + t.players.length);
  const players = t.players.map(p => { const c = clubName(p[1], roster); need(c, 'unknown club "' + p[1] + '"'); need(p[2] >= 5 && p[2] <= 10, p[0] + ": rating " + p[2]); return [fullName(p[0], c), c, p[2]]; });
  need(new Set(players.map(p => p[0] + p[1])).size === 11, "same player twice");
  return {kind: t.kind, id: t.kind === "season" ? "season" : t.kind + "-" + t.from, from: t.from, to: t.to, label: label(t), source: t.source, players};
}

const up = JSON.parse(fs.readFileSync(file, "utf8"));
need(/^\d{4}-\d\d-\d\d$/.test(up.date || ""), "date must be YYYY-MM-DD");
const part = (l, what, fn) => { try { fn(); done.push(l + ": " + what); } catch (e) { errors.push(l + ": " + what + ": " + e.message); } };
for (const [l, u] of Object.entries(up.leagues)) {
  const S = standings.leagues[l]; if (!S) { errors.push(l + ": not a league on this site"); continue; }
  const old = plain(S), season = !!u.newSeason, T = stats.leagues[l] = stats.leagues[l] || {};
  if (u.rows || u.groups) part(l, "table", () => {
    need(u.asOf && u.source, "asOf and source are needed");
    const t = checkTable(l, old, u);
    if (u.groups) { S.groups = t; if ("rows" in S) S.rows = []; } else S.rows = t[""];
    S.asOf = u.asOf; S.source = u.source; delete S.pending; delete S.note; if (u.note) S.note = u.note;
  });
  const roster = allRows(S).map(r => r[0]);
  if (season) for (const k of ["scorers", "assists", "cleanSheets", "teams"]) delete T[k];
  for (const k of ["scorers", "assists", "cleanSheets"]) if (u[k]) part(l, k, () => { T[k] = checkList(k, u[k], roster, T[k], allRows(S), season); });
  for (const k of ["scorers", "assists", "cleanSheets"]) if (T[k]) for (const r of T[k].rows) (listed[r[1]] = listed[r[1]] || []).push(r[0]);
  for (const t of u.teams || []) part(l, "team of the " + t.kind + " " + t.from, () => {
    const x = checkTeam(t, roster); T.teams = (T.teams || []).filter(o => o.id !== x.id); T.teams.push(x);
    T.teams.sort((a, b) => (a.kind === "season" ? 1 : 0) - (b.kind === "season" ? 1 : 0) || b.to.localeCompare(a.to) || a.kind.localeCompare(b.kind) * -1);
  });
  if (!Object.keys(T).length) delete stats.leagues[l];
}
console.log("OK (" + done.length + ")\n  " + done.join("\n  "));
if (errors.length) console.log("\nLEFT OUT (" + errors.length + "), old data kept\n  " + errors.join("\n  "));
if (!checkOnly && done.length) {
  standings.updated = stats.updated = up.date;
  const q = JSON.stringify;
  const lg = ([n, L]) => q(n) + ":{" + Object.entries(L).map(([k, v]) => {
    if (k === "rows") return "rows:[" + (v.length ? "\n" + v.map(r => q(r)).join(",\n") : "") + "]";
    if (k === "groups") return "groups:{" + Object.entries(v).map(([g, rs]) => "\n" + q(g) + ":[\n" + rs.map(r => q(r)).join(",\n") + "]").join(",") + "}";
    return k + ":" + q(v); }).join(",") + "}";
  fs.writeFileSync(path.join(ROOT, "standings.js"), "/* League tables, written by tools/apply-update.mjs.\n   Row format: [club, played, won, drawn, lost, goals for, goals against, points] */\nwindow.STANDINGS={\nupdated:" + q(standings.updated) + ",\nleagues:{\n" + Object.entries(standings.leagues).map(lg).join(",\n") + "}};\n");
  fs.writeFileSync(path.join(ROOT, "league-stats.js"), "/* Top scorers, assists, clean sheets and best-rated teams per league, written by tools/apply-update.mjs.\n   Lists: [player, club, number]. Teams: eleven [player, club, rating] in the slot order of a 4-4-2. */\nwindow.LEAGUE_STATS=" + JSON.stringify(stats, null, 0).replace(/("[^"]+":\{"(?:scorers|assists|cleanSheets|teams)")/g, "\n$1").replace(/\{"kind"/g, '\n{"kind"') + ";\n");
  const v = "data-" + up.date.replace(/-/g, "");
  fs.writeFileSync(path.join(ROOT, "index.html"), read("index.html").replace(/(src="(?:standings|league-stats)\.js)(?:\?v=[^"]*)?"/g, "$1?v=" + v + '"'));
  console.log("\nWritten: standings.js, league-stats.js, index.html (" + v + ")");
}
process.exit(errors.length ? 1 : 0);
