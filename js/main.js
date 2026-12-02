// unclear panel — UI state (Task 2). Job lifecycle wiring lands in Task 6.
(function () {
  'use strict';

  var PRESETS = {
    low: 0.3, medium: 0.5, normal: 1.0, max: 1.2
  };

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
          (job.state === 'rendering' || job.state === 'exporting'
            ? '<button class="cancel" data-i="' + i + '">cancel</button>'
            : '') +
        '</div>' +
        (job.progress !== undefined
          ? '<div class="bar"><div style="width:' + job.progress + '%"></div></div>'
          : '');
      el.querySelector('.job-name').textContent = job.name;
      el.querySelector('.job-state').textContent =
        job.state === 'rendering' ? Math.round(job.progress || 0) + '%'
        : job.state === 'exporting' ? 'exporting…'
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

  // expose for later tasks / tests
  window.ui = { renderQueue: renderQueue, getSelectedSettings: getSelectedSettings, state: state };
})();
