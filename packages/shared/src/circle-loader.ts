// Coordinates in the 1000 × 1000 viewBox of vineme_svg-07.svg.
export const circleDuration = 3200;
const dots = [
  [164, 208],
  [498, 209],
  [833, 209],
  [332, 500],
  [665, 501],
  [498, 792],
];
const angles = [-5, -3, -1, 5, 1, 3];
const connections = [
  [0, 3],
  [1, 3],
  [4, 5],
];

function ease(value: number) {
  const x = Math.max(0, Math.min(1, value));
  return x * x * x * (10 + x * (-15 + 6 * x));
}

// Project the six grapes onto a hexagon, orbit once, then return home.
export function circleFrame(ms: number) {
  const t = (ms % circleDuration) / circleDuration;
  const orbit = ease((t - 0.04) / 0.28) - ease((t - 0.57) / 0.32);
  const turn = 2 * Math.PI * ease((t - 0.25) / 0.4);
  const radius = 122 - 39 * orbit;
  const points = dots.map(([x, y], i) => {
    const angle = (Math.PI * angles[i]) / 6 + turn;
    return {
      cx: x + (498 + 400 * Math.cos(angle) - x) * orbit,
      cy: y + (490 + 400 * Math.sin(angle) - y) * orbit,
    };
  });
  // Crossfade the flexible bridges into the original artwork at rest.
  const logoOpacity = 1 - ease((t - 0.035) / 0.045) + ease((t - 0.89) / 0.07);
  const blend = ease(t / 0.04) - ease((t - 0.954) / 0.046);
  const bridges = connections.map(([from, to], i) => {
    const growth =
      1 - ease((t - 0.012 * i) / 0.19) + ease((t - 0.675 - 0.027 * i) / 0.235);
    const opacity = ease(growth / 0.65) * blend;
    if (opacity <= 0) return null;
    const { cx, cy } = points[from];
    const dx = points[to].cx - cx,
      dy = points[to].cy - cy;
    const length = Math.hypot(dx, dy);
    // Each quadratic curve leaves the circle tangentially and meets its
    // reflection at the narrowest part of the connection.
    const h = radius * (0.24 + 0.26 * growth),
      waist = 29 * growth;
    const a = Math.sqrt(radius * radius - h * h),
      b = length - a;
    const c = a + ((h - waist) * h) / a;
    return {
      opacity,
      transform: `translate(${cx} ${cy}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`,
      d: `M${a} ${h} Q${c} ${waist} ${length / 2} ${waist} T${b} ${h} L${b} ${-h} Q${length - c} ${-waist} ${length / 2} ${-waist} T${a} ${-h} Z`,
    };
  });
  return {
    points: points.map((point) => ({ ...point, r: radius })),
    bridges,
    logoOpacity,
    transform: undefined,
  };
}

// Mini mark from vineme_svg-02.svg.
export const turnLogo =
  'M729.199,117.887c-96.369,0-174.781,78.412-174.781,174.791,0,31.645,8.455,61.354,23.226,86.986,18.097,31.406,17.892,70.129-.08,101.608h0c-18.197,31.874-52.033,51.332-88.734,51.74-1.158.013-2.318.037-3.481.073-94.44,2.895-169.873,81.242-169.332,175.725.548,95.654,78.326,173.352,174.009,173.772,95.222.418,173.82-76.365,175.541-171.572.582-32.219-7.601-62.52-22.321-88.668-17.569-31.209-17.073-69.449.687-100.55l3.503-6.135c16.933-29.651,48.388-48.052,82.533-48.198.587-.002,1.174-.008,1.762-.016,95.926-1.36,172.311-78.905,172.269-174.84-.042-96.344-78.437-174.714-174.801-174.714Z M428.645,291.502c0-96.291-78.334-174.624-174.624-174.624s-174.618,78.333-174.618,174.624,78.333,174.618,174.624,174.618,174.618-78.334,174.618-174.618Z';
const miniDots = [
  [254, 292],
  [729, 293],
  [491, 708],
];
export function turnFrame(ms: number) {
  // Rotate around the three dots' centroid, settling briefly every 120 degrees.
  const step = (ms % 3360) / 1120;
  const phase = Math.min(1, (step % 1) / 0.79);
  const lift = Math.sin(Math.PI * phase) ** 2;
  const angle = 120 * (Math.floor(step) + ease(phase));
  const transform = `translate(491 431) rotate(${angle}) scale(${1 - 0.095 * lift}) translate(-491 -431)`;
  const points = miniDots.map(([cx, cy], i) => ({
    cx,
    cy,
    r: 174 * (i === 0 ? 1 + 0.13 * lift : 1),
  }));
  return { points, bridges: [], logoOpacity: 1, transform };
}

