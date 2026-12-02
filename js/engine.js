// unclear panel — engine bridge: builds blur config files and runs unclear-cli.
// CEP Node compatible (CommonJS via mixed context); also loadable with plain node for tests.
(function (factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else window.engine = factory();
})(function () {
  'use strict';

  // blur config format: plain "key: value" lines (see upstream config_blur.cpp write-out).
  // s.outputFps = sequence fps (blur blends interpolated frames back down to this rate)
  function buildConfig(s) {
    return [
      '- blur',
      'blur: true',
      'blur amount: ' + s.blurAmount,
      'blur output fps: ' + (s.outputFps || 60),
      'blur weighting: gaussian_sym',
      'blur gamma: 1',
      '- interpolation',
      'interpolate: true',
      'interpolated fps: ' + s.interpFps,
      'interpolation method: ' + s.engine,
      '- rendering',
      'encode preset: h264',
      'quality: ' + s.quality,
      'deduplicate: true',
      'gpu decoding: true',
      'gpu interpolation: true',
      'gpu encoding: true',
      'gpu type: ' + s.gpuType,
      'detailed filenames: false',
      'copy dates: false',
      'preview: false',
      ''
    ].join('\n');
  }

  // spawn unclear-cli, stream progress, support cancel.
  // returns Promise<{code:number, cancelled:boolean, error?:string}>
  function render(cliPath, configPath, inPath, outPath, handlers) {
    handlers = handlers || {};
    var onProgress = handlers.onProgress || function () {};
    var resolveCancel;
    var cancelled = false;
    var currentProc = null; // assigned synchronously inside run()'s executor

    var cancelPromise = new Promise(function (res) { resolveCancel = res; });

    function run() {
      return new Promise(function (resolve, reject) {
        var child_process = require('child_process');

        var args = ['-i', inPath, '-o', outPath, '-c', configPath];
        var proc = child_process.spawn(cliPath, args, { windowsHide: true });
        var stderr = '';
        var buffer = '';

        proc.stdout.on('data', function (chunk) {
          buffer += chunk.toString();
          // progress lines look like: "12.3% complete (45/4593, 31.5 fps)"
          var m = buffer.match(/(\d+(?:\.\d+)?)% complete/g);
          if (m) {
            var last = m[m.length - 1].match(/(\d+(?:\.\d+)?)%/);
            if (last) onProgress(parseFloat(last[1]));
            buffer = '';
          }
        });
        proc.stderr.on('data', function (chunk) { stderr += chunk.toString(); });
        proc.on('error', function (err) { reject(err); });
        proc.on('exit', function (code) {
          resolve({ code: code, cancelled: cancelled });
        });
        currentProc = proc; // keep the handle for cancel
      });
    }

    var runP = run();
    var p = Promise.race([
      runP,
      cancelPromise.then(function () {
        cancelled = true;
        if (currentProc) {
          try { currentProc.kill(); } catch (e) { /* already dead */ }
        }
        return { code: -1, cancelled: true };
      })
    ]);

    p.cancel = function () { resolveCancel(); };
    return p;
  }

  return { buildConfig: buildConfig, render: render };
});
