// Mongolia boundary projected from Natural Earth 1:110m Admin 0 Countries, v5.1.2.
export const mapWidth = 640;
export const mapHeight = 336;

export const mongoliaOutline = `
  M 36.0 105.0 L 54.7 100.5 L 88.4 78.3 L 115.4 66.1 L 130.7 74.0 L 149.2 74.4 L 161.0 86.5
  L 178.7 87.4 L 204.3 93.9 L 221.5 75.9 L 214.3 60.7 L 232.7 34.0 L 252.5 44.7 L 268.5 47.7
  L 289.4 54.3 L 292.7 73.6 L 317.9 84.5 L 334.6 79.7 L 357.0 76.3 L 374.7 79.7 L 392.1 92.1
  L 402.8 105.3 L 419.2 105.1 L 441.5 109.3 L 457.8 102.9 L 481.1 98.6 L 507.0 80.4 L 517.6 83.2
  L 526.9 91.8 L 548.0 89.7 L 539.4 109.1 L 526.9 134.9 L 531.5 145.5 L 541.5 142.2 L 558.9 146.2
  L 572.5 136.7 L 586.7 144.9 L 602.8 163.0 L 600.8 172.2 L 586.9 169.2 L 561.2 172.7 L 548.7 180.0
  L 535.7 197.1 L 508.8 207.1 L 491.1 220.8 L 472.9 215.5 L 463.0 213.2 L 453.7 229.8 L 459.3 239.7
  L 462.2 248.2 L 449.8 256.9 L 437.1 270.7 L 416.4 279.8 L 389.9 280.8 L 361.3 289.8 L 340.7 303.6
  L 332.8 295.6 L 311.4 295.6 L 285.2 279.9 L 267.8 276.1 L 244.2 279.7 L 207.7 273.9 L 188.2 274.5
  L 177.8 259.2 L 169.7 235.4 L 158.8 232.5 L 137.4 216.5 L 113.6 212.9 L 92.5 208.4 L 86.2 197.3
  L 93.0 167.1 L 80.8 146.3 L 55.5 136.6 L 40.6 123.0 Z
`;

function project(longitude: number, latitude: number) {
  return { x: 36 + (longitude - 87.751264) * 17.7, y: 34 + (52.047366 - latitude) * 25.8 };
}

export const ulaanbaatar = project(106.917, 47.921);

function route(place: string, longitude: number, latitude: number, bendX: number, bendY: number) {
  const point = project(longitude, latitude);
  return {
    place,
    point,
    path: `M ${ulaanbaatar.x} ${ulaanbaatar.y} Q ${bendX} ${bendY} ${point.x} ${point.y}`,
  };
}

export const mongoliaRoutes = {
  gobi: route('Khongoryn Els', 102.333, 43.733, 369, 209),
  altai: route('Ölgii', 89.963, 48.968, 229, 88),
  khuvsgul: route('Lake Khövsgöl', 100.85, 51.11, 315, 70),
  central: route('Kharkhorin', 102.823, 47.197, 338, 163),
};
