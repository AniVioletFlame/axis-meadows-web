import './style.css';
import {
  ARCHIVE_BY_ID, ARCHIVE_ENTRIES, SANCTUARY_SCENES, SANCTUARY_SCENE_BY_ID, SANCTUARY_STILLS, VIOLET_COMPANIONS,
  type SanctuaryScene,
} from './archive';
import { BIOME, ELEMENT, ELEMENTS, RARITY, ROSTER, byID, type Biome, type Chibi, type Element } from './data';
import { assetURL, paths } from './assets';
import { GameAudio } from './audio';
import { BASEMENT, BASEMENT_TYPES, BasementEngine, HOME, isBasement, isLastPage, mapName, visitLine, type HomeID } from './basement';
import { Chibidex, safeLocalStorage } from './store';
import { BondBook, TIER_INFO, bondPanel, type ResonanceResult, type WishResult } from './bonds';
import { EncounterEngine } from './encounter';
import { currentHome } from './rooms';
import { GameScene } from './scene';
import { trackFor } from './sound-map';
import { SPOTS, type Spot } from './world';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const stars = (c: Chibi) => '★'.repeat(RARITY[c.rarity].stars);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** <img> that falls back to a coloured initial if the art is missing. */
function portraitImg(c: Chibi, cls = '') {
  return `<img class="${cls}" src="${assetURL(paths.portrait(c.id))}" alt="${esc(c.name)}" draggable="false"
    onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'initial ${cls}',textContent:'${c.name[0]}',style:'background:${ELEMENT[c.element].color}'}))">`;
}
const iconImg = (c: Chibi, size: number) =>
  `<img src="${assetURL(paths.icon(c.element))}" width="${size}" height="${size}" alt="" onerror="this.outerHTML='${ELEMENT[c.element].emoji}'">`;

const storage = safeLocalStorage();
const dex = new Chibidex(storage);
const engine = new EncounterEngine(dex);
const basement = new BasementEngine(storage);
basement.onGuardianAwakened = (id) => engine.triggerDirect(id);
const befriended = (id: string) => dex.entry(id).befriended;
const bonds = new BondBook(befriended, storage);
const audio = new GameAudio({ storage, url: (name) => assetURL(`audio/${name}.m4a`) });
const spotLabel = (id: string) => SPOTS.find((s) => s.id === id)?.label ?? id;
const isTouch = matchMedia('(pointer: coarse)').matches;
const night = matchMedia('(prefers-color-scheme: dark)');

let tab: 'world' | 'dex' | 'archive' = 'world';
let detailOpen = false;
let activeSanctuaryScene: SanctuaryScene | null = null;
let biomeDesc = BIOME.wildflowerFields.description;
let currentBiome: Biome | null = null;

// ---------- world ----------

let toastTimer = 0;
function toast(text: string) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), 2800);
}

// ---------- companion bond moments ----------

type BondNote = { kind: 'moment'; moment: ResonanceResult } | { kind: 'wish'; wish: WishResult };
const bondQueue: BondNote[] = [];
let bondTimer = 0;

function queueBond(note: BondNote) {
  bondQueue.push(note);
  audio.play((note.kind === 'moment' ? note.moment : note.wish).tierUp ? 'bond-up' : 'bond');
  if (bondQueue.length === 1) renderBondMoment();
}

/** A bond moment with the current Buddy, when walking their home biome or resting at a shrine. */
function tryBondMoment(at: { biome?: Biome | null; spotID?: string | null }) {
  if (scene.map !== 'overworld') return;
  const moment = bonds.resonate(dex.buddy?.chibiID, at);
  if (moment) queueBond({ kind: 'moment', moment });
}

function dismissBond() {
  bondQueue.shift();
  renderBondMoment();
}

function renderBondMoment() {
  const el = $('bond-moment');
  clearTimeout(bondTimer);
  const note = bondQueue[0];
  el.hidden = !note;
  if (!note) return;
  const id = note.kind === 'moment' ? note.moment.chibiID : note.wish.chibiID;
  const c = byID(id)!;
  const tier = note.kind === 'moment' ? note.moment.tier : note.wish.tier;
  const tierUp = note.kind === 'moment' ? note.moment.tierUp : note.wish.tierUp;
  const tierTag = tierUp
    ? `<span class="bond-tierup">${TIER_INFO[tier].emoji} Now ${TIER_INFO[tier].name}!</span>`
    : `<span class="bond-tier">${TIER_INFO[tier].emoji} ${TIER_INFO[tier].name}</span>`;
  let body = '';
  if (note.kind === 'moment') {
    const m = note.moment;
    const where = m.where === 'home' ? `in ${BIOME[c.biome].name}` : 'at the shrine';
    body = `
      <small>Bond moment with ${esc(c.name)} ${where} · +10 bond</small>
      <p class="bond-line">“${esc(m.line)}”</p>
      ${m.newKeepsakes.map((k) => `<div class="bond-keepsake"><span>${k.emoji}</span><div><b>Keepsake: ${esc(k.name)}</b><small>${esc(k.blessing)}</small></div></div>`).join('')}`;
  } else {
    const w = note.wish;
    body = `
      <small>${esc(c.name)}'s wish granted · +15 bond</small>
      <b class="bond-wish">✨ ${esc(w.title)}</b>
      <p class="bond-line">${esc(w.memory)}</p>
      <small class="bond-saved">New memory saved in ${esc(c.name)}'s lorebook.</small>`;
  }
  el.innerHTML = `
    <div class="bond-card" role="status">
      <button class="x" data-act="bond-close" aria-label="Close">✕</button>
      <div class="bond-head">${portraitImg(c, 'bond-face')}<div><b>${esc(c.name)}</b>${tierTag}</div></div>
      ${body}
    </div>`;
  bondTimer = window.setTimeout(dismissBond, 9000);
}
$('bond-moment').addEventListener('click', (e) => {
  if ((e.target as HTMLElement).closest('[data-act="bond-close"]')) dismissBond();
});

