import React from "react";

// Swatch colors are the bright brand color, so they still read on the dark background.
export const NFL_TEAMS = [
  { name: "Cardinals", city: "Arizona", abbr: "ARI", color: "#C8102E" },
  { name: "Falcons", city: "Atlanta", abbr: "ATL", color: "#A71930" },
  { name: "Ravens", city: "Baltimore", abbr: "BAL", color: "#7B68EE" },
  { name: "Bills", city: "Buffalo", abbr: "BUF", color: "#3B82F6" },
  { name: "Panthers", city: "Carolina", abbr: "CAR", color: "#00A3E0" },
  { name: "Bears", city: "Chicago", abbr: "CHI", color: "#E85D04" },
  { name: "Bengals", city: "Cincinnati", abbr: "CIN", color: "#FB4F14" },
  { name: "Browns", city: "Cleveland", abbr: "CLE", color: "#FF3C00" },
  { name: "Cowboys", city: "Dallas", abbr: "DAL", color: "#4C82FF" },
  { name: "Broncos", city: "Denver", abbr: "DEN", color: "#FB4F14" },
  { name: "Lions", city: "Detroit", abbr: "DET", color: "#1E90FF" },
  { name: "Packers", city: "Green Bay", abbr: "GB", color: "#FFB612" },
  { name: "Texans", city: "Houston", abbr: "HOU", color: "#E03A3E" },
  { name: "Colts", city: "Indianapolis", abbr: "IND", color: "#3D6FE0" },
  { name: "Jaguars", city: "Jacksonville", abbr: "JAX", color: "#D7A22A" },
  { name: "Chiefs", city: "Kansas City", abbr: "KC", color: "#E31837" },
  { name: "Rams", city: "Los Angeles", abbr: "LAR", color: "#FFD100" },
  { name: "Chargers", city: "Los Angeles", abbr: "LAC", color: "#3AA0E8" },
  { name: "Raiders", city: "Las Vegas", abbr: "LV", color: "#C0C6C8" },
  { name: "Dolphins", city: "Miami", abbr: "MIA", color: "#00C2C7" },
  { name: "Vikings", city: "Minnesota", abbr: "MIN", color: "#7B4DFF" },
  { name: "Patriots", city: "New England", abbr: "NE", color: "#C60C30" },
  { name: "Saints", city: "New Orleans", abbr: "NO", color: "#D3BC8D" },
  { name: "Giants", city: "New York", abbr: "NYG", color: "#5B7CFF" },
  { name: "Jets", city: "New York", abbr: "NYJ", color: "#2F9E6B" },
  { name: "Eagles", city: "Philadelphia", abbr: "PHI", color: "#21C58B" },
  { name: "Steelers", city: "Pittsburgh", abbr: "PIT", color: "#FFB612" },
  { name: "49ers", city: "San Francisco", abbr: "SF", color: "#E23B3B" },
  { name: "Seahawks", city: "Seattle", abbr: "SEA", color: "#69BE28" },
  { name: "Buccaneers", city: "Tampa Bay", abbr: "TB", color: "#D50A0A" },
  { name: "Titans", city: "Tennessee", abbr: "TEN", color: "#4C8DFF" },
  { name: "Commanders", city: "Washington", abbr: "WAS", color: "#E03A3E" },
];

const ALIASES = {
  niners: "49ers",
  bucs: "Buccaneers",
  pats: "Patriots",
  kc: "Chiefs",
};

const normalize = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

const byKey = new Map();
const cityCount = new Map();
NFL_TEAMS.forEach((team) => {
  cityCount.set(team.city, (cityCount.get(team.city) || 0) + 1);
});
NFL_TEAMS.forEach((team) => {
  byKey.set(normalize(team.name), team);
  byKey.set(normalize(`${team.city} ${team.name}`), team);
  if (cityCount.get(team.city) === 1) byKey.set(normalize(team.city), team);
});
Object.entries(ALIASES).forEach(([alias, name]) => {
  const team = byKey.get(normalize(name));
  if (team) byKey.set(alias, team);
});

export const findTeam = (value) => byKey.get(normalize(value)) || null;

export const onTeamColor = (hex) => {
  const n = parseInt(String(hex || "").slice(1), 16);
  if (!Number.isFinite(n)) return "#ffffff";
  const channel = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.45 ? "#111111" : "#ffffff";
};

export const canonicalTeamName = (value) => findTeam(value)?.name || String(value || "").trim();

const byAbbr = new Map(NFL_TEAMS.map((team) => [team.abbr, team]));

export const teamAbbreviation = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  return byAbbr.get(text.toUpperCase())?.abbr || findTeam(text)?.abbr || "";
};

const choiceList = (question) => {
  if (Array.isArray(question.choices)) return question.choices.map((choice) => String(choice).trim());
  return String(question.choices || "")
    .split(",")
    .map((choice) => choice.trim())
    .filter(Boolean);
};

// Left team replaces the first team choice. Top team replaces the second.
// Questions already flagged always follow. Unflagged questions follow only when
// exactly two choices are team names or abbreviations, so Yes/No stays put.
export const teamChoiceUpdate = (question, leftName, topName) => {
  const left = teamAbbreviation(leftName);
  const top = teamAbbreviation(topName);
  if (!left || !top || left === top) return null;

  const choices = choiceList(question);
  const teamIndexes = [];
  choices.forEach((choice, index) => {
    if (teamAbbreviation(choice)) teamIndexes.push(index);
  });

  const marked = question.teamChoices === true;
  if (question.teamChoices === false) return null;
  if (!marked && teamIndexes.length !== 2) return null;

  const slots = marked ? [0, 1].filter((index) => index < choices.length) : teamIndexes;
  if (slots.length < 2) return null;

  const previous = slots.map((index) => choices[index]);
  const nextChoices = [...choices];
  nextChoices[slots[0]] = left;
  nextChoices[slots[1]] = top;

  let correctChoice = question.correctChoice ?? null;
  const correctText = correctChoice == null ? "" : String(correctChoice).trim();
  if (correctText === previous[0]) correctChoice = left;
  else if (correctText === previous[1]) correctChoice = top;

  const sameChoices = nextChoices.every((choice, index) => choice === choices[index]);
  const sameCorrect = (correctChoice ?? null) === (question.correctChoice ?? null);

  return {
    choices: nextChoices,
    correctChoice,
    teamChoices: true,
    changed: !(sameChoices && sameCorrect && marked),
  };
};

export function TeamSwatch({ name }) {
  const team = findTeam(name);
  if (!team) return null;
  return (
    <span
      className="inline-block h-2 w-2 shrink-0 rounded-full align-middle ring-1 ring-foreground/30"
      style={{ backgroundColor: team.color }}
      aria-hidden="true"
    />
  );
}
