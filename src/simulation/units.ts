export const types: [
  name: string,
  color: string,
  speed: number,
  shellSpeed: number,
  delay: number,
  bounces: number,
][] = [
  ["You", "#328be2", 190, 385, 0.4, 1],
  ["Sentry · Leads your movement", "#94918c", 0, 275, 1.7, 0],
  ["Skipper · Dodges the first shot", "#94a973", 295, 245, 1.9, 0],
  ["Prism · Aims around cover", "#ab54eb", 57, 310, 2.2, 2],
  ["Hornet · Sweeps three lanes", "#ffcb00", 86, 255, 2.5, 0],
  ["Mortar · Lobs mines over cover", "#00e5c6", 138, 225, 2.5, 0],
  ["Flare · Charges a fast shot", "#ff167d", 0, 690, 2.4, 0],
  ["Hound · Front shield! Lure onto mines", "#d47942", 163, 0, 0, 0],
  ["Ram · Sidestep the charge", "#ff4028", 115, 0, 0, 0],
  ["Bastion · Shield opens to fire", "#4960ff", 0, 330, 2.4, 0],
  ["Gecko · Follow the tracks", "#acff21", 154, 315, 2, 0],
  ["Tempest · Sweeps seven shots", "#ff3770", 72, 275, 3.1, 0],
  ["King Ricochet", "#ba39db", 96, 460, 2, 2],
  ["Ironbark", "#f55123", 135, 340, 2, 0],
  ["The Vanishing Sun", "#bbf823", 187, 310, 2, 0],
  ["Jack · Shells spring forward after banking", "#ff694e", 72, 215, 2.65, 2],
  ["Sprinkler · Slip between rotating jets", "#1496bd", 0, 225, 2.6, 0],
  ["Mirage · Blinks to marked ground", "#45eee5", 0, 340, 2, 0],
  ["Cinder · Shots leave burning trails", "#ff6724", 85, 290, 2.9, 0],
  ["Anvil · Crack its armor with two hits", "#82baff", 54, 350, 2.7, 1],
  ["Caldera · Calls down eruptions", "#e795ff", 72, 240, 3.2, 0],
  ["The Crucible", "#ffd03d", 150, 345, 2, 0],
];
export const bossIds = [12, 13, 14, 21];
export function unitHealth(id: number, cooperative = false) {
  const chapter = bossIds.indexOf(id);
  return chapter < 0
    ? id === 19
      ? 2
      : 1
    : (8 + chapter * 2) * (cooperative ? 1.5 : 1);
}