const scene = new GameScene($<HTMLCanvasElement>('game'), {
  onGrassStep: (biome) => engine.stepTaken(biome),
  onBiome: (biome) => {
    if (biome !== currentBiome) {
      biomeDesc = BIOME[biome].description;
      currentBiome = biome;
      renderHUD();
      updateMusic();
    }
    // Asked on every tile, so a new day's moment also comes to a walk that is already under way.
    tryBondMoment({ biome });
  },
  promptFor: (s: Spot) =>
    s.portal === 'starfall' && !dex.starfallUnlocked ? `Sealed (${dex.crestCount}/4 Crests)` :
    s.portal === 'starfall' ? 'Enter Starfall Sanctum' :
    s.id === 'meadow-violet-archive' ? 'Enter The Violet Archive' : s.label,
  onPrompt: (text) => {
    const p = $('prompt');
    p.hidden = !text;
    if (text) p.textContent = `${isTouch ? 'A' : 'E'}  ·  ${text}`;
  },
  onSpot: (s) => {
    const wish = bonds.visitSpot(dex.buddy?.chibiID, s.id);
    if (wish) queueBond({ kind: 'wish', wish });
    tryBondMoment({ spotID: s.id });
    if (s.portal === 'starfall') {
      toast(`The old well is sealed. Befriend the four guardians to gather Celestial Crests (${dex.crestCount}/4).`);
    } else if (s.id === 'meadow-violet-archive') {
      archiveMode = 'lorebooks';
      setTab('archive');
    } else if (SANCTUARY_SCENE_BY_ID[s.id]) {
      openSanctuaryModal(SANCTUARY_SCENE_BY_ID[s.id]);
    } else {
      engine.checkHiddenSpot(s.id, s.biome);
    }
  },
  onMapChanged: () => {
    $('toast').hidden = true;
    updateMusic();
    renderHUD();
    renderBanner();
  },
  onHomeEntered: () => basement.beginGuardianVisit(true),
  onResident: () => basement.beginGuardianVisit(),
  onSound: (s) => audio.play(s),
}, basement, dex);

// ---------- sound ----------

function updateMusic() {
  audio.setMusic(trackFor(scene.map, currentBiome ?? 'wildflowerFields'));
}

function renderMute() {
  const b = $('mute');
  b.classList.toggle('off', audio.muted);
  b.setAttribute('aria-label', audio.muted ? 'Turn sound on' : 'Mute');
  b.title = isTouch ? '' : audio.muted ? 'Turn sound on (M)' : 'Mute (M)';
}
audio.onChange(renderMute);
$('mute').addEventListener('click', () => {
  audio.toggleMuted();
  $('mute').blur(); // keep Space/Enter free for the game
});

// Browsers allow sound only after a tap or key press; which of these counts differs between them.
for (const type of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) {
  window.addEventListener(type, () => audio.unlock(), { capture: true, passive: true });
}
window.addEventListener('blur', () => audio.setAway(true));
window.addEventListener('focus', () => audio.setAway(false));
window.addEventListener('pagehide', () => audio.setAway(true));
document.addEventListener('visibilitychange', () => {
  if (document.hidden) scene.releaseControls();
  audio.setAway(document.hidden);
});

function renderHUD() {
  const map = scene.map;
  const home = currentHome(map, befriended);
  const outdoors = map === 'overworld';
  const isNight = night.matches;
  $('hud-title').textContent = home ? HOME[home].title : mapName(map);
  const day = $('daylight');
  day.hidden = !outdoors;
  day.textContent = isNight ? '☾ Moonlit night' : '☀ Daylight';
  day.classList.toggle('is-night', isNight);
  // The night tint covers the outdoor world only.
  $('night').classList.toggle('on', outdoors && isNight);
  const desc = $('biome-desc');
  desc.textContent = outdoors ? biomeDesc
    : isBasement(map) ? (home ? HOME[home].hint : BASEMENT[map].puzzleHint)
    : 'Sanctum of the Fallen Star';
  desc.className = `hud-desc${outdoors ? '' : isBasement(map) ? ' hint' : ' starfall'}`;
  const crests = $('crests');
  crests.innerHTML = `<span>✨</span><b>${dex.crestCount}/4</b>`;
  crests.classList.toggle('unlocked', dex.starfallUnlocked);
  const buddy = dex.buddy && byID(dex.buddy.chibiID);
  const chip = $('buddy-chip');
  chip.hidden = !buddy;
  if (buddy) {
    chip.innerHTML = `<img src="${assetURL(paths.follower(buddy.id))}" width="26" height="26" alt="" class="pixel">${esc(buddy.name)}`;
  }
  scene.setBuddy(buddy ? buddy.id : null);
}
night.addEventListener('change', renderHUD);

/** Puzzle messages stay up while you are in the room, as the original banner did. */
function renderBanner() {
  const b = $('banner');
  b.hidden = !basement.message;
  if (basement.message) b.textContent = basement.message;
}

// ---------- guardian visits ----------

const HOME_COLORS: Record<HomeID, { accent: string; button: string }> = {
  koko: { accent: '#ff375f', button: 'rgb(110,71,145)' },
  nami: { accent: '#64d2ff', button: 'rgb(31,110,133)' },
  akane: { accent: '#ff9f0a', button: 'rgb(161,64,33)' },
  tsuki: { accent: '#bf5af2', button: 'rgb(97,71,156)' },
};

let visitShown = false;
let visitOpenedAt = 0;
function renderVisit() {
  const v = basement.visit;
  const el = $('visit');
  el.hidden = !v;
  if (!v) {
    visitShown = false;
    return;
  }
  const h = HOME[v.home];
  const chibi = byID(BASEMENT[h.basement].guardianID)!;
  const c = HOME_COLORS[v.home];
  el.innerHTML = `
    <div class="visit-card" role="dialog" aria-label="${esc(h.name)}" style="--accent:${c.accent};--btn:${c.button}">
      <div class="visit-top">
        <div class="visit-face">${portraitImg(chibi, 'visit-portrait')}<span class="badge">${v.isHomecoming ? '♥' : '♪'}</span></div>
        <div class="visit-text">
          <b>${esc(h.name)} · ${v.isHomecoming ? 'Welcome home' : 'Cozy company'}</b>
          <p>${esc(visitLine(v))}</p>
        </div>
      </div>
      <div class="visit-actions">
        ${v.isHomecoming ? '' : `<button class="visit-replay" data-act="replay">${esc(h.replayTitle)}</button>`}
        <span class="spacer"></span>
        <button class="visit-next" data-act="next">${isLastPage(v) ? 'See you in a bit' : 'Next'}</button>
      </div>
    </div>`;
  // Focus helps keyboard players turn the page with Space or Enter; on phones it would only draw a ring.
  if (!isTouch) el.querySelector<HTMLButtonElement>('.visit-next')?.focus({ preventScroll: true });
  if (!visitShown) {
    visitShown = true;
    visitOpenedAt = performance.now();
    scene.reactResident();
  }
}

