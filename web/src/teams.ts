// Team colours, Topps-style: a game card wears both teams' colours on its border
// (Lakers = purple + gold). [primary, secondary]. Matched by nickname inside the side's name.
type Pal = [string, string];
const NBA: Record<string, Pal> = {
  hawks: ["#E03A3E", "#C1D32F"], celtics: ["#007A33", "#BA9653"], nets: ["#FFFFFF", "#000000"], hornets: ["#1D1160", "#00788C"],
  bulls: ["#CE1141", "#000000"], cavaliers: ["#860038", "#FDBB30"], cavs: ["#860038", "#FDBB30"], mavericks: ["#00538C", "#B8C4CA"], mavs: ["#00538C", "#B8C4CA"],
  nuggets: ["#0E2240", "#FEC524"], pistons: ["#C8102E", "#1D42BA"], warriors: ["#1D428A", "#FFC72C"], rockets: ["#CE1141", "#C4CED4"],
  pacers: ["#002D62", "#FDBB30"], clippers: ["#C8102E", "#1D428A"], lakers: ["#552583", "#FDB927"], grizzlies: ["#5D76A9", "#12173F"],
  heat: ["#98002E", "#F9A01B"], bucks: ["#00471B", "#EEE1C6"], timberwolves: ["#0C2340", "#78BE20"], wolves: ["#0C2340", "#78BE20"],
  pelicans: ["#0C2340", "#C8102E"], knicks: ["#006BB6", "#F58426"], thunder: ["#007AC1", "#EF3B24"], magic: ["#0077C0", "#C4CED4"],
  "76ers": ["#006BB6", "#ED174C"], sixers: ["#006BB6", "#ED174C"], suns: ["#1D1160", "#E56020"], "trail blazers": ["#E03A3E", "#000000"], blazers: ["#E03A3E", "#000000"],
  kings: ["#5A2D81", "#63727A"], spurs: ["#C4CED4", "#000000"], raptors: ["#CE1141", "#000000"], jazz: ["#002B5C", "#F9A01B"], wizards: ["#002B5C", "#E31837"],
};
const NFL: Record<string, Pal> = {
  cardinals: ["#97233F", "#FFB612"], falcons: ["#A71930", "#000000"], ravens: ["#241773", "#9E7C0C"], bills: ["#00338D", "#C60C30"],
  panthers: ["#0085CA", "#101820"], bears: ["#0B162A", "#C83803"], bengals: ["#FB4F14", "#000000"], browns: ["#311D00", "#FF3C00"],
  cowboys: ["#003594", "#869397"], broncos: ["#FB4F14", "#002244"], lions: ["#0076B6", "#B0B7BC"], packers: ["#203731", "#FFB612"],
  texans: ["#03202F", "#A71930"], colts: ["#002C5F", "#A2AAAD"], jaguars: ["#006778", "#D7A22A"], chiefs: ["#E31837", "#FFB81C"],
  raiders: ["#000000", "#A5ACAF"], chargers: ["#0080C6", "#FFC20E"], rams: ["#003594", "#FFA300"], dolphins: ["#008E97", "#FC4C02"],
  vikings: ["#4F2683", "#FFC62F"], patriots: ["#002244", "#C60C30"], saints: ["#D3BC8D", "#101820"], giants: ["#0B2265", "#A71930"],
  jets: ["#125740", "#FFFFFF"], eagles: ["#004C54", "#A5ACAF"], steelers: ["#FFB612", "#101820"], "49ers": ["#AA0000", "#B3995D"],
  seahawks: ["#002244", "#69BE28"], buccaneers: ["#D50A0A", "#34302B"], bucs: ["#D50A0A", "#34302B"], titans: ["#0C2340", "#4B92DB"], commanders: ["#5A1414", "#FFB612"],
};
const MLB: Record<string, Pal> = {
  diamondbacks: ["#A71930", "#E3D4AD"], braves: ["#CE1141", "#13274F"], orioles: ["#DF4601", "#000000"], "red sox": ["#BD3039", "#0C2340"],
  cubs: ["#0E3386", "#CC3433"], "white sox": ["#27251F", "#C4CED4"], reds: ["#C6011F", "#000000"], guardians: ["#00385D", "#E50022"],
  rockies: ["#333366", "#C4CED4"], tigers: ["#0C2340", "#FA4616"], astros: ["#002D62", "#EB6E1F"], royals: ["#004687", "#BD9B60"],
  angels: ["#BA0021", "#003263"], dodgers: ["#005A9C", "#EF3E42"], marlins: ["#00A3E0", "#EF3340"], brewers: ["#12284B", "#FFC52F"],
  twins: ["#002B5C", "#D31145"], mets: ["#002D72", "#FF5910"], yankees: ["#0C2340", "#C4CED3"], athletics: ["#003831", "#EFB21E"],
  phillies: ["#E81828", "#002D72"], pirates: ["#27251F", "#FDB827"], padres: ["#2F241D", "#FFC425"], giants: ["#FD5A1E", "#27251F"],
  mariners: ["#0C2C56", "#005C5C"], cardinals: ["#C41E3A", "#0C2340"], rays: ["#092C5C", "#8FBCE6"], rangers: ["#003278", "#C0111F"],
  "blue jays": ["#134A8E", "#E8291C"], nationals: ["#AB0003", "#14225A"],
};
const NHL: Record<string, Pal> = {
  ducks: ["#F47A38", "#B9975B"], bruins: ["#FFB81C", "#000000"], sabres: ["#003087", "#FFB81C"], flames: ["#C8102E", "#F1BE48"],
  hurricanes: ["#CC0000", "#000000"], blackhawks: ["#CF0A2C", "#000000"], avalanche: ["#6F263D", "#236192"], "blue jackets": ["#002654", "#CE1126"],
  stars: ["#006847", "#8F8F8C"], "red wings": ["#CE1126", "#FFFFFF"], oilers: ["#041E42", "#FF4C00"], panthers: ["#041E42", "#C8102E"],
  kings: ["#111111", "#A2AAAD"], wild: ["#154734", "#A6192E"], canadiens: ["#AF1E2D", "#192168"], predators: ["#FFB81C", "#041E42"],
  devils: ["#CE1126", "#000000"], islanders: ["#00539B", "#F47D30"], rangers: ["#0038A8", "#CE1126"], senators: ["#C52032", "#C2912C"],
  flyers: ["#F74902", "#000000"], penguins: ["#FCB514", "#000000"], sharks: ["#006D75", "#EA7200"], kraken: ["#001628", "#99D9D9"],
  blues: ["#002F87", "#FCB514"], lightning: ["#002868", "#FFFFFF"], "maple leafs": ["#00205B", "#FFFFFF"], utah: ["#71AFE5", "#090909"],
  canucks: ["#00205B", "#00843D"], "golden knights": ["#B4975A", "#333F42"], capitals: ["#041E42", "#C8102E"], jets: ["#041E42", "#AC162C"],
};
const SOCCER: Record<string, Pal> = {
  arsenal: ["#EF0107", "#FFFFFF"], chelsea: ["#034694", "#FFFFFF"], liverpool: ["#C8102E", "#00B2A9"], "manchester city": ["#6CABDD", "#1C2C5B"], "man city": ["#6CABDD", "#1C2C5B"],
  "manchester united": ["#DA291C", "#FBE122"], "man united": ["#DA291C", "#FBE122"], tottenham: ["#FFFFFF", "#132257"], newcastle: ["#241F20", "#FFFFFF"],
  "aston villa": ["#670E36", "#95BFE5"], everton: ["#003399", "#FFFFFF"], "west ham": ["#7A263A", "#1BB1E7"], brighton: ["#0057B8", "#FFFFFF"],
  "real madrid": ["#FEBE10", "#FFFFFF"], barcelona: ["#A50044", "#004D98"], "atletico": ["#CB3524", "#272E61"], atlético: ["#CB3524", "#272E61"],
  "bayern": ["#DC052D", "#0066B2"], dortmund: ["#FDE100", "#000000"], leverkusen: ["#E32221", "#000000"],
  juventus: ["#FFFFFF", "#000000"], "inter": ["#010E80", "#000000"], milan: ["#FB090B", "#000000"], napoli: ["#12A0D7", "#FFFFFF"], roma: ["#8E1F2F", "#F0BC42"],
  "paris saint-germain": ["#004170", "#DA291C"], psg: ["#004170", "#DA291C"], marseille: ["#2FAEE0", "#FFFFFF"], lyon: ["#DA0812", "#1C3F94"], monaco: ["#E7141E", "#FFFFFF"], lille: ["#E01E13", "#20325F"],
  benfica: ["#E83030", "#FFFFFF"], porto: ["#00428C", "#FFFFFF"], sporting: ["#008057", "#FFFFFF"], ajax: ["#D2122E", "#FFFFFF"], psv: ["#ED1C24", "#FFFFFF"],
  celtic: ["#018749", "#FFFFFF"], rangers: ["#1B458F", "#C70101"], galatasaray: ["#A90432", "#FDB912"], fenerbahçe: ["#163962", "#FFED00"], fenerbahce: ["#163962", "#FFED00"],
  "inter miami": ["#F7B5CD", "#231F20"], "la galaxy": ["#00245D", "#FFD200"], "al nassr": ["#FFD700", "#004B9A"], "al hilal": ["#0055A5", "#FFFFFF"],
};
const BY_SPORT: Record<string, Record<string, Pal>> = { NBA, NFL, MLB, NHL, SOCCER };

