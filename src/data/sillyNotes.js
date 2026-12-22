const NOTES = [
  "beamer, benz, or bentley",
  "knicks in 5",
  "duffs",
  "what's in your wallet?",
  "drunk cigarette",
  "eddy curry's dinner",
  "gabagool",
  "ikigai reunion",
  "wings and beer",
  "talia's college fund",
  "jameson shots",
  "double decker bus tour",
  "L&Bs",
  "difaras",
  "bagel house",
];

export const sillyNote = () => NOTES[Math.floor(Math.random() * NOTES.length)];

export const venmoPayUrl = ({ handle, amount, note }) => {
  const username = String(handle || "").replace(/^@/, "");
  const dollars = Number(amount);
  const params = {
    txn: "pay",
    audience: "private",
    recipients: username,
    amount: Number.isInteger(dollars) ? String(dollars) : dollars.toFixed(2),
    note: note || "",
  };
  const query = Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join("&");
  return `https://venmo.com/?${query}`;
};
