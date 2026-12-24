// Options → Forge Engine: which Forge the desktop app runs its server on: the default, Forge's main
// repository, or any fork typed in. Each is downloaded and built once, then switching starts the
// server again on it. The app's list is { available, why?, pinned, running, selected, restarting?,
// build?, forks: [{ key, repo, ref, label?, about?, default?, build? }] }: `running` is a build's id,
// `selected` a fork's key.

const REPO = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/;
const REF = /^[A-Za-z0-9._][A-Za-z0-9._/-]{0,199}$/;

/**
 * A fork as typed: "owner/name" (with "@branch" or a space and the branch after it), or its GitHub
 * address, which may name a branch (/tree/<branch>) or a commit (/commit/<hash>). `ref` is the
 * branch box's text, used when the repository text names none; master when both are empty.
 * Returns { repo, ref }, or { error }.
 */
export function parseFork(text, ref = '') {
  let t = String(text ?? '').trim();
  let r = String(ref ?? '').trim();
  const url = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/\s]+)\/([^/\s#?]+)(?:\/(?:tree|commit)\/([^\s?#]+))?\/?(?:[?#].*)?$/i.exec(t);
  if (url) {
    t = `${url[1]}/${url[2]}`;
    if (url[3]) r = r || decodeURIComponent(url[3]);
  } else {
    const at = /^([^@\s]+)(?:@|\s+)(\S+)$/.exec(t);
    if (at) { t = at[1]; r = r || at[2]; }
  }
  t = t.replace(/\.git$/, '');
  if (!t) return { error: 'Type a repository as owner/name.' };
  if (!REPO.test(t)) return { error: `"${t}" isn't a GitHub repository. Type it as owner/name.` };
  r = r || 'master';
  if (!REF.test(r) || r.includes('..') || r.endsWith('/') || r.endsWith('.lock')) return { error: `"${r}" isn't a branch, tag or commit.` };
  return { repo: t, ref: r };
}

export const sameFork = (a, b) => !!a && !!b && a.repo.toLowerCase() === b.repo.toLowerCase() && a.ref === b.ref;

/** True while the app builds a fork. */
export const building = m => m?.build?.state === 'building';

/** How far a build is, 0 to 1. */
export function buildFraction(build) {
  if (!build?.steps) return 0;
  if (build.state === 'done') return 1;
  return Math.max(0, Math.min(1, ((build.step ?? 1) - 1) / build.steps));
}

/** A commit, short. */
export const short = commit => (commit ? commit.slice(0, 10) : '');
const isCommit = ref => /^[0-9a-f]{40}$/.test(ref);

/**
 * The rows the screen lists, one for each fork. Each has key, label, detail, and what it can do now:
 *   inUse   the server runs on it
 *   chosen  chosen for the next start
 *   built   a build is ready
 *   canUse, canBuild, canRemove   the actions to offer
 *   build   this fork's build run, while one is going on or just ended
 */
export function forkRows(m) {
  if (!m) return [];
  const on = !!m.available;
  const busy = building(m);
  const rows = (m.forks ?? []).map(f => {
    const id = f.build?.id ?? null;
    return {
      key: f.key, repo: f.repo, ref: f.ref, label: f.label ?? f.repo, about: f.about, default: !!f.default,
      detail: [isCommit(f.ref) ? null : f.ref, isCommit(f.ref) || f.build ? short(f.build?.commit ?? f.ref) : null, f.build ? `built ${day(f.build.builtAt)}` : 'not built yet'].filter(Boolean).join(' · '),
      atCommit: isCommit(f.ref),
      inUse: !!id && m.running === id, chosen: m.selected === f.key, built: !!id, id,
      build: m.build && sameFork(m.build, f) ? m.build : null,
    };
  });
  for (const r of rows) {
    r.canUse = on && r.built && !r.inUse && !m.restarting;
    r.canBuild = on && !(r.atCommit && r.built) && !busy && !m.restarting;
    r.canRemove = on && !r.default && !r.inUse && !(busy && r.build?.state === 'building');
  }
  return rows;
}

/** The fork the server runs on now, as a line; null when that isn't known. */
export function runningLine(m) {
  const f = m?.running && m.forks.find(x => x.build?.id === m.running);
  return f ? [f.label ?? f.repo, isCommit(f.ref) ? null : f.ref, '·', short(f.build.commit)].filter(Boolean).join(' ') : null;
}

function day(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}
