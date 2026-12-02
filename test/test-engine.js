// integration test for js/engine.js against the REAL unclear-cli.
// run: node test/test-engine.js
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const engine = require('../js/engine.js');

const CLI = 'D:\\projects\\blur-composer\\unclear-app\\bin\\Release\\unclear-cli.exe';
const SAMPLE = 'D:\\projects\\blur-composer\\unclear-app\\tests\\assets\\test_video.mp4';
const OUTDIR = 'D:\\projects\\blur-composer\\test-output';

let failed = 0;
function check(name, cond, extra) {
  console.log(cond ? 'PASS' : 'FAIL', name, extra || '');
  if (!cond) failed++;
}

// (a) buildConfig content
const cfg = engine.buildConfig({ blurAmount: 0.5, interpFps: '5x', engine: 'svp', quality: 17, gpuType: 'nvidia', outputFps: 30 });
check('buildConfig blur amount', cfg.includes('blur amount: 0.5'));
check('buildConfig interp + engine', cfg.includes('interpolated fps: 5x') && cfg.includes('interpolation method: svp'));

(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });

  // (b) render through a path with spaces
  const cfgPath = path.join(OUTDIR, 'panel config test.cfg');
  fs.writeFileSync(cfgPath, cfg);
  const outPath = path.join(OUTDIR, 'panel render test.mp4');
  if (fs.existsSync(outPath)) fs.unlinkSync(outPath);
  let progressCalls = 0, lastP = -1;
  const t0 = Date.now();
  const res = await engine.render(CLI, cfgPath, SAMPLE, outPath, {
    onProgress: (p) => { progressCalls++; lastP = p; }
  });
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  check('render exit 0 with spaced paths', res.code === 0, `(${secs}s)`);
  check('output file exists', fs.existsSync(outPath));
  check('onProgress fired and reaches 100', progressCalls >= 1 && lastP === 100, `(calls=${progressCalls}, last=${lastP}%)`);

  // (c) cancel mid-render (use the long Medal clip) + progress cadence on a real render
  const longIn = 'D:\\MedalTVGrandTheftAutoVFiveM20261124114025786.mp4';
  const out2 = path.join(OUTDIR, 'panel cancel test.mp4');
  let longCalls = 0;
  const job = engine.render(CLI, cfgPath, longIn, out2, { onProgress: () => { longCalls++; } });
  setTimeout(() => job.cancel(), 8000);
  const cres = await job;
  check('cancel resolves cancelled', cres.cancelled === true, `code=${cres.code}`);
  check('progress streams on real render', longCalls >= 2, `(calls=${longCalls})`);
  await new Promise(r => setTimeout(r, 1500));
  let alive = '';
  try { alive = execSync('tasklist /FI "IMAGENAME eq unclear-cli.exe" /NH', { encoding: 'utf8' }); } catch (e) { alive = ''; }
  check('no unclear-cli left after cancel', !alive.includes('unclear-cli.exe'));
  let vspipe = '';
  try { vspipe = execSync('tasklist /FI "IMAGENAME eq vspipe.exe" /NH', { encoding: 'utf8' }); } catch (e) { vspipe = ''; }
  check('no vspipe left after cancel', !vspipe.includes('vspipe.exe'));
  // no encoder still writing OUR output file (matched by command line)
  let encoders = '';
  try {
    encoders = execSync(
      'powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"name=\'ffmpeg.exe\'\\" | Where-Object {$_.CommandLine -like \'*panel cancel test*\'} | Measure-Object | Select-Object -ExpandProperty Count"',
      { encoding: 'utf8' }
    ).trim();
  } catch (e) { encoders = '0'; }
  check('no ffmpeg writing our output after cancel', encoders === '0', `(count=${encoders})`);

  console.log('---');
  console.log(failed ? `${failed} FAILED` : 'ALL PASS');
  process.exit(failed ? 1 : 0);
})();