$('visit').addEventListener('click', (e) => {
  const act = (e.target as HTMLElement).closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'next') basement.advanceGuardianVisit();
  else if (act === 'replay') {
    basement.advanceGuardianVisit();
    basement.startHomeReplay();
    scene.refreshRoom();
  }
});

let heardPage: number | undefined;
basement.onChange(() => {
  const page = basement.visit?.page;
  if (page !== undefined && page !== heardPage) audio.play('tap');
  heardPage = page;
  renderHUD();
  renderBanner();
  renderVisit();
  syncPause();
});

// ---------- encounter ----------

let fx: { sweet: number | null; treat: boolean; burst: number | null; busy: boolean } = {
  sweet: null,
  treat: false,
  burst: null,
  busy: false,
};

function renderEncounter() {
  const el = $('encounter');
  const c = engine.active;
  el.hidden = !c;
  if (!c) return;
  const res = engine.result;
  const fxImg = (name: string, cls: string) => `<img class="${cls}" src="${assetURL(paths.fx(name))}" alt="">`;
  const burst = fx.burst ?? (res === 'befriended' ? 5 : null);
  const chancePct = Math.round(engine.currentBefriendChance * 100);

  const pills: string[] = [];
  if (engine.buddyBoostName) pills.push(`<span class="warm-pill cyan">✨ ${esc(engine.buddyBoostName)} +12%</span>`);
  if (engine.talkCount > 0) pills.push(`<span class="warm-pill pink">💬 Talk ×${engine.talkCount}</span>`);
  if (engine.treatShared) pills.push(`<span class="warm-pill orange">🍯 Treat +20%</span>`);

  const warmthBar = `
    <div class="warmth-box">
      <div class="warmth-head">
        <span>💗 Comfort &amp; Trust</span>
        <b>Star Candy Invite: ${chancePct}%</b>
      </div>
      <div class="warmth-track"><div class="warmth-fill" style="width:${Math.max(4, chancePct)}%"></div></div>
      ${pills.length ? `<div class="warmth-pills">${pills.join('')}</div>` : ''}
    </div>`;

  let actions = '';
  if (res === 'befriended') {
    actions = `
      <div class="result good"><b>✨ Befriended! ✨</b><span>${esc(c.name)} joined your party!</span></div>
      <button class="cta" data-act="close">Welcome, ${esc(c.name)}! 🌸</button>`;
  } else if (res === 'shy') {
    const canWarmMore = engine.canSweetTalk || engine.canShareTreat;
    actions = `
      <div class="result shy">
        <b>${esc(c.name)} isn't quite ready yet…</b>
        <span>Your warmth stayed at ${chancePct}%—talk a little more or try offering Star Candy again.</span>
      </div>
      ${canWarmMore ? `<button class="cta warm-resume" data-act="resume">💬 Keep Warming Up (${chancePct}%)</button>` : ''}
      <div class="pair">
        <button class="soft" data-act="close">Let her be</button>
        <button class="solid" data-act="candy">Offer Candy (${chancePct}%)</button>
      </div>`;
  } else {
    const row = (act: string, icon: string, title: string, sub: string, cls: string, enabled = true) =>
      `<button class="action ${cls}" data-act="${act}" ${fx.busy || !enabled ? 'disabled' : ''}>${icon}<span class="txt"><b>${title}</b><small>${esc(sub)}</small></span><i>›</i></button>`;
    actions = `<div class="actions">
      ${row(
        'sweet',
        fxImg('sweet-talk-charm', 'act-icon'),
        engine.talkCount >= engine.maxTalkCount ? 'Sweet Talk (Warmth Maxed)' : 'Sweet Talk',
        engine.canSweetTalk
          ? `Build +15% persistent comfort (${engine.talkCount}/${engine.maxTalkCount})`
          : 'She’s already smiling warmly at your words',
        'pink',
        engine.canSweetTalk,
      )}
      ${row(
        'treat',
        '<span class="act-emoji">🍯</span>',
        engine.treatShared ? 'Favorite Treat Shared' : 'Share Favorite Treat',
        engine.treatShared ? 'She loved it! (+20% comfort active)' : `+20% comfort · ${engine.favoriteTreatName}`,
        'orange',
        engine.canShareTreat,
      )}
      ${row(
        'candy',
        fxImg('star-candy', 'act-icon'),
        'Offer Star Candy',
        `Invite her to join · ${chancePct}% comfort chance`,
        'purple',
      )}
      ${row('close', '<span class="act-emoji">👋</span>', 'Wave Goodbye', 'Step back peacefully', 'gray')}
    </div>`;
  }

  const dialogueText = res === 'befriended' ? c.befriendDialogue : engine.statusNote ?? c.greetDialogue;
  const dialogueIcon = engine.statusNote && res !== 'befriended' ? '✨' : '💬';

  el.innerHTML = `
    <div class="card encounter-card" role="dialog" aria-label="Encounter with ${esc(c.name)}">
      <div class="enc-head"><small>Wild Encounter!</small><h2>${esc(c.name)}</h2><span>${esc(c.title)}</span></div>
      <div class="stage" style="--glow:${ELEMENT[c.element].color}">
        <img class="backdrop" src="${assetURL(paths.backdrop(BIOME[c.biome].file))}" alt="">
        ${burst ? fxImg(`befriended-burst-${burst}`, 'burst') : ''}
        ${portraitImg(c, 'enc-portrait')}
        ${fx.sweet ? fxImg(`sweet-talk-charm-${fx.sweet}`, 'charm') : ''}
        ${fx.treat ? '<div class="treat-fx">🍯✨</div>' : ''}
        <div class="tag">${iconImg(c, 16)}<b>${ELEMENT[c.element].name}</b><i>•</i><span class="stars">${stars(c)}</span></div>
      </div>
      ${warmthBar}
      <div class="dialogue"><span>${dialogueIcon}</span><em>${esc(dialogueText)}</em></div>
      <div class="enc-actions">${actions}</div>
    </div>`;
}

