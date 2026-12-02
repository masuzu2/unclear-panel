// unclear panel — UI state + job lifecycle
(function () {
  'use strict';

  var PRESETS = {
    low: 0.3, medium: 0.5, normal: 1.0, max: 1.2
  };

  var DEFAULT_CLI = 'D:\\projects\\blur-composer\\unclear-app\\bin\\Release\\unclear-cli.exe';

  // CEP mixed context has require; plain browser does not
  function nodeRequire() {
    return (typeof require === 'function' && typeof process !== 'undefined') ? require : null;
  }

  var state = {
    selectedPreset: 'normal',
    engine: 'svp',
    jobs: []
  };

  function $(id) { return document.getElementById(id); }

  // --- presets ---
  Array.prototype.forEach.call(document.querySelectorAll('.preset'), function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('.preset').forEach(function (b) { b.classList.remove('selected'); });
      btn.classList.add('selected');
      state.selectedPreset = btn.id.replace('preset-', '');
    });
  });

  // --- interp fps ---
  $('interp-fps').addEventListener('change', function () {
    var custom = this.value === 'custom';
    $('interp-fps-custom').classList.toggle('hidden', !custom);
  });

  // --- engine toggle ---
  Array.prototype.forEach.call(document.querySelectorAll('#engine .toggle-opt'), function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#engine .toggle-opt').forEach(function (b) { b.classList.remove('selected'); });
      btn.classList.add('selected');
      state.engine = btn.getAttribute('data-engine');
    });
  });

  // --- settings dialog ---
  $('settings-btn').addEventListener('click', function () {
    $('settings-dialog').classList.remove('hidden');
  });
  $('settings-close').addEventListener('click', function () {
    $('settings-dialog').classList.add('hidden');
  });

  // --- settings read/write (persisted by Task 6) ---
  function getSelectedSettings() {
    var fpsSel = $('interp-fps').value;
    var fps = fpsSel === 'custom'
      ? String(Math.max(60, parseInt($('interp-fps-custom').value, 10) || 600))
      : fpsSel; // "5x"/"10x" multiplier form, or plain number for custom
    return {
      preset: state.selectedPreset,
      blurAmount: PRESETS[state.selectedPreset],
      interpFps: fps,
      engine: state.engine,
      cliPath: $('set-cli-path').value,
      outputFolder: $('set-output-folder').value,
      gpuType: $('set-gpu-type').value,
      quality: $('set-quality').value,
      eprPath: $('set-epr-path').value
    };
  }

  // --- queue rendering ---
  function renderQueue(jobs) {
    state.jobs = jobs;
    var list = $('job-list');
    list.innerHTML = '';
    jobs.forEach(function (job, i) {
      var el = document.createElement('div');
      el.className = 'job state-' + job.state;
      el.innerHTML =
        '<div class="job-head">' +
          '<span class="job-name"></span>' +
          '<span class="job-state"></span>' +
          (job.state === 'rendering'
            ? '<button class="cancel" data-i="' + i + '">cancel</button>'
            : '') +
        '</div>' +
        (job.progress !== undefined
          ? '<div class="bar"><div style="width:' + job.progress + '%"></div></div>'
          : '');
      el.querySelector('.job-name').textContent = job.name;
      el.querySelector('.job-state').textContent =
        job.state === 'rendering' ? Math.round(job.progress || 0) + '%'
        : job.state === 'exporting' ? 'exporting… (cannot be cancelled)'
        : job.state === 'importing' ? 'importing…'
        : job.state === 'done' ? '✔ done'
        : job.state === 'cancelled' ? 'cancelled'
        : job.state === 'error' ? ('error: ' + (job.error || 'unknown'))
        : job.state;
      list.appendChild(el);
    });
    Array.prototype.forEach.call(list.querySelectorAll('.cancel'), function (btn) {
      btn.addEventListener('click', function () {
        if (window.onJobCancel) window.onJobCancel(parseInt(btn.getAttribute('data-i'), 10));
      });
    });
  }

  // --- settings persistence ---
  function loadSettings() {
    try {
      var saved = JSON.parse(localStorage.getItem('unclear-settings') || '{}');
      if (saved.cliPath) $('set-cli-path').value = saved.cliPath;
      if (saved.outputFolder) $('set-output-folder').value = saved.outputFolder;
      if (saved.gpuType) $('set-gpu-type').value = saved.gpuType;
      if (saved.quality) $('set-quality').value = saved.quality;
      if (saved.eprPath) $('set-epr-path').value = saved.eprPath;
    } catch (e) { /* first run */ }
    if (!$('set-cli-path').value) $('set-cli-path').value = DEFAULT_CLI;
  }
  function saveSettings() {
    var s = getSelectedSettings();
    try {
      localStorage.setItem('unclear-settings', JSON.stringify({
        cliPath: s.cliPath, outputFolder: s.outputFolder, gpuType: s.gpuType,
        quality: s.quality, eprPath: s.eprPath
      }));
    } catch (e) { /* private mode */ }
  }
  ['set-cli-path', 'set-output-folder', 'set-gpu-type', 'set-quality', 'set-epr-path'].forEach(function (id) {
    $(id).addEventListener('change', saveSettings);
  });

  // --- job lifecycle ---
  var jobs = [];
  var handles = {}; // job index -> cancel fn

  function updateJob(i, patch) {
    Object.keys(patch).forEach(function (k) { jobs[i][k] = patch[k]; });
    renderQueue(jobs);
  }

  function startJob() {
    var s = getSelectedSettings();
    jobs.push({ name: '…', state: 'exporting' });
    var i = jobs.length - 1;
    renderQueue(jobs);

    window.unc.getSequenceInfo().then(function (seq) {
      if (!seq.ok) { updateJob(i, { state: 'error', error: seq.error }); return; }
      updateJob(i, { name: seq.name });

      var req = nodeRequire();
      var cfgDir, outDir, exportPath, outPath, cfgPath, cfgText;

      if (req) {
        var os = req('os'), fs = req('fs'), pathMod = req('path');
        cfgDir = pathMod.join(os.tmpdir(), 'unclear-panel');
        fs.mkdirSync(cfgDir, { recursive: true });
        outDir = s.outputFolder || cfgDir;
        if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
        cfgText = window.engine.buildConfig({
          blurAmount: s.blurAmount, interpFps: s.interpFps, engine: s.engine,
          quality: s.quality, gpuType: s.gpuType, outputFps: seq.fps
        });
        cfgPath = pathMod.join(cfgDir, seq.name.replace(/[^\w-]+/g, '_') + '.cfg');
        fs.writeFileSync(cfgPath, cfgText);
        exportPath = pathMod.join(outDir, seq.name.replace(/[^\w-]+/g, ' ') + ' - export.mov');
        outPath = pathMod.join(outDir, seq.name.replace(/[^\w-]+/g, ' ') + ' - unclear.mp4');
        // cli exits 0 even on failure, so a leftover file from a cancelled/failed
        // earlier run would fake "success" — always start from no output file
        try { fs.unlinkSync(outPath); } catch (e) { /* not there, fine */ }
      } else {
        // browser dev mode: paths are mocked anyway
        cfgPath = 'C:\\mock\\config.cfg';
        exportPath = 'C:\\mock\\' + seq.name + ' - export.mov';
        outPath = 'C:\\mock\\' + seq.name + ' - unclear.mp4';
      }

      return window.unc.exportSequence(exportPath, s.eprPath).then(function (res) {
        if (!res.ok) { updateJob(i, { state: 'error', error: res.error }); return; }
        updateJob(i, { state: 'rendering', progress: 0 });

        var job = window.engine.render(s.cliPath, cfgPath, exportPath, outPath, {
          onProgress: function (p) { jobs[i].progress = p; }
        });
        handles[i] = job;
        // throttle UI redraws: progress arrives often, redraw at most ~4x/sec
        var uiTimer = setInterval(function () { renderQueue(jobs); }, 250);

        return job.then(function (res2) {
          clearInterval(uiTimer);
          renderQueue(jobs);
          delete handles[i];
          if (res2.cancelled) { updateJob(i, { state: 'cancelled' }); return; }
          if (res2.code !== 0) { updateJob(i, { state: 'error', error: 'cli exit ' + res2.code }); return; }
          if (req && !req('fs').existsSync(outPath)) {
            updateJob(i, { state: 'error', error: 'cli reported success but no output file — check cli stderr' });
            return;
          }
          updateJob(i, { state: 'importing' });
          return window.unc.importFile(outPath).then(function (imp) {
            if (!imp.ok) { updateJob(i, { state: 'error', error: imp.error }); return; }
            window.unc.revealFolder(outPath);
            updateJob(i, { state: 'done' });
          });
        }).catch(function (err) {
          clearInterval(uiTimer);
          delete handles[i];
          updateJob(i, { state: 'error', error: String(err && err.message || err) });
        });
      });
    }).catch(function (err) {
      updateJob(i, { state: 'error', error: String(err && err.message || err) });
    });
  }

  window.onJobCancel = function (i) {
    if (handles[i]) handles[i].cancel();
  };

  $('render-btn').addEventListener('click', startJob);

  loadSettings();

  // expose for later tasks / tests
  window.ui = { renderQueue: renderQueue, getSelectedSettings: getSelectedSettings, state: state, startJob: startJob };
})();
