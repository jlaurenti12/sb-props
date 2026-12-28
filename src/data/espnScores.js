import { teamAbbreviation } from "./nflTeams";

const ESPN_ABBR = {
  WAS: "WSH",
};

const scoreboardUrl = (season, seasonType, week) =>
  `https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${season}&seasontype=${seasonType}&week=${week}`;

export const espnAbbreviation = (teamName) => {
  const abbr = teamAbbreviation(teamName);
  return ESPN_ABBR[abbr] || abbr;
};

const fetchJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Couldn't read the ESPN scoreboard.");
  return response.json();
};

const competitionOf = (event) => event?.competitions?.[0] || {};

const teamsOf = (event) =>
  (competitionOf(event).competitors || []).map((competitor) => ({
    abbr: competitor?.team?.abbreviation || "",
    linescores: Array.isArray(competitor?.linescores) ? competitor.linescores : [],
  }));

const periodPoints = (linescores) => {
  const points = [];
  linescores.forEach((line, index) => {
    const period = Number(line?.period) || index + 1;
    const raw = line?.value ?? line?.displayValue;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) return;
    points[period - 1] = value;
  });
  return points;
};

const runningTotal = (points, count) => {
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    if (!Number.isFinite(points[i])) return null;
    total += points[i];
  }
  return total;
};

export const gameProgress = (status) => {
  const type = status?.type || {};
  const name = type.name || "";
  const period = Number(status?.period) || 0;
  const final = type.completed === true || type.state === "post" || name === "STATUS_FINAL";
  if (final) return { through: Math.max(4, period), final: true };
  if (name === "STATUS_HALFTIME") return { through: 2, final: false };
  if (name === "STATUS_END_PERIOD") return { through: period, final: false };
  if (type.state === "in" && period > 0) return { through: period - 1, final: false };
  return { through: 0, final: false };
};

export const scoresFromEvent = (event, rowAbbr, colAbbr) => {
  const competition = competitionOf(event);
  const teams = teamsOf(event);
  const row = teams.find((team) => team.abbr === rowAbbr);
  const col = teams.find((team) => team.abbr === colAbbr);
  if (!row || !col) return null;

  const rowPoints = periodPoints(row.linescores);
  const colPoints = periodPoints(col.linescores);
  const progress = gameProgress(competition.status);
  const quarters = {};

  const addQuarter = (id, count) => {
    const rowTotal = runningTotal(rowPoints, count);
    const colTotal = runningTotal(colPoints, count);
    if (rowTotal == null || colTotal == null) return;
    quarters[id] = { row: rowTotal, col: colTotal };
  };

  if (progress.through >= 1) addQuarter("q1", 1);
  if (progress.through >= 2) addQuarter("half", 2);
  if (progress.through >= 3) addQuarter("q3", 3);
  if (progress.final) {
    const count = Math.max(rowPoints.length, colPoints.length, 4);
    addQuarter("final", count);
  }

  const finalScore =
    progress.final && quarters.final
      ? quarters.final.row + quarters.final.col
      : null;

  return {
    eventId: event.id,
    name: event.shortName || event.name || "",
    progress,
    quarters,
    finalScore,
  };
};

const eventDate = (event) => Date.parse(event?.date || "") || 0;

const chooseGame = (events) => {
  if (events.length === 0) return null;
  const postseason = events.filter((event) => event.seasonType === 3);
  const pool = (postseason.length > 0 ? postseason : events).slice().sort((a, b) => eventDate(a) - eventDate(b));
  const started = pool.filter((event) => competitionOf(event).status?.type?.state !== "pre");
  return started.length > 0 ? started[started.length - 1] : pool[0];
};

export const findEspnGame = async (rowTeam, colTeam, year) => {
  const rowAbbr = espnAbbreviation(rowTeam);
  const colAbbr = espnAbbreviation(colTeam);
  if (!rowAbbr || !colAbbr || rowAbbr === colAbbr) {
    throw new Error("Save two different teams before pulling scores.");
  }

  const yearMatch = String(year || "").match(/\d{4}/);
  const season = yearMatch ? Number(yearMatch[0]) - 1 : NaN;
  if (!Number.isInteger(season)) throw new Error("Couldn't tell which NFL season to read.");

  const requests = [];
  for (let week = 1; week <= 18; week += 1) {
    requests.push(
      fetchJson(scoreboardUrl(season, 2, week)).then((data) =>
        (data.events || []).map((event) => ({ ...event, seasonType: 2 }))
      )
    );
  }
  for (let week = 1; week <= 5; week += 1) {
    requests.push(
      fetchJson(scoreboardUrl(season, 3, week)).then((data) =>
        (data.events || []).map((event) => ({ ...event, seasonType: 3 }))
      )
    );
  }

  const events = (await Promise.all(requests)).flat();
  const matches = events.filter((event) => {
    const abbrs = teamsOf(event).map((team) => team.abbr);
    return abbrs.includes(rowAbbr) && abbrs.includes(colAbbr);
  });
  const game = chooseGame(matches);
  if (!game) throw new Error(`No ESPN game found for ${rowAbbr} and ${colAbbr}.`);
  return scoresFromEvent(game, rowAbbr, colAbbr);
};