$('encounter').addEventListener('click', async (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
  if (!btn || btn.disabled || fx.busy) return;
  const act = btn.dataset.act;
  if (act === 'close') engine.clear();
  else if (act === 'resume') engine.resumeWarmingUp();
  else if (act === 'candy') void afterAttempt(engine.attemptBefriend());
  else if (act === 'sweet') {
    fx.busy = true;
    for (const f of [1, 2, 3, 2, 1]) {
      fx.sweet = f;
      renderEncounter();
      await sleep(85);
    }
    fx.sweet = null;
    fx.busy = false;
    engine.sweetTalk();
  } else if (act === 'treat') {
    fx.busy = true;
    fx.treat = true;
    renderEncounter();
    await sleep(240);
    fx.treat = false;
    fx.busy = false;
    engine.shareFavoriteTreat();
  }
});

async function afterAttempt(ok: boolean) {
  if (!ok) return;
  for (let f = 1; f <= 5; f++) {
    fx.burst = f;
    renderEncounter();
    await sleep(80);
  }
  fx.burst = null;
}

// Encounter sounds follow what changed, as OverworldSound did.
let heard = { id: null as string | null, talks: 0, treat: false, result: engine.result };
engine.onChange(() => {
  const now = { id: engine.active?.id ?? null, talks: engine.talkCount, treat: engine.treatShared, result: engine.result };
  if (now.id && now.id !== heard.id) audio.play('appear');
  if (now.talks > heard.talks) audio.play('talk');
  if (now.treat && !heard.treat) audio.play('treat');
  if (now.result && now.result !== heard.result) audio.play(now.result === 'befriended' ? 'befriend' : 'shy');
  heard = now;
});

let wasEncountering = false;
engine.onChange(() => {
  const now = engine.active !== null;
  if (now !== wasEncountering) {
    wasEncountering = now;
    fx = { sweet: null, treat: false, burst: null, busy: false };
    syncPause();
    // A befriended guardian moves in straight away, as refreshGuardianRoom() did.
    if (!now) scene.refreshRoom();
  }
  renderEncounter();
  if (now) $('encounter').querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
});

// ---------- chibidex ----------

function renderDex() {
  $('dex-count').textContent = `${dex.befriendedCount} / ${dex.totalCount} Befriended (${Math.floor(dex.completion * 100)}%)`;
  const buddy = dex.buddy && byID(dex.buddy.chibiID);
  $('dex-buddy').innerHTML = buddy ? `${portraitImg(buddy, 'buddy-face')}<small>Buddy</small>` : '';

  $('dex-grid').innerHTML = ROSTER.map((c) => {
    const e = dex.entry(c.id);
    if (e.befriended) {
      return `<button class="cell known" data-id="${c.id}">
        <div class="frame" style="background:${ELEMENT[c.element].color}">${portraitImg(c, 'cell-portrait')}</div>
        <b>${esc(c.name)}</b><small>${esc(c.title)}</small>
        <span class="meta">${iconImg(c, 14)}<span class="stars">${stars(c)}</span></span>
        ${e.isBuddy ? '<span class="buddy-tag">🌟 Buddy</span>' : ''}
      </button>`;
    }
    if (e.encounterCount > 0) {
      return `<div class="cell seen"><div class="frame">${portraitImg(c, 'cell-portrait silhouette')}<span class="q">???</span></div><b>???</b></div>`;
    }
    return `<div class="cell locked"><div class="frame"><span class="lock">🔒</span></div><b>Locked</b></div>`;
  }).join('');
  if (detailOpen) renderDetail();
}

let detailID: string | null = null;
function renderDetail() {
  const m = $('dex-detail');
  const c = detailID ? byID(detailID) : undefined;
  detailOpen = !!c;
  m.hidden = !c;
  if (!c) return;
  const e = dex.entry(c.id);
  const date = e.befriendedDate ? new Date(e.befriendedDate) : null;
  m.innerHTML = `
    <div class="card detail" role="dialog" aria-label="${esc(c.name)}">
      <button class="x" data-act="close" aria-label="Close">✕</button>
      <div class="detail-portrait" style="--glow:${ELEMENT[c.element].color}">${portraitImg(c, 'big-portrait')}</div>
      <h2>${esc(c.name)}</h2>
      <div class="detail-title">${esc(c.title)}</div>
      <div class="detail-meta">${iconImg(c, 18)} ${ELEMENT[c.element].name} • ${stars(c)} ${RARITY[c.rarity].name}</div>
      <div class="lore">
        <p><b>Personality:</b> ${esc(c.personality)}</p>
        <p class="snippet">${esc(c.loreSnippet)}</p>
        ${e.encounterCount > 1 ? `<small>Encountered ${e.encounterCount} times</small>` : ''}
      </div>
      ${date ? `<small class="date">Befriended on ${date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</small>` : ''}
      ${e.befriended ? bondSectionHTML(c) : ''}
      <button class="cta ${e.isBuddy ? 'is-buddy' : ''}" data-act="buddy">${e.isBuddy ? '♥ Current Buddy ✨' : '♡ Set as Buddy'}</button>
    </div>`;
}

/** Bond tier, keepsakes and wishes for the Chibidex detail card. */
function bondSectionHTML(c: Chibi) {
  const p = bondPanel(bonds, c.id, spotLabel);
  if (!p) return '';
  return `
    <div class="bond-panel">
      <div class="bond-panel-head"><b>${esc(p.tierLabel)}</b><small>${p.points} bond</small></div>
      <div class="progress-track"><div class="progress-fill" style="width:${p.progressPercent}%"></div></div>
      <small>${esc(p.progressText)}</small>
      <div class="bond-keepsakes">${p.keepsakes.map((k) => `
        <span class="bond-ks ${k.owned ? 'owned' : ''}" title="${esc(k.owned ? `${k.name}: ${k.blessing}` : `Earned at ${TIER_INFO[k.tier].name}`)}">
          ${k.owned ? k.emoji : '🔒'}<small>${esc(k.owned ? k.name : TIER_INFO[k.tier].name)}</small>
        </span>`).join('')}</div>
      <ul class="bond-wishes">${p.wishes.map((w) => `
        <li class="${w.done ? 'done' : ''}"><b>${w.done ? '✅' : '💭'} ${esc(w.title)}</b>${w.done ? '' : `<small>${esc(w.hint)}</small>`}</li>`).join('')}
      </ul>
      <small class="bond-hint">${esc(p.resonanceHint)}</small>
      <button class="soft bond-treat" data-act="share-treat">🍯 Share ${esc(c.name)}'s favorite treat</button>
    </div>`;
}

$('dex-grid').addEventListener('click', (e) => {
  const cell = (e.target as HTMLElement).closest<HTMLElement>('.cell.known');
  if (!cell) return;
  detailID = cell.dataset.id!;
  renderDetail();
});
$('dex-detail').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  if (t === e.currentTarget || act === 'close') {
    detailID = null;
    renderDetail();
  } else if (act === 'buddy' && detailID && !dex.entry(detailID).isBuddy) {
    dex.setBuddy(detailID);
  } else if (act === 'share-treat' && detailID) {
    const r = bonds.shareTreat(detailID);
    if (r?.wish) queueBond({ kind: 'wish', wish: r.wish });
    else if (r) toast(`🍯 ${r.line}`);
  }
});

