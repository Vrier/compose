/* The number of the next session.
 *
 * Several sessions run at once. Each took its number from PLAN.md §8 as it stood
 * when it began, and on 23 December 2026 two had the same number four times
 * (S138 to S143). The next number is one more than the highest in the session log
 * on origin/main and in the names of the branches on GitHub (s<n>-…), and a branch
 * pushed under it before any work shows that it is taken.
 *
 *   node scripts/next-session.mjs [topic]
 *
 * Prints the number and the command that takes it. Reads only.
 */
import { execFileSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const topic = (process.argv[2] || 'topic').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'topic';
let heads = '', plan = '';
try { git('fetch', '--quiet', 'origin', 'main'); } catch (e) { console.error('! origin/main could not be fetched: the number below is from what is here'); }
try { heads = git('ls-remote', '--heads', 'origin'); } catch (e) { console.error('! the branches on GitHub could not be listed: check the number by hand'); }
try { plan = git('show', 'origin/main:PLAN.md'); } catch (e) { plan = ''; }
const inLog = Array.from(plan.matchAll(/^- \*\*\d{4}-\d\d-\d\d — S(\d+) /gm)).map((m) => Number(m[1]));
const inNames = Array.from(heads.matchAll(/refs\/heads\/s(\d+)-/g)).map((m) => Number(m[1]));
const top = Math.max(0, ...inLog, ...inNames), next = top + 1;
console.log('S' + next + '   (the log on main goes to S' + Math.max(0, ...inLog) + ', the branches on GitHub to s' + Math.max(0, ...inNames) + ')');
console.log('Take it before any work:');
console.log('  git push origin origin/main:refs/heads/s' + next + '-' + topic);
