/* Where everything in the sky is, worked out here on her Mac for any moment and place (no internet needed).
   Sun and Moon: the main terms of Meeus, Astronomical Algorithms. Planets: JPL's approximate Keplerian elements.
   Good to about a tenth of a degree, a fifth of the Moon's width. Angles in degrees unless a name ends in R. */
(function () {
  const R = Math.PI / 180, sin = (d) => Math.sin(d * R), cos = (d) => Math.cos(d * R);
  const mod = (x) => ((x % 360) + 360) % 360;
  const days = (date) => date.getTime() / 86400000 - 10957.5;            // since J2000 (clock time)
  const ddays = (date) => days(date) + 69 / 86400;                        // the same, on the steadier clock planets keep
  const vec = (lon, lat) => [cos(lat) * cos(lon), cos(lat) * sin(lon), sin(lat)];
  const tilt = (T) => 23.4393 - 0.013 * T;
  const ecl2eq = (v, e) => [v[0], v[1] * cos(e) - v[2] * sin(e), v[1] * sin(e) + v[2] * cos(e)];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.sqrt(dot(a, a));
  const unit = (a) => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };

  function sunLon(date) {
    const T = ddays(date) / 36525, M = 357.52911 + 35999.05029 * T;
    return mod(280.46646 + 36000.76983 * T + (1.914602 - 0.004817 * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M) - 0.00569);
  }
  // [D, M, M', F, longitude, distance] and [D, M, M', F, latitude]
  const LR = [[0, 0, 1, 0, 6.288774, -20905.355], [2, 0, -1, 0, 1.274027, -3699.111], [2, 0, 0, 0, 0.658314, -2955.968], [0, 0, 2, 0, 0.213618, -569.925], [0, 1, 0, 0, -0.185116, 48.888], [0, 0, 0, 2, -0.114332, -3.149], [2, 0, -2, 0, 0.058793, 246.158], [2, -1, -1, 0, 0.057066, -152.138], [2, 0, 1, 0, 0.053322, -170.733], [2, -1, 0, 0, 0.045758, -204.586], [0, 1, -1, 0, -0.040923, -129.62], [1, 0, 0, 0, -0.03472, 108.743], [0, 1, 1, 0, -0.030383, 104.755], [2, 0, 0, -2, 0.015327, 10.321], [0, 0, 1, 2, -0.012528, 0], [0, 0, 1, -2, 0.01098, 79.661], [4, 0, -1, 0, 0.010675, -34.782], [0, 0, 3, 0, 0.010034, -23.21], [4, 0, -2, 0, 0.008548, -21.636]];
  const B = [[0, 0, 0, 1, 5.128122], [0, 0, 1, 1, 0.280602], [0, 0, 1, -1, 0.277693], [2, 0, 0, -1, 0.173237], [2, 0, -1, 1, 0.055413], [2, 0, -1, -1, 0.046271], [2, 0, 0, 1, 0.032573], [0, 0, 2, 1, 0.017198], [2, 0, 1, -1, 0.009266], [0, 0, 2, -1, 0.008822], [2, -1, 0, -1, 0.008216]];
  function moonEcl(date) {
    const T = ddays(date) / 36525;
    const L = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T;
    const m = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
    let lon = L, lat = 0, km = 385000.56;
    for (const t of LR) { const a = t[0] * D + t[1] * M + t[2] * m + t[3] * F; lon += t[4] * sin(a); km += t[5] * cos(a); }
    for (const t of B) lat += t[4] * sin(t[0] * D + t[1] * M + t[2] * m + t[3] * F);
    return { lon: mod(lon), lat, km };
  }
  // 0 new, 0.25 first quarter, 0.5 full
  const phase = (date) => mod(moonEcl(date).lon - sunLon(date)) / 360;
  // days from `date` to the moment the phase is `p` (dir 1: the next one, -1: the last one)
  function daysTo(p, date, dir = 1) {
    const S = 29.530588853, d0 = (((p - phase(date)) * dir) % 1 + 1) % 1 * S * dir;
    let d = d0;
    for (let i = 0; i < 4; i++) { let e = p - phase(new Date(date.getTime() + d * 86400000)); e -= Math.round(e); d += e * S; }
    return d;
  }

  // a, e, I, L, long. of perihelion, long. of node, then their change per century
  const EL = {
    Mercury: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    Venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
    Earth: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0],
    Mars: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    Jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
  };
  function helio(name, T) {
    const k = EL[name], v = (i) => k[i] + k[i + 6] * T;
    const a = v(0), e = v(1), I = v(2), w = v(4) - v(5), O = v(5), M = mod(v(3) - v(4)) * R;
    let E = M; for (let i = 0; i < 8; i++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E);
    return [
      (cos(w) * cos(O) - sin(w) * sin(O) * cos(I)) * x + (-sin(w) * cos(O) - cos(w) * sin(O) * cos(I)) * y,
      (cos(w) * sin(O) + sin(w) * cos(O) * cos(I)) * x + (-sin(w) * sin(O) + cos(w) * cos(O) * cos(I)) * y,
      sin(w) * sin(I) * x + cos(w) * sin(I) * y];
  }
  // how bright each looks: distance, and how much of its lit side faces us (phase angle i)
  const MAG = {
    Mercury: (i) => -0.36 + 0.027 * i + 2.2e-13 * i ** 6, Venus: (i) => -4.34 + 0.013 * i + 4.2e-7 * i ** 3,
    Mars: (i) => -1.51 + 0.016 * i, Jupiter: (i) => -9.25 + 0.014 * i, Saturn: (i) => -8.7 + 0.044 * i,
  };
  // the bright planets as directions among the J2000 stars
  function planets(date) {
    const T = ddays(date) / 36525, E = helio('Earth', T);
    return Object.keys(MAG).map((name) => {
      let p = helio(name, T), g = p.map((x, i) => x - E[i]);
      p = helio(name, T - len(g) * 0.0057755 / 36525); g = p.map((x, i) => x - E[i]);   // light takes time to get here
      const r = len(p), d = len(g), i = Math.acos(Math.max(-1, Math.min(1, dot(p, g) / (r * d)))) / R;
      return { name, v: unit(ecl2eq(g, 23.43928)), mag: MAG[name](i) + 5 * Math.log10(r * d) };
    });
  }

  // the slow turn of the Earth's axis since the star catalogue's year 2000 (rows of a matrix)
  function precession(T) {
    const z1 = 0.6406161 * T, z2 = z1 + 0.0003041 * T * T, t = 0.5567530 * T;
    const a = cos(z1), b = sin(z1), c = cos(z2), d = sin(z2), e = cos(t), f = sin(t);
    return [[a * c * e - b * d, -b * c * e - a * d, -c * f], [a * d * e + b * c, -b * d * e + a * c, -d * f], [a * f, -b * f, e]];
  }
  const mul = (A, B2) => A.map((r) => [0, 1, 2].map((j) => r[0] * B2[0][j] + r[1] * B2[1][j] + r[2] * B2[2][j]));
  const app = (A, v) => [dot(A[0], v), dot(A[1], v), dot(A[2], v)];

  /* The whole sky from one place at one moment. Directions are [east, north, up].
     star: matrix taking J2000 directions there. */
  function at(date, lat, lon) {
    const d = days(date), T = d / 36525, st = mod(280.46061837 + 360.98564736629 * d + lon);
    const cs = cos(st), ss = sin(st), cl = cos(lat), sl = sin(lat);
    const hor = [[-ss, cs, 0], [-sl * cs, -sl * ss, cl], [cl * cs, cl * ss, sl]];
    const star = mul(hor, precession(T)), e = tilt(T);
    const s = app(hor, ecl2eq(vec(sunLon(date), 0), e));
    const me = moonEcl(date), mg = app(hor, ecl2eq(vec(me.lon, me.lat), e)).map((x) => x * me.km);
    mg[2] -= 6371;                                                        // seen from the ground, not the Earth's centre
    const alt = (v) => Math.asin(Math.max(-1, Math.min(1, v[2]))) / R, az = (v) => mod(Math.atan2(v[0], v[1]) / R);
    const m = unit(mg);
    return {
      star, sun: { v: s, alt: alt(s), az: az(s), rising: s[0] > 0 }, moon: { v: m, alt: alt(m), az: az(m), km: me.km },
      planets: planets(date).map((p) => { const v = app(star, p.v); return { ...p, v, alt: alt(v), az: az(v) }; }), alt, az,
    };
  }
  const Astro = { at, phase, daysTo, moonEcl, sunLon, planets, vec, app };
  if (typeof window !== 'undefined') window.Astro = Astro; else module.exports = Astro;
})();