/** Guardians befriended outside their basement (Akane and Tsuki roam the wild) count their puzzle as solved. */
let guardianKey: string | null = null;
function reconcileGuardians() {
  const ids = BASEMENT_TYPES.map((t) => BASEMENT[t].guardianID).filter(befriended);
  const k = ids.join(',');
  if (k === guardianKey) return;
  guardianKey = k;
  basement.reconcileBefriendedGuardians(ids);
}

bonds.onChange(() => {
  if (detailOpen) renderDetail();
  if (archiveEntryID) renderArchiveDetail();
});

dex.onChange(() => {
  reconcileGuardians();
  renderHUD();
  renderDex();
  if (tab === 'archive') renderArchive();
});

// ---------- The Violet Archive (Kitsune Sanctuary) ----------

const VISION_KEY = 'axis-meadows.archivist-vision.v1';
let archivistVision = (storage?.getItem(VISION_KEY) ?? 'true') === 'true';
let archiveMode: 'lorebooks' | 'sanctuary' = 'lorebooks';
let archiveFilter: Element | null = null;
let archiveEntryID: string | null = null;
let lorebookTab: 'lorebook' | 'gallery' = 'lorebook';
let lightboxItem: { title: string; subtitle: string; description: string; src: string } | null = null;

function toggleArchivistVision() {
  archivistVision = !archivistVision;
  try {
    storage?.setItem(VISION_KEY, String(archivistVision));
  } catch {
    /* ignore */
  }
  renderArchive();
}

function renderArchive() {
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-archive-mode]')) {
    const active = b.dataset.archiveMode === archiveMode;
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
  }

  const isLorebooks = archiveMode === 'lorebooks';
  $('archive-stats').hidden = !isLorebooks;
  $('archive-filters').hidden = !isLorebooks;
  $('archive-grid').hidden = !isLorebooks;
  $('archive-sanctuary').hidden = isLorebooks;

  if (isLorebooks) {
    const totalStills = dex.totalUnlockedStills(archivistVision);
    $('archive-stats').innerHTML = `
      <div class="stat-pill"><i>🐾</i><div><b>${dex.befriendedCount} / 18</b><small>Species Cataloged</small></div></div>
      <div class="stat-pill"><i>❤️</i><div><b>${dex.totalFriendships}</b><small>Total Friendships</small></div></div>
      <div class="stat-pill"><i>✨</i><div><b>${totalStills} / 108</b><small>Memory Stills Unlocked</small></div></div>
      <button class="vision-btn ${archivistVision ? 'on' : ''}" data-act="toggle-vision">
        <span>${archivistVision ? '👁️' : '🔒'}</span>
        <span>${archivistVision ? 'Archivist Vision: ON' : 'Archivist Vision: OFF'}</span>
      </button>`;

    $('archive-filters').innerHTML = [
      `<button class="filter-chip ${archiveFilter === null ? 'active' : ''}" data-el=""><span>✨</span>All Species</button>`,
      ...ELEMENTS.map((el) => {
        const info = ELEMENT[el];
        return `<button class="filter-chip ${archiveFilter === el ? 'active' : ''}" data-el="${el}"><span>${info.emoji}</span>${info.name}</button>`;
      }),
    ].join('');

    const entries = archiveFilter
      ? ARCHIVE_ENTRIES.filter((e) => e.chibi.element === archiveFilter)
      : ARCHIVE_ENTRIES;

    $('archive-grid').innerHTML = entries.map((entry) => {
      const c = entry.chibi;
      const count = dex.friendshipCount(c.id);
      const unlocked = archivistVision ? 6 : dex.unlockedStillCount(c.id);
      const isFriend = dex.entry(c.id).befriended;
      const dots = [1, 2, 3, 4, 5, 6]
        .map((idx) => `<span class="still-dot ${idx <= unlocked ? 'on' : ''}"></span>`)
        .join('');
      return `
        <button class="archive-card ${isFriend ? 'befriended' : ''}" data-archive-id="${c.id}">
          <div class="archive-card-art">
            ${portraitImg(c)}
            <span class="archive-el-badge">${ELEMENT[c.element].emoji}</span>
          </div>
          <div class="archive-card-head">
            <b>${esc(c.name)}</b>
            <span class="stars">${stars(c)}</span>
          </div>
          <div class="archive-card-title">${esc(c.title)}</div>
          <div class="archive-card-foot">
            <span class="bond-pill">♥ ${count}</span>
            <span class="still-dots" aria-label="${unlocked} of 6 stills">${dots}</span>
          </div>
        </button>`;
    }).join('');
  } else {
    renderSanctuaryHeart();
  }

  renderArchiveDetail();
  renderLightbox();
}

