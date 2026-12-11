const DAY = 86_400_000;
const MINUTE = 60_000;
const RAD = Math.PI / 180;
const TYPE = "daylight-card";
const DEFAULTS = { title: "Dagslys", show_sun_path: true, show_comparisons: true, show_season: true };
const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

// NOAA solar equations with the standard apparent sunrise/sunset zenith of 90.833°.
function solarPosition(timestamp) {
  const t = (timestamp / DAY + 2440587.5 - 2451545) / 36525;
  const longitude = ((280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360) * RAD;
  const anomaly = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * RAD;
  const eccentricity = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const omega = (125.04 - 1934.136 * t) * RAD;
  const center = (1.914602 - t * (0.004817 + 0.000014 * t)) * Math.sin(anomaly)
    + (0.019993 - 0.000101 * t) * Math.sin(2 * anomaly) + 0.000289 * Math.sin(3 * anomaly);
  const apparentLongitude = longitude + (center - 0.00569 - 0.00478 * Math.sin(omega)) * RAD;
  const obliquity = (23.439291 - 0.0130042 * t + 0.00256 * Math.cos(omega)) * RAD;
  const y = Math.tan(obliquity / 2) ** 2;
  const equation = 4 / RAD * (y * Math.sin(2 * longitude) - 2 * eccentricity * Math.sin(anomaly)
    + 4 * eccentricity * y * Math.sin(anomaly) * Math.cos(2 * longitude)
    - y * y * Math.sin(4 * longitude) / 2 - 1.25 * eccentricity ** 2 * Math.sin(2 * anomaly));
  return { equation, declination: Math.asin(Math.sin(obliquity) * Math.sin(apparentLongitude)) };
}

function localDay(timestamp, formatter) {
  const fields = Object.fromEntries(formatter.formatToParts(timestamp).map(({ type, value }) => [type, value]));
  return Date.UTC(+fields.year, +fields.month - 1, +fields.day);
}

function solarDay(day, latitude, longitude, dateFormat) {
  let meanNoon = day + (720 - longitude * 4) * MINUTE;
  meanNoon += day - localDay(meanNoon, dateFormat);
  let noon = meanNoon;
  for (let pass = 0; pass < 3; pass++) {
    noon = meanNoon - solarPosition(noon).equation * MINUTE;
  }
  const lat = latitude * RAD;
  function horizon(timestamp) {
    const { equation, declination } = solarPosition(timestamp);
    const offset = (Math.cos(90.833 * RAD) - Math.sin(lat) * Math.sin(declination))
      / (Math.cos(lat) * Math.cos(declination));
    return { equation, offset };
  }
  const { offset } = horizon(noon);
  if (offset >= 1) return { day, minutes: 0 };
  if (offset <= -1) return { day, minutes: 1440 };
  const event = (direction) => {
    let time = noon;
    for (let pass = 0; pass < 3; pass++) {
      const { equation, offset: crossing } = horizon(time);
      const hourAngle = Math.acos(Math.max(-1, Math.min(1, crossing))) / RAD;
      time = meanNoon + (direction * 4 * hourAngle - equation) * MINUTE;
    }
    return time;
  };
  const rise = event(-1);
  const set = event(1);
  return { day, rise, noon, set, minutes: (set - rise) / MINUTE };
}

function sunMarker(now, { rise, noon, set }) {
  const beforeNoon = now <= noon;
  const progress = beforeNoon
    ? (now - rise) / (noon - rise) / 2
    : 0.5 + (now - noon) / (set - noon) / 2;
  const angle = Math.PI * Math.max(0, Math.min(1, progress));
  return { x: 50 - 50 * Math.cos(angle), y: 100 - 100 * Math.sin(angle), belowHorizon: now < rise || now > set };
}

function daylightModel(day, calculate) {
  const today = calculate(day);
  const delta = (offset) => today.minutes - calculate(day - offset * DAY).minutes;
  const tomorrow = -delta(-1);
  let trend = tomorrow;
  for (let ahead = 2; Math.abs(trend) < 1 / 120 && ahead <= 365; ahead++) trend = -delta(-ahead);
  const gaining = trend >= 0;
  let previous = today;
  let next = today;
  for (let offset = 1; offset <= 230; offset++) {
    const past = calculate(day - offset * DAY);
    const future = calculate(day + offset * DAY);
    if (gaining ? past.minutes < previous.minutes : past.minutes > previous.minutes) previous = past;
    if (gaining ? future.minutes > next.minutes : future.minutes < next.minutes) next = future;
  }
  return { today, delta, tomorrow, gaining, previous, next };
}

function duration(minutes, signed = false) {
  const rounded = Math.round(Math.abs(minutes));
  const seconds = Math.round(Math.abs(minutes) * 60);
  const prefix = signed && seconds ? (minutes < 0 ? "−" : "+") : "";
  if (signed && rounded === 0 && seconds) return prefix + seconds + " sek.";
  const hours = Math.floor(rounded / 60);
  const rest = rounded % 60;
  if (!hours) return prefix + rest + " min.";
  return prefix + hours + " t." + (rest ? " " + rest + " min." : "");
}

const styles = `
  :host { display:block; height:100%; min-width:0; container-type:inline-size; }
  ha-card { height:100%; box-sizing:border-box; overflow:hidden; }
  .content { box-sizing:border-box; min-height:100%; display:flex; flex-direction:column;
    gap:clamp(16px, 3cqw, 28px); padding:clamp(14px, 4cqw, 34px); color:var(--primary-text-color); }
  header, .hero { display:flex; flex-wrap:wrap; justify-content:space-between; }
  header { align-items:baseline; gap:4px 16px; }
  .hero { gap:12px 24px; align-items:end; }
  h2, p { margin:0; }
  h2 { font-size:1.15rem; overflow-wrap:anywhere; }
  .muted, time, dt { color:var(--secondary-text-color); }
  header time, dt { font-size:.875rem; }
  .length { font-size:clamp(1.65rem, 11cqw, 5rem); line-height:1.05; letter-spacing:-.05em; font-weight:700; }
  .change { font-size:1.2rem; font-weight:650; }
  .length, .change, dd { font-variant-numeric:tabular-nums; }
  .sky { position:relative; isolation:isolate; display:grid; grid-template-rows:minmax(62px,1fr) auto;
    gap:10px; min-height:clamp(104px, 32cqw, 235px); padding:16px; border-radius:16px; color:#fff5e3;
    background:radial-gradient(ellipse at 50% 120%, #b66b3c 0%, #3b3653 49%, #171f38 84%); }
  .horizon { position:relative; margin:4px 8% 0; }
  .arc { position:absolute; inset:0 0 -100%; border:1px dashed #ffe1aa90; border-radius:50%;
    clip-path:inset(0 0 50% 0); }
  .horizon::after { content:""; position:absolute; inset:auto -6% 0; border-top:1px solid #ffe1aa70; }
  .sun { position:absolute; z-index:1; top:var(--sun-y); left:var(--sun-x); width:15px; aspect-ratio:1;
    border-radius:50%; transform:translate(-50%,-50%); background:#ffdf91; box-shadow:0 0 22px 6px #ffc96765;
    transition:top 1s linear, left 1s linear, opacity .4s ease; }
  .sun.below-horizon { opacity:.45; box-shadow:none; }
  @media (prefers-reduced-motion:reduce) { .sun { transition:none; } }
  .times { display:flex; flex-wrap:wrap; justify-content:space-between; gap:4px 14px; font-size:.875rem; }
  .times strong { margin-inline-start:.35em; }
  .polar { display:grid; place-items:center; grid-template-rows:auto; text-align:center; }
  dl { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(103px, 100%),1fr)); gap:12px; margin:0; }
  dl div { padding-top:8px; border-top:1px solid var(--divider-color,#8886); }
  dd { margin:4px 0 0; font-size:1rem; font-weight:650; }
  .season { display:grid; gap:7px; }
  .track { height:6px; border-radius:99px; overflow:hidden; background:var(--divider-color,#8886); }
  .track span { display:block; width:var(--progress); height:100%; border-radius:inherit;
    background:var(--primary-color,#efaa48); }
`;

class DaylightCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode:"open" });
    this.shadowRoot.innerHTML = `<style>${styles}</style><ha-card><div class="content"></div></ha-card>`;
    this.content = this.shadowRoot.querySelector(".content");
  }

  static getStubConfig() { return { ...DEFAULTS }; }
  static getConfigElement() { return document.createElement("daylight-card-editor"); }
  getCardSize() { return this.config?.show_sun_path ? 6 : 4; }
  getGridOptions() { return { columns:12, min_columns:3, rows:"auto" }; }

  setConfig(config) {
    this.config = { ...DEFAULTS, ...config };
    this.viewKey = null;
    this.render();
  }

  set hass(hass) {
    this.location = hass.config;
    this.render();
  }

  connectedCallback() {
    this.render();
    this.timer = setInterval(() => this.render(), 3 * MINUTE);
    document.addEventListener("visibilitychange", this.refreshWhenVisible);
  }

  disconnectedCallback() {
    clearInterval(this.timer);
    document.removeEventListener("visibilitychange", this.refreshWhenVisible);
  }

  refreshWhenVisible = () => {
    if (!document.hidden) this.render();
  };

  render(now = Date.now()) {
    if (!this.config) return;
    const { latitude, longitude, time_zone: timeZone } = this.location ?? {};
    const { title, show_sun_path: sun, show_season: season, show_comparisons: comparisons } = this.config;
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || !timeZone) {
      this.content.innerHTML = `<h2>${escapeHtml(title)}</h2><p class="muted">Afventer placering og tidszone fra Home Assistant.</p>`;
      this.viewKey = null;
      return;
    }
    const locationKey = JSON.stringify([latitude, longitude, timeZone]);
    if (locationKey !== this.locationKey) {
      this.dateFormat = new Intl.DateTimeFormat("en-CA", { timeZone, year:"numeric", month:"numeric", day:"numeric" });
      this.clockFormat = new Intl.DateTimeFormat("da-DK", { timeZone, hour:"2-digit", minute:"2-digit" });
      this.locationKey = locationKey;
      this.days = new Map();
    }
    const day = localDay(now, this.dateFormat);
    const key = `${locationKey}:${day}`;
    if (key !== this.viewKey) {
      const calculate = (date) => {
        if (!this.days.has(date)) this.days.set(date, solarDay(date, latitude, longitude, this.dateFormat));
        return this.days.get(date);
      };
      this.model = daylightModel(day, calculate);
      for (const date of this.days.keys()) {
        if (Math.abs(date - day) > 370 * DAY) this.days.delete(date);
      }
      this.renderDay(day, title, sun, season, comparisons);
      this.marker = this.content.querySelector(".sun");
      this.viewKey = key;
    }
    if (this.marker) {
      const { x, y, belowHorizon } = sunMarker(now, this.model.today);
      this.marker.classList.toggle("below-horizon", belowHorizon);
      this.marker.style.setProperty("--sun-x", `${x}%`);
      this.marker.style.setProperty("--sun-y", `${y}%`);
    }
  }

  renderDay(day, title, sun, season, comparisons) {
    const longDate = new Intl.DateTimeFormat("da-DK", { timeZone:"UTC", weekday:"long", day:"numeric", month:"long" });
    const shortDate = new Intl.DateTimeFormat("da-DK", { timeZone:"UTC", day:"numeric", month:"short" });
    const { today, delta, tomorrow, previous, next, gaining } = this.model;
    const seasonalChange = today.minutes - previous.minutes;
    const seasonalRange = next.minutes - previous.minutes;
    const progress = seasonalRange ? Math.max(0, Math.min(100, 100 * seasonalChange / seasonalRange)) : 0;
    const remaining = (next.day - day) / DAY;
    const turningPoint = gaining ? "årets længste dag" : "årets korteste dag";
    const change = delta(1);
    const changeLabel = Math.abs(change) < 1 / 120 ? "Samme dagslys som i går"
      : change > 0 ? "Mere dagslys end i går" : "Mindre dagslys end i går";
    const sky = today.rise == null
      ? `<div class="sky polar">${today.minutes ? "Midnatssol" : "Polarnat"}</div>`
      : `<div class="sky"><div class="horizon" aria-hidden="true"><div class="arc"></div><div class="sun"></div></div>
        <div class="times"><span>Solopgang <strong>${this.clockFormat.format(today.rise)}</strong></span>
        <span>Solnedgang <strong>${this.clockFormat.format(today.set)}</strong></span></div></div>`;
    this.content.innerHTML = `
      <header><h2>${escapeHtml(title)}</h2><time datetime="${new Date(day).toISOString().slice(0, 10)}">${longDate.format(day)}</time></header>
      <div class="hero"><div><p class="length">${duration(today.minutes)}</p><p class="muted">Dagslys i dag</p></div>
        <div><p class="change">${duration(change, true)}</p><p class="muted">${changeLabel}</p></div></div>
      ${sun ? sky : ""}
      ${comparisons ? `<dl><div><dt>I morgen</dt><dd>${duration(tomorrow, true)}</dd></div>
        <div><dt>Seneste 7 dage</dt><dd>${duration(delta(7), true)}</dd></div>
        <div><dt>Seneste 30 dage</dt><dd>${duration(delta(30), true)}</dd></div></dl>` : ""}
      ${season ? `<div class="season"><p><strong>${duration(seasonalChange, true)}</strong>
        <span class="muted">siden ${gaining ? "årets korteste dag" : "årets længste dag"} · ${shortDate.format(previous.day)}</span></p>
        <div class="track" role="progressbar" aria-label="Frem mod ${turningPoint}" aria-valuenow="${Math.round(progress)}"
          style="--progress:${progress}%"><span></span></div>
        <p class="muted">${remaining ? `${remaining} ${remaining === 1 ? "dag" : "dage"} til ${turningPoint} · ${shortDate.format(next.day)}` : `I dag er ${turningPoint}`}</p></div>` : ""}
    `;
  }
}