function createClock<T>(getFrame: (time: number) => T) {
  type Listener = (frame: T) => void;
  const listeners = new Set<Listener>();
  let request: number;
  let start: number | undefined;
  function tick(now: number) {
    start ??= now;
    const frame = getFrame(now - start);
    listeners.forEach((listener) => listener(frame));
    if (listeners.size) request = requestAnimationFrame(tick);
  }
  return function subscribe(listener: Listener) {
    listeners.add(listener);
    if (listeners.size === 1) request = requestAnimationFrame(tick);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) {
        cancelAnimationFrame(request);
        start = undefined;
      }
    };
  };
}
export const subscribeCircle = createClock(circleFrame);
export const subscribeTurn = createClock(turnFrame);
export const circleLogo =
  'M665.204,378.302c-67.511,0-122.441,54.93-122.441,122.448,0,22.169,5.923,42.981,16.27,60.937,12.678,22.001,12.534,49.128-.056,71.18h0c-12.748,22.329-36.451,35.96-62.162,36.246-.811.009-1.624.026-2.438.051-66.159,2.028-119.003,56.913-118.624,123.102.384,67.009,54.87,121.44,121.9,121.734,66.706.293,121.767-53.496,122.973-120.193.408-22.57-5.325-43.797-15.637-62.116-12.308-21.863-11.96-48.652.482-70.439l2.454-4.298c11.862-20.772,33.897-33.662,57.817-33.764.411-.002.823-.006,1.235-.011,67.2-.953,120.71-55.276,120.681-122.482-.029-67.493-54.948-122.394-122.455-122.394Z M430.302,572.62s.006-.009.01-.014c1.129-1.507,2.225-3.039,3.284-4.598.146-.214.284-.432.428-.647.911-1.359,1.803-2.732,2.661-4.128.259-.421.504-.85.758-1.275.721-1.207,1.433-2.419,2.113-3.652.349-.631.678-1.273,1.016-1.91.555-1.049,1.109-2.099,1.634-3.166.414-.84.803-1.693,1.198-2.543.411-.886.827-1.77,1.217-2.667.462-1.059.893-2.132,1.325-3.206.284-.709.577-1.413.849-2.129.492-1.291.948-2.598,1.396-3.909.175-.514.36-1.023.528-1.54.505-1.543.969-3.103,1.414-4.673.083-.293.173-.583.254-.878.501-1.823.957-3.663,1.376-5.519.009-.041.02-.081.029-.122,1.885-8.407,2.931-17.127,2.982-26.082.131-22.908-6.121-44.457-17.086-62.934-10.872-21.363-10.118-46.9,1.836-67.833l2.455-4.298c11.862-20.772,33.897-33.662,57.817-33.765.411-.002.823-.006,1.235-.011,67.2-.953,120.71-55.276,120.681-122.482-.029-67.493-54.948-122.394-122.455-122.394s-122.44,54.93-122.44,122.448c0,22.169,5.923,42.981,16.27,60.937,12.678,22.001,12.534,49.128-.056,71.18-11.958,20.946-33.556,34.236-57.408,36.039-.638-.017-1.276-.033-1.911-.04-25.71-.286-49.414-13.917-62.162-36.246-12.589-22.052-12.734-49.179-.056-71.18,10.347-17.956,16.27-38.768,16.27-60.937,0-67.517-54.93-122.448-122.44-122.448s-122.426,54.901-122.455,122.394c-.029,67.206,53.481,121.53,120.681,122.482.412.006.823.01,1.235.011,23.92.102,45.956,12.993,57.817,33.765l2.455,4.298c12.442,21.787,12.789,48.576.481,70.439-5.327,9.463-9.42,19.708-12.088,30.508-.07.281-.134.565-.202.847-.312,1.303-.603,2.614-.872,3.932-.142.683-.287,1.363-.418,2.05-.053.281-.094.566-.145.848-1.342,7.351-2.051,14.912-2.006,22.636.384,67.009,54.87,121.44,121.9,121.734,40.166.176,76.089-19.273,98.596-49.324Z M832.801,86.857c-67.451,0-122.327,54.876-122.327,122.331s54.876,122.327,122.331,122.327,122.327-54.876,122.327-122.327-54.875-122.331-122.331-122.331Z';