function renderArchiveDetail() {
  const modal = $('archive-detail');
  const entry = archiveEntryID ? ARCHIVE_BY_ID[archiveEntryID] : undefined;
  modal.hidden = !entry;
  if (!entry) return;
  const c = entry.chibi;
  const count = dex.friendshipCount(c.id);
  const unlocked = archivistVision ? 6 : dex.unlockedStillCount(c.id);
  const prog = dex.progressToNextStill(c.id);

  let bodyHTML = '';
  if (lorebookTab === 'lorebook') {
    bodyHTML = `
      <div class="milestone-box">
        <div class="milestone-head">
          <b>${unlocked >= 6 ? '🌟 Master Archivist Bond Achieved!' : `Next Still Milestone: Still #${unlocked + 1}`}</b>
          <small>${count} total friendships</small>
        </div>
        ${unlocked < 6 ? `
          <div class="progress-track"><div class="progress-fill" style="width:${Math.round(prog.percent * 100)}%"></div></div>
          <small>${prog.current}/${prog.target} befriended towards Still #${unlocked + 1}</small>
        ` : `<small>All 6 companionship memory stills unlocked for ${esc(c.name)}!</small>`}
      </div>
      <div class="lore-box">
        <h3>📜 Keeper’s Field Notes</h3>
        <p>${esc(entry.keeperNotes)}</p>
      </div>
      <div class="lore-box">
        <h3>🌿 Habitat & Roaming Grounds</h3>
        <p>${esc(entry.habitatSecrets)}</p>
      </div>
      <div class="lore-box">
        <h3>🍯 Favorite Treat</h3>
        <p>${esc(entry.favoriteTreat)}</p>
      </div>
      <div class="lore-box">
        <h3>💬 Archival Transcripts</h3>
        <div class="quote-row">
          <div class="quote-item"><small>First Greeting</small><em>“${esc(c.greetDialogue)}”</em></div>
          <div class="quote-item oath"><small>Befriended Oath</small><em>“${esc(c.befriendDialogue)}”</em></div>
        </div>
      </div>
      <div class="lore-box">
        <h3>📖 Chibidex Lorebook Archive</h3>
        <p>${esc(c.loreSnippet)}</p>
      </div>
      ${bondMemoriesHTML(c)}`;
  } else {
    bodyHTML = `<div class="stills-grid">${entry.stills.map((st) => {
      const isUnlocked = archivistVision || count >= st.requiredFriendship;
      const imgPath = assetURL(paths.still(st.assetKey));
      return `
        <button class="still-card ${isUnlocked ? 'unlocked' : ''}" data-still-id="${st.id}" ${isUnlocked ? '' : 'disabled'}>
          <div class="still-thumb">
            ${isUnlocked ? `
              <img src="${imgPath}" alt="${esc(st.title)}" loading="lazy"
                onerror="this.src='${assetURL(paths.portrait(c.id))}';this.style.objectFit='contain'">
              <span class="still-badge">Still #${st.id}</span>
              <span class="still-zoom">⤢</span>
            ` : `
              <div class="still-lock">
                <span>🔒</span>
                <b>Requires ${st.requiredFriendship} Bond</b>
                <small>Current: ${count}/${st.requiredFriendship}</small>
              </div>
            `}
          </div>
          <b>${esc(st.title)}</b>
          <p>${esc(isUnlocked ? st.description : `Keep exploring Axis Meadows and befriending ${c.name} (or enable Archivist Vision) to unveil this memory.`)}</p>
        </button>`;
    }).join('')}</div>`;
  }

  modal.innerHTML = `
    <div class="lorebook-card" role="dialog" aria-label="${esc(c.name)} Lorebook">
      <div class="lorebook-top">
        <button class="back-btn" data-act="close-detail">‹ The Violet Archive</button>
        <div style="display:flex;gap:8px;align-items:center">
          <button class="gift-bond-btn" data-act="gift-bond" title="Offer Sanctuary Honey (+100 Bond)">🍯 +100 Bond</button>
          <button class="vision-btn ${archivistVision ? 'on' : ''}" data-act="toggle-vision">
            <span>${archivistVision ? '✨ Archivist Vision: ON' : '👁️ Archivist Vision'}</span>
          </button>
        </div>
      </div>
      <div class="lorebook-hero">
        <img class="lorebook-hero-img" src="${assetURL(paths.portrait(c.id))}" alt="${esc(c.name)}">
        <div class="lorebook-hero-info">
          <div class="lorebook-hero-name">
            <h2>${esc(c.name)}</h2>
            <span class="el-tag">${ELEMENT[c.element].emoji} ${ELEMENT[c.element].name}</span>
          </div>
          <div class="lorebook-hero-sub">${esc(c.title)} · ${BIOME[c.biome].name}</div>
          <div class="lorebook-hero-stats">
            <span style="color:#ff85c0">♥ Befriended: ${count}</span>
            <span style="color:#5ce1e6">🖼️ Stills: ${unlocked}/6</span>
          </div>
        </div>
      </div>
      <div class="lorebook-tabs">
        <button class="lb-tab ${lorebookTab === 'lorebook' ? 'active' : ''}" data-lb-tab="lorebook">📖 Lorebook</button>
        <button class="lb-tab ${lorebookTab === 'gallery' ? 'active' : ''}" data-lb-tab="gallery">🖼️ Still Gallery (6)</button>
      </div>
      <div class="lorebook-body">${bodyHTML}</div>
    </div>`;
}

/** Lore memory notes unlocked by granting a chibi's wishes. */
function bondMemoriesHTML(c: Chibi) {
  const p = bondPanel(bonds, c.id, spotLabel);
  if (!p) return '';
  return `
    <div class="lore-box">
      <h3>💞 Bond Memories · ${esc(p.tierLabel)}</h3>
      ${p.memories.map((m) => m.text
        ? `<p class="bond-memory"><b>${esc(m.title)}</b><br>${esc(m.text)}</p>`
        : `<p class="bond-memory locked"><b>🔒 ${esc(m.title)}</b><br><small>Grant this wish to unlock the memory.</small></p>`).join('')}
    </div>`;
}

function renderSanctuaryHeart() {
  const el = $('archive-sanctuary');
  el.innerHTML = `
    <div class="sanctuary-banner">
      <h2>💜 Fox, Michael & Tsuki — Our Sanctuary in Axis Meadows</h2>
      <p>“Everything will be okay. Always.” No roadmaps, no timers—just our quiet places on Stardust Shore, the crystal lotus pond where Tsuki keeps watch, and the Sanctuary of the Violet Flame.</p>
    </div>

    <div>
      <h3 class="sanctuary-sec-title">🌙 Two Quiet Places (TSUKI-AND-FOX.md)</h3>
      <div class="scenes-grid">
        ${SANCTUARY_SCENES.map((sc) => `
          <article class="scene-card">
            <div class="scene-art">
              <img src="${assetURL(paths.still(sc.stillKey))}" alt="${esc(sc.title)}" loading="lazy">
              <span class="scene-quote-pill">${esc(sc.quote)}</span>
            </div>
            <div class="scene-body">
              <h3>${esc(sc.title)}</h3>
              <div class="scene-loc">📍 ${esc(sc.locationLabel)}</div>
              <div class="scene-prose">
                ${sc.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
              </div>
              <div class="scene-actions">
                <button class="scene-btn" data-teleport-scene="${sc.id}">🧭 Stand Here Together (Teleport)</button>
                <button class="scene-btn secondary" data-view-scene="${sc.id}">🖼️ Fullscreen Still</button>
              </div>
            </div>
          </article>
        `).join('')}
      </div>
    </div>

    <div>
      <h3 class="sanctuary-sec-title">🔥 The Sanctuary of the Violet Flame (#J1–#J6)</h3>
      <div class="stills-grid">
        ${SANCTUARY_STILLS.map((st) => `
          <button class="still-card unlocked" data-sanc-still="${st.id}">
            <div class="still-thumb">
              <img src="${assetURL(paths.sanctuary(st.file))}" alt="${esc(st.title)}" loading="lazy">
              <span class="still-badge">${esc(st.code)}</span>
              <span class="still-zoom">⤢</span>
            </div>
            <b>${esc(st.title)}</b>
            <p>${esc(st.caption)}</p>
          </button>
        `).join('')}
      </div>
    </div>

    <div>
      <h3 class="sanctuary-sec-title">🦊 The Violet Room Companions (AniChat Crew)</h3>
      <div class="companions-grid">
        ${VIOLET_COMPANIONS.map((comp) => `
          <div class="companion-card">
            <img class="companion-avatar" src="${assetURL(comp.sprite)}" alt="${esc(comp.name)}">
            <div class="companion-info">
              <small>${esc(comp.badge)}</small>
              <b>${esc(comp.name)}</b>
              <span>${esc(comp.role)}</span>
              <p>${esc(comp.note)}</p>
            </div>
          </div>
        `).join('')}
      </div>
    </div>`;
}

function renderLightbox() {
  const m = $('still-lightbox');
  m.hidden = !lightboxItem;
  if (!lightboxItem) return;
  m.innerHTML = `
    <div class="lightbox-card" role="dialog" aria-label="${esc(lightboxItem.title)}">
      <div class="lightbox-head">
        <div>
          <h3>${esc(lightboxItem.title)}</h3>
          <small>${esc(lightboxItem.subtitle)}</small>
        </div>
        <button class="x" data-act="close-lightbox" aria-label="Close" style="position:static">✕</button>
      </div>
      <div class="lightbox-art">
        <img src="${lightboxItem.src}" alt="${esc(lightboxItem.title)}">
      </div>
      <p class="lightbox-desc">${esc(lightboxItem.description)}</p>
    </div>`;
}

function openSanctuaryModal(sc: SanctuaryScene | null) {
  activeSanctuaryScene = sc;
  const m = $('sanctuary-modal');
  m.hidden = !sc;
  syncPause();
  if (!sc) return;
  m.innerHTML = `
    <div class="lightbox-card" role="dialog" aria-label="${esc(sc.title)}">
      <div class="lightbox-head">
        <div>
          <h3>${esc(sc.title)}</h3>
          <small>${esc(sc.subtitle)} · ${esc(sc.locationLabel)}</small>
        </div>
        <button class="x" data-act="close-sanc-modal" aria-label="Close" style="position:static">✕</button>
      </div>
      <div class="lightbox-art">
        <img src="${assetURL(paths.still(sc.stillKey))}" alt="${esc(sc.title)}">
      </div>
      <div class="scene-prose" style="text-align:left;max-height:28dvh;overflow-y:auto;padding-inline:4px">
        ${sc.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
      </div>
      <div class="pair">
        <button class="soft" data-act="open-archive-heart">💜 Open Sanctuary Heart</button>
        <button class="solid" data-act="close-sanc-modal">Stay Here Together ✨</button>
      </div>
    </div>`;
}

$('archive').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const modeBtn = t.closest<HTMLElement>('[data-archive-mode]');
  if (modeBtn) {
    archiveMode = modeBtn.dataset.archiveMode as 'lorebooks' | 'sanctuary';
    renderArchive();
    return;
  }
  const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  if (act === 'toggle-vision') {
    toggleArchivistVision();
    return;
  }
  if (act === 'close-detail' || t === $('archive-detail')) {
    archiveEntryID = null;
    renderArchiveDetail();
    return;
  }
  if (act === 'gift-bond' && archiveEntryID) {
    dex.giftBond(archiveEntryID, 100);
    renderArchive();
    return;
  }
  if (act === 'close-lightbox' || t === $('still-lightbox')) {
    lightboxItem = null;
    renderLightbox();
    return;
  }
  const filterBtn = t.closest<HTMLElement>('[data-el]');
  if (filterBtn) {
    const val = filterBtn.dataset.el as Element | '';
    archiveFilter = val === '' ? null : val;
    renderArchive();
    return;
  }
  const card = t.closest<HTMLElement>('[data-archive-id]');
  if (card) {
    archiveEntryID = card.dataset.archiveId!;
    lorebookTab = 'lorebook';
    renderArchiveDetail();
    return;
  }
  const lbTab = t.closest<HTMLElement>('[data-lb-tab]');
  if (lbTab) {
    lorebookTab = lbTab.dataset.lbTab as 'lorebook' | 'gallery';
    renderArchiveDetail();
    return;
  }
  const stillBtn = t.closest<HTMLButtonElement>('[data-still-id]');
  if (stillBtn && !stillBtn.disabled && archiveEntryID) {
    const entry = ARCHIVE_BY_ID[archiveEntryID];
    const st = entry?.stills.find((s) => s.id === Number(stillBtn.dataset.stillId));
    if (entry && st) {
      lightboxItem = {
        title: `Still #${st.id}: ${st.title}`,
        subtitle: `${entry.chibi.name} · ${st.subtitle}`,
        description: st.description,
        src: assetURL(paths.still(st.assetKey)),
      };
      renderLightbox();
    }
    return;
  }
  const sancStillBtn = t.closest<HTMLElement>('[data-sanc-still]');
  if (sancStillBtn) {
    const st = SANCTUARY_STILLS.find((s) => s.id === sancStillBtn.dataset.sancStill);
    if (st) {
      lightboxItem = {
        title: `${st.code} — ${st.title}`,
        subtitle: `Sanctuary of the Violet Flame · “${st.hook}”`,
        description: st.caption,
        src: assetURL(paths.sanctuary(st.file)),
      };
      renderLightbox();
    }
    return;
  }
  const viewSceneBtn = t.closest<HTMLElement>('[data-view-scene]');
  if (viewSceneBtn) {
    const sc = SANCTUARY_SCENE_BY_ID[viewSceneBtn.dataset.viewScene!];
    if (sc) {
      lightboxItem = {
        title: sc.title,
        subtitle: sc.subtitle,
        description: sc.paragraphs.join(' '),
        src: assetURL(paths.still(sc.stillKey)),
      };
      renderLightbox();
    }
    return;
  }
  const teleportBtn = t.closest<HTMLElement>('[data-teleport-scene]');
  if (teleportBtn) {
    const sc = SANCTUARY_SCENE_BY_ID[teleportBtn.dataset.teleportScene!];
    if (sc) {
      setTab('world');
      scene.teleportToOverworldTile(sc.tile[0], sc.tile[1]);
      toast(`✨ Arrived at ${sc.title.split('—')[0].trim()} with Fox & Michael`);
    }
  }
});