class DaylightCardEditor extends HTMLElement {
  setConfig(config) {
    this.config = config;
    this.updateForm();
  }
  set hass(hass) {
    this.homeAssistant = hass;
    this.updateForm();
  }
  updateForm() {
    if (!this.config || !this.homeAssistant) return;
    if (!this.form) {
      this.form = document.createElement("ha-form");
      this.form.schema = [
        { name:"title", selector:{ text:{} } },
        { name:"show_sun_path", selector:{ boolean:{} } },
        { name:"show_comparisons", selector:{ boolean:{} } },
        { name:"show_season", selector:{ boolean:{} } },
      ];
      const labels = { title:"Titel", show_sun_path:"Vis solbane", show_comparisons:"Vis ændringer over flere dage", show_season:"Vis årstidens udvikling" };
      this.form.computeLabel = ({ name }) => labels[name];
      this.form.addEventListener("value-changed", (event) => {
        event.stopPropagation();
        this.config = { ...this.config, ...event.detail.value, type:`custom:${TYPE}` };
        this.dispatchEvent(new CustomEvent("config-changed", { detail:{ config:this.config }, bubbles:true, composed:true }));
      });
      this.append(this.form);
    }
    this.form.hass = this.homeAssistant;
    if (this.formConfig !== this.config) {
      this.formConfig = this.config;
      this.form.data = { ...DEFAULTS, ...this.config };
    }
  }
}

if (!customElements.get(TYPE)) {
  customElements.define(TYPE, DaylightCard);
  customElements.define("daylight-card-editor", DaylightCardEditor);
  window.customCards ??= [];
  window.customCards.push({ type:TYPE, name:"Dagslys", description:"Dagens længde, solbane og ændringer gennem året.", preview:true });
}