const sorted = new Map(Object.entries(BY_SPORT).map(([k, v]) => [k, Object.keys(v).sort((a, b) => b.length - a.length)]));

/** The team's colours, or null when we don't know the team. */
export function teamColors(sport: string | null | undefined, name: string | null | undefined): Pal | null {
  const table = BY_SPORT[sport ?? ""];
  if (!table || !name) return null;
  const n = ` ${name.toLowerCase().replace(/[.]/g, "")} `;
  const hit = sorted.get(sport!)!.find((k) => n.includes(` ${k} `));
  return hit ? table[hit] : null;
}

/** CSS custom properties for a two-team card: --t1a/--t1b (first side) and --t2a/--t2b (second side). */
export function teamStyle(sport: string | null | undefined, sides?: [string, string] | null, q?: string): Record<string, string> | null {
  let a = sides ? teamColors(sport, sides[0]) : null, b = sides ? teamColors(sport, sides[1]) : null;
  if ((!a || !b) && q) { // "Arsenal vs. Chelsea": read the teams from the question
    const parts = q.replace(/[?]/g, "").split(/\s+(?:vs\.?|v\.?|@|at)\s+/i);
    if (parts.length === 2) { a = teamColors(sport, parts[0]); b = teamColors(sport, parts[1]); }
  }
  if (!a || !b) return null;
  return { "--t1a": a[0], "--t1b": a[1], "--t2a": b[0], "--t2b": b[1] };
}