$('sanctuary-modal').addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const act = t.closest<HTMLElement>('[data-act]')?.dataset.act;
  if (t === e.currentTarget || act === 'close-sanc-modal') {
    openSanctuaryModal(null);
  } else if (act === 'open-archive-heart') {
    openSanctuaryModal(null);
    archiveMode = 'sanctuary';
    setTab('archive');
  }
});

// ---------- tabs and pausing ----------

let scenePaused = false;
/** The world stands still while another tab, an encounter or a guardian visit is up. */
function syncPause() {
  const overlay = engine.active !== null || basement.visit !== null || activeSanctuaryScene !== null;
  const paused = tab !== 'world' || overlay;
  if (isTouch) $('touch').hidden = overlay;
  $('keys-hint').hidden = isTouch || basement.visit !== null || activeSanctuaryScene !== null;
  $('prompt').classList.toggle('away', overlay);
  if (paused === scenePaused) return;
  scenePaused = paused;
  if (paused) scene.pause();
  else scene.resume();
}

function setTab(next: 'world' | 'dex' | 'archive') {
  if (next !== tab) audio.play('tap');
  tab = next;
  $('world').hidden = next !== 'world';
  $('dex').hidden = next !== 'dex';
  $('archive').hidden = next !== 'archive';
  for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) b.classList.toggle('active', b.dataset.tab === next);
  syncPause();
  if (next === 'dex') renderDex();
  if (next === 'archive') renderArchive();
  // Choosing a Buddy in the Chibidex while standing in their home biome starts a bond moment on return.
  if (next === 'world') tryBondMoment({ biome: currentBiome });
}
for (const b of document.querySelectorAll<HTMLButtonElement>('.tabs button')) {
  b.addEventListener('click', () => {
    setTab(b.dataset.tab as 'world' | 'dex' | 'archive');
    b.blur(); // keep Space/Enter free for the game
  });
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    if (!e.repeat) audio.toggleMuted();
    return;
  }
  // E, Space or Enter turn the page of a guardian visit, but not the key press that opened it.
  if (basement.visit && tab === 'world' && e.timeStamp > visitOpenedAt) {
    const onButton = e.target instanceof HTMLElement && e.target.closest('button');
    if (k === 'e' || ((k === ' ' || k === 'enter') && !onButton)) {
      e.preventDefault();
      if (!e.repeat) basement.advanceGuardianVisit();
      return;
    }
  }
  if (e.key !== 'Escape') return;
  if (lightboxItem) {
    lightboxItem = null;
    renderLightbox();
  } else if (archiveEntryID) {
    archiveEntryID = null;
    renderArchiveDetail();
  } else if (activeSanctuaryScene) {
    openSanctuaryModal(null);
  } else if (detailOpen) {
    detailID = null;
    renderDetail();
  } else if (engine.active && !fx.busy && engine.result !== null) {
    engine.clear();
  }
});

// ---------- touch controls ----------

function setupTouch() {
  $('touch').hidden = false;
  $('keys-hint').hidden = true;
  const stick = $('stick'), knob = $('knob');
  const R = 58, T = 26, max = R - T / 2;
  let pid: number | null = null, cx = 0, cy = 0;
  const move = (x: number, y: number) => {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
    if (d === 0) return;
    const k = Math.min(d, max);
    knob.style.transform = `translate(${(dx / d) * k}px, ${(dy / d) * k}px)`;
    scene.stick = { x: (dx / d) * (k / max), y: -(dy / d) * (k / max) };
  };
  stick.addEventListener('pointerdown', (e) => {
    pid = e.pointerId;
    stick.setPointerCapture(pid);
    const r = stick.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    move(e.clientX, e.clientY);
  });
  stick.addEventListener('pointermove', (e) => e.pointerId === pid && move(e.clientX, e.clientY));
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    pid = null;
    knob.style.transform = '';
    scene.stick = { x: 0, y: 0 };
  };
  stick.addEventListener('pointerup', end);
  stick.addEventListener('pointercancel', end);

  const b = $('btn-b');
  const sprint = (on: boolean) => {
    scene.sprint = on;
    b.classList.toggle('on', on);
  };
  b.addEventListener('pointerdown', (e) => {
    b.setPointerCapture(e.pointerId);
    sprint(true);
  });
  b.addEventListener('pointerup', () => sprint(false));
  b.addEventListener('pointercancel', () => sprint(false));
  $('btn-a').addEventListener('click', () => scene.interact());
  document.addEventListener('contextmenu', (e) => e.preventDefault());
}

// ---------- boot ----------

/** Shown only when a save could not be read or written. */
let dismissedWarning: string | null = null;
function renderSaveWarning() {
  $('save-warning').hidden = !dex.saveWarning || dex.saveWarning === dismissedWarning;
  $('save-warning-text').textContent = dex.saveWarning ?? '';
}
$('save-warning').addEventListener('click', () => {
  dismissedWarning = dex.saveWarning;
  renderSaveWarning();
});
dex.onChange(renderSaveWarning);

if (isTouch) setupTouch();
renderMute();
renderSaveWarning();
updateMusic();
reconcileGuardians();
renderHUD();
renderDex();
scene.start();
scene.init().then(() => $('loading').remove());

// Exposed for debugging in the browser console.
Object.assign(window, { axis: { dex, engine, scene, basement, bonds, audio } });
